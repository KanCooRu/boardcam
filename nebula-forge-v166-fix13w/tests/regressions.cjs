const assert=require('node:assert/strict');const {run}=require('./harness.cjs');
require('./arena-account.cjs');
let passed=0;function test(name,code){assert.equal(run(code),true,name);passed++;console.log('PASS',name)}
function reset(){run(`s=starter();s.classId='warrior';s.costumes=[0];s.wear=0;unlockClassSkills();dungeonRun=null;forgeBusy=false;s.onlineTest=null;`)}
reset();test('shop insufficient funds do not change balances',`(()=>{s.maxStage=41;let o=onlineState(),before=s.ore;let r=OnlineService.command('townExchange',{id:'guild-ore'});return !r.ok&&s.ore===before&&o.guildCoins===0})()`);
for(const kind of ['guild','arena','worldBoss']){reset();test(kind+' exact cost and daily cap',`(()=>{s.maxStage=41;let o=onlineState(),c=HAVEN_COINS['${kind}'];o[c.key]=10000;const item=TOWN_SHOP_ITEMS.find(i=>i.kind==='${kind}'),key=Object.keys(item.reward)[0],before=s[key];for(let i=0;i<item.limit;i++){if(!OnlineService.command('townExchange',{id:item.id}).ok)return false}const r=OnlineService.command('townExchange',{id:item.id});return !r.ok&&o[c.key]===10000-item.cost*item.limit&&s[key]===before+item.reward[key]*item.limit})()`)}
reset();test('raid coin exchanges deduct the distinct wallet and grant once',`(()=>{s.maxStage=41;const o=onlineState();o.raidCoins=120;const ore=s.ore;return OnlineService.command('townExchange',{id:'raid-ore'}).ok&&!OnlineService.command('townExchange',{id:'raid-ore'}).ok&&o.raidCoins===60&&s.ore===ore+100})()`);
reset();test('world boss automatically restores a missing reward once',`(()=>{onlineState().daily.raid=1;let before=s.stones;OnlineService.snapshot();OnlineService.snapshot();return s.stones===before+40&&onlineState().daily.raidClaimed.includes(1)})()`);
reset();test('arena daily cap',`(()=>{s.maxStage=41;for(let i=0;i<5;i++)if(!OnlineService.command('arena',{id:'peer-arena_b'}).ok)return false;const before=s.gold;return !OnlineService.command('arena',{id:'peer-arena_b'}).ok&&s.gold===before&&onlineState().daily.arena===5})()`);
reset();test('arena is a seeded real-time duel: no coin toss, the stronger knight usually wins and each result matches its timeline',`(()=>{s.maxStage=60;for(const k of classSkillIds())s.skills[k]=1;
 const a=arenaSheet(presetSlots(1)),scaled=k=>({...a,fighter:{...a.fighter,attack:a.fighter.attack*k,hp:Math.floor(a.fighter.hp*k),armor:Math.floor(a.fighter.armor*k)},skills:a.skills.map(q=>({...q,hit:q.hit*k}))});
 if(!a.skills.length||JSON.stringify(simulateArena(a,scaled(1.05),7))!==JSON.stringify(simulateArena(a,scaled(1.05),7)))return false;
 let casts=0;const rate=(k,n=120)=>{let w=0;for(let i=0;i<n;i++){const r=simulateArena(a,scaled(k),i*7919+k*1e6),hp=r.events.findLast(e=>e[2]!=='a'),left=hp[2]==='h'?hp.slice(6,8):hp.slice(5,7);
  if(r.duration>ARENA_RULES.limit||r.events.some((e,j)=>j&&e[0]<r.events[j-1][0])||r.won!==(left[1]<=0&&left[0]>0||(left[0]<=0)===(left[1]<=0)&&left[0]/r.playerMax>left[1]/r.enemyMax))throw Error('result contradicts timeline');
  casts+=r.events.filter(e=>e[2]==='a'&&e[3]>=0).length;w+=r.won}return w/n};
 const even=rate(1);return even>.35&&even<.65&&rate(.75)>.95&&rate(1.25)<.05&&casts>0})()`);
reset();test('arena plays its battle before the result and ignores a second start meanwhile',`(()=>{s.maxStage=41;view='online';tab='arena';const gold=s.gold;
 if(!enterArenaOpponent('peer-arena_b')||onlineState().daily.arena!==1||s.gold<=gold||!arenaDuel.busy()||view!=='online')return false;
 const paid=s.gold;if(enterArenaOpponent('peer-arena_b')||onlineState().daily.arena!==1||s.gold!==paid)return false;
 arenaDuel.skip();return !arenaDuel.busy()&&view==='onlineResult'&&onlineState().lastResult.events.length>0})()`);
