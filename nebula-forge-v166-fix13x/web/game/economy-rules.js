// These rules run on the account server and in isolated game tests. UI code presents their receipts.
function runEconomyRule(state,action,input,random,now,meta={}){
 switch(action){
  case 'forge':return economyForgeRule(state,input,random,now,meta);
  case 'draw':return economyDrawRule(state,input,random,now,meta);
  case 'shop':return economyShopRule(state,input,random,now,meta);
  case 'claim':return economyClaimRule(state,input,random,now,meta);
  case 'arena':return economyArenaRule(state,input);
  default:throw Error('지원하지 않는 요청입니다.');
 }
}

// Forge rules
const WEAPON_NAMES={warrior:'대검',shadow:'쌍단검',paladin:'전투 철퇴',mage:'마력 지팡이',archer:'장궁'};
const WEAPON_APPEARANCE_LEVELS=[0,5,10,15,20,23,25];
const WEAPON_MAX_PLUS=25;
// Indexed by the current level; entry zero attempts +1. No failure pity.
const WEAPON_CODEX_LEVELS=[1,2,4,6,8,10,13,16,19,22,25];
const weaponGrade=level=>Math.max(0,WEAPON_CODEX_LEVELS.findLastIndex(n=>level>=n));
const WEAPON_ENHANCE_RATES=[100,95,90,85,80,75,70,65,60,50,45,40,35,30,25,20,18,15,12,10,7,5,4,3,2];
const WEAPON_DESTROY_RATES=[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,4,5,6,7,8,9,10,11,12,14];
function weaponAppearanceTier(level){
 return Math.max(0,WEAPON_APPEARANCE_LEVELS.findLastIndex(threshold=>level>=threshold));
}
function weaponCost(n){
 return {
  gold:Math.round((100+45*n+14*n*n)/10)*10,
  stones:10*(2+Math.floor(n*.75)),
  starIron:5*(2+Math.floor(n/4))
 };
}
// A weapon destroyed without a guard leaves debris. Thirty pieces are reforged into one guard.
const FORGE_DEBRIS_PER_GUARD=30;
function weaponDebris(level){return WEAPON_DESTROY_RATES[level]?level-13:0}
function enhanceChance(w){return WEAPON_ENHANCE_RATES[w.plus]||0}
function weaponEnhanceOdds(level){
 const success=WEAPON_ENHANCE_RATES[level]||0,destroy=WEAPON_DESTROY_RATES[level]||0;
 return {success,keep:100-success-destroy,destroy};
}
function weaponEnhanceOutcome(level,roll){
 const {success,destroy}=weaponEnhanceOdds(level);
 if(roll<success)return 'success';
 return roll<success+destroy?'destroy':'keep';
}
function canPayWeapon(w,state=s){
 return w.plus<WEAPON_MAX_PLUS&&Object.entries(weaponCost(w.plus)).every(([key,amount])=>Number.isFinite(state[key])&&state[key]>=amount);
}

// The timing grade of a manual strike is the device's ("perfect", "good", "miss"). It changes no odds, cost or
// result: the roll above is the same for every grade. A perfect strike only counts towards the daily order
// "완벽 타격" (and draws more sparks). No server can tell a script that strikes on time from a steady hand, so the
// rule bounds what the grade is worth to what a skilled hand reaches instead:
// - a perfect counts only when at least FORGE_PERFECT_GAP_MS of the server's clock passed since the account's last
//   attempt. The anvil shows a strike for FORGE_SHOT_MS (1.8 s) and the marker first reaches the sweet spot 264 ms
//   after it starts moving, so no hand at the real anvil is faster;
// - of a day's manual attempts the first FORGE_PERFECT_FREE and FORGE_PERFECT_SHARE of the rest can count.
// A strike that does not count is still an ordinary attempt with the grade the device showed.
const FORGE_PERFECT_GAP_MS=2000,FORGE_PERFECT_FREE=3,FORGE_PERFECT_SHARE=.9;
function economyForgeRule(state,input,random,now,meta={}){
 if(!input||typeof input.useGuard!=='boolean'||Object.keys(input).length!==1)throw Error('방지권 사용 여부를 확인하세요.');
 const w=Object.hasOwn(WEAPON_NAMES,state.classId)?state.weapons?.[state.classId]:null;
 if(!w||!Number.isInteger(w.plus)||w.plus<0)throw Error('강화할 전용 무기를 확인하세요.');
 if(w.plus>=WEAPON_MAX_PLUS)throw Error('최고 강화 단계입니다.');
 if(!canPayWeapon(w,state))throw Error('강화 재료가 부족합니다.');
 if(input.useGuard&&!(Number.isSafeInteger(state.forgeGuards)&&state.forgeGuards>0))throw Error('파괴 방지권이 부족합니다.');
 const manual=meta.manual===true,timing=manual&&['perfect','miss'].includes(meta.timing)?meta.timing:'good';
 const at=w.plus,skin=weaponAppearanceTier(at),cost=weaponCost(at);
 let outcome=weaponEnhanceOutcome(at,random()*100);
 const protectedWeapon=outcome==='destroy'&&input.useGuard;
 let debris=0;
 for(const [key,amount] of Object.entries(cost))state[key]-=amount;
 if(protectedWeapon){
  state.forgeGuards--;
  if(state.forgeGuards===0)state.forgeGuardOn=false;
  outcome='keep';
 }else if(outcome==='destroy'){
  // Replace only the active weapon's combat properties. Its runes, mastery and collection stay earned.
  Object.assign(w,{basic:true,plus:0,inheritedPlus:0,grade:0,master:false,legacyAttack:0});
  debris=weaponDebris(at);state.forgeDebris=(state.forgeDebris||0)+debris;
 }else if(outcome==='success'){
  w.plus++;state.highestGearPlus=Math.max(state.highestGearPlus||0,w.plus);state.daily.upgrades=(state.daily.upgrades||0)+1;
  state.unlocked['0_'+Math.min(10,weaponGrade(w.plus))]=true;
 }
 w.peakPlus=Math.max(w.peakPlus||0,at,w.plus);
 w.skin=weaponAppearanceTier(w.plus);
 w.misses=0;
 if(manual)state.forgeManualTries=(state.forgeManualTries||0)+1;
 recordPlayerActivity('weaponForge',1,state);settleActivity(state,'weaponForge');
 // The server's own clock and count of the day's strikes (see FORGE_PERFECT_GAP_MS).
 const ledger=initializeEconomyClaims(state),strikes=economyPeriod(ledger,'forgeAim',today());
 const since=Number.isFinite(now)?now-(Number(ledger.forgeAt)||0):Infinity,whole=n=>Number.isSafeInteger(n)&&n>0?n:0;
 if(Number.isFinite(now))ledger.forgeAt=now;
 if(manual)strikes.manual=whole(strikes.manual)+1;
 let counted=false;
 if(timing==='perfect'){
  counted=meta.server!==true||since>=FORGE_PERFECT_GAP_MS&&
   whole(strikes.perfect)<FORGE_PERFECT_FREE+Math.floor(FORGE_PERFECT_SHARE*Math.max(0,whole(strikes.manual)-FORGE_PERFECT_FREE));
  if(counted){strikes.perfect=whole(strikes.perfect)+1;recordPlayerActivity('perfectHit',1,state);settleActivity(state,'perfectHit')}
 }
 const awakened=outcome==='success'&&w.skin>weaponAppearanceTier(at);
 return {ok:outcome==='success',outcome,protected:protectedWeapon,awakened,at,skin,cost,timing,debris,...(timing==='perfect'?{counted}:{})};
}

