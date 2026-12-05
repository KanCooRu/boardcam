import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';

// Server-side exploit regressions (security audit 2026-12). Every check drives the real worker routes on
// SQLite with the production migrations: a device can only upload a save or send a command.
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db),clock=Date.now;
const DAY=86400000;
let now=Date.UTC(2026,10,24,3);Date.now=()=>now;   // 12:00 in Korea, 2026-11-24
const kst=(t=now)=>new Date(Math.floor((t+9*3600000)/DAY)*DAY).toISOString().slice(0,10);
const routes={draw:'/api/draw',forge:'/api/forge/enhance',shop:'/api/shop/buy',claim:'/api/reward/claim'};
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const stored=owner=>JSON.parse(latest(owner).data);
const command=(owner,action,input,opts={})=>request(owner,'POST',input,{path:routes[action],
 headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(latest(owner)?.revision??0)},...opts});
const claim=(owner,source,id,opts)=>command(owner,'claim',{source,id},opts);
const upload=(owner,state)=>{now+=6000;return request(owner,'POST',{baseRevision:latest(owner).revision,data:JSON.stringify(state)})};
async function edit(owner,change){const state=stored(owner);change(state);return upload(owner,state)}
function register(owner){db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner)}
// An account the server already holds (its save existed before this change).
function seed(owner,change){
 const state=rankedAction(null,{action:'register',job:'warrior'},now).state;
 Object.assign(state,{stage:61,maxStage:61,campaignCleared:60,gems:8000,gold:150000,starIron:500,stones:5000,shards:1500,kills:5000});
 change?.(state);register(owner);
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(state),now-10000);
 return state;
}
let failures=0;
async function check(name,fn){
 try{await fn();console.log('PASS',name)}
 catch(error){failures++;console.log('FAIL',name,'-',String(error?.message||error).split('\n')[0].slice(0,220))}
}
const ok=async(promise,label='')=>{const r=await promise;assert.equal(r.status,200,label+' '+r.status+' '+(r.body?.error||''));return r};
const refused=async(promise,label='')=>{const r=await promise;assert(r.status>=400&&r.status<600,label+' expected refusal, got '+r.status);return r};

