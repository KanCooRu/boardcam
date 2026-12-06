import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';

// Expedition runs and the weapon bag are server commands (/api/arsenal). Every item lives in the server's ledger
// (economyClaims.arsenal): a device can only ask, and an upload can never add, change or keep a weapon it was not sent.
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db);
let now=Date.UTC(2026,11,6,3);Date.now=()=>now;
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const stored=owner=>JSON.parse(latest(owner).data);
const ledger=owner=>stored(owner).economyClaims.arsenal;
const send=(owner,input,id=crypto.randomUUID())=>request(owner,'POST',input,{path:'/api/arsenal',
 headers:{'X-Nebula-Request-Id':id,'If-Match':String(latest(owner)?.revision??0)}});
const upload=(owner,state)=>{now+=6000;return request(owner,'POST',{baseRevision:latest(owner).revision,data:JSON.stringify(state)})};
function seed(owner,change,job='warrior'){
 const state=rankedAction(null,{action:'register',job},now).state;
 Object.assign(state,{stage:400,maxStage:400,campaignCleared:399,gold:900000,ore:400,stones:9000,kills:50000});
 // A grown character (the build the campaign probes use): it clears a STAGE 60 enemy in well under a second.
 state.stats=[601,251,201,301,121];state.relics.fill(50);state.gearSlotLevels=[0,15,15,15,15,15,15];
 Object.assign(state.weapons[job],{plus:25,peakPlus:25});
 change?.(state);
 db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner);
 const record=rankedAction({state},{action:'economyMigrate'},now);
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(record),now-10000);
 return record;
}
// Writes the server's own ledger directly (a test stands in for earlier play).
function setLedger(owner,change){
 const row=latest(owner),state=JSON.parse(row.data);change(state.economyClaims.arsenal);
 db.prepare('UPDATE player_saves SET data=? WHERE owner=?').run(JSON.stringify(state),owner);
}
const ok=async(promise,label='')=>{const r=await promise;assert.equal(r.status,200,label+' '+r.status+' '+(r.body?.error||''));return r};
let failures=0;
async function check(name,fn){
 try{await fn();console.log('PASS',name)}
 catch(error){failures++;console.log('FAIL',name,'-',String(error?.stack||error).replace(/\s+/g,' ').slice(0,500))}
}
async function run(owner,d=0,t=0,wait=30000,win=true){
 const start=await ok(send(owner,{op:'start',d,t}),'start');
 now+=wait;
 return ok(send(owner,{op:'finish',run:start.body.result.run,win}),'finish');
}

