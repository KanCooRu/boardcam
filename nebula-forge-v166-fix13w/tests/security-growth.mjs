import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';
import fixture from './save-protection.cjs';

// The character itself is server-verified (security audit 2026-12, growth). Every check drives the real worker
// routes on SQLite with the production migrations: a device can only upload a save or send a command.
// "G" checks are exploits that must stay closed; "honest" checks are ordinary play that must keep saving unchanged.
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db),clock=Date.now;
let now=Date.UTC(2026,10,24,3);Date.now=()=>now;
const routes={craft:'/api/forge/craft',claim:'/api/reward/claim',forge:'/api/forge/enhance',duel:'/api/arena/duel',
 trialStart:'/api/trial/start',trialFinish:'/api/trial/finish'};
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const stored=owner=>JSON.parse(latest(owner).data);
const command=(owner,action,input,opts={})=>request(owner,'POST',input,{path:routes[action],
 headers:{'X-Nebula-Request-Id':opts.id||crypto.randomUUID(),'If-Match':String(latest(owner)?.revision??0)}});
const upload=(owner,state)=>{now+=6000;return request(owner,'POST',{baseRevision:latest(owner).revision,data:JSON.stringify(state)})};
function register(owner){db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner)}
// An account the server already holds: its stored record is the baseline every later change is checked against.
function seed(owner,change,job='warrior'){
 const state=rankedAction(null,{action:'register',job},now).state;
 Object.assign(state,{stage:21,maxStage:21,campaignCleared:20,gems:3000,gold:900000,ore:400,stones:9000,shards:1500,kills:5000});
 change?.(state);register(owner);
 // Stored as the game itself writes it (a device loads every record through the same migration).
 const record=rankedAction({state},{action:'economyMigrate'},now);
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(record),now-10000);
 return record;
}
// The account has already used the gold and stones its play could have earned (the allowances refill with time).
function spent(owner){
 db.prepare('INSERT INTO player_limits(owner,state,updated_at) VALUES(?,?,?)').run(owner,JSON.stringify({at:now,stock:{gold:0,stones:0},closed:[]}),now);
}
// A grown character the server already holds (stats and weapon level are part of the baseline).
const grown=(owner,job='warrior',change)=>seed(owner,s=>{s.stats=s.stats.map(()=>100);Object.assign(s.weapons[job],{plus:25,peakPlus:25});change?.(s)},job);
let failures=0;
async function check(name,fn){
 try{await fn();console.log('PASS',name)}
 catch(error){failures++;console.log('FAIL',name,'-',String(error?.message||error).replace(/\s+/g,' ').slice(0,400))}
}
const differs=(a,b,at='')=>{const out=[];for(const k of new Set([...Object.keys(a||{}),...Object.keys(b||{})])){const x=a?.[k],y=b?.[k];
 if(JSON.stringify(x)===JSON.stringify(y))continue;if(x&&y&&typeof x==='object'&&typeof y==='object')out.push(...differs(x,y,at+k+'.'));else out.push(at+k+': '+JSON.stringify(x)+' -> '+JSON.stringify(y))}return out};
// The stored record is exactly what the device sent.
// (The server adds its reward ledger to a record that has none.)
const unchanged=({sent,saved})=>assert.deepEqual(differs(sent,saved).filter(line=>!line.startsWith('economyClaims: undefined')),[]);
const ok=async(promise,label='')=>{const r=await promise;assert.equal(r.status,200,label+' '+r.status+' '+(r.body?.error||''));return r};
// Uploads an edited copy of the stored record and returns what was sent and what the server stored.
async function edit(owner,change){
 const sent=stored(owner);change(sent);
 const r=await ok(upload(owner,sent),'upload');
 return {sent,saved:JSON.parse(r.body.data)};
}
const SALVAGE_IRON=[0,0,0,0,0,0,1,2,3,5,8];
const slotCost=level=>{const next=level+1,late=Math.max(0,next-5);
 return {gold:[251,921,2214,4008,6533,9747,13409,17976,23328,29235,35200,41200,47300,53500,60000][level],stones:10*next+5*late*(late+1)/2}};

