import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';

// Second security re-test (2026-12). Every check drives the real worker routes on SQLite with the production
// migrations. "R" checks are exploits found in the re-test that must stay closed; "honest" checks are ordinary
// play and stored records that must keep working unchanged.
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db),clock=Date.now,quiet=console.error;
let now=Date.UTC(2026,11,5,3);Date.now=()=>now;
const routes={craft:'/api/forge/craft',claim:'/api/reward/claim',forge:'/api/forge/enhance',duel:'/api/arena/duel',shop:'/api/shop/buy',draw:'/api/draw'};
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const stored=owner=>JSON.parse(latest(owner).data);
const command=(owner,action,input,opts={})=>request(owner,'POST',input,{path:routes[action],
 headers:{'X-Nebula-Request-Id':opts.id||crypto.randomUUID(),'If-Match':String(latest(owner)?.revision??0)}});
const upload=(owner,state)=>{now+=6000;return request(owner,'POST',{baseRevision:latest(owner)?.revision??0,data:typeof state==='string'?state:JSON.stringify(state)})};
function register(owner){db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner)}
const starter=(job='warrior')=>rankedAction(null,{action:'economyStarter',job},now);
// The record as the server and a device read it (the game's own migration).
const read=state=>rankedAction({state},{action:'economyMigrate'},now);
const verified=state=>rankedAction({state:structuredClone(state)},{action:'power',verify:true,guildLevel:0},now).power;
// A brand-new account: registered, first save accepted.
async function fresh(owner,job='warrior'){
 register(owner);const r=await upload(owner,starter(job));assert.equal(r.status,200,'first save '+r.status);return stored(owner);
}
// An account the server already holds.
function seed(owner,change,job='warrior'){
 const state=rankedAction(null,{action:'register',job},now).state;
 Object.assign(state,{stage:21,maxStage:21,campaignCleared:20,gems:3000,gold:900000,ore:400,stones:9000,shards:1500,kills:5000});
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

try{
 console.error=()=>{};
 // ---- R2-01: values the migration derives are checked like any other -----------------------------------------
 await check('R2-01 a current stage above the best stage is not read as progress (no growth pass, no achievements)',async()=>{
  await fresh('stage-trick');
  const first=await edit('stage-trick',s=>{s.stage=2700});
  assert.equal(first.status,200);
  const seen=read(first.saved);
  assert(seen.maxStage<=25&&seen.campaignCleared<=24,'the migrated record reaches '+seen.maxStage+'/'+seen.campaignCleared);
  assert(first.saved.stage<=first.saved.maxStage,'the stored stage stays at the best stage');
  const second=await edit('stage-trick',s=>{s.maxStage=2700;s.campaignCleared=2699});
  assert(read(second.saved).maxStage<=25,'a second upload reaches '+read(second.saved).maxStage);
  const pass=await command('stage-trick','claim',{source:'growthPass',id:'all'});
  assert((pass.body.result?.rewards?.gems||0)<=220,'growth pass paid '+pass.body.result?.rewards?.gems);
  for(const id of [4,5])assert.equal((await command('stage-trick','claim',{source:'achievement',id})).status,422);
  // The gold box follows the stage the character really stands on.
  const box=await command('stage-trick','shop',{itemId:'gold-box-15'});
  assert((box.body.result?.rewards?.gold||0)<1000000,'gold box paid '+box.body.result?.rewards?.gold);
 });
 await check('R2-01 a removed version marker does not run an old conversion again (stats, costumes, relic shards)',async()=>{
  seed('downgrade',s=>{s.stats=s.stats.map(()=>120);s.relicShards=500});
  const before=stored('downgrade'),power=verified(before);
  for(const key of ['growthStepVersion','costumeStatsVersion','classVersion','relicRosterVersion','planVersion','playerXpVersion','campaignVersion',
   'growthBatchVersion','masterworkVersion','discoveryVersion','admissionVersion','rouletteVersion','weaponVersion','campaignBalanceVersion','saveVersion']){
   for(const change of [s=>{delete s[key]},s=>{s[key]=0},s=>{s[key]=1}]){
    const out=await edit('downgrade',change);
    if(out.status!==200)continue; // refused outright
    const seen=read(out.saved);
    assert(verified(out.saved)<=power,key+': verified power '+power+' -> '+verified(out.saved));
    assert.deepEqual(seen.stats,read(before).stats,key+': stats');
    assert.deepEqual(seen.costumes,read(before).costumes,key+': costumes');
    // A conversion that pays shards again counts against the play allowance like any other gain (150 at most here).
    assert(seen.relicShards<=before.relicShards+200,key+': relic shards '+before.relicShards+' -> '+seen.relicShards);
    assert((seen.costumeLegacyFloor||0)<=(before.costumeLegacyFloor||0),key+': costume floor');
   }
  }
 });
 await check('R2-01 legacy field names do not turn into power',async()=>{
  seed('aliases');
  const before=stored('aliases'),power=verified(before);
  let out=await edit('aliases',s=>{delete s.legacyGrowth;s.rebirthTree=[50,50,50,50]});
  assert(verified(out.saved)<=power,'rebirthTree raised power');
  assert.deepEqual(read(out.saved).legacyGrowth,read(before).legacyGrowth);
  out=await edit('aliases',s=>{s.anvilAwakening=300;delete s.constellation});
  assert.equal(read(out.saved).constellation||0,read(before).constellation||0);
 });
 await check('guard: an upload with broken parts is refused or stored in a form every server replay can read',async()=>{
  seed('garbage');
  const revision=latest('garbage').revision;
  for(const change of [s=>{s.weapons=5},s=>{s.tactics='x'},s=>{s.costumeEvents=7},s=>{s.season=3},s=>{s.onlineTest='x'},s=>{s.daily=4}]){
   const out=await edit('garbage',change);
   // Either refused, or stored in a form every server replay can still read.
   if(out.status===200)verified(stored('garbage'));
   else assert([400,409].includes(out.status),'status '+out.status);
  }
  verified(stored('garbage'));
  assert(latest('garbage').revision>=revision);
 });
 // ---- R2-02: the world boss chest follows the stage gate of the fight ----------------------------------------------
 await check('R2-02 a world boss chest is not paid before the world boss opens (stage 50), and is paid after',async()=>{
  await fresh('boss-early');
  const day=new Date(now).toISOString().slice(0,10),previous=new Date(now-86400000).toISOString().slice(0,10);
  const rows={};for(const d of [day,previous])for(const n of [1,2,3])rows[d+'/'+n]={day:d,attempt:n,damage:1e12};
  await edit('boss-early',s=>{s.pendingEconomyRuns={...s.pendingEconomyRuns,worldBoss:rows}});
  const before=stored('boss-early');
  for(const id of Object.keys(rows)){
   const out=await command('boss-early','claim',{source:'worldBoss',id});
   assert.equal(out.status,422,'chest '+id+' answered '+out.status);
  }
  const after=stored('boss-early');
  assert.equal(after.gems,before.gems);assert.equal(after.summonTickets,before.summonTickets);
  assert.equal(after.onlineTest?.worldBossCoins||0,before.onlineTest?.worldBossCoins||0);
  // An account past the gate still receives its three chests of the day, once each.
  seed('boss-open',s=>{s.stage=s.maxStage=61;s.campaignCleared=60});
  await edit('boss-open',s=>{s.pendingEconomyRuns={...s.pendingEconomyRuns,worldBoss:{[day+'/1']:{day,attempt:1,damage:1000}}}});
  await ok(command('boss-open','claim',{source:'worldBoss',id:day+'/1'}),'open chest');
  assert.notEqual((await command('boss-open','claim',{source:'worldBoss',id:day+'/1'})).status,200);
 });
 // ---- R2-03: the server never pays world boss chests from the device's own day record -------------------------------
 const bossDay=(s,day,extra={})=>{s.onlineTest={version:1,guild:'',guildCoins:0,contribution:0,rating:1000,wins:0,losses:0,lastResult:null,...(s.onlineTest||{}),day,
  daily:{...(s.onlineTest?.daily||{}),orderVersion:2,raid:3,raidClaimed:[],raidDamage:3e15,bossMax:1,legacyBossCleared:true,raidLoot:{1:{damage:1e15},2:{damage:1e15},3:{damage:1e15}},...extra}}};
 const purse=s=>[s.gems,s.summonTickets||0,s.onlineTest?.worldBossCoins||0,s.shards,s.relicShards||0];
 await check('R2-03 a day record with unclaimed world boss chests pays nothing when a server rule runs (was 540 diamonds and 22 tickets a time)',async()=>{
  seed('boss-loop',s=>{s.stage=s.maxStage=61;s.campaignCleared=60});
  await ok(command('boss-loop','shop',{itemId:'exchange-ore-30'}),'ledger');
  const utc=new Date(now).toISOString().slice(0,10),before=purse(stored('boss-loop'));
  for(const day of [utc,new Date(now-86400000).toISOString().slice(0,10),utc]){
   const up=await edit('boss-loop',s=>bossDay(s,day));assert.equal(up.status,200);
   now+=46000;
   // The party raid rule reads the haven record (onlineState); it pays its own prize and nothing else.
   const raid=await ok(command('boss-loop','claim',{source:'partyRaid',id:'clear'}),'raid');
   assert.deepEqual(Object.keys(raid.body.result.rewards).sort(),['gold','stones']);
   assert.deepEqual(purse(stored('boss-loop')),before,'the purse after a rule ran on a forged '+day+' record');
  }
 });
 await check('R2-03 a first record that already holds world boss chests or waiting runs starts as a new game',async()=>{
  const utc=new Date(now).toISOString().slice(0,10);
  for(const [owner,forge] of [['first-day',s=>bossDay(s,utc)],['first-old',s=>bossDay(s,'2026-11-01')],['first-clear',s=>bossDay(s,utc,{raid:0,raidLoot:{}})],
   ['first-runs',s=>{s.pendingEconomyRuns={worldBoss:{[utc+'/1']:{day:utc,attempt:1,damage:1e12}}}}]]){
   register(owner);const sent=starter();forge(sent);
   await ok(upload(owner,sent),owner);
   const kept=stored(owner);
   assert(!(kept.onlineTest?.daily?.raid>0)&&!kept.onlineTest?.daily?.legacyBossCleared&&!Object.keys(kept.pendingEconomyRuns?.worldBoss||{}).length,owner+' kept the record');
   const before=purse(kept);
   for(const n of [1,2,3])for(const day of [utc,'2026-11-01'])assert.notEqual((await command(owner,'claim',{source:'worldBoss',id:day+'/'+n})).status,200,owner+' chest '+n);
   await command(owner,'shop',{itemId:'exchange-ore-30'});
   const after=purse(stored(owner));after[0]+=150;
   assert.deepEqual(after,before,owner+' purse');
  }
 });
 await check('honest: a stored record from before the reward ledger still receives its outstanding world boss chest, once',async()=>{
  const utc=new Date(now).toISOString().slice(0,10);
  // Stored by an earlier version: two fights today, the first chest taken on the device, no ledger yet.
  seed('boss-legacy',s=>{bossDay(s,utc,{raid:2,raidClaimed:[1],legacyBossCleared:false,raidDamage:5000,bossMax:1e9,raidLoot:{1:{damage:2000,rewards:{gems:10}},2:{damage:3000}}})});
  assert.equal(stored('boss-legacy').economyClaims,undefined);
  // Today's game marks the chest taken and asks the server for it.
  const up=await edit('boss-legacy',s=>{s.onlineTest.daily.raidClaimed=[1,2];s.pendingEconomyRuns={...s.pendingEconomyRuns,worldBoss:{[utc+'/2']:{day:utc,attempt:2,damage:3000}}}});
  assert.equal(up.status,200);
  const paid=await ok(command('boss-legacy','claim',{source:'worldBoss',id:utc+'/2'}),'legacy chest');
  assert(paid.body.result.rewards.gems>0&&paid.body.result.rewards.summonTickets>0);
  assert.notEqual((await command('boss-legacy','claim',{source:'worldBoss',id:utc+'/2'})).status,200);
  assert.notEqual((await command('boss-legacy','claim',{source:'worldBoss',id:utc+'/1'})).status,200,'the chest taken on the device is not paid again');
 });
 await check('honest: a starter, a server record and the 1,200-stage production fixture keep their values through the canonical check',async()=>{
  for(const job of ['warrior','shadow','paladin','mage','archer']){
   const s=starter(job);assert.deepEqual(rankedAction({state:s},{action:'canonicalUpload'},now).drift,[],job);
  }
  const old=JSON.parse(readFileSync(new URL('./evidence/player-stage1200-v9.json',import.meta.url),'utf8'));
  register('veteran');
  db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run('veteran',7,JSON.stringify(old),now-3600000);
  // The new game loads the stored version-9 record through its migration and saves it.
  const loaded=read(old);loaded.kills+=40;loaded.gold+=1000;
  const r=await ok(upload('veteran',loaded),'veteran upload'),saved=JSON.parse(r.body.data);
  for(const key of ['gems','level','maxStage','campaignCleared','stats','relics','skills','pets','costumes','gear','equipped','gearSlotLevels','weapons','constellation',
   'summonTickets','petTickets','rouletteCoins','passCoins','forgeGuards','starIron','stones','shards','relicShards','petShards','dungeonLevel','titlesOwned','showcase','unlocked'])
   assert.deepEqual(saved[key],loaded[key],'veteran '+key);
  assert.equal(saved.kills,loaded.kills);assert.equal(saved.gold,loaded.gold);
  // An old tab still open on the previous version uploads its version-9 record: nothing is lost, the record is stored in today's form.
  const tab=structuredClone(old);tab.kills=loaded.kills+10;
  const again=await ok(upload('veteran',tab),'old tab'),kept=JSON.parse(again.body.data);
  for(const key of ['gems','level','stats','relics','skills','pets','costumes','constellation','summonTickets','forgeGuards','starIron'])assert.deepEqual(read(kept)[key],read(loaded)[key],'old tab '+key);
  assert(read(kept).maxStage>=read(loaded).maxStage&&read(kept).campaignCleared>=read(loaded).campaignCleared);
 });
}finally{Date.now=clock;console.error=quiet}
console.log(failures?failures+' checks failed.':'security-review2: all checks passed.');
if(failures)process.exitCode=1;