try{
 seed('novice',s=>{Object.assign(s,{stage:40,maxStage:40,campaignCleared:39})});
 seed('hunter');
 seed('weak',s=>{s.stats=s.stats.map(()=>1);s.relics.fill(0);s.gearSlotLevels=[0,0,0,0,0,0,0];Object.assign(s.weapons.warrior,{plus:0,peakPlus:0})});

 await check('X1 an expedition opens after STAGE 60 and a tier after the one before it',async()=>{
  const r=await send('novice',{op:'start',d:0,t:0});
  assert.equal(r.status,422);assert.match(r.body.error,/열리지 않은/);
  assert.equal((await send('hunter',{op:'start',d:0,t:1})).status,422);
  assert.equal((await send('hunter',{op:'start',d:2,t:0})).status,200,'STAGE 160 dungeon opens at 400');
 });

 await check('X2 a run spends stamina at the start and pays only once, after its shortest time',async()=>{
  const start=await ok(send('hunter',{op:'start',d:0,t:0}));
  assert.equal(start.body.result.stamina,300-8-8,'the run left open by X1 was already paid');
  const before=stored('hunter');
  now+=5000;
  const early=await ok(send('hunter',{op:'finish',run:start.body.result.run,win:true}));
  assert.equal(early.body.result.win,false,'a run settled before 25 seconds is not a win');
  assert.equal(stored('hunter').gold,before.gold);
  assert.equal((await send('hunter',{op:'finish',run:start.body.result.run,win:true})).status,422,'a run settles once');
  const id=crypto.randomUUID(),next=await ok(send('hunter',{op:'start',d:0,t:0}));now+=30000;
  const won=await ok(send('hunter',{op:'finish',run:next.body.result.run,win:true},id));
  const after=stored('hunter'),book=after.economyClaims.arsenal;
  assert.equal(won.body.result.win,true);assert(won.body.result.loot.gold>0);
  assert.equal(after.gold,before.gold+won.body.result.loot.gold);
  assert.equal(book.cleared.tomb,1,'tier two opens');
  assert(book.mats.ingot>0&&book.mats.stone>0);
  for(const item of won.body.result.loot.items)assert.deepEqual(book.items[item.id],item);
  // The same request id returns the same receipt and pays nothing more.
  const again=await ok(send('hunter',{op:'finish',run:next.body.result.run,win:true},id));
  assert.deepEqual(again.body.result,won.body.result);assert.equal(stored('hunter').gold,after.gold);
 });

 await check('X3 stamina runs out at 300 a day and refills on the next day (09:00 KST)',async()=>{
  let starts=0;
  for(;;){const r=await send('hunter',{op:'start',d:0,t:0});if(r.status!==200){assert.equal(r.status,422);assert.match(r.body.error,/행동력/);break}starts++}
  assert.equal(ledger('hunter').stamina.used,296);assert(starts>=30);
  now=Date.UTC(2026,11,7,0,1);
  const r=await ok(send('hunter',{op:'start',d:0,t:0}));assert.equal(r.body.result.stamina,292);
 });

 await check('X4 a character far below the tier settles a defeat',async()=>{
  await ok(send('weak',{op:'start',d:0,t:0}));
  setLedger('weak',book=>{book.cleared.tomb=4});
  const r=await run('weak',0,4);
  assert.equal(r.body.result.win,false);assert.equal(r.body.result.loot,null);
 });

 await check('X5 800 runs without a named piece make the next one certain, and it is announced in the world chat',async()=>{
  setLedger('hunter',book=>{book.pity.tomb=799});
  const r=await run('hunter');
  const named=r.body.result.loot.items.filter(item=>item.ns==='warden');
  assert.equal(named.length,1);assert.equal(ledger('hunter').pity.tomb,0);
  const chat=db.prepare("SELECT body FROM chat_messages WHERE sender='hunter' AND nonce=?").get('arsenal-'+named[0].id);
  assert.match(chat.body,/^\[원정\] 망각의 병기 묘역에서 \[.+\] 획득$/);
 });

 await check('X6 an upload cannot add, change or remove an item of the ledger',async()=>{
  const book=ledger('hunter'),ids=Object.keys(book.items);
  const forged=stored('hunter');
  forged.economyClaims.arsenal.items.fake={id:'fake',job:'warrior',t:0,g:4,st:3,l:[[0,12,0],[0,12,0],[0,12,0]],plus:25,aw:2,tr:5,lk:false,at:now};
  const a=await upload('hunter',forged);assert.notEqual(a.status,200,'a changed ledger is refused');
  const raised=stored('hunter');const first=raised.economyClaims.arsenal.items[ids[0]];if(first)first.g=4;
  if(first)assert.notEqual((await upload('hunter',raised)).status,200);
  const dropped=stored('hunter');delete dropped.economyClaims;
  const c=await ok(upload('hunter',dropped));
  assert.deepEqual(Object.keys(JSON.parse(c.body.data).economyClaims.arsenal.items).sort(),ids.sort(),'the server keeps its ledger');
 });

 await check('X7 equip, lock and dismantle follow the rules',async()=>{
  const mine={id:'mine',job:'warrior',t:1,g:2,st:0,l:[[0,3,0],[1,4,1],[2,4,2]],plus:0,aw:0,tr:5,lk:false,at:now};
  setLedger('hunter',b=>{b.items.mine=mine;b.items.other={...mine,id:'other',job:'mage',t:0}});
  assert.equal((await send('hunter',{op:'equip',id:'other'})).status,422,'another class weapon');
  await ok(send('hunter',{op:'equip',id:mine.id}));
  assert.equal(ledger('hunter').equip.warrior,mine.id);
  assert.equal((await send('hunter',{op:'dismantle',ids:[mine.id]})).status,422,'worn');
  await ok(send('hunter',{op:'lock',id:'other',on:true}));
  assert.equal((await send('hunter',{op:'dismantle',ids:['other']})).status,422,'locked');
  await ok(send('hunter',{op:'lock',id:'other',on:false}));
  const before=ledger('hunter').mats.ingot,r=await ok(send('hunter',{op:'dismantle',ids:['other']}));
  assert.equal(ledger('hunter').mats.ingot,before+r.body.result.gained.ingot);assert(!ledger('hunter').items.other);
  await ok(send('hunter',{op:'unequip',slot:'warrior'}));assert(!ledger('hunter').equip.warrior);
 });

 await check('X8 malformed requests are refused before any rule runs',async()=>{
  for(const input of [{},{op:'start'},{op:'start',d:0,t:5},{op:'start',d:0,t:0,extra:1},{op:'finish',run:'x',win:true},
   {op:'finish',run:'0123456789abcdef',win:'yes'},{op:'equip',id:'A B'},{op:'unequip',slot:7},{op:'dismantle',ids:[]},
   {op:'dismantle',ids:Array.from({length:51},(_,i)=>'a'+i)},{op:'dismantle',ids:['a','a']},{op:'lock',id:'a'},{op:'give',id:'a'}])
   assert.equal((await send('hunter',input)).status,400,JSON.stringify(input));
 });

 await check('X9 an equipped weapon of a higher grade raises the server-verified attack',async()=>{
  const state=stored('hunter'),plain=rankedAction({state},{action:'socialFighter'},now).fighter.attack;
  const book=state.economyClaims.arsenal,weapon={id:'test',job:'warrior',t:0,g:3,st:0,l:[[0,3,0],[1,3,1],[2,3,2]],plus:0,aw:0,tr:5,lk:false,at:now};
  book.items.test=weapon;book.equip.warrior='test';book.rev++;
  const strong=rankedAction({state},{action:'socialFighter'},now).fighter.attack;
  assert(strong>plain*1.2,`legend weapon ${strong} vs ${plain}`);
 });
}finally{
 console.log(failures?failures+' FAILED':'all arsenal checks passed');
 process.exitCode=failures?1:0;
}
