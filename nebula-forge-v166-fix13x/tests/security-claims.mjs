import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';

// Reward exploits a device could run by editing its save (security audit 2026-12, part 2B). Every check drives the
// real worker routes on SQLite with the production migrations: a device can only upload a save or send a command.
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db),clock=Date.now;
const DAY=86400000,HOUR=3600000;
let now=Date.UTC(2026,10,24,3);Date.now=()=>now;   // 12:00 in Korea, Tuesday 2026-11-24
const kst=(t=now)=>new Date(Math.floor((t+9*HOUR)/DAY)*DAY).toISOString().slice(0,10);
const week=(t=now)=>{const d=Math.floor((t+9*HOUR)/DAY);return new Date((d-(d+3)%7)*DAY).toISOString().slice(0,10)};
const routes={draw:'/api/draw',forge:'/api/forge/enhance',shop:'/api/shop/buy',claim:'/api/reward/claim'};
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const stored=owner=>JSON.parse(latest(owner).data);
const command=(owner,action,input,opts={})=>request(owner,'POST',input,{path:routes[action],
 headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(latest(owner)?.revision??0)},...opts});
const claim=(owner,source,id,opts)=>command(owner,'claim',{source,id},opts);
const upload=(owner,state)=>{now+=6000;return request(owner,'POST',{baseRevision:latest(owner).revision,data:JSON.stringify(state)})};
async function edit(owner,change){const state=stored(owner);change(state);const r=await upload(owner,state);assert.equal(r.status,200,'upload '+r.status);return stored(owner)}
const ok=async(promise,label='')=>{const r=await promise;assert.equal(r.status,200,label+' '+r.status+' '+(r.body?.error||''));return r};
const refused=async(promise,label='')=>{const r=await promise;assert([400,409,422].includes(r.status),label+' expected a refusal, got '+r.status);return r};
// A new account made through the real routes. The server counts its activity from the first record.
async function join(owner,job='warrior'){
 db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner);
 await ok(request(owner,'POST',{baseRevision:0,data:JSON.stringify(rankedAction(null,{action:'register',job},now).state)}),'first record');
 return stored(owner);
}
// The record the server holds after ordinary play over many days (written directly, never by an upload).
function held(owner,change){const state=stored(owner);change(state);db.prepare('UPDATE player_saves SET data=? WHERE owner=?').run(JSON.stringify(state),owner);return state}
const at=stage=>s=>Object.assign(s,{stage,maxStage:stage,campaignCleared:stage-1});
// A fully grown character: its power reaches the end of the campaign and of the dungeons.
function grow(s){
 Object.assign(s,{level:300,stats:[601,251,201,301,121],relics:s.relics.map(()=>50),gearSlotLevels:[0,15,15,15,15,15,15]});
 s.gear.forEach(g=>{g.r=10;g.plus=15});for(const k of Object.keys(s.skills))s.skills[k]=100;
 for(const w of Object.values(s.weapons))Object.assign(w,{plus:25,peakPlus:25,grade:10,basic:false});
}
const page=(period,count,tier=0)=>({period,tier,count:{...count},claimed:{},chests:{}});
const everyOrder={kills:99999,waves:99999,skill:99999,volley:99999,healer:99999,guard:99999,fieldOre:99999,crafted:99999,dungeon:999,bossHits:99999,bosses:999,
 weaponForge:99,perfectHit:99,arena:99,worldBoss:99,dispatchDays:9};
let failures=0;
async function check(name,fn){
 try{await fn();console.log('PASS',name)}
 catch(error){failures++;console.log('FAIL',name,'-',String(error?.message||error).split('\n')[0].slice(0,240))}
}