// Draw rules
const ECONOMY_DRAW_WALLETS={skill:'summonTickets',pet:'petTickets',costume:'rouletteCoins',roulette:'eventCoins'};
function drawDiamondCost(kind,count){
 if(kind==='pet')return PET_SUMMON_PRICE*count;
 if(kind==='skill')return count===10?1350:150;
 if(kind==='costume')return count===10?2700:300;
 return eventDiamondCost(count);
}
// One coin per listed mission of the season. Repeated or unknown names in a stored list earn nothing.
function wheelCoinsEarned(journal){
 const listed=new Set(WHEEL_MISSION_CATALOG.map(([key])=>key));
 return new Set((Array.isArray(journal?.claimed)?journal.claimed:[]).filter(key=>listed.has(key))).size;
}
function economyDrawQuote(state,kind,count,now){
 const season=activeOutfitEventId(now),journal=royalEventState(state,season)?.missions;
 const key=ECONOMY_DRAW_WALLETS[kind];
 const stock=kind==='roulette'?wheelCoinsEarned(journal)-(journal?.spent||0):state[key]||0;
 if(kind==='skill'&&count===1&&(state.lastFreeSkillDay==null||state.lastFreeSkillDay<skillDrawDay(now)))
  return {payment:'daily',cost:0,day:skillDrawDay(now)};
 if(stock>=count)return {payment:kind==='skill'||kind==='pet'?'ticket':'coin',cost:count,key};
 return {payment:'gems',cost:drawDiamondCost(kind,count),key:'gems'};
}
function chargeDrawPayment(state,kind,quote,now){
 if(quote.payment==='daily'){state.lastFreeSkillDay=quote.day;return}
 if(quote.payment==='coin'&&kind==='roulette'){royalEventState(state,activeOutfitEventId(now)).missions.spent+=quote.cost;return}
 if(!(state[quote.key]>=quote.cost))throw Error('소환 재화가 부족합니다');
 state[quote.key]-=quote.cost;
}
function rollSkill(random=Math.random,job=s.classId){
 const roll=random()*100;
 let tier=0,limit=SKILL_RATES[0];
 while(roll>=limit&&tier<SKILL_RATES.length-1)limit+=SKILL_RATES[++tier];
 const pool=classSkillIds(job).filter(k=>SKILL_RULES[k].tier===tier);
 return pool[Math.floor(random()*pool.length)];
}
function rollPet(random=Math.random()){
 const point=Math.max(0,Math.min(9999,Math.floor(random*10000)));let end=0;
 for(const pet of PET_SUMMON_POOL){end+=pet.weight;if(point<end)return pet.i}
 return PET_SUMMON_POOL.at(-1).i;
}
// Higher grades cost more shards per level, and a duplicate of a higher grade gives more shards back.
const SKILL_SHARD_SCALE=[1,1.5,2,3];          // 일반 · 희귀 · 영웅 · 전설
const PET_SHARD_SCALE=[1,1.2,1.5,2,2.5,3];    // 일반 · 희귀 · 영웅 · 전설 · 신화 · 천상
function shardScale(pet,id){
 if(pet)return PET_SHARD_SCALE[PET_TIERS.indexOf(petTier(id))]??1;
 return SKILL_SHARD_SCALE[SKILL_RULES[id]?.tier]??1;
}
function awardSummon(kind,id,state=s,random=Math.random){
 const pet=kind==='pet',levels=pet?state.pets:state.skills,newly=!levels[id];
 const shards=newly?(pet?0:5):Math.round((10+Math.floor(random()*11))*shardScale(pet,id));
 if(newly)levels[id]=1;
 state[pet?'petShards':'shards']+=shards;
 return {id,newly,shards};
}
function rollCostumeTier(random,roll){
 let cumulative=0,tier=5;
 for(let i=0;i<COSTUME_RATES.length;i++){cumulative+=COSTUME_RATES[i]/100;if(random<cumulative){tier=i;break}}
 return roll%500===0?5:roll%100===0?Math.max(3,tier):tier;
}
function drawStandardOutfit(state,random){
 const profession=state.classId;
 state.rolls++;state.normalCostumeRolls++;
 const rank=rollCostumeTier(random(),state.normalCostumeRolls),i=classIndex(profession)*OUTFIT_STRIDE+rank;
 return {kind:'skin',source:'standard',i,profession,name:COSTUME_NAMES[i],result:addCostume(i,state),
  guaranteed:state.normalCostumeRolls%500===0?'천상 보장':state.normalCostumeRolls%100===0?'전설 이상 보장':''};
}
function drawRoyalRewards(state,random,season,draw){
 const profession=state.classId,event=royalEventState(state,season),progress=royalClassState(state,profession,season);
 const pool=royalDrawPool(state,season),due=royalDue(pool,state,progress),wins=due.length?due:[royalPick(random(),pool)];
 state.rolls++;event.rolls++;progress.rolls++;
 for(const slot of pool){
  if(!ROYAL_LIMITS[slot.kind])continue;
  const next=slot.closed||wins.some(w=>w.kind===slot.kind)?0:royalPityFor(slot.kind,progress,state)+1;
  if(slot.kind==='eventSkin')progress.pity=next;
  else state.royalTitlePity=next;
 }
 return wins.map((slot,index)=>{
  const row={kind:slot.kind,source:'event',season,slot:slot.id,profession,name:slot.name,draw,bonus:index>0,
   guaranteed:due.length?num(ROYAL_LIMITS[slot.kind])+'회 확정':''};
  if(slot.kind==='eventSkin')row.result=addEventCostume(profession,state,season);
  else if(slot.kind==='title'){
   row.title=slot.title;row.newly=awardTitle(slot.title,true,state);row.result='전용 칭호 획득';
  }else{
   row.reward={...slot.reward};
   for(const [key,amount] of Object.entries(row.reward)){
    if(key==='gems')creditEconomyGems(state,amount);
    else state[key]=(state[key]||0)+amount;
   }
   row.result=passRewardText(row.reward);
  }
  return row;
 });
}
function economyDrawRule(state,input,random,now,meta={}){
 const {kind,count}=input;
 if(!Object.hasOwn(ECONOMY_DRAW_WALLETS,kind)||![1,10].includes(count))throw Error('소환 종류와 횟수를 확인하세요');
 if(classIndex(state.classId)<0)throw Error('직업을 먼저 선택하세요');
 const feature=kind==='pet'?'pets':kind;
 const testUnlock=state.testOnly===true&&state.testUnlockAll===true&&meta.testUnlock===true;
 if(featureStage(feature)&&!(state.maxStage>featureStage(feature))&&!testUnlock)throw Error(featureLockText(feature));
 if(kind==='roulette'&&!royalEventActive(now))throw Error('이벤트 기간이 아닙니다');
 const quote=economyDrawQuote(state,kind,count,now);
 if(meta.payment!=null&&quote.payment!==meta.payment)throw Error('소환 비용이 바뀌었습니다. 다시 선택하세요');
 const first=quote.payment==='daily'&&state.lastFreeSkillDay==null?PRACTICE_AREA[classIndex(state.classId)]:null;
 chargeDrawPayment(state,kind,quote,now);
 const items=[],season=activeOutfitEventId(now);
 for(let i=0;i<count;i++){
  if(kind==='roulette')items.push(...drawRoyalRewards(state,random,season,i+1));
  else if(kind==='costume')items.push(drawStandardOutfit(state,random));
  else{
   const id=kind==='pet'?rollPet(random()):first!=null&&!state.skills[first]?first:rollSkill(random,state.classId);
   items.push(awardSummon(kind,id,state,random));
   if(kind==='pet'&&state.activePet<0)state.activePet=id;
  }
 }
 if(kind==='skill'||kind==='pet'){recordPlayerActivity(kind+'Draw',count,state);settleActivity(state,kind+'Draw',count)}
 return {kind,count,payment:quote.payment,cost:quote.cost,items};
}

