import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';

// Low-severity items left by the three reviews (2026-12). Every check drives the real worker routes on SQLite with the
// production migrations. "L" checks are small exploits or robustness gaps that must stay closed; "honest" checks are
// ordinary play that must keep working unchanged.
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db),clock=Date.now,quiet=console.error,DAY=86400000;
// 12:00 in Korea on a Monday: a new Korean day and week are far from both ends of every check.
let now=Date.UTC(2026,11,7,3);Date.now=()=>now;
const routes={craft:'/api/forge/craft',claim:'/api/reward/claim',forge:'/api/forge/enhance',duel:'/api/arena/duel',shop:'/api/shop/buy',draw:'/api/draw',donate:'/api/guild/donate'};
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const stored=owner=>JSON.parse(latest(owner).data);
const limits=owner=>JSON.parse(db.prepare('SELECT state FROM player_limits WHERE owner=?').get(owner)?.state||'null');
const command=(owner,action,input,opts={})=>request(owner,'POST',input,{path:routes[action],
 headers:{'X-Nebula-Request-Id':opts.id||crypto.randomUUID(),'If-Match':String(latest(owner)?.revision??0),...opts.headers}});
const claim=(owner,source,id)=>command(owner,'claim',{source,id});
const upload=(owner,state)=>{now+=6000;return request(owner,'POST',{baseRevision:latest(owner)?.revision??0,data:typeof state==='string'?state:JSON.stringify(state)})};
function register(owner,name=owner){db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,name.toLowerCase(),name)}
const starter=(job='warrior')=>rankedAction(null,{action:'economyStarter',job},now);
const read=state=>rankedAction({state},{action:'economyMigrate'},now);
// A brand-new account: registered, first save accepted.
async function fresh(owner,job='warrior'){
 register(owner);const r=await upload(owner,starter(job));assert.equal(r.status,200,'first save '+r.status);return stored(owner);
}
// An account the server already holds (stage 61: the haven, the arena, the world boss and the raid are open).
function seed(owner,change,job='warrior'){
 const state=rankedAction(null,{action:'register',job},now).state;
 Object.assign(state,{stage:61,maxStage:61,campaignCleared:60,gems:3000,gold:900000,ore:400,stones:9000,starIron:500,shards:1500,kills:5000});
 change?.(state);register(owner);
 const record=read(state);
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(record),now-10000);
 return record;
}
let failures=0;
async function check(name,fn){
 try{await fn();console.log('PASS',name)}
 catch(error){failures++;console.log('FAIL',name,'-',String(error?.message||error).replace(/\s+/g,' ').slice(0,400))}
}
const ok=async(promise,label='')=>{const r=await promise;assert.equal(r.status,200,label+' '+r.status+' '+(r.body?.error||''));return r};
async function edit(owner,change){
 const sent=stored(owner);change(sent);
 const r=await upload(owner,sent);
 return {status:r.status,sent,saved:r.status===200?JSON.parse(r.body.data):stored(owner)};
}
const koreaDay=()=>new Date(now+9*3600000).toISOString().slice(0,10);

