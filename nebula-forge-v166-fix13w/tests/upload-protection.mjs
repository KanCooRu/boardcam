import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests,expectStatus} from './save-worker-fixture.mjs';

// Device uploads: a first record, values only the server issues, and values play raises on the device.
const dir=new URL('../drizzle/',import.meta.url);
const files=readdirSync(dir).filter(name=>name.endsWith('.sql')).sort();
function database(skip){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 for(const name of files)if(name!==skip)db.exec(readFileSync(new URL(name,dir),'utf8'));
 return db;
}
const clock=Date.now;
let now=Date.UTC(2026,10,24,3);Date.now=()=>now;
const HOUR=3600000;
const db=database(),request=saveRequests(db);
const post=(owner,baseRevision,state)=>request(owner,'POST',{baseRevision,data:JSON.stringify(state)});
const name=(owner,label)=>expectStatus(200,request(owner,'POST',{action:'claim',name:label},{path:'/api/nickname'}));
const stored=owner=>JSON.parse(db.prepare('SELECT data FROM player_saves WHERE owner=?').get(owner).data);
const revision=owner=>db.prepare('SELECT revision FROM player_saves WHERE owner=?').get(owner).revision;
const newGame=job=>rankedAction(null,{action:'register',job},now).state;
const command=(owner,path,input)=>request(owner,'POST',input,{path,headers:{'If-Match':String(revision(owner)),'X-Nebula-Request-Id':crypto.randomUUID()}});
async function upload(owner,edit){
 const state=stored(owner);edit(state);now+=6000;
 return {sent:state,saved:JSON.parse((await expectStatus(200,post(owner,revision(owner),state))).body.data)};
}
try{
 await name('honest','정직한기사');await name('forger','조작한기사');
 const honest=newGame('mage');Object.assign(honest,{stage:4,maxStage:4,campaignCleared:3,kills:2,gold:honest.gold+900,nickname:'정직한기사'});
 const first=await expectStatus(200,post('honest',0,honest));
 assert.equal(first.body.data,JSON.stringify(honest));
 // A stage far beyond the character's reach is not a new game's first record: it stops where one enemy still falls in time.
 await name('sprinter','달려온기사');
 const sprint=JSON.parse((await expectStatus(200,post('sprinter',0,{...newGame('mage'),stage:1,maxStage:700,campaignCleared:699}))).body.data);
 assert.ok(sprint.maxStage>=20&&sprint.maxStage<=40&&sprint.campaignCleared<=sprint.maxStage,'reach '+sprint.maxStage);
 // The rest follows an established account: the same character with the campaign's middle content open.
 db.prepare('UPDATE player_saves SET data=? WHERE owner=?').run(JSON.stringify({...honest,stage:52,maxStage:52,campaignCleared:51}),'honest');
 const forged=newGame('archer');
 Object.assign(forged,{gems:9999999,forgeGuards:999,summonTickets:500,nickname:'조작한기사',soundVolume:20});
 for(const weapon of Object.values(forged.weapons))Object.assign(weapon,{plus:25,peakPlus:25});
 const replaced=JSON.parse((await expectStatus(200,post('forger',0,forged))).body.data),plain=newGame('archer');
 assert.deepEqual([replaced.classId,replaced.gems,replaced.forgeGuards||0,replaced.summonTickets,replaced.weapons.archer.plus],
  ['archer',plain.gems,0,plain.summonTickets,0]);
 assert.deepEqual([replaced.nickname,replaced.soundVolume],['조작한기사',20]);
 assert.deepEqual(stored('forger'),replaced);
 console.log('PASS a new game is stored as sent; a first record carrying goods the server never issued restarts with its class and settings');

 // Server-issued wallets do not move on the device. Play-earned ones rise only by their allowance.
 const base=stored('honest');
 const tampered=await upload('honest',s=>{s.petTickets+=10;s.petShards+=500;s.summonTickets+=500;s.rouletteCoins+=300;s.starIron+=100000;s.gold+=5e8;s.level+=900;s.maxStage+=600});
 const got=tampered.saved;
 assert.equal(got.petTickets,base.petTickets);assert.equal(got.petShards,base.petShards);
 // Summon tickets and roulette coins are paid by the server alone (world boss, boss rush, expeditions, missions).
 assert.equal(got.summonTickets,base.summonTickets);assert.equal(got.rouletteCoins,base.rouletteCoins);
 assert.ok(got.starIron>base.starIron&&got.starIron-base.starIron<2000,'starIron '+(got.starIron-base.starIron));
 assert.ok(got.gold>base.gold&&got.gold-base.gold<1e7,'gold '+(got.gold-base.gold));
 assert.ok(got.level-base.level<60&&got.maxStage===base.maxStage,'a stage beyond the reach of this character is not stored');
 const again=await upload('honest',s=>{s.summonTickets+=500;s.starIron+=100000});
 assert.equal(again.saved.summonTickets,got.summonTickets);assert.ok(again.saved.starIron-got.starIron<=1);
 now+=24*HOUR;
 const nextDay=await upload('honest',s=>{s.summonTickets+=500});
 assert.equal(nextDay.saved.summonTickets,again.saved.summonTickets);
 const play=await upload('honest',s=>{s.gold+=5000;s.ore+=40;s.stones+=12;s.kills+=3;s.xp=(s.xp||0)+90});
 assert.deepEqual(play.saved,play.sent);
 // Dismantling gear pays stones and star iron for the items made, and winning new dungeon tiers pays their prizes.
 now+=HOUR;
 // Items are crafted by the server; the device dismantles them and claims exactly their value.
 const batch=(await expectStatus(200,command('honest','/api/forge/craft',{count:30}))).body.result;
 assert.equal(batch.count,30);
 const made=new Set(batch.items.map(g=>g.id)),IRON=[0,0,0,0,0,0,1,2,3,5,8];
 const craft=await upload('honest',s=>{
  const gone=s.gear.filter(g=>made.has(g.id)&&s.equipped[g.p]!==g.id);
  s.gear=s.gear.filter(g=>!gone.includes(g));
  for(const g of gone){s.stones+=(g.r+1)*2+g.plus*3;s.starIron+=IRON[g.r]}
 });
 // The same items cannot be dismantled twice: a second claim falls back on the day's allowance.
 const padded=await upload('honest',s=>{s.starIron+=100000;s.stones+=1e7});
 assert.ok(padded.saved.starIron-craft.saved.starIron<1000&&padded.saved.stones-craft.saved.stones<5e5);
 assert.deepEqual(craft.saved,craft.sent);
 const used=await upload('honest',s=>{s.daily.admissions={...s.daily.admissions,armory:2}});
 const refund=await upload('honest',s=>{s.daily.admissions.armory=0});
 assert.equal(used.saved.daily.admissions.armory,2);assert.equal(refund.saved.daily.admissions.armory,2);
 // Constellation engraving: closed before Hard is in reach, then limited by the star iron the record holds.
 const closed=await upload('honest',s=>{s.constellation=200});
 assert.equal(closed.saved.constellation||0,0);
 await upload('honest',s=>{s.campaignCleared=Math.max(s.campaignCleared,s.maxStage-1)});
 const reach=stored('honest');
 if(reach.campaignCleared>=200){
  const paid=await upload('honest',s=>{s.constellation=200});
  assert.ok(paid.saved.constellation<=Math.floor(reach.starIron/60)+40,'constellation '+paid.saved.constellation);
 }
 // Minigame records sit in the server's ledger: it rolls the furnace itself, and a device cannot cool it by editing the record.
 const lit=await expectStatus(200,command('honest','/api/reward/claim',{source:'furnace',id:'start'}));
 assert.equal(lit.body.result.furnace.runs,1);
 const piece=await expectStatus(200,command('honest','/api/reward/claim',{source:'furnace',id:'large'}));
 assert.ok(piece.body.result.furnace.rolled>=16&&piece.body.result.furnace.rolled<=26,'rolled '+piece.body.result.furnace.rolled);
 const cooled=stored('honest');cooled.economyClaims.furnace.run.heat=0;
 now+=6000;   // past the autosave interval, which is checked before an upload is examined
 await expectStatus(409,post('honest',revision('honest'),cooled));
 const lost=await command('honest','/api/reward/claim',{source:'petBoard',id:stored('honest').day+'/0/a/0/k/'});
 assert.equal(lost.status,422);
 now+=6000;
 await expectStatus(409,post('honest',revision('honest'),{...stored('honest'),gems:stored('honest').gems+1}));
 console.log('PASS tickets, coins and materials stop at their allowance, refill with time, and ordinary play, dismantling and spent entries pass unchanged');
 // Dungeon tiers are won back to back without entries. A long run of new tiers is stored as played,
 // and the gold mine and the armory never store a level past their last one (301 = level 300 cleared).
 // A new character's power reaches only the first tiers; a grown one's run is stored as played.
 const weak=await upload('honest',s=>{s.dungeonLevel=s.dungeonLevel.map(n=>n+150)});
 assert.ok(weak.saved.dungeonLevel.every(n=>n<=5),'tiers '+weak.saved.dungeonLevel);
 await name('veteran','오래된기사');
 const grown=newGame('warrior');
 Object.assign(grown,{stage:52,maxStage:52,campaignCleared:51,level:300,stats:[601,251,201,301,121],relics:grown.relics.map(()=>50),gearSlotLevels:[0,15,15,15,15,15,15],nickname:'오래된기사'});
 grown.gear.forEach(g=>{g.r=10;g.plus=15});for(const k of Object.keys(grown.skills))grown.skills[k]=100;
 for(const w of Object.values(grown.weapons))Object.assign(w,{plus:25,peakPlus:25,grade:10,basic:false});
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run('veteran',1,JSON.stringify(grown),now-10000);
 const climbFrom=stored('veteran').dungeonLevel;
 const climb=await upload('veteran',s=>{s.dungeonLevel=[climbFrom[0]+150,climbFrom[1]+120,climbFrom[2]+200]});
 assert.deepEqual(climb.saved.dungeonLevel,climb.sent.dungeonLevel);
 now+=HOUR;
 const capped=await upload('veteran',s=>{s.dungeonLevel=[380,412,climbFrom[2]+260]});
 assert.deepEqual(capped.saved.dungeonLevel,[301,301,climbFrom[2]+260]);
 console.log('PASS new dungeon tiers are stored as far as the character\'s power reaches; the gold mine and armory stop at level 300');

 // Rewards need their condition in the stored record.
 for(const [source,id] of [['quest',0],['achievement',1],['newbie',0],['orderDaily','patrol'],['chestDaily',4],['orderWeekly','temper']]){
  const before=db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get('honest');
  const denied=await command('honest','/api/reward/claim',{source,id});
  assert.equal(denied.status,422,source+' '+denied.status);
  assert.deepEqual(db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get('honest'),before);
 }
 await upload('honest',s=>{s.kills=Math.max(s.kills,10)});
 const quest=await expectStatus(200,command('honest','/api/reward/claim',{source:'quest',id:0}));
 assert.equal(quest.body.result.rewards.gems,100);
 console.log('PASS quests, achievements, newbie missions, orders and activity chests pay only once earned');

 // Limited-roulette coins: an upload cannot mark missions paid (the server's 'wheelMission' rule settles them),
 // and a padded list is refused as a whole.
 const eventId=Object.keys(stored('honest').costumeEvents||{})[0];
 if(eventId){
  const before=db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get('honest');
  const state=stored('honest');state.maxStage=Math.max(state.maxStage,60);
  state.costumeEvents[eventId].missions.claimed=Array.from({length:400},(_,i)=>i%2?'kills':'not-a-mission-'+i);now+=6000;
  assert.equal((await post('honest',revision('honest'),state)).status,409);
  assert.deepEqual(db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get('honest'),before);
 }
 console.log('PASS a padded mission list buys no limited-roulette spins');

 // The tower ranking records no more floors than the server's own replay of the stored character, plus a small margin.
 const run=(await expectStatus(200,command('honest','/api/trial/start',{}))).body.result;
 now+=25000;
 const finish=(await expectStatus(200,command('honest','/api/trial/finish',{runId:run.runId,score:500999,floors:500}))).body.result;
 const board=db.prepare('SELECT best_score AS score,best_floors AS floors FROM trial_weekly WHERE owner=?').get('honest');
 assert.equal(finish.ranked,true);assert.ok(board.floors>=3&&board.floors<=12,'floors '+board.floors);
 assert.equal(board.score,board.floors*1000+999);assert.equal(finish.bestFloors,board.floors);
 console.log('PASS a tower score beyond the stored character is entered at the reachable floor');

 // Without the allowance table (migration not yet applied) nothing is stored: the pace fails closed.
 const bare=database('0013_progress_limits.sql'),legacy=saveRequests(bare);
 await expectStatus(200,legacy('early','POST',{action:'claim',name:'이전서버'},{path:'/api/nickname'}));
 const early=newGame('warrior');
 await expectStatus(503,legacy('early','POST',{baseRevision:0,data:JSON.stringify(early)}));
 assert.equal(bare.prepare('SELECT COUNT(*) AS n FROM player_saves').get().n,0);
 bare.close();
 console.log('PASS saving waits for the allowance table instead of storing unpaced values');
}finally{Date.now=clock;db.close()}