reset();test('packages show only the next step of each series, the server ledger moves it on, and no step asks for a stage',`(()=>{activeScreen='shop';screenTab='packages';s.maxStage=1;
 // The monthly membership card sits on its own shelf above the package series.
 const shown=()=>[...shopScreen().matchAll(/data-package="([^"]+)"/g)].map(m=>m[1]).filter(k=>k!=='membership').join(',');
 if(!shopScreen().includes('data-package="membership"'))return false;
 if(shown()!=='starter-1,daily,ore-1,growth-1'||/스테이지|STAGE/.test(shopScreen()))return false;
 if(PACKAGE_SERIES.find(x=>x.key==='starter').steps.length!==3)return false;
 s.economyClaims={...(s.economyClaims||{}),packages:{'starter-1':1,'ore-1':1,'growth-1':1,'growth-2':1}};
 if(shown()!=='starter-2,daily,ore-2,growth-3')return false;
 s.economyClaims.packages={'starter-1':1,'starter-2':1,'starter-3':1,'ore-1':1,'ore-2':1,daily:1,'growth-1':1,'growth-2':1,'growth-3':1,'growth-4':1,'growth-5':1};
 if(shown()!=='daily')return false;
 // Buying is not wired until payments are connected: the button says so and changes nothing.
 const before=JSON.stringify(s);return packagePurchase('daily')===false&&packagePurchase('nope')===false&&JSON.stringify(s)===before})()`);
reset();test('the arena opens on its board: own line and three buttons, and a duel starts from the opponent sheet',`(()=>{s.maxStage=41;openMenu('online','arena');
 const board=EXTRA_POPUPS.online[1]();
 if(view!=='online'||tab!=='arena'||!board.includes('arena-list')||!board.includes('arena-mine')||board.includes('online-header')||board.includes('player-reset')||board.includes('haven-return'))return false;
 if(!["openMenu('arenaPreset')","openMenu('arenaFoes')","openMenu('arenaLog')","openMenu('arenaHelp')"].every(call=>board.includes(call)))return false;
 // (The test page has no visible overlay, so the sheet is stacked over the board by hand.)
 popupStack.push({view,tab,scroll:0});view='arenaFoes';tab='';const sheet=EXTRA_POPUPS.arenaFoes[1]();
 if(view!=='arenaFoes'||!sheet.includes("enterArenaOpponent('peer-arena_b')")||!sheet.includes('승리 보상')||!sheet.includes('내 전투력'))return false;
 if(!enterArenaOpponent('peer-arena_b')||!arenaDuel.busy()||view!=='online'||tab!=='arena')return false;
 arenaDuel.skip();if(view!=='onlineResult')return false;
 return EXTRA_POPUPS.arenaLog[1]().includes("openMenu('onlineResult')")&&EXTRA_POPUPS.arenaPreset[1]().includes('content-preset')})()`);
reset();test('the arena says one opponent pays the win prize twice a day, and a result paid as a practice win says so too',`(()=>{s.maxStage=41;view='online';tab='arena';
 const note='같은 상대에게 받는 승리 보상은 하루 2번까지입니다';
 // The note stands where the opponent is picked and in the rules sheet; the board itself carries no prose.
 if(onlineArenaUI(OnlineService.snapshot()).includes(note)||!arenaBoard.foes().includes(note)||!arenaBoard.help().includes(note))return false;
 if(!enterArenaOpponent('peer-arena_b'))return false;arenaDuel.skip();
 const plain=onlineResultPopup();if(plain.includes(note)||!plain.includes('보상 지급 완료'))return false;
 onlineState().lastResult.limited=true;const limited=onlineResultPopup();
 return limited.includes(note)&&limited.includes('참가 보상 지급 완료')})()`);
reset();test('guild donation exact and once daily',`(()=>{s.maxStage=41;s.gold=1000;OnlineService.command('join',{name:'starlight'});return OnlineService.command('donate').ok&&!OnlineService.command('donate').ok&&s.gold===500&&onlineState().guildCoins===20})()`);
reset();test('new day resets limits and retains currencies',`(()=>{let o=onlineState();o.guildCoins=123;o.arenaCoins=45;o.daily.arena=5;o.daily.shopPurchases['guild-ore']=1;o.day='2000-01-01';o=onlineState();return o.guildCoins===123&&o.arenaCoins===45&&o.daily.arena===0&&o.daily.shopPurchases['guild-ore']===0})()`);
reset();test('roulette insufficient funds and invalid counts',`(()=>{s.maxStage=21;s.gems=299;return !rollCostume(1,false)&&s.gems===299&&!rollCostume(2,false)})()`);
reset();test('event wheel charges the selected wallet exactly',`(()=>{s.maxStage=51;Math.random=()=>.99;s.gems=500;s.rouletteCoins=10;recordWheelGoal('kills',160);return rollRoyalEvent(1,false)&&s.gems===0&&!rollRoyalEvent(1,true)&&claimWheelMission('kills')&&!claimWheelMission('kills')&&rollRoyalEvent(1,true)&&!rollRoyalEvent(1,true)&&s.rouletteCoins===10})()`);
reset();test('dungeon reward at most once',`(()=>{dungeonRun={mode:'daily',i:0,n:1};let before=s.gold,expected=dailyDungeonGold(1);finishDungeon(true);finishDungeon(true);return s.gold===before+expected&&dungeonRun===null})()`);
reset();test('malformed guild records are recoverable',`(()=>{let o=onlineState();o.guild='test';o.guildProfile={name:'test',logs:null,xp:'bad',role:'leader'};try{onlineGuildUI(o);OnlineService.command('donate');return true}catch(e){return false}})()`);
console.log(JSON.stringify({passed}));
reset();test('event ten draw charges 4500 exactly',`(()=>{s.maxStage=51;Math.random=()=>.99;s.gems=4499;if(rollRoyalEvent(10,false)||s.gems!==4499)return false;s.gems=4500;return rollRoyalEvent(10,false)&&s.gems===0})()`);
