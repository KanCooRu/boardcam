// Honest play is never trimmed by the server's pace: the shipped game is played on a virtual clock (the device of
// tests/honest-player.cjs) and every save goes through the real worker route on SQLite with the production migrations.
// Every upload of this test is also checked both ways (the lean rule calls and the long way, see
// dist/server/rule-cache.js): a difference between them fails the upload it happens on.
process.env.NEBULA_RULE_CACHE='check';
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const honestPlayer=require('./honest-player.cjs');
const {run}=require('./harness.cjs');

const START=Date.UTC(2026,10,24,3);
// Everything play raises on the device and the server paces.
const PACED=['gold','ore','stones','starIron','shards','relicShards','kills','maxStage','campaignCleared','level','crafted','dungeonLevel','stats','relics','skills','pets',
 'constellation','offlineRewards','gearSlotLevels'];
(async()=>{
 const {saveRequests}=await import('./save-worker-fixture.mjs');
 const {leanReport}=await import('../dist/server/rule-cache.js');
 const dir=path.join(__dirname,'..','drizzle');
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(path.join(dir,f),'utf8'));
 const request=saveRequests(db),realNow=Date.now;
 // An honest device uploads the record in the form the game's migration leaves alone (values and shape): the server
 // never has to read one of its uploads through the migration, and never repairs a record for a rule.
 const said=console.error,rewritten=[];
 console.error=(...args)=>{if(/read through the migration|repaired through the migration/.test(String(args[0])))rewritten.push(args.join(' '));else said(...args)};
 let device=null;Date.now=()=>device?device.now():START;
 const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
 const starter=job=>run('JSON.parse(JSON.stringify((()=>{const a=starter();a.classId="'+job+'";a.costumes=[classIndex(a.classId)*6];a.wear=a.costumes[0];a.slots=[...a.classLoadouts[a.classId].slots];return a})()))');
 let uploads=0;
 // One autosave: the server must store every paced value exactly as the device sent it.
 // Ore then goes to the server's forge (as the forge button and automatic crafting send it), a hundred at a time.
 let crafted=0;
 async function sync(owner,label,forge=true){
  const order=forge?device.forgeOrder():0;
  const sent=JSON.parse(JSON.stringify(device.state()));
  const r=await request(owner,'POST',{baseRevision:latest(owner)?.revision||0,data:JSON.stringify(sent)});
  assert.equal(r.status,200,label+': upload '+r.status+' '+(r.body?.error||''));
  const kept=JSON.parse(r.body.data);uploads++;
  for(const key of PACED)assert.equal(JSON.stringify(kept[key]),JSON.stringify(sent[key]),label+': '+key+' was trimmed');
  // The bag, what is worn and the forge are the server's: honest play never has them corrected.
  for(const key of ['gear','equipped','forgeLevel','forgeExp','unlocked','showcase','weapons','highestGearPlus','guildLevel'])
   assert.equal(JSON.stringify(kept[key]),JSON.stringify(sent[key]),label+': '+key+' was corrected');
  if(order>0){
   const made=await request(owner,'POST',{count:order},{path:'/api/forge/craft',headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(latest(owner).revision)}});
   assert.equal(made.status,200,label+': craft '+made.status+' '+(made.body?.error||''));
   assert.equal(made.body.result.count,order,label+': items made');
   device.forged(JSON.parse(made.body.data));crafted+=order;
  }
  return kept;
 }
 function account(owner,state,seed,speed=2){
  db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner);
  device=honestPlayer({start:device?device.now()+60000:START,seed,speed});device.begin(state);
 }
 // The server already holds this record (an established account).
 function established(owner,state){db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(state),device.now()-10000)}
 async function play(owner,minutes,every,growth,label){
  for(let t=0;t<minutes*60;t+=every){device.advance(every,{growth});await sync(owner,label+' at '+Math.round((t+every)/60)+' min')}
 }
 try{
  // A new knight of every class: the first hour from registration, with careful growth, saved every thirty seconds.
  for(const [i,job] of ['warrior','shadow','paladin','mage','archer'].entries()){
   account('new-'+job,starter(job),11+i);
   await sync('new-'+job,job+' first record');
   await play('new-'+job,job==='warrior'?60:25,30,true,job+' career');
   const s=device.state();
   assert.ok(s.maxStage>=8&&s.kills>150,job+' made progress: stage '+s.maxStage+', kills '+s.kills);
  }
  console.log('PASS a new knight of every class plays from registration without a trimmed save');

  // The same career played with no connection for half an hour, then saved once; a night away follows.
  account('offline',starter('warrior'),5);
  device.advance(1800,{growth:true});
  await sync('offline','thirty minutes before the first record');
  device.advance(1500,{growth:true});
  await sync('offline','twenty-five minutes without a save');
  device.away(8*3600);
  const back=await sync('offline','after eight hours away');
  assert.ok(back.offlineRewards.seconds===0,'the offline bank was collected');
  device.advance(600,{growth:true});await sync('offline','playing on after the return');
  // The bank can also wait: accrued at launch, saved, and collected later.
  device.edit('s.last=Date.now()');device.skip(6*3600);
  device.edit('resetDay();accrueOffline(6*3600)');
  const waiting=await sync('offline','a bank left uncollected');
  assert.ok(waiting.offlineRewards.gold>0);
  device.advance(120,{growth:false});await sync('offline','playing with the bank waiting');
  device.edit('claimOffline()');device.advance(10,{growth:false});await sync('offline','collecting the bank later');
  console.log('PASS play without a connection, a night away and a bank collected later are stored as played');

  // A strong player is never trimmed: the stage-1,200 evidence character set back to the start of Hard, where
  // every enemy falls at once. This is the fastest pace the game allows, at double speed.
  const veteran=JSON.parse(readFileSync(path.join(__dirname,'evidence','player-stage1200-v9.json'),'utf8'));
  delete veteran.economyClaims;
  account('strong',{...veteran,stage:301,maxStage:301,campaignCleared:300,campaignCompleted:false},7);
  established('strong',device.state());
  const from=device.state();
  await play('strong',30,30,true,'strong');
  device.advance(1500,{growth:true});await sync('strong','twenty-five minutes without a save');
  const far=device.state();
  assert.ok(far.maxStage-from.maxStage>=300&&far.kills-from.kills>=3000,'the strong knight raced: +'+(far.maxStage-from.maxStage)+' stages, +'+(far.kills-from.kills)+' kills');
  console.log('PASS a strong honest player is never trimmed (+'+(far.maxStage-from.maxStage)+' stages, +'+(far.kills-from.kills)+' kills in fifty-five minutes)');

  // A real late-game account (the stage-1,200 evidence record) continues into the next difficulty.
  account('veteran',veteran,3);
  established('veteran',device.state());
  await play('veteran',20,30,true,'veteran');
  console.log('PASS a real stage-1,200 account plays on without a trimmed save');
  assert.ok(crafted>500,'the devices crafted: '+crafted);
  assert.deepEqual(rewritten.slice(0,3),[],'honest uploads were rewritten by the server: '+rewritten.length);
  const lean=leanReport();
  assert.equal(lean.mode,'check');assert.equal(lean.differences,0,'lean and long rule calls differed');
  assert.ok(lean.compared>=uploads,'uploads checked both ways: '+lean.compared);
  console.log('PASS honest pace ('+uploads+' saves, '+crafted+' items made by the server; '+lean.compared+' uploads checked the lean and the long way, no difference)');
 }finally{Date.now=realNow;console.error=said;db.close()}
})().catch(error=>{console.error('FAIL',error?.message||error);process.exit(1)});