try{
 console.error=()=>{};
 // ---- L1: the party raid prize has a daily cap ----------------------------------------------------------------------
 await check('L1 the party raid pays ten prizes a Korean day (was one every 45 seconds without end), and again the next day',async()=>{
  seed('raider');
  const before=stored('raider'),start=now;
  let paid=0;const left=[],refusals=[];
  for(let i=0;i<14;i++){
   now+=46000;
   const r=await claim('raider','partyRaid','clear');
   if(r.status===200){paid++;left.push(r.body.result.left)}else refusals.push(r.status+' '+r.body.error);
  }
  assert.equal(paid,10,'prizes paid in one day: '+paid);
  assert.deepEqual(left,[9,8,7,6,5,4,3,2,1,0],'the receipt names the prizes left');
  for(const text of refusals)assert.match(text,/^422 .*하루 10회/);
  const after=stored('raider');
  assert.equal(after.onlineTest.raidCoins-(before.onlineTest?.raidCoins||0),300);assert.equal(after.gold-before.gold,8000);assert.equal(after.stones-before.stones,150);
  assert.equal(after.economyClaims.partyRaid.claims.count,10);
  // An upload cannot hand the count back (the ledger is the server's).
  const forged=await edit('raider',s=>{s.economyClaims.partyRaid.claims.count=0});
  assert.equal(forged.status,409,'a rewritten ledger is refused');
  now+=46000;assert.equal((await claim('raider','partyRaid','clear')).status,422);
  // Korean midnight opens the next ten.
  now=start+DAY;
  const next=await ok(claim('raider','partyRaid','clear'),'next day');
  assert.equal(next.body.result.left,9);
 });
 await check('honest: a raid a minute is paid as before, and a second claim inside the same raid is still refused',async()=>{
  seed('raid-pace');
  now+=60000;await ok(claim('raid-pace','partyRaid','clear'),'first raid');
  now+=5000;assert.equal((await claim('raid-pace','partyRaid','clear')).status,422,'two prizes for one raid');
  now+=60000;const second=await ok(claim('raid-pace','partyRaid','clear'),'second raid');
  assert.deepEqual(second.body.result.rewards,{gold:800,stones:15});assert.equal(second.body.result.raidCoins,30);
 });
 // ---- L2 (R2-04): beginner mission 4 is judged from what the server saw, not from the device's win counter ----------
 await check('L2 a first upload with dungeonWins [15,0,0] does not pay beginner mission 4 (was 25,000 gold, 60 stones, 2 tickets)',async()=>{
  register('wins-first');const sent=starter();sent.dungeonWins=[15,0,0];
  await ok(upload('wins-first',sent),'first upload');
  const before=stored('wins-first');
  assert.equal((await claim('wins-first','newbie',4)).status,422);
  // Raising the counter again, or claiming a best stage it cannot reach, changes nothing.
  await edit('wins-first',s=>{s.dungeonWins=[500,500,500];s.maxStage=61;s.campaignCleared=60;s.stage=61});
  assert.equal((await claim('wins-first','newbie',4)).status,422);
  const after=stored('wins-first');
  assert.equal(after.summonTickets,before.summonTickets);assert.equal(after.eventClaims?.newbieGift4,undefined);
  assert.equal(limits('wins-first').activity.life.w,0,'a new account carries no wins');
 });
 await check('L2 an existing account cannot raise the counter either: only dungeon levels gained, passes spent and the free entries of days seen count',async()=>{
  seed('wins-edit',s=>{s.dungeonWins=[1,1,0]});
  await ok(claim('wins-edit','achievement',0),'the server begins its totals');   // w = 2, one day seen
  await edit('wins-edit',s=>{s.dungeonWins=[40,40,40]});
  // 2 carried + 9 free entries of the one day seen = 11 < 15.
  assert.equal((await claim('wins-edit','newbie',4)).status,422);
 });
 await check('honest: a new knight who wins six new dungeon levels and nine repeats on the first day claims mission 4 at once',async()=>{
  seed('wins-honest',s=>{s.dungeonWins=[0,0,0];s.dungeonLevel=[1,1,1];s.stats=s.stats.map(()=>120)});
  await ok(claim('wins-honest','achievement',0),'begin');
  // Fourteen wins: not yet (the device shows 14/15 as well).
  let out=await edit('wins-honest',s=>{s.dungeonWins=[5,5,4];s.dungeonLevel=[3,3,3];s.kills+=30});
  assert.equal(out.status,200);assert.deepEqual(out.saved.dungeonLevel,[3,3,3],'the levels were won within the character\'s power');
  assert.equal((await claim('wins-honest','newbie',4)).status,422,'14 wins');
  out=await edit('wins-honest',s=>{s.dungeonWins=[5,5,5];s.kills+=5});
  const paid=await ok(claim('wins-honest','newbie',4),'15 wins: 6 new levels + 9 free entries');
  assert.equal(paid.body.result.rewards.summonTickets,2);assert.equal(paid.body.result.rewards.gold,25000);
  assert.equal((await claim('wins-honest','newbie',4)).status,409,'once');
 });
 await check('honest: repeats over two days, spent passes and a veteran\'s stored wins all count',async()=>{
  // Two days of free entries without one new level.
  seed('wins-days',s=>{s.dungeonWins=[0,0,0];s.dungeonLevel=[4,4,4]});
  await ok(claim('wins-days','achievement',0),'begin');
  await edit('wins-days',s=>{s.dungeonWins=[3,3,3]});
  assert.equal((await claim('wins-days','newbie',4)).status,422,'nine wins');
  now+=DAY;
  await edit('wins-days',s=>{s.dungeonWins=[5,5,5];s.day=koreaDay();s.daily={...s.daily,admissions:{}}});
  await ok(claim('wins-days','newbie',4),'fifteen wins on the second day');
  // Passes: six more runs on the first day cost six passes.
  seed('wins-pass',s=>{s.dungeonWins=[0,0,0];s.dungeonLevel=[4,4,4];s.goldPass=6});
  await ok(claim('wins-pass','achievement',0),'begin');
  await edit('wins-pass',s=>{s.dungeonWins=[9,3,3];s.goldPass=0});
  await ok(claim('wins-pass','newbie',4),'nine free entries and six passes');
  // A record stored before the server kept totals: its wins stand (the production fixture holds 42).
  const old=read(JSON.parse(readFileSync(new URL('./evidence/player-stage1200-v9.json',import.meta.url),'utf8')));
  delete old.eventClaims.newbieGift4;delete old.eventClaims.newbie4;delete old.economyClaims;
  register('wins-veteran');db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run('wins-veteran',3,JSON.stringify(old),now-3600000);
  await ok(claim('wins-veteran','newbie',4),'veteran');
  assert.equal(limits('wins-veteran').activity.life.w,42);
 });
 // ---- L3: the declared "perfect" strike -------------------------------------------------------------------------------
 const strike=(owner,timing='perfect',manual='true')=>command(owner,'forge',{useGuard:false},{headers:{'X-Nebula-Manual':manual,'X-Nebula-Timing':timing}});
 const perfects=owner=>{const s=stored(owner);return {server:s.economyClaims?.counts?.[koreaDay()]?.perfectHit||0,device:s.adventureOrders?.daily?.count?.perfectHit||0}};
 await check('L3 the timing grade changes no odds: perfect, good and miss succeed equally often',async()=>{
  // The rule itself, 4,000 strikes a grade at +9 (50%): the grade is not an input of the roll.
  const base=seed('odds',s=>{s.weapons.warrior.plus=9;s.gold=1e9;s.stones=1e7;s.starIron=1e7});
  const rate={};
  for(const timing of ['perfect','good','miss']){
   let wins=0;
   for(let i=0;i<4000;i++){
    const out=rankedAction({state:base},{action:'economy',kind:'forge',input:{useGuard:false},meta:{manual:true,timing,server:true}},now+i*3000);
    wins+=Number(out.result.ok);assert.equal(out.result.at,9);
   }
   rate[timing]=wins/4000;
  }
  for(const timing of Object.keys(rate))assert(Math.abs(rate[timing]-.5)<.04,timing+' succeeded '+rate[timing]);
 });
 await check('L3 a script that declares "perfect" faster than the anvil can be struck gains nothing (was one counted perfect a request)',async()=>{
  seed('fast-hammer');
  // First strike of the session counts; the next ones arrive 300 ms apart.
  now+=5000;assert.equal((await ok(strike('fast-hammer'),'strike')).body.result.counted,true);
  for(let i=0;i<6;i++){now+=300;const r=await ok(strike('fast-hammer'),'strike');assert.equal(r.body.result.counted,false,'strike '+i+' counted');assert.equal(r.body.result.timing,'perfect')}
  assert.deepEqual(perfects('fast-hammer'),{server:1,device:1});
  assert.equal((await claim('fast-hammer','orderDaily','anvil')).status,422,'the daily order needs three');
  // An automatic (not manual) strike is never perfect, as before.
  now+=5000;assert.equal((await strike('fast-hammer','perfect','false')).status,400);
 });
 await check('L3 of a day\'s strikes the first three and nine in ten of the rest can count',async()=>{
  seed('steady-script',s=>{s.gold=1e9;s.stones=1e7;s.starIron=1e7});
  let counted=0;
  for(let i=0;i<43;i++){now+=2100;const r=await ok(strike('steady-script'),'strike');counted+=Number(r.body.result.counted)}
  assert.equal(counted,3+36,'43 perfect declarations: '+counted);
  assert.deepEqual(perfects('steady-script'),{server:39,device:39},'the device shows what the server counted');
 });
 await check('honest: three perfect strikes at the anvil\'s own pace complete the daily order and pay it',async()=>{
  seed('smith');
  const before=stored('smith');
  // A real attempt: the result plays for 1.8 s, the marker reaches the sweet spot 264 ms after it starts.
  for(const timing of ['perfect','good','perfect','miss','perfect']){now+=2064;const r=await ok(strike('smith',timing),'strike');if(timing==='perfect')assert.equal(r.body.result.counted,true)}
  assert.deepEqual(perfects('smith'),{server:3,device:3});
  const paid=await ok(claim('smith','orderDaily','anvil'),'daily order');
  assert.deepEqual(paid.body.result.rewards,{starIron:5});
  assert.equal(stored('smith').forgeManualTries,(before.forgeManualTries||0)+5);
 });

 // ---- L4: no stored record makes the account's own commands answer 5xx (R2-05) ------------------------------------------
 // Every command an account can send, with inputs that reach the rule. None may answer 5xx, whatever the record holds.
 const everyCommand=owner=>{
  const day=koreaDay(),utc=new Date(now).toISOString().slice(0,10);
  return [['forge',{useGuard:false}],['draw',{kind:'skill',count:1}],['shop',{itemId:'exchange-ore-30'}],['craft',{count:10}],
   ...[['level',1],['quest',0],['guide','first'],['orderDaily','temper'],['chestDaily',0],['orderWeekly','temper'],['chestWeekly',0],['growthPass','all'],['seasonPass','all'],
    ['attendance','pending'],['monthlyAttendance','pending'],['collection',0],['achievement',0],['newbie',0],['newbie',4],['furnace','small'],['petBoardDeal',day],
    ['mail','welcome'],['wheelMission','kills'],['shopDaily','gems'],['passMission','daily:kills'],['passMission','weekly:kills'],['expeditionSend',0],
    ['partyRaid','clear'],['rushEntry',day+'/1'],['worldBoss',utc+'/1']].map(([source,id])=>['claim',{source,id}])];
 };
 async function answers(owner){
  const bad=[];
  for(const [action,input] of everyCommand(owner)){now+=2100;const r=await command(owner,action,input);if(r.status>=500)bad.push(action+' '+JSON.stringify(input)+' -> '+r.status)}
  const own=await request(owner,'GET');if(own.status>=500)bad.push('GET save -> '+own.status);
  return bad;
 }
 const BROKEN=[['without its weekly part',s=>{delete s.weekly},s=>typeof s.weekly==='object'&&s.weekly!==null],
  ['with a word for the season',s=>{s.season='x'},s=>typeof s.season==='object'&&s.season!==null],
  ['with a flag where the discovery list belongs',s=>{s.discoveryClaimed=true},s=>typeof s.discoveryClaimed==='object'],
  ['with a flag where the guide belongs',s=>{s.journey=true},s=>typeof s.journey==='object']];
 for(const [label,change,whole] of BROKEN){
  await check('L4 a save sent '+label+' is stored in the game\'s own form and every command keeps answering (was 503 on the account\'s own commands)',async()=>{
   const owner='brittle-'+BROKEN.findIndex(row=>row[0]===label);seed(owner);
   const sent=await edit(owner,change);
   assert(sent.status===200||sent.status===400,'the upload is normalised or refused: '+sent.status);
   assert(whole(stored(owner)),'the stored record has the part in its own form');
   assert.deepEqual(await answers(owner),[]);
  });
  await check('L4 a record the server already holds '+label+' is repaired by the command that meets it, not answered with 503',async()=>{
   const owner='legacy-'+BROKEN.findIndex(row=>row[0]===label);const record=seed(owner);
   change(record);db.prepare('UPDATE player_saves SET data=? WHERE owner=?').run(JSON.stringify(record),owner);
   const before=stored(owner);
   assert.deepEqual(await answers(owner),[]);
   const after=stored(owner);
   assert(whole(after),'the first accepted command stored the repaired record');
   // Repair is not a reset: what the knight owned is still there.
   for(const key of ['maxStage','campaignCleared','classId'])assert.deepEqual(after[key],before[key],key);
   assert(after.kills>=before.kills&&after.gear.length>=before.gear.length);
   const next=await edit(owner,s=>{s.kills+=5});assert.equal(next.status,200,'and the next save is accepted');
  });
 }

 // ---- L5 (W-02): a limited roulette season longer than forty days keeps a slow player's first days -------------------
 const rank=owner=>db.prepare('INSERT INTO ranked_progress(owner,job,power,current_power,sheet,last_action_at,stage) VALUES(?,?,?,?,?,?,?)').run(owner,'warrior',5000,5000,'{}',now,60);
 const SEASON='phoenix-202611';
 // What the device shows of a mission (its own journal). The server pays only when its own counts agree.
 const journal=(owner,id,n)=>edit(owner,s=>{s.costumeEvents[SEASON].missions.count[id]=n});
 await check('L5 arena duels on the first and the fiftieth day of a season both count for the season mission (was: the first days fell out after forty)',async()=>{
  seed('slow-duelist');rank('slow-duelist');seed('sparring');rank('sparring');
  // (An account the server met this week keeps its device counts for that week; this one was met on the first day.)
  now+=600000;assert.equal((await edit('slow-duelist',s=>{s.kills+=1})).status,200);
  const fight=()=>{now+=3000;return command('slow-duelist','duel',{name:'sparring',skills:[]})};
  await ok(fight(),'duel');await ok(fight(),'duel');
  assert.equal(stored('slow-duelist').economyClaims.wheelTally.claims.settled.arena,2,'the season book counts the duels');
  now+=49*DAY;
  await ok(fight(),'duel');await ok(fight(),'duel');
  const ledger=stored('slow-duelist').economyClaims;
  assert.equal(Object.keys(ledger.counts).length,1,'the first day has left the forty days');
  assert.equal(ledger.wheelTally.claims.settled.arena,4);
  assert.equal((await journal('slow-duelist','arena',4)).status,200);
  const paid=await ok(claim('slow-duelist','wheelMission','arena'),'season mission');
  assert.deepEqual([paid.body.result.wheel,paid.body.result.coins],['arena',1]);
  // Once: the mission is paid a single time, and a mission whose count the server never saw is still refused.
  now+=2100;assert.equal((await claim('slow-duelist','wheelMission','arena')).status,409);
  assert.equal((await journal('slow-duelist','guild',3)).status,200);
  now+=2100;assert.equal((await claim('slow-duelist','wheelMission','guild')).status,422,'a count only the device shows pays nothing');
 });
 await check('L5 kills saved on the first and the fiftieth day of a season both count (the season book keeps the server\'s running total)',async()=>{
  seed('slow-hunter');
  // Day 1: a hundred kills in a save, and a claim (any claim opens the season book).
  now+=600000;assert.equal((await edit('slow-hunter',s=>{s.kills+=100})).status,200);
  now+=2100;await ok(claim('slow-hunter','shopDaily','gems'),'the daily free diamonds');
  const book=stored('slow-hunter').economyClaims.wheelTally;
  assert.equal(book.period,SEASON);assert.equal(book.claims.base.k,0,'the season began with the hundred kills in its count');
  now+=49*DAY;
  assert.equal((await edit('slow-hunter',s=>{s.kills+=100;s.costumeEvents[SEASON].missions.count.kills=160})).status,200);
  assert.equal(Object.keys(limits('slow-hunter').activity.days).length,1,'the first day has left the forty days');
  assert.equal(limits('slow-hunter').activity.life.k,200);
  now+=2100;
  const paid=await ok(claim('slow-hunter','wheelMission','kills'),'season mission');
  assert.equal(paid.body.result.coins,1);
  // The book is the server's: an upload cannot raise it.
  const forged=await edit('slow-hunter',s=>{s.economyClaims.wheelTally.claims.base.k=-100000;s.economyClaims.wheelTally.claims.settled.guild=3});
  assert.equal(forged.status,409);
 });
 await check('L5 a count only the device raised stays unpaid however long the season lasts',async()=>{
  seed('idle-clicker');
  now+=600000;assert.equal((await edit('idle-clicker',s=>{s.kills+=20})).status,200);
  now+=2100;await ok(claim('idle-clicker','shopDaily','gems'),'the daily free diamonds');
  now+=49*DAY;
  assert.equal((await edit('idle-clicker',s=>{s.kills+=20;s.costumeEvents[SEASON].missions.count.kills=160;s.costumeEvents[SEASON].missions.count.arena=4})).status,200);
  now+=2100;assert.equal((await claim('idle-clicker','wheelMission','kills')).status,422,'forty kills are not a hundred and sixty');
  now+=2100;assert.equal((await claim('idle-clicker','wheelMission','arena')).status,422);
 });

 // ---- L6 (O-01): the operator sees that an upload was trimmed, once an account and hour ------------------------------
 const protection=await import('../dist/server/economy-protection.js');
 const lines=[],heard=()=>lines.filter(line=>line.startsWith('[limits] upload trimmed:'));
 console.error=(...args)=>{lines.push(args.join(' '))};
 await check('L6 a trimmed upload leaves one "[limits] upload trimmed: <fields>" warning an account and hour (was: nothing)',async()=>{
  seed('greedy');seed('modest');
  now+=600000;
  // An honest save is not trimmed and says nothing.
  assert.equal((await edit('modest',s=>{s.kills+=3;s.gold+=50})).status,200);
  assert.equal(heard().length,0,'an honest save logs nothing: '+heard()[0]);
  // More gold than the play since the last save can have earned: stored, trimmed, and now also said.
  const first=await edit('greedy',s=>{s.gold+=5e12});
  assert.equal(first.status,200);assert.ok(first.saved.gold<first.sent.gold,'the gold was trimmed');
  assert.equal(heard().length,1,'one warning');
  assert.match(heard()[0],/^\[limits\] upload trimmed: [\w.,+-]*\bgold\b[\w.,+-]* \(owner greedy\)$/);
  // The same account again within the hour, as a save and as the play a command carries: no more lines.
  for(let i=0;i<5;i++)assert.equal((await edit('greedy',s=>{s.gold+=5e12;s.stones+=5e9})).status,200);
  now+=2100;const sent=stored('greedy');sent.gold+=5e12;
  await ok(command('greedy','shop',{itemId:'exchange-ore-30',_progress:{data:JSON.stringify(sent)}}),'shop with unsaved play');
  assert.equal(heard().length,1,'still one warning within the hour');
  // Another account has its own line; the first one is heard again after the hour.
  assert.equal((await edit('modest',s=>{s.stones+=5e9})).status,200);
  assert.equal(heard().length,2);assert.match(heard()[1],/\bstones\b.*\(owner modest\)$/);
  now+=protection.TRIM_NOTE_MS;
  now+=2100;const later=stored('greedy');later.gold+=5e12;
  await ok(command('greedy','shop',{itemId:'exchange-ore-30',_progress:{data:JSON.stringify(later)}}),'shop with unsaved play');
  assert.equal(heard().length,3,'heard again after an hour (from the command route)');
  assert.match(heard()[2],/\(owner greedy\)$/);
 });
 await check('L6 the memory behind the warning is bounded, and an account name cannot break the log line',async()=>{
  assert.equal(typeof protection.noteTrimmed,'function');
  const at=now+10*DAY,before=heard().length;
  for(let i=0;i<protection.TRIM_NOTE_OWNERS+800;i++)protection.noteTrimmed('flood-'+i,['gold'],at+i);
  assert.equal(protection.trimNoteCount(),protection.TRIM_NOTE_OWNERS,'no more accounts are remembered than the bound');
  assert.equal(heard().length-before,protection.TRIM_NOTE_OWNERS+800);
  // Nothing trimmed, nothing said or remembered.
  assert.equal(protection.noteTrimmed('quiet',[],at),false);assert.equal(protection.noteTrimmed('quiet',undefined,at),false);
  assert.equal(protection.noteTrimmed('line\nbreak [limits] forged',['gold'],at),true);
  assert.ok(!/\n/.test(heard().at(-1))&&heard().at(-1).includes('(owner line?break?[limits]?forged)'),heard().at(-1));
 });
 console.error=()=>{};

 // ---- L7: arena win-trading (review 2, accepted risk) -----------------------------------------------------------------
 // A veteran (the stage-1,200 evidence save) always beats a knight who has only just reached the arena.
 const veteran=owner=>{
  const record=read(JSON.parse(readFileSync(new URL('./evidence/player-stage1200-v9.json',import.meta.url),'utf8')));
  register(owner);db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(record),now-10000);rank(owner);
 };
 const novice=(owner,cleared)=>{seed(owner,s=>Object.assign(s,{stage:cleared+1,maxStage:cleared+1,campaignCleared:cleared}));rank(owner);
  db.prepare('UPDATE ranked_progress SET stage=? WHERE owner=?').run(cleared,owner)};
 const duelWith=(owner,name)=>{now+=3000;return command(owner,'duel',{name,skills:[]})};
 const wallet=owner=>{const s=stored(owner);return [s.gold,s.onlineTest?.arenaCoins||0,s.economyClaims?.arenaRecord?.rating??1000]};
 const gain=(before,after)=>after.map((v,i)=>v-before[i]);
 await check('L7 one opponent pays the winner\'s prize twice a day; a third win over the same knight pays the entry prize and says so (was: every win paid in full)',async()=>{
  veteran('champion');novice('partner',45);novice('stranger',45);
  now+=600000;
  const paid=[];
  for(const name of ['partner','partner','partner','stranger','partner']){
   const before=wallet('champion'),r=await ok(duelWith('champion',name),'duel');
   assert.equal(r.body.result.won,true,'the veteran wins');
   paid.push([name,...gain(before,wallet('champion')),r.body.result.limited===true]);
   if(r.body.result.limited)assert.match(r.body.result.message,/같은 상대에게 받는 승리 보상은 하루 2번까지/);
  }
  assert.deepEqual(paid,[['partner',1000,20,20,false],['partner',1000,20,20,false],['partner',100,10,0,true],['stranger',1000,20,20,false],['partner',100,10,0,true]]);
  // The record still says five wins; the screen of the last duel carries the note the result page shows.
  const state=stored('champion');
  assert.equal(state.economyClaims.arenaRecord.wins,5);assert.equal(state.onlineTest.lastResult.limited,true);
  // The ledger names no account, and it is the server's: an upload cannot clear the count.
  const foes=state.economyClaims.arena.claims.foes;
  assert.deepEqual(Object.values(foes).sort(),[1,2]);assert.ok(Object.keys(foes).every(key=>/^[0-9a-f]{16}$/.test(key)&&!key.includes('partner')));
  // (An ordinary save after such a duel is stored as sent.)
  const plain=await edit('champion',s=>{s.kills+=2});
  assert.equal(plain.status,200);assert.equal(plain.saved.onlineTest.lastResult.limited,true);assert.equal(plain.saved.kills,plain.sent.kills);
  assert.equal((await edit('champion',s=>{s.economyClaims.arena.claims.foes={}})).status,409);
  // A new arena day: the same knight pays again.
  now+=DAY;
  const before=wallet('champion'),next=await ok(duelWith('champion','partner'),'duel');
  assert.deepEqual([...gain(before,wallet('champion')),next.body.result.limited===true],[1000,20,20,false]);
 });
 await check('L7 taking turns to lose: two accounts feeding each other get two full prizes each a day, not five',async()=>{
  veteran('trader-a');novice('trader-b',45);
  now+=600000;
  let full=0;
  for(let i=0;i<5;i++){const r=await ok(duelWith('trader-a','trader-b'),'duel');full+=r.body.result.won&&!r.body.result.limited}
  assert.equal(full,2);
  // A defeat is paid as before (the entry prize), whoever the opponent is.
  const before=wallet('trader-b'),lost=await ok(duelWith('trader-b','trader-a'),'duel');
  assert.equal(lost.body.result.won,false);assert.deepEqual(gain(before,wallet('trader-b')),[100,10,-10]);
 });
 await check('L7 no prize from oneself, from a name nobody registered or from an account that has not reached the arena; the list offers only knights it accepts',async()=>{
  veteran('picker');novice('newcomer',39);novice('arrived',40);
  now+=600000;
  const before=wallet('picker'),entries=()=>stored('picker').economyClaims?.arena?.claims?.free||0,used=entries();
  // Oneself and an unknown name: not found, as before this change.
  assert.equal((await duelWith('picker','picker')).status,404);
  assert.equal((await duelWith('picker','nobody-here')).status,404);
  // An account made for the purpose (stage 39 cleared: the arena opens at 40) is refused with a reason, and costs no entry.
  const refused=await duelWith('picker','newcomer');
  assert.equal(refused.status,422,'a newcomer below the arena stage: '+refused.status);assert.match(refused.body.error,/아레나가 열리지 않은 기사/);
  assert.deepEqual(wallet('picker'),before);assert.equal(entries(),used);
  // The list and the duel agree: what is offered is accepted, what is refused is not offered.
  const {arenaOpen}=rankedAction({state:stored('arrived')},{action:'socialFighter',verify:true},now);
  assert.equal(arenaOpen,true,'stage 40 cleared opens the arena');
  const listed=(await request('picker','GET',undefined,{path:'/api/community/arena'})).body.rows.map(row=>row.name);
  assert.ok(listed.includes('arrived'),'listed: '+listed);assert.ok(!listed.includes('newcomer'),'not listed: '+listed);
  for(const name of listed.slice(0,2))await ok(duelWith('picker',name),'a listed knight');
 });

 // ---- L8: the world boss board takes runs only from records that have the boss open (review 2, accepted risk) -------
 await check('L8 a record below the world boss stage cannot certify a run or take a place on the damage board (was: any saved account); one past it can',async()=>{
  const world=(owner,data)=>request(owner,data?'POST':'GET',data,{path:'/api/community/worldboss'});
  seed('early',s=>Object.assign(s,{stage:50,maxStage:50,campaignCleared:49}));seed('ready',s=>Object.assign(s,{stage:51,maxStage:51,campaignCleared:50}));
  now+=600000;
  const refused=await world('early',{action:'start',skills:[0],pet:-1});
  assert.equal(refused.status,403,'below the stage: '+refused.status);assert.match(refused.body.error,/STAGE 50 클리어 시 열립니다/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM world_boss_runs WHERE owner=?').get('early').n,0);
  const start=await ok(world('ready',{action:'start',skills:[0],pet:-1}),'start');
  now+=31000;
  const done=await ok(world('ready',{action:'finish',id:start.body.id,casts:[[800,0],[9000,0]]}),'finish');
  assert.ok(done.body.damage>0);
  const board=(await world('early')).body.rows.map(row=>row.name);
  assert.deepEqual(board,['ready']);
 });
}finally{Date.now=clock;console.error=quiet}
console.log(failures?failures+' checks failed.':'security-low: all checks passed.');
if(failures)process.exitCode=1;