try{
 seed('coupon');
 await check('C1 public coupons keep working',async()=>{
  const gems=stored('coupon').gems,paid=await ok(claim('coupon','coupon','folzun-first-gift'));
  assert.equal(JSON.parse(paid.body.data).gems,gems+100);await refused(claim('coupon','coupon','folzun-first-gift'));
 });

 // C2: attendance is paid from server-recorded visit days, not from device calendars.
 await check('C2 a new account cannot back-claim years of attendance from its device calendar',async()=>{
  register('calendar');
  assert.equal((await request('calendar')).status,404);   // the first visit, with no save yet
  const fake=rankedAction(null,{action:'register',job:'mage'},now).state;
  Object.assign(fake,{stage:61,maxStage:61,campaignCleared:60,joinedAt:0,lastAttendance:'2016-01-01',
   attendanceBook:{last:kst(),pending:3650},monthlyAttendance:{}});
  for(let y=2016;y<=2026;y++)for(let m=1;m<=12;m++){const key=y+'-'+String(m).padStart(2,'0');if(key<='2026-11')fake.monthlyAttendance[key]={count:0,earned:28,rewardsVersion:2,legacyCount:28}}
  await ok(request('calendar','POST',{baseRevision:0,data:JSON.stringify(fake)}));
  assert.equal(stored('calendar').attendanceBook.pending,3650,'the forged calendar was stored');
  const gems=stored('calendar').gems,seven=await ok(claim('calendar','attendance','pending'));
  assert.equal(seven.body.result.count,1,'seven-day days');
  const monthly=await ok(claim('calendar','monthlyAttendance','pending'));
  assert.equal(monthly.body.result.count,1,'monthly days');
  assert(JSON.parse(monthly.body.data).gems-gems<=1000+300,'gems gained');
 });
 await check('C2 honest daily attendance follows the server calendar',async()=>{
  seed('daily');
  now=Date.UTC(2026,10,24,3);await ok(request('daily'));  // a fresh account the server already had
  let r=await ok(claim('daily','attendance','pending'));assert.equal(r.body.result.count,1);
  await refused(claim('daily','attendance','pending'),'same day twice');
  now+=DAY;await ok(request('daily'));
  r=await ok(claim('daily','attendance','pending'));assert.equal(r.body.result.count,1);
  now+=3*DAY;await ok(request('daily'));now+=DAY;await ok(request('daily'));
  r=await ok(claim('daily','attendance','pending'));assert.equal(r.body.result.count,2,'two visited days after an absence');
  r=await ok(claim('daily','monthlyAttendance','pending'));assert(r.body.result.count>=4,'monthly '+r.body.result.count);
  await refused(claim('daily','monthlyAttendance','pending'));
  now=Date.UTC(2026,10,24,3);
 });
 await check('C2 an existing player keeps earlier unclaimed days, at most one cycle once',async()=>{
  seed('returning',s=>{s.attendance=5;s.lastAttendance='2026-11-21';s.attendanceBook={last:'2026-11-24',pending:3};
   s.monthlyAttendance={'2026-11':{count:10,earned:12,rewardsVersion:2,legacyCount:0}};
   s.economyClaims=rankedAction({state:s},{action:'economyBaseline'},now);});
  let r=await ok(claim('returning','attendance','pending'));assert.equal(r.body.result.count,3);
  r=await ok(claim('returning','monthlyAttendance','pending'));assert.equal(r.body.result.count,2);
  seed('hoarder',s=>{s.lastAttendance='2026-01-01';s.attendanceBook={last:'2026-11-24',pending:300};
   s.economyClaims=rankedAction({state:s},{action:'economyBaseline'},now);});
  r=await ok(claim('hoarder','attendance','pending'));assert.equal(r.body.result.count,7);
 });

 // C3: the pace fails closed and pace inputs are normalized and typed.
 seed('pace');
 await check('C3 a stored record missing an older field cannot switch off the pace',async()=>{
  await ok(edit('pace',s=>{delete s.legacyGrowth}),'strip legacyGrowth');
  const gold=stored('pace').gold;
  await edit('pace',s=>{s.gold=gold+1e12});
  assert(stored('pace').gold<gold+1e10,'gold '+stored('pace').gold);
 });
 await check('C3 resources sent as text are refused',async()=>{
  const before=latest('pace');
  await refused(edit('pace',s=>{s.ore='1e15'}));await refused(edit('pace',s=>{s.stats=['999','1']}));
  assert.deepEqual(latest('pace'),before);
 });
 await check('C3 uploads are refused when the allowances cannot be read',async()=>{
  const before=latest('pace');
  db.exec('ALTER TABLE player_limits RENAME TO player_limits_moved');
  try{await refused(edit('pace',s=>{s.gold+=1e12}));}
  finally{db.exec('ALTER TABLE player_limits_moved RENAME TO player_limits')}
  assert.deepEqual(latest('pace'),before);
 });
 await check('C3 an older stored record is migrated before pacing and its device upgrade is kept',async()=>{
  seed('veteran',s=>{s.legacyGrowth=undefined;s.rebirthTree=[3,0,2,0];s.anvilAwakening=12;delete s.constellation;delete s.constellationStars});
  const migrated=rankedAction({state:stored('veteran')},{action:'economyMigrate'},now);migrated.kills+=9;
  const saved=JSON.parse((await ok(upload('veteran',migrated))).body.data);
  assert.deepEqual(saved.legacyGrowth,[3,0,2,0]);assert.equal(saved.constellation,12);assert.equal(saved.kills,migrated.kills);
 });

 // H1 (interim): anvilAwakening is paced; level rises must be paid for.
 seed('growth',s=>{s.relicShards=200;s.petShards=500;s.pets={...s.pets,0:1}});
 await check('H1 anvilAwakening cannot raise the constellation level',async()=>{
  await edit('growth',s=>{s.anvilAwakening=300});
  assert(!(stored('growth').anvilAwakening>0),'anvilAwakening '+stored('growth').anvilAwakening);
 });
 await check('H1 retired legacy growth cannot rise',async()=>{
  await edit('growth',s=>{s.legacyGrowth=[50,50,50,50]});
  assert.deepEqual(stored('growth').legacyGrowth,[0,0,0,0]);
 });
 await check('H1 stat, relic, skill and companion levels without their price return to the stored level',async()=>{
  const old=stored('growth');
  await edit('growth',s=>{s.stats[0]=400;s.relics[0]=50;s.skills[0]=100;s.pets[0]=50});
  const saved=stored('growth');
  assert.deepEqual([saved.stats[0],saved.relics[0],saved.skills[0],saved.pets[0]],[old.stats[0],old.relics[0],old.skills[0],old.pets[0]]);
 });
 await check('H1 paid level rises are kept',async()=>{
  const old=stored('growth');
  const gold=[1,2,3,4,5].reduce((n,l)=>n+Math.ceil(10*Math.pow(1.13,(old.stats[0]+l-2)/3)),0);
  await ok(edit('growth',s=>{s.stats[0]+=5;s.gold-=gold;s.relics[0]+=1;s.relicShards-=5+old.relics[0]*2}));
  const saved=stored('growth');assert.equal(saved.stats[0],old.stats[0]+5);assert.equal(saved.relics[0],old.relics[0]+1);
 });

 // C4: boss rush admissions are counted by the server and the payout uses the server's replay.
 seed('rush',s=>{s.rushPass=0});
 const today=kst();
 await check('C4 free boss rush entries cannot be restored by editing the daily record',async()=>{
  for(let n=1;n<=3;n++)await ok(claim('rush','rushEntry',today+'/'+n),'free entry '+n);
  await edit('rush',s=>{delete s.daily.admissions;s.daily.rush=0});
  await refused(claim('rush','rushEntry',today+'/4'),'fourth entry without a pass');
 });
 await check('C4 boss rush entries have a hard daily cap',async()=>{
  const db0=stored('rush');db0.rushPass=50;
  db.prepare('UPDATE player_saves SET data=? WHERE owner=?').run(JSON.stringify(db0),'rush');
  let issued=stored('rush').economyClaims.rushAdmission.claims.issued;
  while(issued<10){await ok(claim('rush','rushEntry',today+'/'+(issued+1)),'entry '+(issued+1));issued++}
  await refused(claim('rush','rushEntry',today+'/11'),'eleventh entry');
 });
 await check('C4 boss rush pays the server replay, not the device boss count',async()=>{
  const ceiling=rankedAction({state:stored('rush'),seed:1},{action:'rushCeiling'},now).bosses;
  await ok(edit('rush',s=>{s.pendingEconomyRuns={rush:{[today+'/1']:{day:today,attempt:1,bosses:10}}}}));
  const r=await ok(claim('rush','rush',today+'/1'));
  assert.equal(r.body.result.rewards.gems,10+3*Math.min(10,ceiling+2),'ceiling '+ceiling);
  assert(ceiling+2<10,'the test character must be too weak for ten bosses ('+ceiling+')');
 });

 // H4: world boss gems follow the certified (server-replayed) damage.
 seed('world');
 const utc=new Date(now).toISOString().slice(0,10);
 await check('H4 world boss gems ignore device damage without a certified run',async()=>{
  // With no certified run the server's own automatic fight with the stored character sets the ceiling
  // (tests/security-growth.mjs checks that an honest claim is then paid in full).
  await ok(edit('world',s=>{s.pendingEconomyRuns={worldBoss:{[utc+'/1']:{day:utc,attempt:1,damage:1e9}}}}));
  const r=await ok(claim('world','worldBoss',utc+'/1'));
  assert(r.body.result.rewards.gems>=10&&r.body.result.rewards.gems<60,'first round at the replayed damage, got '+r.body.result.rewards.gems);
 });
 await check('H4 world boss gems are capped by the certified damage',async()=>{
  db.prepare('INSERT INTO world_boss_bests(owner,damage,achieved) VALUES(?,?,?)').run('world',200000,now);
  await ok(edit('world',s=>{s.pendingEconomyRuns={worldBoss:{[utc+'/2']:{day:utc,attempt:2,damage:1e9}}}}));
  const capped=(await ok(claim('world','worldBoss',utc+'/2'))).body.result.rewards.gems;
  seed('world-ref');db.prepare('INSERT INTO world_boss_bests(owner,damage,achieved) VALUES(?,?,?)').run('world-ref',1e9,now);
  await ok(edit('world-ref',s=>{s.pendingEconomyRuns={worldBoss:{[utc+'/2']:{day:utc,attempt:2,damage:1e9}}}}));
  const full=(await ok(claim('world-ref','worldBoss',utc+'/2'))).body.result.rewards.gems;
  assert(capped<full,capped+' < '+full);
 });

 // M4: limited roulette coins are settled by the server.
 seed('wheel');
 const season='phoenix-202611';
 await check('M4 an upload cannot mark limited roulette missions paid',async()=>{
  const before=latest('wheel');
  await refused(edit('wheel',s=>{s.costumeEvents[season].missions.claimed=['kills','skill','crafted','dungeon','bosses','fieldOre','arena','worldBoss','guild','salvage']}));
  assert.deepEqual(latest('wheel'),before);
 });
 await check('M4 a finished mission pays its coin once through the server',async()=>{
  await ok(edit('wheel',s=>{s.costumeEvents[season].missions.count.kills=160}));
  const r=await ok(claim('wheel','wheelMission','kills'));
  assert(JSON.parse(r.body.data).costumeEvents[season].missions.claimed.includes('kills'));
  await refused(claim('wheel','wheelMission','kills'));await refused(claim('wheel','wheelMission','skill'),'unfinished');
 });

 // L2, L3, L7.
 seed('donor');
 await check('L2 guild donations are refused on the generic reward route',async()=>{
  const before=latest('donor');await refused(claim('donor','guildDonate','1'));assert.deepEqual(latest('donor'),before);
 });
 await check('L3 the raid list shows the server save level',async()=>{
  await ok(request('donor','POST',{level:1000000,job:'warrior',outfit:'0',weapon:0,portrait:0},{path:'/api/raid/profile'}));
  assert.equal(db.prepare('SELECT level FROM raid_profiles WHERE owner=?').get('donor').level,stored('donor').level);
 });
 await check('L7 commands carrying unsaved play are rate limited per account',async()=>{
  const statuses=[];
  for(let i=0;i<14;i++){
   const state=stored('donor');state.kills+=1;
   statuses.push((await command('donor','shop',{itemId:'exchange-ore-30',_progress:{data:JSON.stringify(state)}})).status);
  }
  assert(statuses.includes(429),statuses.join(','));assert.equal(statuses.filter(s=>s===200).length,10,statuses.join(','));
  now+=5000;const state=stored('donor');state.kills+=1;
  await ok(command('donor','shop',{itemId:'exchange-ore-30',_progress:{data:JSON.stringify(state)}}),'after a pause');
 });

 // Nine difficulties: honest play past Nightmare 300 keeps its stages and its paid levels. Relic and companion
 // levels stop at the cap of the cleared difficulties (15+5 each); a difficulty cleared in the same upload opens its levels.
 function seedLate(owner,cleared){
  const veteran=JSON.parse(readFileSync(new URL('./evidence/player-stage1200-v9.json',import.meta.url),'utf8'));
  const state=rankedAction({state:veteran},{action:'economyMigrate'},now);
  Object.assign(state,{stage:cleared+1,maxStage:cleared+1,campaignCleared:cleared,campaignCompleted:false,relics:Array(8).fill(30),pets:{...state.pets,0:30},relicShards:5000,petShards:50000,
   constellationCharge:10,constellationChargeDay:kst()});
  register(owner);
  db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(state),now-10000);
 }
 seedLate('hell',1200);
 await check('N1 Hell stages and paid relic levels up to the cap are kept',async()=>{
  const old=stored('hell'),price=[30,31,32,33,34].reduce((n,l)=>n+5+l*2,0);
  await ok(edit('hell',s=>{s.stage=s.maxStage=1231;s.campaignCleared=1230;s.kills+=900;s.relics[0]=35;s.relicShards-=price}));
  const saved=stored('hell');
  assert.deepEqual([saved.campaignCleared,saved.maxStage,saved.relics[0],saved.relicShards],[1230,1231,35,old.relicShards-price]);
 });
 await check('N1 a relic level above the cap of the cleared difficulties returns to the stored level',async()=>{
  const old=stored('hell');
  await edit('hell',s=>{s.relics[1]=36;s.relicShards-=[30,31,32,33,34,35].reduce((n,l)=>n+5+l*2,0)});
  assert.equal(stored('hell').relics[1],old.relics[1]);
 });
 seedLate('abyss',1499);
 await check('N1 clearing Hell 300 opens the next five relic and companion levels in the same upload',async()=>{
  const old=stored('abyss'),relic=[30,31,32,33,34,35,36,37,38,39].reduce((n,l)=>n+5+l*2,0);
  await ok(edit('abyss',s=>{s.stage=s.maxStage=1501;s.campaignCleared=1500;s.relics[2]=40;s.relicShards-=relic}));
  const saved=stored('abyss');
  assert.deepEqual([saved.campaignCleared,saved.relics[2]],[1500,40]);
  assert.equal(saved.relicShards,old.relicShards-relic);
 });
}finally{Date.now=clock;db.close()}
if(failures){console.log(failures+' security regression(s) failed');process.exit(1)}
console.log('All security regressions passed');
