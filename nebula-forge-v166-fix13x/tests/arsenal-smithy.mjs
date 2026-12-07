import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';

// Arsenal stage 2: the blacksmith (craft, refine, recolour, awaken) and the material dungeons are server commands on
// the same ledger. The server checks every cost and rolls every result; a request names only what to do.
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
function setGold(owner,gold){
 const row=latest(owner),state=JSON.parse(row.data);state.gold=gold;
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


const W=(id,extra={})=>({id,job:'warrior',t:0,g:2,st:0,l:[[0,3,0],[1,4,1],[2,4,2]],plus:0,aw:0,tr:5,lk:false,at:now,...extra});
async function mrun(owner,m,lvl,wait=30000,win=true,extra={}){
 const start=await ok(send(owner,{op:'mstart',m,lvl,...extra}),'mstart');
 now+=wait;
 return ok(send(owner,{op:'mfinish',run:start.body.result.run,win}),'mfinish');
}
try{
 seed('smith');seed('poor',s=>{s.gold=10});
 seed('fresh',s=>{Object.assign(s,{stage:65,maxStage:65,campaignCleared:64})});
 seed('weak',s=>{s.stats=s.stats.map(()=>1);s.relics.fill(0);s.gearSlotLevels=[0,0,0,0,0,0,0];Object.assign(s.weapons.warrior,{plus:0,peakPlus:0})});
 // The first command opens each ledger.
 for(const owner of ['smith','poor','fresh','weak'])await ok(send(owner,{op:'unequip',slot:'warrior'}),'open '+owner);

 await check('S1 crafting spends blueprints, ingots, crystals and gold, fixes the first colour and engraves the maker',async()=>{
  assert.equal((await send('smith',{op:'craft',type:1,color:3})).status,422,'no materials');
  setLedger('smith',b=>{b.mats.blueprint[1]=55;b.mats.ingot=50;b.mats.crystal.light=30});
  const gold=stored('smith').gold,r=await ok(send('smith',{op:'craft',type:1,color:3}));
  const item=r.body.result.item,book=ledger('smith');
  assert.equal(item.t,1);assert(item.g>=1&&item.g<=4,'rare or better');assert.equal(item.l[0][2],3,'light first line');
  assert.equal(item.mk,'smith','the registered name');assert(book.items[item.id]);
  assert.equal(book.mats.blueprint[1],15);assert.equal(book.mats.ingot,30);assert.equal(book.mats.crystal.light,20);
  assert.equal(stored('smith').gold,gold-50000);
  setLedger('poor',b=>{b.mats.blueprint[0]=40;b.mats.ingot=20;b.mats.crystal.fire=10});
  assert.equal((await send('poor',{op:'craft',type:0,color:0})).status,422,'no gold');
  assert.equal(ledger('poor').mats.ingot,20,'nothing spent on a refusal');
 });

 await check('S2 crafting a legend is announced under the server\'s own text',async()=>{
  let found=null;setGold('smith',20000000);
  for(let i=0;i<150&&!found;i++){
   setLedger('smith',b=>{b.mats.blueprint[0]=40;b.mats.ingot=20;b.mats.crystal.fire=10;for(const id of Object.keys(b.items))delete b.items[id]});
   const r=await ok(send('smith',{op:'craft',type:0,color:0}));
   if(r.body.result.item.g>=3)found=r.body.result.item;
  }
  assert(found,'a legend in 150 crafts at 8%');
  const chat=db.prepare("SELECT body FROM chat_messages WHERE sender='smith' AND nonce=?").get('arsenal-'+found.id);
  assert.match(chat.body,/^\[대장간\] 대장장이 브론과 \[.+\] 제작$/);
 });

 await check('S3 refining rerolls one line in its tier, costs stones and gold, and lifts the tier at the pity count',async()=>{
  setLedger('smith',b=>{b.items.r1=W('r1');b.mats.stone=500});
  const r=await ok(send('smith',{op:'refine',id:'r1',line:1}));
  const item=ledger('smith').items.r1,line=item.l[1];
  assert.equal(line[2],1,'colour kept');assert.notEqual(line[0],item.l[0][0]);assert.notEqual(line[0],item.l[2][0]);
  assert.equal(ledger('smith').mats.stone,495);
  setLedger('smith',b=>{b.items.r1.st=0;b.items.r1.rp=29});
  const up=await ok(send('smith',{op:'refine',id:'r1',line:0}));
  assert.equal(up.body.result.up,true);assert.equal(ledger('smith').items.r1.st,1);assert.equal(ledger('smith').items.r1.rp,0);
  for(const [stat,value] of ledger('smith').items.r1.l){const [lo,hi]=[[2,4],[3,5],[3,5],[4,7],[2,3],[1,2],[3,5],[4,7]][stat];assert(value>=lo,'moved up into the new range')}
  assert.equal((await send('smith',{op:'refine',id:'r1',line:3})).status,422,'no fourth line');
 });

 await check('S4 recolouring spends ten crystals of the new colour',async()=>{
  setLedger('smith',b=>{b.items.c1=W('c1');b.mats.crystal.dark=12});
  await ok(send('smith',{op:'recolor',id:'c1',line:0,color:4}));
  assert.equal(ledger('smith').items.c1.l[0][2],4);assert.equal(ledger('smith').mats.crystal.dark,2);
  assert.equal((await send('smith',{op:'recolor',id:'c1',line:1,color:4})).status,422,'short of crystals');
 });

 await check('S5 awakening needs the anvil enhancement, a same-type fodder, cores and gold; the fodder is gone',async()=>{
  setGold('smith',5000000);
  setLedger('smith',b=>{b.items.a1=W('a1',{g:3});b.items.f1=W('f1',{g:2});b.items.f2=W('f2',{t:1,g:4});b.mats.core=5});
  assert.equal((await send('smith',{op:'awaken',id:'a1',fodder:'f2'})).status,422,'another type');
  await ok(send('smith',{op:'awaken',id:'a1',fodder:'f1'}));
  let book=ledger('smith');assert.equal(book.items.a1.aw,1);assert(!book.items.f1);assert.equal(book.mats.core,4);
  setLedger('smith',b=>{b.items.f3=W('f3',{g:2})});
  assert.equal((await send('smith',{op:'awaken',id:'a1',fodder:'f3'})).status,422,'the second needs a legend');
  setLedger('smith',b=>{b.items.f4=W('f4',{g:3})});
  await ok(send('smith',{op:'awaken',id:'a1',fodder:'f4'}));
  assert.equal(ledger('smith').items.a1.aw,2);
  setLedger('weak',b=>{b.items.a2=W('a2');b.items.f5=W('f5');b.mats.core=3});
  const low=await send('weak',{op:'awaken',id:'a2',fodder:'f5'});
  assert.equal(low.status,422);assert.match(low.body.error,/\+15/);
 });

 await check('S6 material dungeons: open by stage, five entries a day, a loss gives the entry back',async()=>{
  assert.equal((await send('fresh',{op:'mstart',m:1,lvl:0})).status,422,'STAGE 70');
  const before=ledger('smith').mats.ingot;
  const a=await mrun('smith',0,0);assert.equal(a.body.result.win,true);
  assert(ledger('smith').mats.ingot>=before+8);assert.equal(a.body.result.left,4);
  const lost=await mrun('smith',0,0,30000,false);assert.equal(lost.body.result.win,false);assert.equal(lost.body.result.left,4);
  for(const [n,left] of [['second',3],['third',2],['fourth',1]]){const r=await mrun('smith',0,0);assert.equal(r.body.result.win,true,n+' clear');assert.equal(r.body.result.left,left)}
  // A strong character's clear is settled after a few seconds, not twenty.
  const fifth=await mrun('smith',0,0,3000);assert.equal(fifth.body.result.win,true,'fifth clear after three seconds');assert.equal(fifth.body.result.left,0);
  assert.equal((await send('smith',{op:'mstart',m:0,lvl:0})).status,422,'entries used');
  const quick=await ok(send('smith',{op:'mstart',m:2,lvl:0,type:2}));now+=1000;
  const q=await ok(send('smith',{op:'mfinish',run:quick.body.result.run,win:true}));assert.equal(q.body.result.win,false,'too fast');
  now+=86400000;
  assert.equal((await send('smith',{op:'mstart',m:0,lvl:1})).status,200,'next day, the next level is open');
 });

 await check('S7 the armory pays the chosen blueprint; the grotto pays crystals of the day; a weak character cannot win',async()=>{
  const book=ledger('smith'),bp=book.mats.blueprint[2];
  const r=await mrun('smith',2,0,30000,true,{type:2});
  assert(ledger('smith').mats.blueprint[2]>=bp+2);assert.equal(r.body.result.loot.type,2);
  const g=await mrun('smith',1,0,30000,true,{color:2});
  assert(g.body.result.loot.crystal>=6&&g.body.result.loot.stone>=3);
  const w=await mrun('weak',0,0);assert.equal(w.body.result.win,false);
 });

 await check('S8 only three-star levels can be swept, and a sweep spends an entry',async()=>{
  assert.equal((await send('weak',{op:'msweep',m:0,lvl:0})).status,422);
  const left=5-(ledger('smith').md.used[1]||0);
  const r=await ok(send('smith',{op:'msweep',m:1,lvl:0,color:0}));
  assert.equal(r.body.result.stars,3);assert.equal(r.body.result.left,left-1);
 });

 await check('S8b a run left open (page closed mid-fight) gives its entry back at the next start',async()=>{
  const first=await ok(send('smith',{op:'mstart',m:0,lvl:0}));
  const second=await ok(send('smith',{op:'mstart',m:0,lvl:0}));
  assert.equal(second.body.result.left,first.body.result.left,'the open run was handed back');
  assert.equal((await send('smith',{op:'mfinish',run:first.body.result.run,win:true})).status,422,'the replaced run cannot be settled');
  now+=30000;const done=await ok(send('smith',{op:'mfinish',run:second.body.result.run,win:true}));
  assert.equal(done.body.result.win,true);assert.equal(done.body.result.left,second.body.result.left);
 });

 await check('S9 malformed blacksmith requests are refused before any rule runs',async()=>{
  for(const input of [{op:'craft',type:3,color:0},{op:'craft',type:0,color:5},{op:'craft',type:0},{op:'refine',id:'a',line:4},
   {op:'recolor',id:'a',line:0,color:-1},{op:'awaken',id:'a',fodder:'a'},{op:'awaken',id:'a'},{op:'mstart',m:3,lvl:0},
   {op:'mstart',m:0,lvl:10},{op:'mstart',m:0,lvl:0,color:9},{op:'mfinish',run:'zz',win:true},{op:'msweep',m:0,lvl:0,type:3},
   {op:'craft',type:0,color:0,item:{g:4}}])
   assert.equal((await send('smith',input)).status,400,JSON.stringify(input));
 });

 await check('S10 an upload cannot change materials, stars or a weapon\'s awakening',async()=>{
  const forged=stored('smith');
  forged.economyClaims.arsenal.mats.core=999;
  assert.notEqual((await upload('smith',forged)).status,200);
  const s2=stored('smith');s2.economyClaims.arsenal.md.stars.molten=Array(10).fill(3);
  assert.notEqual((await upload('smith',s2)).status,200);
 });
}finally{
 console.log(failures?failures+' FAILED':'all smithy checks passed');
 process.exitCode=failures?1:0;
}