// Shop rules
const FORGE_GUARD_PRICE=1500;
const SHOP_EXCHANGE_OFFERS=[
 ['ore',30,150],['ore',100,450],['ore',300,1200],['stones',50,100],
 ['relicShards',10,300],['shards',20,200],['summonTickets',5,450],['forgeGuards',1,FORGE_GUARD_PRICE,'장']
];
// Hours of hunting gold for diamonds: no bonus multiplier (operator decision); the longer boxes are cheaper per hour.
const SHOP_GOLD_BOXES=[[1,50,1],[5,200,1],[15,500,1],[24,750,1]];
// Season mission coins buy these. Each row is the resource, its amount and the coin price.
const PASS_COIN_OFFERS=[['ore',30,10],['stones',50,20],['summonTickets',1,30],['petTickets',1,40],['rouletteCoins',1,40]];
function passCoinOfferId(key,amount){return 'passcoin-'+key+'-'+amount}
const FAST_BATTLE_OFFER={cost:30,seconds:1800,limit:5};
function goldBoxAmount(hours,multiplier){return Math.floor(hours*3600*goldGain()*.12*multiplier)}
function shopExchangeId(key,amount){return 'exchange-'+key+'-'+amount}
function economyShopRule(state,input,random,now){
 const id=input?.itemId;
 if(typeof id!=='string'||id.length>70)throw Error('상품을 확인해 주세요.');
 const exchange=SHOP_EXCHANGE_OFFERS.find(([key,amount])=>shopExchangeId(key,amount)===id);
 const box=SHOP_GOLD_BOXES.find(([hours])=>'gold-box-'+hours===id);
 const pass=Object.values(ENTRY_PASSES).find(item=>item.shopId===id);
 const fast=id==='fast-battle';
 const coinOffer=PASS_COIN_OFFERS.find(([key,amount])=>passCoinOfferId(key,amount)===id);
 const town=id.startsWith('town-')?TOWN_SHOP_ITEMS.find(item=>'town-'+item.id===id):null;
 if(town){
  // The haven coin shops: the wallet, the price and the daily limit (the server's own day) are settled here.
  if(!featureOpen('havenShop'))throw Error(featureLockText('havenShop'));
  const o=onlineState(),currency=HAVEN_COINS[town.kind],book=economyPeriod(initializeEconomyClaims(state),'town',onlineDay());
  const bought=Math.max(Number.isSafeInteger(book[town.id])?book[town.id]:0,entryCount(o.daily.shopPurchases[town.id]));
  if(bought>=town.limit)throw Error('오늘 교환 횟수를 모두 사용했습니다.');
  if(!Number.isSafeInteger(o[currency.key])||o[currency.key]<town.cost)throw Error(currency.name+'이 부족합니다.');
  o[currency.key]-=town.cost;book[town.id]=o.daily.shopPurchases[town.id]=bought+1;
  if(town.id==='guild-ore')o.daily.shop=true;
  recordWheelGoal('haven');settleActivity(state,'haven');
  for(const [key,amount] of Object.entries(town.reward))state[key]=(state[key]||0)+amount;
  return {itemId:id,cost:town.cost,currency:currency.key,rewards:{...town.reward}};
 }
 if(id==='debris-guard'){
  if(!Number.isSafeInteger(state.forgeDebris)||state.forgeDebris<FORGE_DEBRIS_PER_GUARD)throw Error('무기 잔해가 부족합니다.');
  state.forgeDebris-=FORGE_DEBRIS_PER_GUARD;state.forgeGuards=(state.forgeGuards||0)+1;
  return {itemId:id,cost:FORGE_DEBRIS_PER_GUARD,currency:'forgeDebris',rewards:{forgeGuards:1}};
 }
 if(coinOffer){
  const [key,amount,coins]=coinOffer;
  if(!Number.isSafeInteger(state.passCoins)||state.passCoins<coins)throw Error('패스 코인이 부족합니다.');
  state.passCoins-=coins;state[key]=(state[key]||0)+amount;
  return {itemId:id,cost:coins,currency:'passCoins',rewards:{[key]:amount}};
 }
 if(!exchange&&!box&&!pass&&!fast)throw Error('판매 중인 상품이 아닙니다.');
 const cost=exchange?exchange[2]:box?box[1]:pass?ENTRY_PASS_PRICE:FAST_BATTLE_OFFER.cost;
 if(!Number.isFinite(state.gems)||state.gems<cost)throw Error('다이아가 부족합니다.');
 let rewards;
 if(exchange){
  rewards={[exchange[0]]:exchange[1]};
 }else if(box){
  rewards={gold:goldBoxAmount(box[0],box[2])};
 }else if(pass){
  const bought=onlineState().daily.diamondPassPurchases;
  if(bought[id]>=ENTRY_PASS_DAILY_LIMIT)throw Error('오늘 구매 가능한 수량을 모두 사용했습니다.');
  bought[id]=(bought[id]||0)+1;rewards={[pass.resource]:1};
 }else{
  const offer=FAST_BATTLE_OFFER;
  if(state.day!==today())resetDay();
  if((state.daily.fastBattle||0)>=offer.limit)throw Error('오늘의 빠른 전투를 모두 사용했습니다.');
  const gain=offlineGains(offer.seconds);
  state.daily.fastBattle=(state.daily.fastBattle||0)+1;
  rewards={gold:gain.gold,ore:gain.ore};
  // Account level rewards for an instant battle belong to the same server revision.
  state.xp+=Math.floor(gain.xp);
  while(state.level<9999&&state.xp>=playerXpGoal(state.level)){
   state.xp-=playerXpGoal(state.level);state.level++;
  }
  if(state.level>=9999)state.xp=Math.min(state.xp,playerXpGoal(state.level));
  creditEconomyLevels(state);
  const weapon=state.weapons?.[state.classId];
  if(weapon&&weaponGoal(weapon))weapon.xp=Math.min(2000000,weapon.xp+Math.floor(gain.seconds/60));
 }
 state.gems-=cost;
 for(const [key,amount] of Object.entries(rewards))state[key]=(state[key]||0)+amount;
 return {itemId:id,cost,rewards};
}


// Reward rules

