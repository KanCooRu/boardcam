const assert=require('node:assert/strict');
const {run}=require('./harness.cjs');
require('./arena-account.cjs');
function scenario(name,fn){
 run("s=starter();s.classId='warrior';s.autoEquip=false;dungeonRun=null;challengeResult=null;view='';tab='';resetDay()");
 assert.equal(run('('+fn.toString()+')()'),true,name);
 console.log('PASS',name);
}
scenario('new stage clears preserve quota; failures take daily entries then the matching extra ticket',()=>{
 s.maxStage=31;
 const starts={gold:()=>startDungeon(0),armory:()=>startDungeon(1),library:()=>startDungeon(2)};
 for(const [key,start] of Object.entries(starts)){
  const stock=ENTRY_PASSES[key].resource;s[stock]=1;
  for(let loss=0;loss<4;loss++){
   for(const win of [true,false]){
    start();const run=dungeonRun;if(!run)return false;
    start();if(dungeonRun!==run||entryAvailability(key).free!==Math.max(0,3-loss)||s[stock]!==1)return false;
    finishDungeon(win);finishDungeon(win);
    if(entryAvailability(key).free!==Math.max(0,3-loss-Number(!win))||s[stock]!==Number(loss<3||win))return false;
   }
  }
  start();if(dungeonRun)return false;
  if(!dungeonEntryState(key).disabled)return false;
 }
 s.minePass=1;
 for(let i=0;i<4;i++){startMine();if(!s.mineRun)return false;s.mineRun.end=Date.now()-1;claimMine()}
 return !s.minePass&&entryAvailability('mine').free===0&&!dungeonEntryState('explore').disabled;
});
scenario('material dungeon replays pay full rewards and charge once at settlement',()=>{
 s.maxStage=6;
 for(const [i,key] of MATERIAL_ENTRIES.entries()){
  const pass=ENTRY_PASSES[key].resource;
  s[pass]=1;
  const payout=materialDungeonLoot(i,1);
  function clear(used,stock){
   const before=Object.keys(payout).map(k=>s[k]);
   const free=entryAvailability(key).free;
   const extras=s[pass];
   startDungeon(i);
   if(!dungeonRun||entryAvailability(key).free!==free||s[pass]!==extras)return false;
   finishDungeon(true);finishDungeon(true);
   return entryAvailability(key).free===3-used&&s[pass]===stock&&
    Object.entries(payout).every(([k,v],index)=>challengeResult.rewards[k]===v&&s[k]===before[index]+v);
  }
  if((tab=key,dungeonEntryPopup()).includes('입장권 1장 사용')||!clear(0,1)||s.dungeonLevel[i]!==2)return false;
  for(let attempt=1;attempt<=4;attempt++){
   selectDifficulty(i,-1);
   if(!(tab=key,dungeonEntryPopup()).includes('입장권 1장 사용')||!clear(Math.min(attempt,3),Number(attempt<4)))return false;
  }
  startDungeon(i);
  if(dungeonRun||!dungeonEntryState(key).disabled)return false;
 }
 return true;
});
scenario('the selected tier is classified only when the battle begins',()=>{
 s.maxStage=6;
 startDungeon(0);
 if(dungeonRun.replay!==false)return false;
 s.dungeonLevel[0]=2;
 finishDungeon(true);
 selectDifficulty(0,-1);startDungeon(0);
 if(dungeonRun.replay!==true||entryAvailability('gold').free!==3)return false;
 s.dungeonLevel[0]=1;
 finishDungeon(true);
 return entryAvailability('gold').free===2;
});
scenario('failed and abandoned material replays charge exactly once without loot',()=>{
 s.maxStage=6;
 for(const [i,key] of MATERIAL_ENTRIES.entries()){
  s.dungeonLevel[i]=2;s.dungeonSelected[i]=1;
  const before=s.dungeonWins[i];
  startDungeon(i);finishDungeon(false);finishDungeon(false);
  if(challengeResult.win||Object.keys(challengeResult.rewards).length||entryAvailability(key).free!==2)return false;
  startDungeon(i);askDungeonExit();confirmDungeonExit();confirmDungeonExit();
  if(!challengeResult.abandoned||challengeResult.win||Object.keys(challengeResult.rewards).length||
     entryAvailability(key).free!==1||s.dungeonWins[i]!==before)return false;
 }
 return true;
});
scenario('rush charges once at entry, including retries, exits, failure and refresh',()=>{
 s.maxStage=31;
 s.rushPass=1;s.towerPass=2;
 const startingTickets=s.summonTickets;
 startRush();startRush();
 if(!dungeonRun||entryAvailability('rush').free!==2||s.rushPass!==1)return false;
 dungeonRun.bosses=1;finishDungeon(false);finishDungeon(false);
 if(!challengeResult.win||s.summonTickets!==startingTickets+1||entryAvailability('rush').free!==2)return false;
 if(!continueDungeonResult()||continueDungeonResult()||entryAvailability('rush').free!==1)return false;
 askDungeonExit();
 if(!EXTRA_POPUPS.dungeonExit[1]().includes('이미 사용'))return false;
 confirmDungeonExit();confirmDungeonExit();
 if(!challengeResult.abandoned||s.summonTickets!==startingTickets+1||entryAvailability('rush').free!==1)return false;
 startRush();finishDungeon(false);
 if(challengeResult.win||challengeResult.rewards.summonTickets!==1||entryAvailability('rush').free!==0||s.rushPass!==1)return false;
 startRush();startRush();
 if(!dungeonRun||s.rushPass!==0||s.towerPass!==2)return false;
 // Reload during an active paid battle: the saved entry must already be spent.
 const persisted=JSON.parse(localStorage.getItem(saveTarget()));dungeonRun=null;s=migrate(persisted);
 startRush();return !dungeonRun&&dungeonEntryState('rush').disabled&&s.rushPass===0&&s.towerPass===2;
});
scenario('rush consumes the entry on the day it started',()=>{
 s.maxStage=31;
 s.rushPass=1;s.daily.admissions.rush=3;
 startRush();if(!dungeonRun||s.rushPass!==0)return false;
 s.day='1999-01-01';resetDay();finishDungeon(false);
 return entryAvailability('rush').free===3&&s.rushPass===0;
});
scenario('six current tickets are sold and awarded once via attendance; retired stock survives reload',()=>{
 s.maxStage=41;
 s.towerPass=9;s.gems=300;const pngs=new Set();const o=onlineState();o.guildCoins=o.worldBossCoins=o.arenaCoins=1000;
 if(RESOURCE_NAMES.tickets!=='입장권 6종 묶음'||admissionShopCards().includes('무한의 탑')||
    TOWN_SHOP_ITEMS.some(item=>item.id==='pass-towerPass'))return false;
 if(buyAdmissionPass('tower')||OnlineService.command('townExchange',{id:'pass-towerPass'}).ok)return false;
 if(s.gems!==300||o.worldBossCoins!==1000||s.towerPass!==9)return false;
 for(const [key,entry] of Object.entries(ENTRY_PASSES)){
  if(!admissionShopCards().includes('buyAdmissionPass(\''+key+'\')'))return false;
  if(!buyAdmissionPass(key)||s[entry.resource]!==1)return false;
  pngs.add(art(entry.resource));
  const item=TOWN_SHOP_ITEMS.find(x=>x.id==='pass-'+entry.resource),wallet=HAVEN_COINS[entry.market].key,before=o[wallet];
  const out=OnlineService.command('townExchange',{id:item.id});
  if(!out.ok||s[entry.resource]!==2||o[wallet]!==before-40||item.reward[entry.resource]!==1)return false;
 }
 if(pngs.size!==6||s.gems||buyAdmissionPass('arena')||buyAdmissionPass('unknown'))return false;
 s.attendance=5;s.lastAttendance='';claimAttendance();claimAttendance();
 s=migrate(JSON.parse(JSON.stringify(s)));
 return s.towerPass===9&&Object.values(ENTRY_PASSES).every(x=>s[x.resource]===4);
});
scenario('account rules reject the retired shop ID and credit only active attendance tickets',()=>{
 s.gems=1000;s.towerPass=5;s.attendance=5;
 const now=Date.now(),day=koreaDayNumber(now);
 s.lastAttendance=attendanceDay(day-1);s.attendanceBook={last:attendanceDay(day),pending:1};
 try{runEconomyRule(s,'shop',{itemId:'pass-towerPass'},Math.random,now);return false}
 catch(error){if(!error.message.includes('상품'))return false}
 // The account server passes its own visit days for today.
 const receipt=runEconomyRule(s,'claim',{source:'attendance',id:'pending'},Math.random,now,{attendance:{visits:[attendanceDay(day)],first:attendanceDay(day),legacy:false}});
 return receipt.rewards.tickets===2&&s.gems===1000&&s.towerPass===5&&
  Object.values(ENTRY_PASSES).every(({resource})=>s[resource]===2);
});
scenario('legacy stock migration, reload, next-day replenishment and no inventory expiry',()=>{
 s.maxStage=6;
 const raw=JSON.parse(JSON.stringify(s));delete raw.admissionVersion;delete raw.daily.admissions;
 raw.daily.rush=2;raw.tickets=[4,1,0];raw.mineTickets=5;
 s=migrate(raw);if(s.goldPass!==4||s.armoryPass!==1||s.libraryPass||s.minePass!==5||entryAvailability('rush').free!==1)return false;
 startDungeon(1);finishDungeon(false);s=migrate(JSON.parse(JSON.stringify(s)));
 if(entryAvailability('armory').free!==2||s.goldPass!==4||s.minePass!==5)return false;
 s.day='1999-05-01';resetDay();s=migrate(JSON.parse(JSON.stringify(s)));
 return entryAvailability('rush').free===3&&entryAvailability('armory').free===3&&s.armoryPass===1&&s.goldPass===4&&s.minePass===5;
});
scenario('arena validates its opponent before charging, pays only successful commands and permits a single extra entry',()=>{
 s.maxStage=41;
 simulateArena=()=>({won:true,events:[]});
 s.arenaPass=1;const gold=s.gold;
 for(let i=0;i<5;i++)if(!OnlineService.command('arena',{id:'peer-arena_b'}).ok||s.arenaPass!==1)return false;
 if(OnlineService.command('arena',{id:'rookie'}).ok||OnlineService.command('arena',{id:'unknown'}).ok||s.arenaPass!==1||s.gold!==gold+5000)return false;
 const before=onlineState().arenaCoins;
 view='online';tab='arena';if(!enterArenaOpponent('peer-arena_b')||s.arenaPass!==0||s.gold!==gold+6000||
  onlineState().arenaCoins!==before+20||enterArenaOpponent('peer-arena_b'))return false;
 if(OnlineService.command('arena',{id:'peer-arena_b'}).ok||onlineState().daily.arena!==5)return false;
 s.arenaPass=2;const o=onlineState();o.day='2000-01-01';onlineState();
 simulateArena=()=>({won:false,events:[]});const loss=OnlineService.command('arena',{id:'peer-arena_b'});
 return loss.ok&&loss.rewards.gold===100&&s.arenaPass===2&&onlineState().daily.arena===1;
});
scenario('each shop sells three of every pass independently, including after reload',()=>{
 s.maxStage=41;
 s.gems=3000;
 const o=onlineState();o.guildCoins=o.worldBossCoins=o.arenaCoins=1000;
 screenTab='exchange';
 for(const [i,[key,entry]] of Object.entries(ENTRY_PASSES).entries()){
  const wallet=HAVEN_COINS[entry.market].key,coins=o[wallet],gems=s.gems;
  const diamond=()=>buyAdmissionPass(key),haven=()=>exchangeHavenItem(entry.shopId);
  const [first,second]=i%2?[diamond,haven]:[haven,diamond];
  if(!first()||!first()||!first()||first())return false;
  if(!second()||!second()||!second()||second())return false;
  if(s[entry.resource]!==6||o[wallet]!==coins-120||s.gems!==gems-150)return false;
  const shopCard=shopScreen().split('<div class="shelf-cell">').find(card=>card.includes("buyAdmissionPass('"+key+"')"));
  tab=entry.market;
  const havenCard=EXTRA_POPUPS.havenShop[1]().split('<div class="shelf-cell">').find(card=>card.includes("exchangeHavenItem('"+entry.shopId+"')"));
  if(!shopCard?.includes('<i class="shelf-badge">0/3</i>')||!shopCard.includes('disabled>구매 완료'))return false;
  if(!havenCard?.includes('<i class="shelf-badge">0/3</i>')||!havenCard.includes('disabled>교환 완료'))return false;
 }
 s=migrate(JSON.parse(localStorage.getItem(saveTarget())));
 return Object.entries(ENTRY_PASSES).every(([key,e])=>s[e.resource]===6&&!buyAdmissionPass(key)&&!exchangeHavenItem(e.shopId));
});
scenario('shared purchases reset once, other exchanges stay recorded and both limits renew at 09:00 KST',()=>{
 s.maxStage=41;
 const RealDate=Date;
 let clock=RealDate.parse('2026-11-18T23:59:59Z');
 Date=class extends RealDate{
  constructor(...args){super(...(args.length?args:[clock]))}
  static now(){return clock}
 };
 try{
  const o=onlineState(),id='pass-goldPass';
  delete o.daily.diamondPassPurchases;
  o.daily.shopPurchases[id]=3;o.daily.shopPurchases['boss-shards']=1;
  s.goldPass=3;s.gems=49;o.guildCoins=39;
  onlineState();
  if(o.daily.shopPurchases[id]!==0||o.daily.diamondPassPurchases[id]!==0||o.daily.shopPurchases['boss-shards']!==1)return false;
  if(buyAdmissionPass('gold')||exchangeHavenItem(id))return false;
  onlinePay({goldPass:2});s.gems=200;o.guildCoins=160;
  for(let n=0;n<3;n++)if(!buyAdmissionPass('gold')||!exchangeHavenItem(id))return false;
  if(buyAdmissionPass('gold')||exchangeHavenItem(id)||s.goldPass!==11)return false;
  clock+=1000;
  if(!admissionShopCards().includes('오늘 3/3회 남음')||o.daily.shopPurchases[id]!==0||o.daily.diamondPassPurchases[id]!==0)return false;
  return buyAdmissionPass('gold')&&exchangeHavenItem(id)&&s.goldPass===13&&s.gems===0&&o.guildCoins===0;
 }finally{Date=RealDate}
});
