import {rankedAction} from './rank-simulation.js';
import {serverGuildLevel,sealStages} from './growth-checks.js';
import {leanRules} from './rule-cache.js';

// Ordinary play raises these values on the device. The server keeps one allowance
// per value: it refills with real time, and an upload can add no more than it holds.
// An excess is trimmed to the allowance, so an honest device never loses a save.
const HOUR=3600000;
const read=(game,path)=>path.reduce((value,key)=>value?.[key],game);
function write(game,path,value){
 let node=game;
 for(const key of path.slice(0,-1)){
  if(!node[key]||typeof node[key]!=='object')return;
  node=node[key];
 }
 node[path.at(-1)]=value;
}
export async function readLimitMemory(db,owner){
 // Fails closed: without the stored allowances an upload is not accepted (the route answers 503).
 const row=await db.prepare('SELECT state FROM player_limits WHERE owner=?').bind(owner).first();
 let memory=null;
 try{memory=row?JSON.parse(row.state):null}catch{memory=null}
 // The guild level the server holds goes with the allowances: an upload's own guild level is never read.
 return {stored:true,memory:memory&&typeof memory==='object'&&!Array.isArray(memory)?memory:null,guildLevel:await serverGuildLevel(db,owner)};
}
// Commands that carry unsaved play (_progress) skip the autosave interval and each run the full pace.
// A token bucket kept with the allowances limits them per account: a burst of COMMAND_BURST, then one a second.
const COMMAND_BURST=10,COMMAND_REFILL_MS=1000;
export function commandAllowance(memory,now){
 const bucket=memory?.commands;
 const tokens=Number.isFinite(bucket?.tokens)&&Number.isFinite(bucket?.at)?
  Math.min(COMMAND_BURST,bucket.tokens+Math.max(0,now-bucket.at)/COMMAND_REFILL_MS):COMMAND_BURST;
 if(tokens<1)return {waitMs:Math.ceil((1-tokens)*COMMAND_REFILL_MS)};
 return {next:{tokens:Math.round((tokens-1)*1000)/1000,at:now}};
}
// Written in the same transaction as the save, and only when that save won its revision.
export function limitMemoryStatement(db,owner,memory,now){
 return db.prepare(`INSERT INTO player_limits(owner,state,updated_at)
  SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM player_saves WHERE owner=? AND updated_at=?)
  ON CONFLICT(owner) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at`)
  .bind(owner,JSON.stringify(memory),now,owner,now);
}
// Level groups whose rises must be paid for with the named resources (see upgradeSpend in run.js).
const UPGRADE_FIELDS={stats:['stats'],relics:['relics'],skills:['skills'],pets:['pets'],constellation:['constellation','anvilAwakening']};
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const DAY=86400000,KST=9*3600000,ACTIVITY_DAYS=40;
const dateOf=number=>new Date(number*DAY).toISOString().slice(0,10);
// The game's own day and week (Korea, weeks from Monday), by the server's clock.
export function serverPeriods(now){
 const day=Math.floor((now+KST)/DAY);
 return {day:dateOf(day),week:dateOf(day-(day+3)%7)};
}
const orderTier=stage=>stage>=600?2:stage>=100?1:0;
const rise=(a,b)=>Math.max(0,Math.floor((Number(b)||0)-(Number(a)||0)));
const levels=value=>Array.isArray(value)?value:value&&typeof value==='object'?Object.values(value):[];
function rises(before,after){
 const from=before&&typeof before==='object'?before:{},to=after&&typeof after==='object'?after:{};
 let total=0;
 for(const key of Object.keys(to))total+=rise(from[key],to[key]);
 return total;
}
// What the server itself saw of play, kept with the allowances (never sent to the device) and read by the
// reward rules as meta.activity: per Korean day, the accepted kills (k), items made (c), level rises (u),
// dungeon tiers won and passes spent (d) and the seconds between uploads (t, at most fifteen minutes each).
// It also records the mission tier of each period from the stage on record when the period began.
// An account that was already playing when counting began keeps its device counts for that day and week (first).
// The limited roulette missions last a whole season, longer than the day and week that keep the device's counts.
// What the stored record showed of them when counting began is noted once (first.missions) and counts towards
// their claims, so a mission finished before that day can still be claimed after its first week.
function carriedMissions(state){
 const out={},events=state?.costumeEvents;
 if(!events||typeof events!=='object'||Array.isArray(events))return out;
 for(const [id,event] of Object.entries(events).slice(0,4)){
  const count=event?.missions?.count,row={};
  if(!count||typeof count!=='object'||Array.isArray(count))continue;
  for(const [key,n] of Object.entries(count).slice(0,40))if(Number.isSafeInteger(n)&&n>0)row[key]=Math.min(n,100000);
  if(Object.keys(row).length)out[id]=row;
 }
 return out;
}
// Besides the forty days, a handful of running totals are kept for good (life): the same counts (k, c, u, d, t), the
// number of days the server saw the account (n) and the dungeon wins the stored record showed when the totals began
// (w; a new account begins at nothing). Rules that judge a lifetime or a season read them: the beginner mission
// "win 15 dungeons" (a first win raises a dungeon level, a replay spends one of the nine free entries of a day or a
// pass) and the limited roulette missions of a season longer than forty days.
const tally=value=>Number.isFinite(value)&&value>0?Math.floor(value):0;
export function touchActivity(memory,before,after,now,since=0,legacy=false){
 const periods=serverPeriods(now),known=memory?.activity;
 const activity=known&&typeof known==='object'&&!Array.isArray(known)?structuredClone(known):{days:{},...(legacy?{first:{...periods,missions:carriedMissions(before)}}:{})};
 activity.days=activity.days&&typeof activity.days==='object'?activity.days:{};
 const stage=Number(before?.maxStage)||1,tier=activity.tier&&typeof activity.tier==='object'?activity.tier:{};
 for(const [kind,period] of [['daily',periods.day],['weekly',periods.week]])if(tier[kind]?.period!==period)tier[kind]={period,tier:orderTier(stage)};
 activity.tier=tier;
 const began=!activity.life||typeof activity.life!=='object'||Array.isArray(activity.life),seen=!!activity.days[periods.day];
 if(began)activity.life={w:Math.min(1e9,levels(before?.dungeonWins).reduce((sum,wins)=>sum+tally(wins),0)),n:0};
 const life=activity.life;
 // The day the totals begin counts as a day seen, and so does every later day's first sight.
 if(began||!seen)life.n=tally(life.n)+1;
 const row=activity.days[periods.day]||={};
 if(before&&after){
  const add=(key,n)=>{if(n>0){row[key]=(row[key]||0)+n;life[key]=tally(life[key])+n}};
  add('k',rise(before.kills,after.kills));add('c',rise(before.crafted,after.crafted));
  add('u',rises(before.stats,after.stats)+rises(before.relics,after.relics)+rises(before.skills,after.skills)+rises(before.pets,after.pets)+rises(before.gearSlotLevels,after.gearSlotLevels));
  add('d',rises(before.dungeonLevel,after.dungeonLevel)+['goldPass','armoryPass','libraryPass'].reduce((n,key)=>n+rise(after[key],before[key]),0));
  add('t',Math.floor(Math.min(900000,Math.max(0,since))/1000));
 }
 const oldest=dateOf(Math.floor((now+KST)/DAY)-ACTIVITY_DAYS);
 for(const date of Object.keys(activity.days))if(date<oldest)delete activity.days[date];
 return activity;
}
// The facts a reward rule reads: the counted days and the tier of the current day and week.
export function activityFacts(activity,now){
 const periods=serverPeriods(now),tier={};
 for(const [kind,period] of [['daily',periods.day],['weekly',periods.week]])if(activity?.tier?.[kind]?.period===period)tier[kind]=activity.tier[kind].tier;
 return {days:activity?.days||{},tier,...(activity?.first?{first:activity.first}:{}),...(activity?.life?{life:activity.life}:{})};
}
// Returns {trimmed,memory}, or null when the allowances cannot be computed (the upload is refused).
// first: a lean upload's own review of the first pass ({run,sent}: review() of the rule call that read the upload,
// and the upload's text when that reading found nothing to change; see uploadCheck in tools/rank-simulation/run.js).
export function limitUpload(before,proposed,memory,lastAt,now,known=true,facts={},first=null){
 const since=Math.max(0,now-(memory?.at??lastAt??now));
 const elapsed=Math.max(0,now-(lastAt??now))/1000;
 // The clears the upload asks for, before any allowance lowers them (see sealStages).
 const trimmed=[],wanted=proposed.campaignCleared;
 let pace,upgrades,audit,stock,closed,room,spend;
 // A level rise the upload cannot pay for is returned to the stored level, and the allowances are then
 // worked out again for the character that remains: yields follow the character that was really paid for.
 for(let pass=0;;pass++){
  try{
   // The growth audit runs with the spend check and first: it returns the bag, the forge, the collection and the
   // guild level to what the server issued (auditGrowth in web/game/growth-commands.js), so the pace below reads
   // a character whose growth is verified.
   const spend={stats:proposed.stats,relics:proposed.relics,skills:proposed.skills,pets:proposed.pets,
    constellation:proposed.constellation,anvilAwakening:proposed.anvilAwakening,campaignCleared:proposed.campaignCleared};
   if(leanRules()){
    // Both in one rule call, in the same order (see uploadPace in tools/rank-simulation/run.js).
    const review={spend,growth:{next:proposed,facts},next:proposed,elapsed,guildLevel:facts.guildLevel};
    const both=!pass&&first?first.run({...review,before,sent:first.sent}):rankedAction({state:before},{action:'uploadPace',lean:true,...review},now);
    ({audit,...upgrades}=both.upgrades);pace=both.pace;
   }else{
    ({audit,...upgrades}=rankedAction({state:before},{action:'upgradeSpend',next:spend,growth:{next:proposed,facts}},now));
    // Displayed items are not dismantled: they count as kept for the salvage credit (shown).
    pace=rankedAction({state:before},{action:'progressPace',next:proposed,elapsed,shown:audit.showcased,guildLevel:facts.guildLevel},now);
   }
   Object.assign(pace,audit.pace);
  }catch(error){
   console.error('[limits] pace failed:',error?.message);
   return null;
  }
  for(const name of audit.trimmed)if(!trimmed.includes(name))trimmed.push(name);
  stock={};closed=[];room={};spend={};
  // First pass: what each allowance holds now, and the largest value each resource could reach.
  for(const [name,{path,hourly,hold,credit=0,had:known}] of Object.entries(pace)){
   if(!hold)closed.push(name);
   const had=Number(known??read(before,path))||0;
   // A value sent as text, null or another type is stored as the server's previous value.
   const wants=read(proposed,path);
   if(wants!==undefined&&!finite(wants)){write(proposed,path,had);trimmed.push(name)}
   const saved=memory?.closed?.includes(name)?hold:memory?.stock?.[name];
   const kept=Math.max(0,Math.min(hold,(Number.isFinite(saved)?saved:hold)+hourly*since/HOUR));
   room[name]={had,kept,credit,most:had+kept+credit};
  }
  // Level rises are paid for: a rise whose price the resource cannot cover within its allowance
  // (or a level outside the game's limits) is returned to the stored level.
  let reverted=false;
  for(const [group,row] of Object.entries(upgrades)){
   let ok=row.ok;
   for(const [resource,amount] of Object.entries(row.spend))
    if(ok&&room[resource]&&(Number(read(proposed,pace[resource].path))||0)+(spend[resource]||0)+amount>room[resource].most)ok=false;
   if(ok){for(const [resource,amount] of Object.entries(row.spend))spend[resource]=(spend[resource]||0)+amount;continue}
   trimmed.push('spend.'+group);reverted=true;
   if(row.revert){
    // Audited groups (slot levels, runes) name what returns to the stored value. Their price returns with it.
    for(const {path,value} of row.revert)write(proposed,path,structuredClone(value));
    for(const [resource,amount] of Object.entries(row.spend)){
     const held=pace[resource]&&read(proposed,pace[resource].path);
     if(finite(held))write(proposed,pace[resource].path,held+amount);
    }
    continue;
   }
   const [field,...also]=UPGRADE_FIELDS[group];
   proposed[field]=structuredClone(row.from[field]??row.from);
   for(const key of also)delete proposed[key];
  }
  if(!reverted||pass>=Object.keys(upgrades).length)break;
 }
 // One ore makes one item: items made are paid for with ore like any other rise.
 // (Items are made by the server's craft command; the audit above keeps an upload from raising the count.)
 const made=Math.floor((Number(proposed.crafted)||0)-(Number(before.crafted)||0));
 if(made>0&&room.ore){
  const fits=Math.max(0,Math.min(made,Math.floor(room.ore.most-(Number(read(proposed,pace.ore.path))||0)-(spend.ore||0))));
  if(fits<made){proposed.crafted=(Number(before.crafted)||0)+fits;trimmed.push('crafted')}
  spend.ore=(spend.ore||0)+fits;
 }
 // The highest enhancement follows the verified slot levels (and the server's own weapon forge).
 const highest=Math.max(audit.highest,...proposed.gearSlotLevels);
 if(proposed.highestGearPlus!==highest){proposed.highestGearPlus=highest;trimmed.push('highestGearPlus')}
 for(const [name,{path,most}] of Object.entries(pace)){
  const {had,kept,credit}=room[name];
  // A value with a final level (most) is never stored above it, as the client's own migration does.
  if(Number.isFinite(most)&&finite(read(proposed,path))&&read(proposed,path)>most){write(proposed,path,most);trimmed.push(name)}
  const wants=read(proposed,path);
  if(!finite(wants)){stock[name]=kept;continue}
  // Resources spent on level rises in this upload count as earned before they were spent.
  const gain=wants+(spend[name]||0)-had-credit;
  if(gain>kept){
   const allowed=Math.floor(kept+credit);
   write(proposed,path,Math.max(0,had+allowed-(spend[name]||0)));stock[name]=Math.max(0,kept+credit-allowed);trimmed.push(name);
  }else stock[name]=gain>0?kept-gain:kept;
  stock[name]=Math.round(stock[name]*1000)/1000;
 }
 // Free daily entries are spent, never returned, within one game day.
 const used=before.daily?.admissions,claimed=proposed.daily?.admissions;
 if(used&&claimed&&typeof claimed==='object'&&before.day===proposed.day){
  for(const [key,count] of Object.entries(used)){
   if(Number.isFinite(count)&&!(claimed[key]>=count)){claimed[key]=count;trimmed.push('admissions.'+key)}
  }
 }
 // With every growth value settled: stage progress counts as far as this character's damage reaches.
 try{trimmed.push(...sealStages(proposed,audit.stage,facts.guildLevel,now,wanted))}
 catch(error){
  console.error('[limits] stage check failed:',error?.message);
  return null;
 }
 // An account stored before the server counted activity keeps its device counts for the day and week in progress.
 const activity=touchActivity(memory,before,proposed,now,since,known&&!memory?.activity);
 return {trimmed,memory:{at:now,stock,closed,commands:memory?.commands,activity}};
}