try{
 // M1: missions are judged from what the server counted, not from the device's counters.
 await check('M1 mission counters written on the device earn no order, chest or season mission',async()=>{
  await join('orders');held('orders',at(61));
  const forged=await edit('orders',s=>{s.day=kst();s.adventureOrders={daily:page(kst(),everyOrder),weekly:page(week(),everyOrder)};
   s.daily={...s.daily,kills:99999,crafted:999,dungeons:99,upgrades:999}});
  assert.equal(forged.adventureOrders.daily.count.kills,99999,'the forged counters were stored');
  for(const [source,id] of [['orderDaily','patrol'],['orderDaily','guard'],['orderDaily','study'],['orderDaily','forgePay'],['orderDaily','temper'],
   ['orderWeekly','huntPay'],['orderWeekly','ruins'],['orderWeekly','guard'],['orderWeekly','raid'],['orderWeekly','patrol'],['passMission','daily:kills'],['passMission','daily:crafted'],['passMission','daily:upgrades']])
   await refused(claim('orders',source,id),source+'/'+id);
  // Orders marked paid on the device open no activity chest.
  await edit('orders',s=>{for(const kind of ['daily','weekly'])for(const id of ['temper','patrol','forgePay','anvil','supply','volley','ruins','dungeonPay','guard','hunt','study','huntPay','trainingPay','raid'])s.adventureOrders[kind].claimed[id]=true});
  for(const [source,id] of [['chestDaily',0],['chestDaily',4],['chestWeekly',4]])await refused(claim('orders',source,id),source+'/'+id);
  assert.equal(stored('orders').gems,forged.gems,'no diamonds were paid');
 });
 await check('M1 honest play is counted from uploads and paid once',async()=>{
  await join('player');held('player',at(61));
  await edit('player',s=>{s.day=kst();s.kills+=400;s.daily={...s.daily,kills:400};s.adventureOrders={daily:page(kst(),{kills:400,waves:60}),weekly:page(week(),{kills:400})}});
  const gems=stored('player').gems;
  const paid=await ok(claim('player','orderDaily','patrol'),'patrol');
  assert.equal(JSON.parse(paid.body.data).gems,gems+20);
  await refused(claim('player','orderDaily','patrol'),'twice');
  await ok(claim('player','orderDaily','guard'),'waves');
  await ok(claim('player','chestDaily',0),'first chest');await ok(claim('player','chestDaily',1),'second chest');
  await refused(claim('player','chestDaily',2),'third chest needs three orders');
  const mission=await ok(claim('player','passMission','daily:kills'),'season mission');
  assert.deepEqual([mission.body.result.points,mission.body.result.coins],[10,5]);
  const after=JSON.parse(mission.body.data);assert.equal(after.passCoins,(stored('orders').passCoins||0)+5);
  await refused(claim('player','passMission','daily:kills'),'season mission twice');
  // A device that marks the season mission unpaid and adds the points itself gains nothing.
  const again=await edit('player',s=>{s.daily.claimed={};s.season.points+=300;s.passCoins+=40});
  assert.deepEqual([again.season.points,again.passCoins],[after.season.points,after.passCoins]);
  await refused(claim('player','passMission','daily:kills'),'after clearing the device flag');
 });
 await check('M1 the mission tier is the server\'s: lowering it on the device does not lower the goals',async()=>{
  await join('tier');held('tier',s=>{at(700)(s);grow(s)});
  now+=DAY;   // the tier of a day is the stage on record when that day began
  await edit('tier',s=>{s.day=kst();s.kills+=250;s.adventureOrders={daily:page(kst(),{kills:250},0),weekly:page(week(),{kills:250},0)}});
  await refused(claim('tier','orderDaily','patrol'),'250 kills against the stage-600 goal of 340');
  await edit('tier',s=>{s.kills+=120;s.adventureOrders.daily.count.kills=370;s.adventureOrders.daily.tier=0});
  const paid=await ok(claim('tier','orderDaily','patrol'));
  assert.equal(JSON.parse(paid.body.data).adventureOrders.daily.tier,2);
 });
 await check('M1 beginner missions ignore device completion marks and device attendance',async()=>{
  await join('newbie');held('newbie',at(31));
  const before=await edit('newbie',s=>{s.eventClaims={...s.eventClaims,newbie0:true,newbie1:true,newbie2:true,newbie3:true,newbie4:true,newbie5:true,newbie6:true};s.attendance=7});
  for(const id of [0,1,2,3,5,6])await refused(claim('newbie','newbie',id),'newbie '+id);
  assert.equal(stored('newbie').gems,before.gems);
 });
 await check('M1 items are made by the server: a forged craft count is not stored and earns no craft reward',async()=>{
  const start=await join('crafter');
  // An upload cannot raise the craft count (see tests/security-growth.mjs), so no craft mission follows from it.
  const got=await edit('crafter',s=>{s.day=kst();s.crafted+=1000000;s.daily={...s.daily,crafted:999}});
  assert.equal(got.crafted,start.crafted);
  await refused(claim('crafter','passMission','daily:crafted'),'forged craft mission');
  // Items made by the craft command are counted by the server and pay the mission once.
  held('crafter',s=>{s.daily.crafted=0});
  const made=(await ok(request('crafter','POST',{count:100},{path:'/api/forge/craft',headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(latest('crafter').revision)}}),'craft')).body.result;
  assert.equal(made.count,100);assert.equal(stored('crafter').crafted,start.crafted+100);
  const points=stored('crafter').season.points||0;
  await ok(claim('crafter','passMission','daily:crafted'),'craft mission');
  assert.ok(stored('crafter').season.points>points,'the mission paid');
  await refused(claim('crafter','passMission','daily:crafted'),'craft mission twice');
 });
 await check('M1 a forged discovery list pays no collection diamonds',async()=>{
  await join('collector');held('collector',at(61));
  const before=await edit('collector',s=>{for(let p=0;p<7;p++)for(let r=0;r<11;r++)s.unlocked[p+'_'+r]=true});
  for(let p=0;p<7;p++)await refused(claim('collector','collection',p),'collection '+p);
  await refused(claim('collector','achievement',8),'collector achievement');
  assert.equal(stored('collector').gems,before.gems);
 });

 // M2: the nightmare tour needs the campaign the server has on record and a character that can fight it.
 const LIMIT=rankedAction(null,{action:'campaignLimit'},now);
 await check('M2 a device cannot mark the nightmare tour finished',async()=>{
  await join('tour');held('tour',at(61));
  const before=await edit('tour',s=>{s.campaignCompleted=true;s.nightmareTour={step:10,rounds:0,day:''};s.maxStage=99999;s.campaignCleared=99999;s.kills+=50});
  assert.ok(before.campaignCleared<200,'the campaign is not stored as cleared: '+before.campaignCleared);
  await refused(claim('tour','nightmare',1));
  assert.equal(stored('tour').gems,before.gems);
  // Even with every stage on record (written in over time), a character that cannot fight the tour's bosses is not paid.
  await join('tourist');held('tourist',s=>{at(LIMIT)(s);s.campaignCleared=LIMIT;s.campaignCompleted=true});
  const weak=await edit('tourist',s=>{s.nightmareTour={step:10,rounds:0,day:''};s.kills+=50});
  await refused(claim('tourist','nightmare',1),'a new character at the last stage');
  assert.equal(stored('tourist').gems,weak.gems);
 });
 await check('M2 a finished tour is paid once a server day to a character that can fight it',async()=>{
  // A real account that finished Nightmare (the stage-1,200 evidence record).
  const veteran=JSON.parse(readFileSync(new URL('./evidence/player-stage1200-v9.json',import.meta.url),'utf8'));
  await join('pilgrim',veteran.classId);held('pilgrim',s=>{for(const key of Object.keys(s))delete s[key];Object.assign(s,veteran,{day:kst()});delete s.economyClaims});
  const before=await edit('pilgrim',s=>{s.nightmareTour={step:10,rounds:0,day:''};s.kills+=50});
  const paid=await ok(claim('pilgrim','nightmare',1));
  assert.equal(JSON.parse(paid.body.data).gems,before.gems+200);
  await edit('pilgrim',s=>{s.nightmareTour={step:10,rounds:1,day:''};s.kills+=50});
  await refused(claim('pilgrim','nightmare',2),'twice in a day after clearing the device date');
  now+=DAY;await edit('pilgrim',s=>{s.day=kst();s.kills+=50});
  await ok(claim('pilgrim','nightmare',2),'the next day');
 });

 // M3: an edited save takes nothing from the server-paid wallets, and its stages follow its character.
 await check('M3 tickets, coins, season points and entry passes cannot be added by an upload',async()=>{
  await join('idle');const base=held('idle',s=>{at(300)(s);s.onlineTest={version:1,...(s.onlineTest||{}),guildCoins:10,worldBossCoins:10,raidCoins:10,arenaCoins:10}});
  const got=await edit('idle',s=>{s.summonTickets+=22;s.rouletteCoins+=4;s.passCoins+=40;s.season.points+=300;
   for(const key of ['goldPass','armoryPass','libraryPass','minePass','rushPass','arenaPass'])s[key]=(s[key]||0)+4;
   for(const key of ['guildCoins','worldBossCoins','raidCoins','arenaCoins'])s.onlineTest[key]+=500});
  assert.deepEqual([got.summonTickets,got.rouletteCoins,got.passCoins,got.season.points],[base.summonTickets,base.rouletteCoins,base.passCoins,base.season.points]);
  for(const key of ['goldPass','armoryPass','libraryPass','minePass','rushPass','arenaPass'])assert.equal(got[key]||0,base[key]||0,key);
  for(const key of ['guildCoins','worldBossCoins','raidCoins','arenaCoins'])assert.equal(got.onlineTest[key],10,key);
  now+=DAY;
  const later=await edit('idle',s=>{s.summonTickets+=22;s.rouletteCoins+=4;s.passCoins+=40;s.rushPass=(s.rushPass||0)+4});
  assert.deepEqual([later.summonTickets,later.rouletteCoins,later.passCoins,later.rushPass||0],[base.summonTickets,base.rouletteCoins,base.passCoins,base.rushPass||0],'a day later');
 });
 await check('M3 stages and dungeon tiers stop at the character\'s reach',async()=>{
  const start=await join('sprinter');
  const got=await edit('sprinter',s=>{s.maxStage=700;s.campaignCleared=699;s.dungeonLevel=[300,300,300]});
  assert.ok(got.maxStage<=40&&got.campaignCleared<=40,'stage '+got.maxStage);
  assert.ok(got.dungeonLevel.every(n=>n<=5),'tiers '+got.dungeonLevel);
  assert.ok(got.gold-start.gold<5e6,'first-win prizes '+(got.gold-start.gold));
 });
 await check('M3 gold follows the character\'s clear speed, not the stage written in the save',async()=>{
  await join('slow');held('slow',at(300));
  await join('fast');held('fast',s=>{at(300)(s);grow(s)});
  now+=3*HOUR;   // allowances refill with the server's clock
  const gain=async owner=>{const had=stored(owner),got=await edit(owner,s=>{s.gold+=1e15;s.ore+=1e9});return [got.gold-had.gold,got.ore-had.ore]};
  const slow=await gain('slow'),fast=await gain('fast');
  assert.ok(fast[0]>0&&slow[0]<fast[0]&&slow[1]*3<fast[1],'slow '+slow+' fast '+fast);
 });

 // L1: a rewarded ad is started by the server and paid only after it can have run.
 await check('L1 an ad reward needs a server-started ad and its running time; the daily cap is the ledger\'s',async()=>{
  await join('viewer');
  const gems=stored('viewer').gems;
  await ok(claim('viewer','shopDaily','gems'));
  await refused(claim('viewer','shopAd','gems:1'),'no ad was started');
  const started=await ok(claim('viewer','shopAdStart','gems:1'));
  assert.match(started.body.result.ad.nonce,/^[0-9a-f]{32}$/);
  await refused(claim('viewer','shopAd','gems:1'),'the ad has not run yet');
  now+=1000;await refused(claim('viewer','shopAd','gems:1'),'one second');
  now+=2500;await ok(claim('viewer','shopAd','gems:1'));
  await refused(claim('viewer','shopAd','gems:1'),'the same ad twice');
  await refused(claim('viewer','shopAd','gems:2'),'the second ad was not started');
  // Clearing the device's counter does not reopen the first ad.
  await edit('viewer',s=>{s.daily.giftAds={gems:0}});
  await refused(claim('viewer','shopAdStart','gems:1'),'restart the first ad');
  await ok(claim('viewer','shopAdStart','gems:2'));now+=3000;await ok(claim('viewer','shopAd','gems:2'));
  await refused(claim('viewer','shopAdStart','gems:3'),'a third ad');await refused(claim('viewer','shopAdStart','gems:2'),'the second ad again');
  assert.equal(stored('viewer').gems,gems+90);
 });

 // L4: a snapshot from the retired backup store is not promoted unchecked.
 await check('L4 a forged legacy backup does not become the account\'s record',async()=>{
  db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run('backup','backup','backup');
  const plain=rankedAction(null,{action:'register',job:'archer'},now).state,forged=structuredClone(plain);
  Object.assign(forged,{gems:9999999,forgeGuards:999,nickname:'backup'});for(const w of Object.values(forged.weapons))Object.assign(w,{plus:25,peakPlus:25});
  db.prepare('INSERT INTO account_backups(owner,revision,request_id,updated_at,snapshot) VALUES(?,?,?,?,?)').run('backup',3,'forged-backup-1',now-1000,JSON.stringify(forged));
  const got=JSON.parse((await ok(request('backup'))).body.data);
  assert.deepEqual([got.gems,got.forgeGuards||0,got.weapons.archer.plus,got.classId,got.nickname],[plain.gems,0,0,'archer','backup']);
  assert.deepEqual(stored('backup'),got);
 });

 // L5: time away, journeys and their rewards run on the server's clock.
 await check('L5 a device clock cannot bank a day of offline rewards in seconds',async()=>{
  await join('sleeper');held('sleeper',at(61));
  const got=await edit('sleeper',s=>{s.offlineRewards={seconds:86400,gold:1e12,ore:1e6,xp:1e9}});
  assert.ok(got.offlineRewards.gold<1e6&&got.offlineRewards.ore<=3&&got.offlineRewards.xp<=30&&got.offlineRewards.seconds<=120,JSON.stringify(got.offlineRewards));
  // Eight hours later the server's own clock allows the bank, and collecting it is not trimmed.
  now+=8*HOUR;
  const banked=await edit('sleeper',s=>{s.offlineRewards={seconds:28800,gold:got.offlineRewards.gold,ore:got.offlineRewards.ore+480,xp:got.offlineRewards.xp+5760}});
  assert.equal(banked.offlineRewards.ore,got.offlineRewards.ore+480);assert.equal(banked.offlineRewards.xp,got.offlineRewards.xp+5760);
  const collected=await edit('sleeper',s=>{s.ore+=s.offlineRewards.ore;s.offlineRewards={seconds:0,gold:0,ore:0,xp:0}});
  assert.equal(collected.ore,banked.ore+banked.offlineRewards.ore);
 });
 await check('L5 an expedition leaves and returns on the server\'s clock',async()=>{
  await join('scout');held('scout',at(61));
  // A journey the device wrote itself (already "finished") is not one the server sent.
  await edit('scout',s=>{s.expeditions[1]={region:1,start:0,end:1,hours:16}});
  await refused(claim('scout','expedition',1),'a device-written journey');
  const coins=stored('scout').rouletteCoins;
  const sent=await ok(claim('scout','expeditionSend',2),'send');
  assert.equal(sent.body.result.expedition.end,now+24*HOUR);
  await refused(claim('scout','expeditionSend',2),'already away');
  await refused(claim('scout','expedition',2),'at once');
  await edit('scout',s=>{s.expeditions[2].end=1});
  await refused(claim('scout','expedition',2),'after the device moved the return time');
  now+=23*HOUR;await refused(claim('scout','expedition',2),'an hour early');
  now+=HOUR;const back=await ok(claim('scout','expedition',2),'return');
  assert.deepEqual(back.body.result.rewards,{relicShards:60,stones:150,rouletteCoins:2});
  assert.equal(stored('scout').rouletteCoins,coins+2);
  await refused(claim('scout','expedition',2),'twice');
 });

 // L6: the recruiting hands of the board game are seeded by a number the server deals.
 await check('L6 the board game refuses a recruiting seed the device picked',async()=>{
  await join('tactician');held('tactician',at(300));
  const day=kst();
  const own=await refused(claim('tactician','petBoard',day+'/0/zz/0/k/'),'device seed');
  assert.match(own.body.error,/다시 열어/);
  const deal=await ok(claim('tactician','petBoardDeal',day));
  assert.match(deal.body.result.salt,/^[0-9a-z]{1,3}$/);
  assert.equal((await ok(claim('tactician','petBoardDeal',day))).body.result.salt,deal.body.result.salt,'asking again deals the same number');
  const other=deal.body.result.salt==='zz'?'zy':'zz';
  assert.match((await refused(claim('tactician','petBoard',day+'/0/'+other+'/0/k/'))).body.error,/다시 열어/);
  // With the dealt number the claim reaches the replay (and this empty formation loses it).
  assert.doesNotMatch((await refused(claim('tactician','petBoard',day+'/0/'+deal.body.result.salt+'/0/k/'))).body.error,/다시 열어/);
 });

 // The haven coin shops, the party raid and the guild mission are settled by the server.
 await check('haven coins buy on the server, within its own daily limits',async()=>{
  await join('trader');held('trader',s=>{at(300)(s);s.onlineTest={version:1,...(s.onlineTest||{}),guildCoins:110}});
  const ore=stored('trader').ore;
  const bought=await ok(command('trader','shop',{itemId:'town-guild-ore'}));
  const after=JSON.parse(bought.body.data);assert.deepEqual([after.ore,after.onlineTest.guildCoins],[ore+20,70]);
  await refused(command('trader','shop',{itemId:'town-guild-ore'}),'daily limit');
  // Clearing the device's purchase record does not reopen the limit, and coins cannot be written in.
  await edit('trader',s=>{s.onlineTest.daily.shopPurchases={};s.onlineTest.daily.shop=false;s.onlineTest.guildCoins+=5000});
  assert.equal(stored('trader').onlineTest.guildCoins,70);
  await refused(command('trader','shop',{itemId:'town-guild-ore'}),'daily limit after a device edit');
  await ok(command('trader','shop',{itemId:'town-guild-stones'}));await ok(command('trader','shop',{itemId:'town-guild-stones'}));
  await refused(command('trader','shop',{itemId:'town-guild-stones'}),'third pack');
  await refused(command('trader','shop',{itemId:'town-raid-ore'}),'no raid coins');
  await refused(command('trader','shop',{itemId:'town-nothing'}),'unknown item');
 });
 await check('the party raid pays on the server, a raid at a time; the guild mission needs a guild',async()=>{
  await join('raider');held('raider',at(300));
  const first=await ok(claim('raider','partyRaid','clear'));
  assert.deepEqual([first.body.result.rewards,first.body.result.raidCoins],[{gold:800,stones:15},30]);
  await refused(claim('raider','partyRaid','clear'),'at once');
  now+=10000;await refused(claim('raider','partyRaid','clear'),'before the soonest fall');
  now+=10000;await ok(claim('raider','partyRaid','clear'));
  assert.equal(stored('raider').onlineTest.raidCoins,60);
  await edit('raider',s=>{s.onlineTest.guild='별빛 기사단';s.onlineTest.daily={...s.onlineTest.daily,waves:99,volley:99,dungeon:99,arena:9,raid:3}});
  await refused(claim('raider','guildMission','daily'),'not a guild member');
 });

 // Sweep: malformed ids, replays and other accounts' receipts.
 await check('malformed reward ids are refused without an error or a payment',async()=>{
  await join('fuzzer');held('fuzzer',at(300));
  const before=latest('fuzzer');
  const ids=[-1,1.5,1e308,'-1','1.5','NaN','Infinity','__proto__','constructor','toString','hasOwnProperty','9'.repeat(400),'0x10','1e3',' 1','all','pending','daily:__proto__','weekly:constructor',kst()+'/1',kst()+'/0/a/0/k/'];
  const sources=['level','quest','achievement','newbie','collection','orderDaily','orderWeekly','chestDaily','chestWeekly','growthPass','seasonPass','trialFloor','nightmare','mail',
   'wheelMission','shopAd','shopAdStart','passMission','expeditionSend','expedition','partyRaid','guildMission','petBoard','rush','worldBoss','rushEntry','attendance','unknown'];
  const allowed=new Set(['rushEntry/'+kst()+'/1','attendance/pending','monthlyAttendance/pending','growthPass/all']);
  for(const source of sources)for(const id of ids){
   if(allowed.has(source+'/'+id))continue;
   const r=await claim('fuzzer',source,id);
   assert.ok([400,409,422].includes(r.status),source+' '+JSON.stringify(id)+' -> '+r.status);
  }
  for(const body of [{source:'quest',id:null},{source:'quest',id:{}},{source:'quest',id:[0]},{source:'quest',id:true},{source:'quest'},{source:['quest'],id:0},{source:'quest',id:0,extra:1}])
   assert.equal((await command('fuzzer','claim',body)).status,400,JSON.stringify(body));
  for(const itemId of ['town-','town-__proto__','town-constructor','passcoin-ore--30','exchange-ore-NaN','gold-box--1'])await refused(command('fuzzer','shop',{itemId}),itemId);
  assert.deepEqual(latest('fuzzer'),before,'nothing was stored');
 });
 await check('a reward is paid once: the same request replays its receipt, a new request is refused',async()=>{
  await join('repeat');
  const gems=stored('repeat').gems,id=crypto.randomUUID();
  const send=()=>request('repeat','POST',{source:'guide',id:'first'},{path:routes.claim,headers:{'X-Nebula-Request-Id':id}});
  const first=await ok(send()),second=await ok(send());
  assert.deepEqual(second.body.result,first.body.result);
  await refused(claim('repeat','guide','first'),'a new request for the same reward');
  assert.equal(stored('repeat').gems,gems+150);
  // The receipt of one account is nothing to another.
  await join('other');
  const reuse=await request('other','POST',{source:'guide',id:'first'},{path:routes.claim,headers:{'X-Nebula-Request-Id':id}});
  assert.equal(reuse.status,200);assert.equal(stored('other').gems,gems+150);assert.equal(stored('repeat').gems,gems+150);
  held('repeat',s=>{at(300)(s);s.pendingEconomyRuns={rush:{[kst()+'/1']:{day:kst(),attempt:1,bosses:10}}}});
  await refused(claim('other','rush',kst()+'/1'),'another account\'s run');
  await refused(claim('repeat','rush',kst()+'/1'),'a run the server never admitted');
 });
}finally{Date.now=clock;db.close()}
if(failures){console.error(failures+' check(s) failed');process.exit(1)}
console.log('PASS security claims');