try{
 // ---- Crafting ------------------------------------------------------------------------------------------
 seed('smith');
 await check('G1 crafting is a server command: the server rolls every item',async()=>{
  const before=stored('smith'),id=crypto.randomUUID();
  const made=await ok(command('smith','craft',{count:10},{id})),after=JSON.parse(made.body.data),receipt=made.body.result;
  assert.equal(receipt.kind,'craft');assert.equal(receipt.count,10);assert.equal(receipt.items.length,10);
  assert.equal(after.ore,before.ore-10);assert.equal(after.crafted,before.crafted+10);assert.equal(after.gear.length,before.gear.length+10);
  for(const g of receipt.items){
   assert(g.p>=1&&g.p<=6&&Number.isInteger(g.r)&&g.r>=0&&g.r<=1&&[0,1,2,3,4,5,6,7,13,14].includes(g.set),'a level 1 forge makes only its two lowest grades');
   assert(after.gear.some(x=>x.id===g.id&&x.p===g.p&&x.r===g.r&&x.set===g.set));assert.equal(after.unlocked[g.p+'_'+g.r],true);
  }
  assert.equal(after.forgeExp,before.forgeExp+10);assert.equal(after.daily.crafted,(before.daily.crafted||0)+10);
  // The same request settles once.
  const again=await ok(command('smith','craft',{count:10},{id}));
  assert.deepEqual(again.body.result,receipt);assert.equal(stored('smith').ore,before.ore-10);
 });
 await check('G1 a craft is refused without ore or room, and for malformed requests',async()=>{
  for(const input of [{count:0},{count:101},{count:1.5},{count:'10'},{count:1,extra:1},{masterwork:0},{masterwork:0,part:7},{masterwork:-1,part:1},{}])
   assert.equal((await command('smith','craft',input)).status,400,JSON.stringify(input));
  seed('no-ore',s=>{s.ore=0});assert.equal((await command('no-ore','craft',{count:1})).status,422);
  seed('full-bag',s=>{s.gear=Array.from({length:500},(_,i)=>({id:'held_'+i,p:i%6+1,r:1,plus:0,set:0,locked:false}));s.equipped={}});
  assert.equal((await command('full-bag','craft',{count:1})).status,422);
  // A batch stops at the ore held.
  seed('three-ore',s=>{s.ore=3});assert.equal((await ok(command('three-ore','craft',{count:100}))).body.result.count,3);
  assert.equal(stored('three-ore').ore,0);
 });
 await check('honest: a craft that carries unsaved play (a full save in the request) passes the request checks',async()=>{
  seed('carrier',s=>{s.note='x'.repeat(40000)});
  const played=stored('carrier');played.kills+=5;now+=6000;
  const body={count:5,_progress:{data:JSON.stringify(played)}};
  assert(JSON.stringify(body).length>16*1024);
  // The per-account budgets are on for this request, as in production.
  const made=await ok(request('carrier','POST',body,{path:routes.craft,env:{RATE_LIMIT:'on'},
   headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(latest('carrier').revision)}}),'craft with progress');
  const after=JSON.parse(made.body.data);
  assert.equal(made.body.result.count,5);assert.equal(after.kills,played.kills);assert.equal(after.ore,played.ore-5);
 });
 await check('G1 masterwork gear needs its unlock and its price, on the server',async()=>{
  assert.equal((await command('smith','craft',{masterwork:0,part:2})).status,422,'locked tier');
  seed('master',s=>{Object.assign(s,{campaignCleared:95,maxStage:96,stage:96,level:40,forgeLevel:7,gold:60000,ore:150,stones:300,relicShards:20})});
  const before=stored('master'),made=await ok(command('master','craft',{masterwork:0,part:2})),after=JSON.parse(made.body.data),g=made.body.result.items[0];
  assert.deepEqual([g.p,g.r,g.masterwork,g.locked],[2,5,0,true]);assert(after.gear.some(x=>x.id===g.id&&x.masterwork===0));
  assert.deepEqual([after.gold,after.ore,after.stones,after.relicShards],[before.gold-50000,before.ore-100,before.stones-200,before.relicShards-15]);
  assert.equal((await command('master','craft',{masterwork:0,part:3})).status,422,'the price is paid once');
  assert.equal((await command('master','craft',{masterwork:4,part:3})).status,422,'a higher tier stays locked');
 });

 // ---- The bag -------------------------------------------------------------------------------------------
 seed('bag');await ok(command('bag','craft',{count:20}));
 await check('G2 an item the server never issued is not stored, and cannot be worn',async()=>{
  const {saved}=await edit('bag',s=>{
   s.gear.push({id:'g_forged_1',p:1,r:10,plus:0,set:14,locked:false},{id:'mw_forged_2',p:2,r:10,plus:0,set:12,masterwork:4,locked:true});
   s.equipped[1]='g_forged_1';s.equipped[2]='mw_forged_2';
  });
  assert(!saved.gear.some(g=>g.id.includes('forged')));
  assert(saved.gear.some(g=>g.id===saved.equipped[1]&&g.p===1)&&saved.gear.some(g=>g.id===saved.equipped[2]&&g.p===2),'the worn items are owned');
 });
 await check('G2 an owned item keeps the grade, set and tier the server rolled',async()=>{
  const before=stored('bag').gear;
  const {saved}=await edit('bag',s=>{for(const g of s.gear){g.r=10;g.set=14;g.masterwork=4;g.plus=15}});
  assert.deepEqual(saved.gear,before);
 });
 await check('G2 an item is worn only in its own slot, and a duplicated item counts once',async()=>{
  const before=stored('bag'),helm=before.gear.find(g=>g.p===1&&g.id!==before.equipped[1])||before.gear.find(g=>g.p===1);
  const {saved}=await edit('bag',s=>{s.equipped[3]=helm.id;s.equipped[9]=helm.id;s.gear.push({...helm},{...helm})});
  assert.equal(saved.equipped[3],before.equipped[3]);assert.equal(saved.equipped[9],undefined);
  assert.equal(saved.gear.filter(g=>g.id===helm.id).length,1);
 });
 await check('G2 crafting on the device (a previous game version) keeps no item and returns its ore',async()=>{
  const before=stored('bag');
  const {saved}=await edit('bag',s=>{
   s.ore-=5;s.crafted+=5;s.forgeExp+=5;
   for(let i=0;i<5;i++){s.gear.push({id:'g_local_'+i,p:1+i,r:9,plus:0,set:0,locked:false});s.unlocked[(1+i)+'_9']=true}
  });
  assert.deepEqual([saved.ore,saved.crafted,saved.forgeExp,saved.gear.length],[before.ore,before.crafted,before.forgeExp,before.gear.length]);
  assert.deepEqual(saved.unlocked,before.unlocked);
 });
 await check('honest: dismantling, locking and wearing crafted items are stored as played',async()=>{
  const before=stored('bag');
  const {sent,saved}=await edit('bag',s=>{
   const spare=s.gear.filter(g=>!g.id.startsWith('starter_')&&s.equipped[g.p]!==g.id);
   assert(spare.length>=6,'spare items '+spare.length);
   const gone=spare.slice(0,4),kept=spare[4],worn=spare[5];
   s.gear=s.gear.filter(g=>!gone.includes(g));
   for(const g of gone){s.stones+=(g.r+1)*2+g.plus*3;s.starIron+=SALVAGE_IRON[g.r]}
   kept.locked=true;s.equipped[worn.p]=worn.id;
  });
  unchanged({sent,saved});assert.equal(saved.gear.length,before.gear.length-4);
 });

 // ---- Forge level, collection, showcase -------------------------------------------------------------------
 seed('forge');await ok(command('forge','craft',{count:30}));
 await check('G3 the forge level, the craft count and the collection change only on the server',async()=>{
  const before=stored('forge');
  const {saved}=await edit('forge',s=>{
   Object.assign(s,{forgeLevel:30,forgeExp:0,crafted:5000000,forgeBoosts:999,highestGearPlus:25});
   for(let p=0;p<7;p++)for(let r=0;r<11;r++)s.unlocked[p+'_'+r]=true;
  });
  assert.deepEqual([saved.forgeLevel,saved.forgeExp,saved.crafted,saved.highestGearPlus],[before.forgeLevel,before.forgeExp,before.crafted,before.highestGearPlus]);
  assert.deepEqual(saved.unlocked,before.unlocked);
  // The collection reward and the high-grade forge follow the stored collection and level.
  assert.equal((await command('forge','claim',{source:'collection',id:'1_10'})).status,422);
  const next=(await ok(command('forge','craft',{count:10}))).body.result;
  assert(next.items.every(g=>g.r<=1),'a level 1 forge after a forged level 30');
 });
 await check('G3 the showcase rises only by items that left the bag, one of each kind',async()=>{
  const before=stored('forge');
  const {saved}=await edit('forge',s=>{s.showcase=s.showcase.map(()=>1000);s.legacyShowcasePower=7;s.showcaseEntries={'1:10:14':true,'2:10:14':true}});
  assert.deepEqual([saved.showcase,saved.legacyShowcasePower,saved.showcaseEntries],[before.showcase,before.legacyShowcasePower,before.showcaseEntries]);
 });
 await check('honest: displaying spare items raises the showcase by their grade',async()=>{
  const before=stored('forge'),kinds=new Map();
  for(const g of before.gear)if(!g.id.startsWith('starter_')&&before.equipped[g.p]!==g.id&&!kinds.has(g.p+':'+g.r+':'+g.set))kinds.set(g.p+':'+g.r+':'+g.set,g);
  const picks=[...kinds.values()].slice(0,5);assert(picks.length>=3);
  const {sent,saved}=await edit('forge',s=>{
   for(const g of picks){s.showcase[g.p]+=g.r+1;s.showcaseEntries[g.p+':'+g.r+':'+g.set]=true}
   s.gear=s.gear.filter(g=>!picks.some(x=>x.id===g.id));
  });
  unchanged({sent,saved});
  // The same kind is displayed once; a displayed item is not also dismantled.
  const twin=saved.gear.find(g=>saved.showcaseEntries[g.p+':'+g.r+':'+g.set]&&saved.equipped[g.p]!==g.id&&!g.id.startsWith('starter_'));
  if(twin){
   const again=await edit('forge',s=>{s.showcase[twin.p]+=twin.r+1;s.gear=s.gear.filter(g=>g.id!==twin.id)});
   assert.equal(again.saved.showcase[twin.p],saved.showcase[twin.p]);
  }
 });

 // ---- Slot levels and runes -------------------------------------------------------------------------------
 seed('slots');spent('slots');
 await check('G4 slot levels are stored only with their price in gold and stones',async()=>{
  const before=stored('slots');
  const free=await edit('slots',s=>{s.gearSlotLevels=[0,15,15,15,15,15,15];s.highestGearPlus=15});
  assert.deepEqual(free.saved.gearSlotLevels,before.gearSlotLevels);assert.equal(free.saved.highestGearPlus,before.highestGearPlus);
  assert(free.saved.gold-before.gold<50000,'no gold comes back for levels that were never bought');
  // The price counts against what play can earn: levels "paid" with gold the device never had are not kept either.
  const padded=await edit('slots',s=>{s.gearSlotLevels=[0,15,15,15,15,15,15];s.gold+=5000000;s.stones+=50000});
  assert.deepEqual(padded.saved.gearSlotLevels,before.gearSlotLevels);
  for(const levels of [[0,16,0,0,0,0,0],[1,0,0,0,0,0,0],[0,-1,0,0,0,0,0]]){
   const sent=stored('slots');sent.gearSlotLevels=levels;
   const r=await upload('slots',sent);
   assert(r.status===400||r.status===200&&JSON.stringify(JSON.parse(r.body.data).gearSlotLevels)===JSON.stringify(before.gearSlotLevels),JSON.stringify(levels));
  }
  // A short list or a part of a level is never stored as sent: refused, or stored in the game's own form, exactly
  // like the same whole levels sent in full (and no gold or stones come back for it).
  for(const [levels,full] of [[[0,1,1],'[0,1,1,0,0,0,0]'],[[0,2.5,0,0,0,0,0],'[0,2,0,0,0,0,0]']]){
   const owner='slots-'+levels.length;seed(owner);
   const sent=stored(owner);sent.gearSlotLevels=levels;
   const r=await upload(owner,sent),kept=r.status===200?JSON.parse(r.body.data):null;
   assert(r.status===400||['[0,0,0,0,0,0,0]',full].includes(JSON.stringify(kept.gearSlotLevels)),JSON.stringify(levels));
   if(kept)assert(kept.gold<=sent.gold&&kept.stones<=sent.stones,'no refund for '+JSON.stringify(levels));
  }
 });
 await check('honest: a paid slot upgrade is stored as played',async()=>{
  const {sent,saved}=await edit('slots',s=>{
   for(const [part,times] of [[1,3],[4,1]])for(let i=0;i<times;i++){
    const cost=slotCost(s.gearSlotLevels[part]);s.gold-=cost.gold;s.stones-=cost.stones;s.gearSlotLevels[part]++;
   }
   s.highestGearPlus=Math.max(s.highestGearPlus,3);s.daily.upgrades=(s.daily.upgrades||0)+4;
  });
  unchanged({sent,saved});assert.deepEqual(saved.gearSlotLevels,[0,3,0,0,1,0,0]);
 });
 seed('runes',s=>{s.weapons.warrior.xp=250});
 await check('G5 weapon runes are stored only with their price in mastery',async()=>{
  const before=stored('runes');
  const free=await edit('runes',s=>{s.weapons.warrior.runes={fire:5,frost:5,storm:5};s.weapons.mage.runes={fire:5,frost:5,storm:5}});
  assert.deepEqual(free.saved.weapons.warrior.runes,before.weapons.warrior.runes);assert.deepEqual(free.saved.weapons.mage.runes,before.weapons.mage.runes);
  const rich=await edit('runes',s=>{s.weapons.warrior.xp=2000000;s.weapons.mage.xp=2000000});
  assert(rich.saved.weapons.warrior.xp-before.weapons.warrior.xp<200000,'mastery follows the kill pace');
  assert.equal(rich.saved.weapons.mage.xp,before.weapons.mage.xp,'a weapon not in hand gains no mastery');
 });
 seed('runes-paid',s=>{s.weapons.warrior.xp=250});
 await check('honest: inscribing a rune with earned mastery is stored as played',async()=>{
  const {sent,saved}=await edit('runes-paid',s=>{
   const w=s.weapons.warrior;w.xp+=40;                      // forty kills since the last save
   w.xp-=30;w.runes.storm++;w.xp-=180;w.runes.fire++;w.seen=2; // two inscriptions: 30, then 180
   s.kills+=40;
  });
  unchanged({sent,saved});assert.deepEqual(saved.weapons.warrior.runes,{fire:1,frost:0,storm:1});assert.equal(saved.weapons.warrior.xp,80);
 });

 // ---- Guild level, loadout ----------------------------------------------------------------------------------
 seed('guildless');seed('member');
 db.prepare("INSERT INTO chat_guilds(guild_key,name,xp) VALUES('g1','별무리',9000)").run();
 db.prepare("INSERT INTO chat_members(owner,guild_key,role) VALUES('member','g1','leader')").run();
 await check('G6 the guild level written in a save is replaced by the server\'s',async()=>{
  assert.equal((await edit('guildless',s=>{s.guildLevel=6})).saved.guildLevel,0);
  assert.equal((await edit('member',s=>{s.guildLevel=6})).saved.guildLevel,3);
  unchanged(await edit('member',s=>{s.kills+=3}));
 });
 await check('G6 replays read the guild level the server holds, and wear each owned skill once',async()=>{
  const state=stored('guildless'),forged={...structuredClone(state),guildLevel:6,slots:[0,0,0,0]};
  forged.tactics={...forged.tactics,buffs:{boost:{until:now+9e9}}};
  const fair=rankedAction({state,seed:7},{action:'rushCeiling',guildLevel:0},now),cheat=rankedAction({state:forged,seed:7},{action:'rushCeiling',guildLevel:0},now);
  assert.deepEqual(cheat,fair);
  const sheet=rankedAction({state:forged},{action:'power',verify:true,guildLevel:0},now);
  assert.deepEqual(sheet.state.slots,[0,-1,-1,-1]);assert.equal(sheet.state.guildLevel,0);assert.deepEqual(sheet.state.tactics.buffs,{});
  assert.equal(sheet.power,rankedAction({state},{action:'power',verify:true,guildLevel:0},now).power);
 });
 await check('G6 a skill worn in several slots is stored once',async()=>{
  const {saved}=await edit('guildless',s=>{s.slots=[0,0,0,0]});
  assert.deepEqual(saved.slots,[0,-1,-1,-1]);
  const unowned=await edit('guildless',s=>{s.slots=[0,1,2,3]});
  assert.deepEqual(unowned.saved.slots,[0,-1,-1,-1]);
 });

 // ---- Stage progress ----------------------------------------------------------------------------------------
 seed('weak');grown('strong');
 await check('G7 stage progress is stored only as far as the character\'s damage reaches',async()=>{
  const before=stored('weak');
  const {saved}=await edit('weak',s=>{Object.assign(s,{stage:101,maxStage:101,campaignCleared:100,campaignCompleted:true})});
  // Its damage ends before the next stage boss (stage 30); the claim of stage 101 is cut there.
  assert(saved.campaignCleared>=before.campaignCleared&&saved.campaignCleared<30,'cleared '+saved.campaignCleared);
  assert.equal(saved.maxStage,saved.campaignCleared+1);assert.equal(saved.stage,saved.maxStage);
  assert.equal(saved.campaignCompleted,false);
  const again=await edit('weak',s=>{Object.assign(s,{stage:101,maxStage:101,campaignCleared:100})});
  assert.equal(again.saved.campaignCleared,saved.campaignCleared);assert.equal(again.saved.maxStage,saved.maxStage);
  // Feature gates and stage rewards follow the stored stage.
  assert.equal((await command('weak','trialStart',{})).status,422);
 });
 await check('G7 clears the server does not keep open no relic or companion levels',async()=>{
  // Relic levels stop at 15 until a difficulty (300 stages) is cleared. The claim of stage 320 is not kept,
  // so the levels above 15 return with their price.
  seed('capper',s=>{s.relicShards=2000});
  const price=(from,to)=>{let n=0;for(let level=from;level<to;level++)n+=5+level*2;return n};
  const {saved}=await edit('capper',s=>{Object.assign(s,{stage:321,maxStage:321,campaignCleared:320});s.relics[0]=20;s.relicShards-=price(0,20)});
  assert(saved.campaignCleared<300,'cleared '+saved.campaignCleared);
  assert.deepEqual([saved.relics[0],saved.relicShards],[15,2000-price(0,15)]);
  // Paid levels within the cap are stored as played.
  seed('relics',s=>{s.relicShards=2000});
  const paid=await edit('relics',s=>{s.relics[0]=15;s.relicShards-=price(0,15)});
  unchanged(paid);
 });
 await check('honest: a character that can win its stages keeps them',async()=>{
  const {sent,saved}=await edit('strong',s=>{Object.assign(s,{stage:26,maxStage:26,campaignCleared:25,kills:s.kills+45,stageKills:0})});
  unchanged({sent,saved});
  // The evidence save of a real player (mage, stage 54) moves on two stages.
  const real=JSON.parse(readFileSync(new URL('./evidence/player-stage53.json',import.meta.url),'utf8'));
  register('real');db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run('real',1,JSON.stringify(real),now-10000);
  const next=await edit('real',s=>{const top=s.maxStage+2;Object.assign(s,{stage:top,maxStage:top,campaignCleared:top-1})});
  assert.equal(next.saved.maxStage,next.sent.maxStage);assert.equal(next.saved.campaignCleared,next.sent.campaignCleared);
 });
 await check('honest: a save from an earlier game version migrates on the device and keeps everything',async()=>{
  const real=JSON.parse(readFileSync(new URL('./evidence/player-stage53.json',import.meta.url),'utf8'));
  register('legacy');db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run('legacy',1,JSON.stringify(real),now-10000);
  // The device loads the record through the game's migration, plays a little and saves.
  const device=rankedAction({state:real},{action:'economyMigrate'},now);
  device.kills+=9;device.gold+=120;
  const r=await ok(upload('legacy',device)),saved=JSON.parse(r.body.data);
  for(const key of ['gear','equipped','gearSlotLevels','showcase','showcaseEntries','legacyShowcasePower','unlocked','crafted','forgeLevel','forgeExp','weapons','stats','relics','skills','pets','slots',
   'maxStage','campaignCleared','level','gold','kills','highestGearPlus'])assert.deepEqual(saved[key],device[key],key);
 });

 // ---- World boss ----------------------------------------------------------------------------------------------
 const world=(owner,data)=>request(owner,'POST',data,{path:'/api/community/worldboss'});
 const utc=new Date(now).toISOString().slice(0,10);
 // (Both have the boss open: stage 50 cleared. tests/security-low.mjs covers the account below it.)
 const bossOpen=s=>Object.assign(s,{stage:51,maxStage:51,campaignCleared:50});
 grown('boss-strong','warrior',bossOpen);seed('boss-weak',bossOpen);
 await check('G8 every account with a save that has the boss open can record a certified world boss run, fought by its saved character',async()=>{
  // Neither account has a ranked_progress row.
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM ranked_progress WHERE owner IN ('boss-strong','boss-weak')").get().n,0);
  const damage={};
  for(const owner of ['boss-strong','boss-weak']){
   const start=await ok(world(owner,{action:'start',skills:[0],pet:-1}),'start');
   now+=31000;
   damage[owner]=(await ok(world(owner,{action:'finish',id:start.body.id,casts:[[800,0],[9000,0],[18000,0]]}),'finish')).body.damage;
   now+=60000;
  }
  assert(damage['boss-strong']>damage['boss-weak']*20,JSON.stringify(damage));
  seed('boss-none',s=>{bossOpen(s);s.classId=null});
  assert.equal((await world('boss-none',{action:'start',skills:[]})).status,409);
 });
 await check('G8 honest world boss damage is paid in full before any certified run, forged damage is not',async()=>{
  // The world boss (and its chest) opens after stage 50.
  const open=s=>{s.stage=s.maxStage=61;s.campaignCleared=60};
  grown('wb-honest','warrior',open);grown('wb-ref','warrior',open);grown('wb-cheat','warrior',open);
  const auto=rankedAction({state:stored('wb-honest'),seed:1},{action:'worldCeiling',guildLevel:0},now).damage;
  assert(auto>100000,'automatic fight '+auto);
  const pay=async(owner,damage)=>{
   const sent=stored(owner);sent.pendingEconomyRuns={worldBoss:{[utc+'/1']:{day:utc,attempt:1,damage}}};
   await ok(upload(owner,sent));
   return (await ok(command(owner,'claim',{source:'worldBoss',id:utc+'/1'}))).body.result.rewards.gems;
  };
  // The reference holds a certified best far above the claim, so it is paid for exactly the claimed damage.
  db.prepare('INSERT INTO world_boss_bests(owner,damage,achieved) VALUES(?,?,?)').run('wb-ref',1e9,now);
  const fair=Math.round(auto*1.3);
  const honest=await pay('wb-honest',fair),reference=await pay('wb-ref',fair),cheat=await pay('wb-cheat',1e9);
  assert.equal(honest,reference,'an uncertified honest run is paid as a certified one');
  assert(honest>10,'more than the base reward: '+honest);assert(cheat<120&&cheat<=reference+12,'forged damage is held near the replay: '+cheat);
 });

 // ---- Arena -------------------------------------------------------------------------------------------------------
 await check('G9 an arena duel is fought by both saved characters',async()=>{
  const open=s=>Object.assign(s,{stage:61,maxStage:61,campaignCleared:60});
  grown('arena-me','archer',open);grown('arena-rival','mage',open);seed('arena-new',open);
  for(const [owner,job] of [['arena-me','archer'],['arena-rival','mage'],['arena-new','warrior']])
   await ok(request(owner,'POST',{action:'register',job},{path:'/api/ranked-progress'}));
  const duel=(await ok(command('arena-me','duel',{name:'arena-rival',skills:[]}))).body.result;
  const starter=rankedAction(null,{action:'register',job:'mage'},now).power;
  assert(duel.sheets[1].fighter.attack>starter*20&&duel.sheets[0].fighter.attack>starter*20,'both sheets carry the saved growth');
  const easy=(await ok(command('arena-me','duel',{name:'arena-new',skills:[]}))).body.result;
  assert.equal(easy.won,true);assert(easy.sheets[0].fighter.attack>easy.sheets[1].fighter.attack*20);
 });

 // ---- The device ------------------------------------------------------------------------------------------------
 await check('honest: the device crafts through the server and keeps what it did meanwhile',async()=>{
  seed('phone');await ok(command('phone','craft',{count:30}));
  let release;const gate=new Promise(resolve=>{release=resolve});let held=false;
  const server={async fetch(path,opts){
   if(path===routes.craft&&!held){held=true;await gate}
   const wire=await request('phone',opts.method,opts.body,{path,headers:opts.headers,type:opts.headers?.['Content-Type'],raw:true});
   return Response.json(wire.body,{status:wire.status,headers:wire.headers});
  }};
  const device=fixture.session(new Map(),{server});
  Object.assign(device.ctx,{TextEncoder,Blob,Response});
  await device.start();
  const s=device.state(),ore=s.ore,spare=s.gear.filter(g=>!g.id.startsWith('starter_')&&s.equipped[g.p]!==g.id);
  assert(spare.length>=2);
  const pending=device.guard.command('craft',{count:10});
  await device.settle();
  // While the request is on its way the player dismantles one item and locks another.
  s.gear=s.gear.filter(g=>g.id!==spare[0].id);s.stones+=(spare[0].r+1)*2;s.starIron+=SALVAGE_IRON[spare[0].r];
  s.gear.find(g=>g.id===spare[1].id).locked=true;
  release();const receipt=await pending;
  assert.equal(receipt.count,10);assert.equal(s.ore,ore-10);
  assert(receipt.items.every(g=>s.gear.some(x=>x.id===g.id)),'the new items are in the bag');
  assert(!s.gear.some(g=>g.id===spare[0].id),'the dismantled item stays gone');
  assert.equal(s.gear.find(g=>g.id===spare[1].id).locked,true);
  // A quiet (automatic) craft leaves the controls free and installs the same way.
  const quiet=device.guard.command('craft',{count:3},{},{quiet:true});
  assert.equal(device.guard.canTransact(true),true);
  assert.equal((await quiet).count,3);assert.equal(s.ore,ore-13);
  // The next autosave stores the dismantling unchanged.
  await device.guard.sync(true);await device.settle();
  const final=stored('phone');
  assert(!final.gear.some(g=>g.id===spare[0].id));assert.equal(final.gear.length,s.gear.length);assert.equal(final.stones,s.stones);
 });
}finally{
 // Ranking checks queued by the saves above run in the background; let them finish before the database closes.
 await new Promise(resolve=>setTimeout(resolve,2500));
 Date.now=clock;db.close();
}
if(failures){console.log(failures+' growth security check(s) failed');process.exit(1)}
console.log('PASS growth is server-verified: crafting, bag, forge, collection, showcase, slots, runes, guild level, stages, world boss and arena');
