import {rankedAction} from './rank-simulation.js';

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
 return {stored:true,memory:memory&&typeof memory==='object'&&!Array.isArray(memory)?memory:null};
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
// Returns {trimmed,memory}, or null when the allowances cannot be computed (the upload is refused).
export function limitUpload(before,proposed,memory,lastAt,now){
 let pace,upgrades;
 try{
  pace=rankedAction({state:before},{action:'progressPace',next:{dungeonLevel:proposed.dungeonLevel,crafted:proposed.crafted,gear:Array.isArray(proposed.gear)?proposed.gear.length:0,
   gearIds:Array.isArray(proposed.gear)?proposed.gear.map(g=>g?.id):[]}},now);
  upgrades=rankedAction({state:before},{action:'upgradeSpend',next:{stats:proposed.stats,relics:proposed.relics,skills:proposed.skills,pets:proposed.pets,
   constellation:proposed.constellation,anvilAwakening:proposed.anvilAwakening,campaignCleared:proposed.campaignCleared}},now);
 }catch(error){
  console.error('[limits] pace failed:',error?.message);
  return null;
 }
 const since=Math.max(0,now-(memory?.at??lastAt??now));
 const stock={},trimmed=[],closed=[],room={};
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
 const spend={};
 for(const [group,row] of Object.entries(upgrades)){
  let ok=row.ok;
  for(const [resource,amount] of Object.entries(row.spend))
   if(ok&&room[resource]&&(Number(read(proposed,pace[resource].path))||0)+(spend[resource]||0)+amount>room[resource].most)ok=false;
  if(ok){for(const [resource,amount] of Object.entries(row.spend))spend[resource]=(spend[resource]||0)+amount;continue}
  const [field,...also]=UPGRADE_FIELDS[group];
  proposed[field]=structuredClone(row.from[field]??row.from);
  for(const key of also)delete proposed[key];
  trimmed.push('spend.'+group);
 }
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
 return {trimmed,memory:{at:now,stock,closed,commands:memory?.commands}};
}