function creditEconomyGems(state,amount){
 if(!Number.isSafeInteger(amount)||amount<0)throw Error('다이아 지급량을 확인할 수 없습니다.');
 state.gems=(state.gems||0)+amount;
}
function settleLegacyNewbieGift(state){
 // The previous seven-day gift used a boolean receipt for the original 180 diamonds.
 if(state.eventClaims?.newbieGift6!==true)return 0;
 const total=NEWBIE_MISSIONS[6][3].gems,extra=total-180;
 creditEconomyGems(state,extra);state.eventClaims={...state.eventClaims,newbieGift6:total};return extra;
}
function initializeEconomyClaims(state){
 if(state.economyClaims?.version===1)return state.economyClaims;
 const count=n=>Number.isSafeInteger(n)&&n>0?n:0;
 const paid={};
 const flag=(source,id)=>{paid[source+'/'+id]=true};
 for(let i=0;i<count(state.quest)&&i<Q.length;i++)flag('quest',i);
 for(const [key,yes] of Object.entries(state.discoveryClaimed||{}))if(yes)flag('discovery',key);
 for(const [key,yes] of Object.entries(state.achievements||{}))if(yes)flag('achievement',key);
 for(const [key,row] of Object.entries(state.mailbox||{}))if(row?.claimed)flag('mail',key);
 if(state.mailClaimed)flag('mail','welcome');
 if(state.guidance?.rewarded)flag('guide','first');
 for(const id of state.redeemedRewardCodes||[])flag('coupon',id);
 for(const [key,yes] of Object.entries(state.passClaimed||{}))if(yes)flag('growthPass',key);
 for(let i=0;i<NEWBIE_MISSIONS.length;i++)if(state.eventClaims?.['newbieGift'+i])flag('newbie',i);
 const monthly={},monthlyEarned={};
 for(const [key,entry] of Object.entries(state.monthlyAttendance||{})){
  if(!validAttendanceDate(key+'-01'))continue;
  monthly[key]=Math.min(28,count(entry?.count));monthlyEarned[key]=Math.min(28,count(entry?.earned));
 }
 const legacyWorld=state.onlineTest?.daily,legacyWorldDay=state.onlineTest?.day;
 const worldPaid={};
 if(validAttendanceDate(legacyWorldDay)&&Array.isArray(legacyWorld?.raidClaimed)){
  for(const n of legacyWorld.raidClaimed)if(Number.isInteger(n)&&n>=1&&n<=3)worldPaid[n]=count(legacyWorld.raidLoot?.[n]?.rewards?.gems);
 }
 const ledger=state.economyClaims={version:1,paid,worldLegacy:{day:legacyWorldDay||'',completed:Math.min(3,count(legacyWorld?.raid)),earned:Math.min(3,Math.max(count(legacyWorld?.raid),legacyWorld?.legacyBossCleared?3:0)),paid:worldPaid},level:Math.min(9999,Math.max(1,count(state.level))),tower:count(state.towerFloor),
  nightmare:count(state.nightmareTour?.rounds),attendance:count(state.attendance),attendanceDate:state.lastAttendance||'',monthly,monthlyEarned,
  initialAttendanceDue:Math.min(365250,count(state.attendanceBook?.pending)),initialAttendanceDate:state.attendanceBook?.last||''};
 for(const kind of ['daily','weekly']){
  const page=state.adventureOrders?.[kind],period=kind==='daily'?state.day:state.weekly?.key;
  if(!period)continue;
  const book=economyPeriod(ledger,kind,period);
  if(kind==='daily'){
   if(state.daily?.shopGift)book['shopDaily/gems']=true;
   for(let n=1;n<=Math.min(2,count(state.daily?.giftAds?.gems));n++)book['shopAd/gems:'+n]=true;
  }
  if(page?.period===period){
   for(const [key,yes] of Object.entries(page.claimed||{}))if(yes)book['order/'+key]=true;
   for(const [key,yes] of Object.entries(page.chests||{}))if(yes)book['chest/'+key]=true;
  }
 }
 if(Number.isInteger(state.season?.cycle)){
  const book=economyPeriod(ledger,'season',state.season.cycle);
  for(const [key,yes] of Object.entries(state.season.claimed||{}))if(yes)book['seasonPass/'+key]=true;
 }
 return ledger;
}
function creditEconomyLevels(state){
 const ledger=initializeEconomyClaims(state),level=state.level;
 if(!Number.isInteger(level)||level>9999||level<=ledger.level)return 0;
 const gems=(level-ledger.level)*5;ledger.level=level;delete state.pendingLevelReward;creditEconomyGems(state,gems);return gems;
}
// Guild: donation, levels (total guild experience to reach each level), capacity and level bonuses.
const GUILD_DONATION={gold:500,coins:5,contribution:10,xp:10,daily:3,rewards:{stones:30,ore:20}};
const GUILD_LEVEL_XP=[0,3000,8000,20000,35000,60000];
const GUILD_PERKS=[{},{gold:.03},{gold:.03,attack:.02},{gold:.06,attack:.02,hp:.03},{gold:.06,attack:.04,hp:.03},{gold:.10,attack:.06,hp:.05}];
function guildCapacity(level){return level>=6?50:level>=3?40:30}
function economyPeriod(ledger,kind,period){
 if(ledger[kind]?.period!==period)ledger[kind]={period,claims:{}};
 return ledger[kind].claims;
}
// Activity the server counted itself. What its own rules settle (forging, draws, duels, donations, world boss,
// exchanges, paid orders) is counted in the ledger by Korean day. Play it only sees in uploads is counted by the
// upload check and arrives as meta.activity. Without a server (local test play) the device's counts stand.
const ACTIVITY_DAYS=40;
// The pace's reach rule: a stage counts as within a character's reach while one enemy takes no longer than this.
const PACE_REACH_SECONDS=600;
function settleActivity(state,key,amount=1){
 const ledger=initializeEconomyClaims(state),counts=ledger.counts||={},row=counts[today()]||={};
 // (The season's book is opened before the day's count rises: it begins with the days counted so far.)
 const season=seasonSettled(ledger);
 row[key]=(row[key]||0)+amount;
 if(season)season[key]=(season[key]||0)+amount;
 const oldest=attendanceDay(koreaDayNumber()-ACTIVITY_DAYS);
 for(const date of Object.keys(counts))if(date<oldest)delete counts[date];
}
// A limited roulette season can last longer than the forty days the counts are kept by day, and a slow player's first
// days of it must still count when the mission is finished. Each season has its own book in the ledger (wheelTally):
//  - settled: what the server's own rules settled this season. It begins with the days counted when the book is
//    opened and rises with every count after that (settleActivity).
//  - base: the upload check's running totals (meta.activity.life) as they stood when the book first saw them, less
//    the days counted by then. The season's play is the running total now, less that base.
// The book is opened by the first settled action or claim of the season, so nothing of it is older than forty days.
function seasonSettled(ledger){
 if(!royalEventActive())return null;
 const book=economyPeriod(ledger,'wheelTally',activeOutfitEventId());
 if(!book.settled||typeof book.settled!=='object'||Array.isArray(book.settled)){
  const sum={};
  for(const row of Object.values(ledger.counts||{}))if(row&&typeof row==='object')
   for(const [key,n] of Object.entries(row))if(Number.isFinite(n)&&n>0)sum[key]=(sum[key]||0)+n;
  book.settled=sum;
 }
 return book.settled;
}
const SEASON_SEEN=['k','c','u','d','t','n'];
function seasonSeen(ledger,facts){
 const life=facts?.life;
 if(!life||typeof life!=='object'||!royalEventActive())return null;
 const book=economyPeriod(ledger,'wheelTally',activeOutfitEventId()),whole=n=>Number.isFinite(n)&&n>0?Math.floor(n):0;
 if(!book.base||typeof book.base!=='object'||Array.isArray(book.base)){
  const counted={n:0};
  for(const row of Object.values(facts.days||{})){
   if(!row||typeof row!=='object')continue;
   counted.n++;
   for(const key of SEASON_SEEN)if(key!=='n'&&whole(row[key]))counted[key]=(counted[key]||0)+whole(row[key]);
  }
  book.base=Object.fromEntries(SEASON_SEEN.map(key=>[key,whole(life[key])-(counted[key]||0)]));
 }
 return Object.fromEntries(SEASON_SEEN.map(key=>[key,Math.max(0,whole(life[key])-(Number.isFinite(book.base[key])?book.base[key]:0))]));
}
// The nine free dungeon entries of a day (three in each of the three dungeons).
const DUNGEON_FREE_ENTRIES=9;
function verifiedActivity(state,meta,kind){
 if(meta?.server!==true)return ()=>Infinity;
 const facts=meta.activity||{},ledger=initializeEconomyClaims(state),day=today();
 if(kind==='life'){
  // Lifetime counts (the running totals of the upload check). Dungeon wins: what the stored record showed when the
  // totals began, then a win for every dungeon level gained or pass spent in an accepted upload and the nine free
  // entries of every day the server saw the account. A counter the device raises by itself reaches none of them.
  const life=facts.life&&typeof facts.life==='object'?facts.life:null,n=value=>Number.isFinite(value)&&value>0?Math.floor(value):0;
  const days=life?n(life.n):Object.keys(facts.days||{}).length;
  const moved=life?n(life.d):Object.values(facts.days||{}).reduce((sum,row)=>sum+n(row?.d),0);
  return key=>key==='dungeonWins'?n(life?.w)+days*DUNGEON_FREE_ENTRIES+moved:0;
 }
 const from=kind==='daily'?day:kind==='weekly'?weekKey():kind==='recent'?attendanceDay(koreaDayNumber()-1):'';
 // The day and week already in progress when the server began counting keep the device's counts.
 if(facts.first&&(kind==='daily'?facts.first.day===day:kind!=='recent'&&facts.first.week===weekKey()))return ()=>Infinity;
 let seen={n:0},settled={};
 const total=(into,rows)=>{
  for(const [date,row] of Object.entries(rows||{})){
   if(date<from||date>day||!row||typeof row!=='object')continue;
   into.n=(into.n||0)+1;
   for(const [key,n] of Object.entries(row))if(Number.isFinite(n)&&n>0)into[key]=(into[key]||0)+n;
  }
 };
 // A season is read from its own book (see seasonSettled); the forty days stand in where there is none yet.
 const season=kind==='season'?{seen:seasonSeen(ledger,facts),settled:seasonSettled(ledger)}:{};
 if(season.seen)seen=season.seen;else total(seen,facts.days);
 if(season.settled)settled=season.settled;else total(settled,ledger.counts);
 const kills=seen.k||0,busy=3*kills+2*(seen.t||0);
 return key=>{
  switch(key){
   case 'kills':case 'waves':case 'guard':case 'healer':case 'bosses':return kills;
   case 'fieldOre':return kills*40;
   case 'skill':case 'volley':case 'bossHits':return busy;
   // Items are made by the server's craft command, which counts them in the ledger (an upload cannot raise the count).
   case 'crafted':return (seen.c||0)+(settled.crafted||0);
   // Three free entries a day in each of the three dungeons, new tiers and spent passes.
   case 'dungeon':case 'dungeons':return seen.n*DUNGEON_FREE_ENTRIES+(seen.d||0);
   case 'upgrades':return (seen.u||0)+(settled.weaponForge||0);
   case 'salvage':case 'shelf':case 'slotLevels':case 'skillLevels':case 'petCollection':case 'relicDepth':return Infinity;
   default:return settled[key]||0;
  }
 };
}
const orderTierFor=stage=>stage>=600?2:stage>=100?1:0;
// A discovery is paid when the account could have made it: its rarity can come out of the anvil at this level
// (or, for the weapon, the grade the server-recorded enhancement reached), and no more kinds than items made.
function plausibleDiscoveries(state,part){
 const odds=forgeProb(Math.max(1,Math.min(FORGE_MAX_LEVEL,Math.floor(Number(state.forgeLevel)||1))));
 const grade=Math.max(0,...Object.values(state.weapons||{}).map(w=>weaponGrade(Math.max(Number(w?.peakPlus)||0,Number(w?.plus)||0))));
 const kinds=Object.values(state.unlocked||{}).filter(Boolean).length;
 if(kinds>(Number(state.crafted)||0)+RAR.length+PARTS.length)return [];
 return discoveryKeys(part,state).filter(key=>{const r=Number(key.split('_')[1]);return odds[r]>0||part===0&&r<=Math.min(10,grade)});
}
// The stored character must be able to defeat the tour's last boss.
function nightmareTourBeatable(state){
 const tour=state.nightmareTour,step=tour.step,at=state.stage;
 tour.step=9;const last=nightmareTourTarget();tour.step=step;
 if(!(last>0))return false;
 state.stage=Math.max(1,Math.min(CAMPAIGN_LIMIT,last));
 const seconds=maxHp()/Math.max(1,combatPower());
 state.stage=at;
 return seconds<=PACE_REACH_SECONDS;
}
// A rewarded ad: the server starts it (a nonce and its own clock) and pays only after the shortest ad has run.
// meta.adProof is the hook for an ad network's server-side verification: false withholds the reward.
const SHOP_AD_MIN_MS=2500,SHOP_AD_SECONDS=3,PARTY_RAID_MIN_MS=18000;
const PARTY_RAID_PRIZE={raidCoins:30,gold:800,stones:15};
// The party raid pays its prize PARTY_RAID_DAILY times a Korean day, counted in the server-kept ledger.
// (The raid coin shop sells four raids' worth of coins a day; the season mission asks for three raids.)
const PARTY_RAID_DAILY=10;
const PARTY_RAID_DONE='오늘의 레이드 보상을 모두 받았습니다. (하루 '+PARTY_RAID_DAILY+'회)';
// Prizes left today. Reading never writes: the device shows the ledger, only a settled raid changes it.
function partyRaidLeft(state=s,day=today()){
 const book=state?.economyClaims?.partyRaid,paid=book?.period===day?Number(book.claims?.count):0;
 return Math.max(0,PARTY_RAID_DAILY-(Number.isSafeInteger(paid)&&paid>0?paid:0));
}
const GUILD_MISSION_PRIZE={guildCoins:20,contribution:20,rewards:{ore:20,stones:20}};
function rejectEconomyClaim(){
 throw Object.assign(Error('이미 받았거나 받을 수 없는 보상입니다.'),{status:409,code:'already_claimed'});
}
// Attendance is paid only for the days the server itself saw the account (meta.attendance, recorded on
// authenticated requests). The device's calendar, join date and pending counts are display data.
// An account the server knew before it kept visits gets at most one seven-day cycle of earlier unclaimed days, once.
const ATTENDANCE_GRACE_DAYS=6;
function serverAttendance(state,ledger,meta,now){
 const info=meta?.attendance;
 if(!info||!Array.isArray(info.visits))throw Error('출석 기록을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.');
 const dayNow=attendanceDay(koreaDayNumber(now));
 const visits=[...new Set(info.visits.filter(day=>validAttendanceDate(day)&&day<=dayNow))].sort();
 let book=ledger.attendanceServer;
 if(!book||typeof book!=='object'){
  const legacy=info.legacy===true,first=validAttendanceDate(info.first)&&info.first<=dayNow?info.first:visits[0]||dayNow;
  const paidDate=validAttendanceDate(ledger.attendanceDate)&&ledger.attendanceDate<=dayNow?ledger.attendanceDate:'';
  const counted=n=>Math.max(0,Math.min(28,Math.floor(Number(n)||0)));
  let seven=legacy?Math.max(0,Math.floor(Number(state.attendanceBook?.pending)||0)-visits.filter(day=>day>paidDate).length):0;
  if(paidDate)seven=Math.min(seven,Math.max(0,Math.round((Date.parse(first)-Date.parse(paidDate))/86400000)-1));
  const months={};let budget=legacy?ATTENDANCE_GRACE_DAYS:0;
  for(const month of [...new Set([...Object.keys(ledger.monthly||{}),...Object.keys(state.monthlyAttendance||{}),first.slice(0,7)])].sort()){
   if(!validAttendanceDate(month+'-01')||month>first.slice(0,7))continue;
   const paid=counted(ledger.monthly?.[month]),seen=visits.filter(day=>day.startsWith(month)).length;
   const extra=Math.min(budget,Math.max(0,counted(state.monthlyAttendance?.[month]?.earned)-paid-seen));
   budget-=extra;months[month]=paid+extra;
  }
  book=ledger.attendanceServer={first,seven:Math.min(ATTENDANCE_GRACE_DAYS,seven),months};
 }
 return {visits,dayNow,book};
}
// Boss rush: three free entries and at most RUSH_DAILY_ENTRIES in all per Korean day, counted in the server ledger.
// A run pays for the bosses the server's own replay of the stored character can reach, with a small margin.
const RUSH_FREE_ENTRIES=3,RUSH_DAILY_ENTRIES=10,RUSH_REPLAY_MARGIN=2;
function economyClaimRule(state,input,random,now,meta={}){
 if(['trialEnter','trialFinish','trialForfeit'].includes(input.source))return dailyTrialWallet(state,input,now);
 const {source,id}=input,ledger=initializeEconomyClaims(state);
 // Any claim the server settles opens the season's book of counts (so a season's first days are never lost).
 if(meta.server===true&&meta.activity){seasonSettled(ledger);seasonSeen(ledger,meta.activity)}
 const number=Number(id),numeric=Number.isSafeInteger(number)&&number>=0&&String(number)===String(id);
 const rewards={};
 let count=0,extra={};
 function add(items){
  for(const [key,n] of Object.entries(items||{}))if(Number.isSafeInteger(n)&&n>0)rewards[key]=(rewards[key]||0)+n;
 }
 function take(book,key,already=false){if(already||book[key])rejectEconomyClaim();book[key]=true;count++}
 function once(already){take(ledger.paid,source+'/'+id,already)}
 function requireRow(row){if(!row)throw Error('등록되지 않은 보상입니다.');return row}
 // The server pays a reward only when its own record meets the condition shown on the screen.
 function requireEarned(met){if(!met)throw Error('조건을 달성한 뒤 받을 수 있습니다.')}
 const day=today(),week=weekKey();
 switch(source){
  case 'level':{
   requireRow(numeric&&number===state.level);const gems=creditEconomyLevels(state);if(!gems)rejectEconomyClaim();
   return {source,id,rewards:{gems},count:1};
  }
  case 'quest':{
   requireRow(numeric&&Q[number]);if(number!==state.quest)rejectEconomyClaim();
   requireEarned(Q[number][1]());
   once(false);add(growthQuestReward(number));state.quest++;break;
  }
  case 'guide':{
   requireRow(id==='first');const g=guidance();once(g.rewarded);
   g.status='done';g.step=QUICK_GUIDE.length;g.completeAt=0;g.rewarded=true;
   journeyState().status='done';add({gems:150});break;
  }
  case 'orderDaily':case 'orderWeekly':case 'chestDaily':case 'chestWeekly':{
   const kind=source.endsWith('Daily')?'daily':'weekly',period=kind==='daily'?day:week;
   const page=adventureBook()[kind],book=economyPeriod(ledger,kind,period);
   if(page.period!==period)throw Error('임무 기간이 변경되었습니다.');
   const server=meta.server===true;
   // The goal tier is the server's: the stage it had on record when the period began, never below it.
   if(server){
    const top=orderTierFor(state.maxStage),recorded=meta.activity?.tier?.[kind];
    const floor=Number.isInteger(recorded)?Math.max(0,Math.min(top,recorded)):top;
    page.tier=Math.max(floor,Math.min(page.tier,top));
   }
   // Activity is the orders this ledger paid, never the device's own marks.
   const paidActivity=()=>Math.min(100,adventureCatalogue[kind].filter(([key])=>book['order/'+key]).length*activityPerOrder[kind]);
   if(source.startsWith('chest')){
    const reward=requireRow(numeric&&orderChests[kind][number]);
    if(page.chests[number]||book['chest/'+number])rejectEconomyClaim();
    requireEarned((server?paidActivity():adventureActivity(kind))>=activityMilestones[number]);
    take(book,'chest/'+number);
    page.chests[number]=true;add(reward);
   }else{
    const row=requireRow(orderRows(kind).find(r=>r.id===id));
    if(page.claimed[id]||book['order/'+id])rejectEconomyClaim();
    requireEarned(row.ready&&verifiedActivity(state,meta,kind)(row.key)>=row.goal);
    take(book,'order/'+id);page.claimed[id]=true;add(row.reward);
    if(kind==='daily'){
     recordWheelGoal('orders');settleActivity(state,'orders');
     const full=server?!book.dispatch&&paidActivity()>=100:!page.dispatchCredited&&adventureActivity(kind)===100;
     if(full){book.dispatch=true;page.dispatchCredited=true;trackOrderEvent('dispatchDays');settleActivity(state,'dispatchDays')}
    }
   }
   break;
  }
  case 'growthPass':case 'seasonPass':{
   const growth=source==='growthPass',rows=growth?GROWTH_PASS_REWARDS:SEASON_PASS_REWARDS;
   const flags=growth?state.passClaimed:state.season.claimed;
   const book=growth?ledger.paid:economyPeriod(ledger,'season',seasonCycle(now));
   if(!growth&&state.season.cycle!==seasonCycle(now))throw Error('시즌이 변경되었습니다.');
   if(id!=='all')requireRow(numeric&&rows.some(row=>row.id===number));
   for(const row of rows){
    const key=source+'/'+row.id;
    if((id!=='all'&&row.id!==number)||flags[row.id]||book[key]||(growth?state.maxStage:state.season.points)<row.goal)continue;
    take(book,key);flags[row.id]=true;add(row.reward);
   }
   if(!count)rejectEconomyClaim();break;
  }
  case 'attendance':{
   requireRow(id==='pending');
   const {visits,dayNow,book:server}=serverAttendance(state,ledger,meta,now);
   // A paid date ahead of today (a device clock) is not a reason to withhold the server's own days.
   const paidDate=validAttendanceDate(ledger.attendanceDate)&&ledger.attendanceDate<=dayNow?ledger.attendanceDate:'';
   const fresh=visits.filter(day=>day>paidDate),days=Math.min(365250,fresh.length+(server.seven||0));
   if(!Number.isInteger(days)||days<1)rejectEconomyClaim();
   const first=ledger.attendance;
   for(let i=0;i<7;i++){const occurrences=Math.floor((days+6-i)/7);if(occurrences)for(const [key,n] of Object.entries(SEVEN_ATTENDANCE_REWARDS[(first+i)%7]))add({[key]:occurrences*n})}
   const last=fresh.at(-1)||paidDate;
   server.seven=0;ledger.initialAttendanceDue=0;state.attendance=ledger.attendance=first+days;state.lastAttendance=ledger.attendanceDate=last;
   state.attendanceBook={last,pending:0};count=days;break;
  }
  case 'monthlyAttendance':{
   requireRow(id==='pending');
   const {visits,dayNow,book:server}=serverAttendance(state,ledger,meta,now),currentMonth=dayNow.slice(0,7);
   state.monthlyAttendance||={};
   for(const month of [...new Set([...Object.keys(server.months),...visits.map(day=>day.slice(0,7))])].sort()){
    if(!validAttendanceDate(month+'-01')||month>currentMonth)continue;
    const m=normalizeMonthlyRecord(state.monthlyAttendance[month]);
    const first=Math.max(m.count,ledger.monthly[month]||0);
    const last=Math.min(28,(server.months[month]||0)+visits.filter(day=>day.startsWith(month)).length);
    // Unpaid days use the current reward table; the device's legacy count never selects an older one.
    for(let n=first+1;n<=last;n++){add(monthlyReward(n,{legacyCount:0}));count++}
    if(last>first){
     ledger.monthly[month]=m.count=last;m.earned=Math.max(m.count,Math.min(m.earned,last));
     if(month===currentMonth)m.last=dayNow;state.monthlyAttendance[month]=m;
    }
   }
   if(!count)rejectEconomyClaim();break;
  }
  case 'collection':{
   requireRow(numeric&&number<PARTS.length);const keys=meta.server===true?plausibleDiscoveries(state,number):discoveryKeys(number,state);
   for(const key of keys)if(!state.discoveryClaimed[key]&&!ledger.paid['discovery/'+key]){
    take(ledger.paid,'discovery/'+key);state.discoveryClaimed[key]=true;add({gems:20});
   }
   if(!count)rejectEconomyClaim();state.collectionClaimed[number]=keys.length;break;
  }
  case 'achievement':{
   const row=requireRow(numeric&&ACTIVE_ACHIEVEMENT_IDS.includes(number)&&ACHIEVEMENTS[number]);
   if(state.achievements[number]||ledger.paid[source+'/'+id])rejectEconomyClaim();
   // Kinds discovered are counted only as far as items were made.
   const reached=row[0]==='collection'&&meta.server===true?Math.min(achieveValue('collection'),(Number(state.crafted)||0)+RAR.length+PARTS.length):achieveValue(row[0]);
   requireEarned(reached>=row[2]);
   once(false);state.achievements[number]=true;
   awardTitle('achievement-'+number,true);add({gems:row[3]});break;
  }
  case 'newbie':{
   requireRow(numeric&&NEWBIE_MISSIONS[number]);
   if(state.eventClaims['newbieGift'+number]||ledger.paid[source+'/'+id])rejectEconomyClaim();
   // The device's own completion marks prove nothing to the server; attendance is the server's count of paid days.
   const authoritative=meta.server===true,proof=NEWBIE_MISSIONS[number][4];
   let progress=authoritative&&number===6?ledger.attendance:NEWBIE_MISSIONS[number][1]();
   // A lifetime counter only the device keeps (dungeon wins) counts as far as the server's own record goes.
   if(authoritative&&proof)progress=featureOpen('material')?Math.min(progress,verifiedActivity(state,meta,'life')(proof)):0;
   requireEarned(!authoritative&&state.eventClaims['newbie'+number]||progress>=NEWBIE_MISSIONS[number][2]);
   once(false);add(newbieReward(number));
   state.eventClaims['newbie'+number]=true;state.eventClaims['newbieGift'+number]=number===6?NEWBIE_MISSIONS[number][3].gems:true;
   if(!state.eventClaims.newbieFinal&&NEWBIE_MISSIONS.every((_,i)=>authoritative?ledger.paid['newbie/'+i]:state.eventClaims['newbie'+i])){
    state.eventClaims.newbieFinal=true;addCostume(classIndex(state.classId)*OUTFIT_STRIDE+2);
   }
   break;
  }
  case 'trialFloor':{
   const row=requireRow(numeric&&TRIAL_FLOOR_PRIZES.find(([floor])=>floor===number));
   requireEarned(ledger.paid[source+'/'+id]||trialPeakFloors(state)>=number);
   once(false);add(row[1]);break;
  }
  // Minigames: the furnace is rolled here, and a board formation is replayed here before it pays.
  case 'furnace':{const out=furnaceRule(state,String(id),random,day);add(out.rewards);extra={furnace:out.furnace};count=1;break}
  case 'petBoard':{const out=boardRule(state,id,day,meta.server===true);add(out.rewards);extra={board:out.board};count=1;break}
  // The day's deal: the server draws the number that seeds the recruiting hands, once a day.
  case 'petBoardDeal':{
   requireRow(id===day);
   if(!minigameOpen('petBoard',state))throw Error(minigameLockText('petBoard'));
   const book=minigameBook(state,'petBoard',day);
   if(!/^[0-9a-z]{1,3}$/.test(book.salt||''))book.salt=Math.floor(random()*46656).toString(36);
   extra={salt:book.salt};count=1;break;
  }
  case 'nightmare':{
   requireRow(numeric&&number>0);const tour=state.nightmareTour;
   if(!tour||!nightmareTourOpen(state)||tour.step!==10||number!==Math.max(ledger.nightmare,tour.rounds)+1)rejectEconomyClaim();
   if(ledger.nightmareDay===day||tour.day===day)throw Error('악몽 순례 보상은 하루에 한 번 받을 수 있습니다.');
   // The tour is ten boss fights: besides the cleared Nightmare on record, the stored character must be able to
   // defeat those bosses, and the server must have counted kills since yesterday.
   if(meta.server===true)requireEarned(nightmareTourBeatable(state)&&verifiedActivity(state,meta,'recent')('kills')>=10);
   tour.step=0;tour.rounds=ledger.nightmare=number;tour.day=ledger.nightmareDay=day;count=1;add({gems:NIGHTMARE_TOUR_GEMS});break;
  }
  case 'mail':{
   const msg=requireRow(MAIL_DEFINITIONS.find(m=>m.id===id&&Object.keys(m.rewards).length));
   requireGiftWindow(state,msg,now);
   const entry=mailState(id);once(entry.claimed||entry.archived);
   entry.read=entry.claimed=true;if(id==='welcome')state.mailClaimed=true;add(msg.rewards);break;
  }
  case 'coupon':{
   const listed=[...REWARD_CODES.values()].find(c=>c.id===id);
   const coupon=requireRow(listed);requireGiftWindow(state,coupon,now);state.redeemedRewardCodes||=[];
   take(ledger.paid,source+'/'+coupon.id,state.redeemedRewardCodes.includes(coupon.id));
   state.redeemedRewardCodes.push(coupon.id);add(coupon.rewards);extra={coupon:coupon.id};break;
  }
  case 'wheelMission':{
   // One limited roulette coin per listed mission and season, settled by the server so a device cannot mark missions paid.
   if(!guardFeature('roulette')||!state.classId||!royalEventActive(now)||!royalEventState(state,activeOutfitEventId(now))?.missions)throw Error('한정 룰렛 기간이 아닙니다.');
   const season=activeOutfitEventId(now),row=requireRow(wheelMissionRows().find(r=>r.id===id));
   const book=economyPeriod(ledger,'wheel',season);
   // The season began before the server counted activity: what the stored record showed of this mission on
   // that day (first.missions, noted by the upload check) counts with what the server has counted since.
   const carried=Number(meta.activity?.first?.missions?.[season]?.[id])||0;
   take(book,'wheel/'+id,row.claimed);requireEarned(row.ready&&carried+verifiedActivity(state,meta,'season')(id)>=row.goal);
   const journal=wheelJournal();journal.count[id]=row.goal;journal.claimed.push(id);extra={wheel:id,coins:1};break;
  }
  case 'guildDonate':{
   // Three donations a day (ids 1..3 in order). The server checks guild membership before this rule runs.
   requireRow(/^[123]$/.test(String(id)));const n=Number(id),book=economyPeriod(ledger,'guildDonate',day);
   if(n!==Object.keys(book).length+1)rejectEconomyClaim();
   if((state.gold||0)<GUILD_DONATION.gold)throw Error('골드가 부족합니다.');
   take(book,'guildDonate/'+n);state.gold-=GUILD_DONATION.gold;
   const o=onlineState();o.guildCoins+=GUILD_DONATION.coins;o.contribution+=GUILD_DONATION.contribution;
   recordPlayerActivity('guild',1,state);settleActivity(state,'guild');
   add(GUILD_DONATION.rewards);extra={guildCoins:GUILD_DONATION.coins,contribution:GUILD_DONATION.contribution,donation:n};break;
  }
  case 'shopDaily':case 'shopAd':case 'shopAdStart':{
   const book=economyPeriod(ledger,'daily',day);
   if(state.day!==day)throw Error('오늘의 선물 기간이 변경되었습니다.');
   if(source==='shopDaily'){
    requireRow(id==='gems');take(book,'shopDaily/gems',state.daily.shopGift);state.daily.shopGift=true;
   }else{
    requireRow(/^gems:[12]$/.test(id));const n=Number(id.slice(-1)),ads=state.daily.giftAds||={};
    // The ledger's own count of paid ads decides the order; the device's counter is display data.
    const paid=[1,2].filter(i=>book['shopAd/gems:'+i]).length;
    if(!book['shopDaily/gems']&&!state.daily.shopGift||n!==paid+1||book['shopAd/'+id])rejectEconomyClaim();
    if(source==='shopAdStart'){
     // Starting again replaces the unfinished ad and restarts its clock.
     const nonce=Array.from({length:4},()=>Math.floor(random()*4294967296).toString(16).padStart(8,'0')).join('');
     ledger.adStart={day,id,at:now,nonce};
     return {source,id,rewards:{},count:1,ad:{nonce,seconds:SHOP_AD_SECONDS}};
    }
    // A member's ads pay at once (membership.js): no ad is started or checked.
    if(meta.server===true&&!(typeof membershipActive==='function'&&membershipActive(state,now))){
     const started=ledger.adStart;
     if(started?.day!==day||started.id!==id)throw Error('광고를 처음부터 다시 시청해 주세요.');
     if(now-started.at<SHOP_AD_MIN_MS)throw Error('광고 시청이 끝난 뒤 받을 수 있습니다.');
     if(meta.adProof===false)throw Error('광고 시청 확인을 기다리는 중입니다. 잠시 후 다시 시도해 주세요.');
     delete ledger.adStart;
    }
    take(book,'shopAd/'+id);ads.gems=n;
   }
   add({gems:30});break;
  }
  // Season missions: the points and pass coins are paid here, once a period, from counts the server verified.
  case 'passMission':{
   const [kind,key]=String(id).split(':');requireRow(['daily','weekly'].includes(kind)&&String(id)===kind+':'+key);
   const row=requireRow(seasonMissionRows(kind).find(r=>r.key===key));
   const book=economyPeriod(ledger,kind,kind==='daily'?day:week);
   if(row.claimed||book['passMission/'+key])rejectEconomyClaim();
   requireEarned(row.value>=row.goal&&verifiedActivity(state,meta,kind)(key)>=row.goal);
   take(book,'passMission/'+key);row.ledger.claimed[key]=true;
   state.season.points=(state.season.points||0)+row.points;state.passCoins=(state.passCoins||0)+row.coins;
   extra={points:row.points,coins:row.coins};break;
  }
  // Expeditions run on the server's clock: it records the departure and pays after the full journey.
  case 'expeditionSend':case 'expedition':{
   const trip=requireRow(numeric&&EXPEDITIONS[number]);
   if(!featureOpen('explore'))throw Error(featureLockText('explore'));
   // Journeys a device recorded before the server kept them are honoured once, when the ledger opens.
   const trips=ledger.expeditions||=meta.server===true&&!meta.activity?.first?{}:Object.fromEntries((Array.isArray(state.expeditions)?state.expeditions:state.expeditions=[]).map((e,i)=>[i,e&&Number.isFinite(e.end)&&EXPEDITIONS[i]?{start:Math.min(now,Number(e.start)||now),end:Math.max(e.end,(Number(e.start)||now)+EXPEDITIONS[i][1]*3600000),hours:EXPEDITIONS[i][1]}:null]).filter(([,e])=>e));
   if(source==='expeditionSend'){
    if(trips[number])rejectEconomyClaim();
    // Opening days follow the Korean calendar; a device a day apart (another time zone) is not turned away.
    const weekday=new Date(now+9*3600000).getUTCDay();
    if(![weekday,(weekday+1)%7,(weekday+6)%7].some(d=>trip[2].includes(d)))throw Error('해당 탐험이 열리는 요일에 파견하세요.');
    trips[number]={start:now,end:now+trip[1]*3600000,hours:trip[1]};
    state.expeditions[number]={region:number,...trips[number]};
    return {source,id,rewards:{},count:1,expedition:{...trips[number]}};
   }
   const out=trips[number];
   if(!out)rejectEconomyClaim();
   if(now<out.end)throw Error('탐험이 아직 끝나지 않았습니다.');
   delete trips[number];state.expeditions[number]=null;add(expeditionRewards(out.hours));count=1;break;
  }
  // A party raid lasts a minute, or less when the player falls (three unavoided boss hits, about 19 seconds at the
  // soonest); the server pays one at most every PARTY_RAID_MIN_MS of its own clock,
  // and PARTY_RAID_DAILY a Korean day.
  case 'partyRaid':{
   requireRow(id==='clear');
   if(!featureOpen('partyRaid'))throw Error(featureLockText('partyRaid'));
   const raids=economyPeriod(ledger,'partyRaid',day),paid=Number.isSafeInteger(raids.count)&&raids.count>0?raids.count:0;
   if(paid>=PARTY_RAID_DAILY)throw Error(PARTY_RAID_DONE);
   if(now-(Number(ledger.partyRaidAt)||0)<PARTY_RAID_MIN_MS)throw Error('레이드를 마친 뒤 받을 수 있습니다.');
   ledger.partyRaidAt=now;raids.count=paid+1;
   const {raidCoins,...prize}=PARTY_RAID_PRIZE,o=onlineState();
   o.raidCoins+=raidCoins;add(prize);settleActivity(state,'raid');
   if(state.partyRaid&&typeof state.partyRaid==='object')state.partyRaid.clears=(Number.isSafeInteger(state.partyRaid.clears)?state.partyRaid.clears:0)+1;
   extra={raidCoins,left:PARTY_RAID_DAILY-raids.count};count=1;break;
  }
  // The guild's daily mission: once a server day for a member (meta.guildMember), with three orders done.
  case 'guildMission':{
   requireRow(id==='daily');
   if(meta.server===true&&meta.guildMember!==true)throw Error('길드에 가입한 뒤 받을 수 있습니다.');
   const o=onlineState(),book=economyPeriod(ledger,'guildMission',onlineDay()),counted=verifiedActivity(state,meta,'daily');
   if(book.paid||o.daily.mission)rejectEconomyClaim();
   requireEarned(guildOrderRows(o).filter(row=>row.ready&&counted(row.key)>=row.goal).length>=3||meta.server!==true&&guildOrdersDone(o)>=3);
   book.paid=true;o.daily.mission=true;
   o.guildCoins+=GUILD_MISSION_PRIZE.guildCoins;o.contribution+=GUILD_MISSION_PRIZE.contribution;
   add(GUILD_MISSION_PRIZE.rewards);extra={guildCoins:GUILD_MISSION_PRIZE.guildCoins};count=1;break;
  }
  // Repeatable expeditions have a persisted receipt with an ordinal and a capped game-derived payout.
  case 'rushEntry':{
   const period=economyPeriod(ledger,'rushAdmission',day),attempt=(period.issued||0)+1;
   if(String(id)!==day+'/'+attempt)rejectEconomyClaim();
   if(!guardFeature(admissionFeature('rush')))throw Error('보스 러시가 아직 열리지 않았습니다.');
   if(attempt>RUSH_DAILY_ENTRIES)throw Error('오늘의 보스 러시 입장 횟수를 모두 사용했습니다.');
   // Free entries are counted here, never from the device's daily record. A day begun before this
   // ledger counted them treats every earlier entry as free.
   const free=Number.isSafeInteger(period.free)?period.free:Math.min(RUSH_FREE_ENTRIES,period.issued||0);
   if(free<RUSH_FREE_ENTRIES)period.free=free+1;
   else{
    if(!(Number.isSafeInteger(state.rushPass)&&state.rushPass>0))throw Error('보스 러시 입장권이 부족합니다.');
    period.free=free;state.rushPass--;
   }
   const usage=state.daily.admissions||={};usage.rush=Math.max(entryCount(usage.rush),period.free);state.daily.rush=usage.rush;
   period.issued=attempt;
   const admissions=ledger.rushAdmissions||={};admissions[day]=attempt;
   const previous=new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
   for(const key of Object.keys(admissions))if(key<previous&&!Object.values(state.pendingEconomyRuns?.rush||{}).some(row=>row?.day===key))delete admissions[key];
   return {source,id,day,attempt,rewards:{},count:1};
  }
  case 'rush':case 'worldBoss':{
   const row=state.pendingEconomyRuns?.[source]?.[id];requireRow(row);
   const when=source==='rush'?day:onlineDay();
   const previous=new Date(Date.parse(when)-86400000).toISOString().slice(0,10);
   const legacy=source==='worldBoss'&&row.day===ledger.worldLegacy?.day&&row.attempt<=ledger.worldLegacy.earned;
   const authorized=source==='rush'&&row.attempt<=ledger.rushAdmissions?.[row.day];
   if(!validAttendanceDate(row.day)||row.day>when||row.day<previous&&!legacy&&!authorized)rejectEconomyClaim();
   const advance=source==='worldBoss'&&row.advance===true;
   // The world boss chest follows the same stage gate as the fight (a pre-update day's outstanding chest stays payable).
   if(source==='worldBoss'&&!legacy&&!featureOpen('worldBoss'))throw Error(featureLockText('worldBoss'));
   if(!Number.isSafeInteger(row.attempt)||row.attempt<1||String(id)!==row.day+'/'+row.attempt+(advance?'/advance':''))rejectEconomyClaim();
   const field=source+'Runs',paid=ledger[field]||={};
   for(const date of Object.keys(paid))if(date<previous&&date!==ledger.worldLegacy?.day&&!ledger.rushAdmissions?.[date])delete paid[date];
   const record=paid[row.day]||={through:0,additional:{}};
   if(advance){
    if(!legacy||row.attempt<=ledger.worldLegacy.completed||Object.hasOwn(ledger.worldLegacy.paid,row.attempt))rejectEconomyClaim();
   }else if(row.attempt<=record.through||record.additional[row.attempt])rejectEconomyClaim();
   if(source==='rush'){
    if(!authorized)rejectEconomyClaim();
    const replayed=Number.isSafeInteger(meta.rushBosses)&&meta.rushBosses>=0?meta.rushBosses+RUSH_REPLAY_MARGIN:0;
    const bosses=Math.min(10,replayed,Math.max(0,Math.floor(Number(row.bosses)||0)));
    add({gems:10+bosses*3,summonTickets:bosses>=10?2:1});
    if(bosses>0)settleActivity(state,'rush',bosses);
   }else{
    // Damage is capped by the server's certified replay (meta.worldDamage, the best replayed world boss run).
    const certified=Number.isSafeInteger(meta.worldDamage)&&meta.worldDamage>0?meta.worldDamage:0;
    requireRow(row.attempt<=3);const loot=worldBoss.lootForReceipt(row.attempt,Math.min(certified,Math.max(0,Number(row.damage)||0))),earned=loot.rewards;
    const old=ledger.worldLegacy;
    if(row.day===old?.day&&row.attempt<=old.completed&&Object.hasOwn(old.paid,row.attempt))rejectEconomyClaim();
    const earlier=row.day===old?.day?old.paid[row.attempt]||0:0;
    add({gems:Math.max(0,earned.gems-earlier)});
    if(advance)old.paid[row.attempt]=earned.gems;
    // Materials, summon tickets and world boss coins are paid here as well (a device can no longer add them).
    if(!advance){
     const {gems,...materials}=earned;add(materials);
     onlineState().worldBossCoins+=loot.coins;extra={worldBossCoins:loot.coins};
     settleActivity(state,'worldBoss');
    }
   }
   if(!advance){
    record.additional[row.attempt]=true;
    while(record.additional[record.through+1])delete record.additional[++record.through];
   }
   delete state.pendingEconomyRuns[source][id];count=1;break;
  }
  default:throw Error('등록되지 않은 보상 종류입니다.');
 }
 for(const [key,n] of Object.entries(rewards)){
  if(key==='gems')creditEconomyGems(state,n);
  else if(key==='tickets'){for(const {resource} of Object.values(ENTRY_PASSES))state[resource]=(state[resource]||0)+n}
  else state[key]=(state[key]||0)+n;
 }
 return {source,id,rewards,count,...extra};
}
