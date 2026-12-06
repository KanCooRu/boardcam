/* Playable local service adapter. No fabricated live users or shared server state.
 * Replace OnlineService with an authenticated server adapter for release;
 * command validation, day limits and wallet settlement must then run server-side. */
'use strict';
let onlineGuildDraft='';
const ONLINE_LIMITS={arena:5,raid:3};
const TRAINING_OPPONENTS=[
 {id:'rookie',name:'수련 기사',factor:.72,art:'portrait'},
 {id:'veteran',name:'숙련 기사',factor:1,art:'arenaHall'},
 {id:'champion',name:'정예 기사',factor:1.3,art:'guildHall'}
];
function onlineDay(){return new Date().toISOString().slice(0,10)}
function onlineDaily(){return {orderVersion:2,arena:0,raid:0,donated:false,mission:false,shop:false,shopPurchases:{},raidClaimed:[],raidDamage:0,bossMax:0,arenaBase:null}}
function onlineState(){
 let o=s.onlineTest;
 if(!o||o.version!==1)o=s.onlineTest={version:1,day:onlineDay(),guild:'',guildCoins:0,contribution:0,rating:1000,wins:0,losses:0,daily:onlineDaily(),lastResult:null};
 const raw=recordMap(o.daily),d=o.daily={...onlineDaily(),...raw};
 if(raw.orderVersion!==2){d.legacyGuildReady=[raw.donated===true,raw.arena>=1,raw.raid>=1,raw.skill>=12,raw.dungeon>=1].filter(Boolean).length>=3;d.orderVersion=2}
 for(const key of ['arena','raid'])d[key]=Math.floor(bounded(raw[key],0,ONLINE_LIMITS[key]));
 for(const key of ['donated','mission','shop'])d[key]=raw[key]===true;
 d.raidClaimed=Array.isArray(raw.raidClaimed)?[...new Set(raw.raidClaimed.filter(n=>[1,2,3].includes(n)))]:[];
 d.bossMax=bounded(raw.bossMax);d.raidDamage=bounded(raw.raidDamage);
 if(raw.legacyBossCleared===undefined)d.legacyBossCleared=d.bossMax>0&&d.raidDamage>=d.bossMax;
 o.raidLastCleared=Math.floor(bounded(o.raidLastCleared,0,100));
 if(!d.arenaBase||!['attack','hp','speed','crit','critDamage'].every(k=>Number.isFinite(d.arenaBase[k]))||d.arenaBase.hp<=0||d.arenaBase.attack<=0)d.arenaBase=null;
 for(const key of ['contribution','rating','wins','losses'])o[key]=Math.floor(bounded(o[key]??(key==='rating'?1000:0)));
 o.guild=typeof o.guild==='string'?o.guild:'';
 if(o.lastResult&&(!Array.isArray(o.lastResult.rounds)||!['arena','raid'].includes(o.lastResult.kind)))o.lastResult=null;
 if(o.lastResult?.kind==='raid')o.lastRaidResult=o.lastResult;
 o.raidBest=Math.max(bounded(o.raidBest),bounded(o.lastRaidResult?.damage));
 normalizeHavenCoins(o);
 const recovered=worldBoss.settleOutstanding(o);
 const today=onlineDay();
 if(o.day!==today){o.day=today;o.daily=onlineDaily();normalizeHavenCoins(o)}
 if(recovered)save();
 return o;
}
function onlineFighter(){return {attack:power(),hp:health(),armor:armor(),speed:attackSpeed(),crit:criticalChance(),critDamage:criticalDamageMultiplier(),penetration:armorPenetration()}}
function onlineArenaOpponents(){return communityRecords.arena()}
function simulateArena(player,enemy){
 let a=player.hp,b=enemy.hp;const rounds=[];
 const reduction=unit=>armorMitigation(unit.armor??Math.floor(unit.hp*.04));
 const damageRatio=(attacker,defender)=>1-reduction(defender)*(1-Math.max(0,Math.min(1,attacker.penetration||0)));
 for(let i=0;i<24&&a>0&&b>0;i++){
  const hit=Math.round(player.attack*player.speed*damageRatio(player,enemy)*(i%4===3?2.2:1)*(Math.random()<player.crit?player.critDamage:1));
  b=Math.max(0,b-hit);
  const counter=b>0?Math.round(enemy.attack*enemy.speed*damageRatio(enemy,player)*(i%4===3?2.2:1)*(Math.random()<enemy.crit?enemy.critDamage:1)):0;
  a=Math.max(0,a-counter);rounds.push({player:a,enemy:b,hit,counter});
 }
 return {won:b===0||(a>0&&a/player.hp>b/enemy.hp),rounds};
}
function onlinePay(rewards){for(const[k,n]of Object.entries(rewards))s[k]=(s[k]||0)+n}
const ONLINE_FEATURES={join:'guild',leave:'guild',donate:'guild',mission:'guild',guildNotice:'guild',shop:'havenShop',townExchange:'havenShop',arena:'arena'};
const LocalOnlineService={
 snapshot(){return onlineState()},
 command(type,payload={}){
  const fail=message=>({ok:false,message});
  const feature=type==='raid'&&payload.sweep?'worldBoss':ONLINE_FEATURES[type];
  if(feature&&!featureOpen(feature))return fail(featureLockText(feature));
  const o=onlineState(),d=o.daily;
  if(o.guild)guildProfile(o);
  if(dungeonRun||forgeBusy)return fail('현재 도전·제작이 끝난 뒤 이용하세요');
  let message='',rewards={};
  switch(type){
   case 'join': {
    if(o.guild)return fail('이미 길드에 가입되어 있습니다');
    const name=payload.name==='starlight'?'별빛 기사단':validNickname(payload.name||'');
    if(!name)return fail('길드 이름은 1~12자로 입력하세요');
    o.guild=name;o.guildProfile=newGuildProfile(name,payload.name==='starlight'?'member':'leader');guildSection='overview';guildLog(o,payload.name==='starlight'?'길드에 가입했습니다':'길드를 창설했습니다');message=name+' 가입 완료';break;
   }
   case 'leave':
    if(!o.guild)return fail('가입한 길드가 없습니다');
    o.guild='';o.guildProfile=null;guildSection='overview';message='길드에서 나왔습니다';break;
   case 'donate':
    if(!o.guild||d.donated)return fail('길드 기부는 하루 한 번 가능합니다');
    if(s.gold<500)return fail('500 골드가 필요합니다');
    s.gold-=500;d.donated=true;o.guildCoins+=20;o.contribution+=20;guildContribution(o,20,'500 골드 기부 · 기여도 +20');message='기여도 +20 · 길드 코인 +20';break;
   case 'mission':
    if(!o.guild||d.mission||guildOrdersDone(o)<3)return fail('오늘의 길드 임무를 먼저 완료하세요');
    d.mission=true;o.guildCoins+=20;o.contribution+=20;guildContribution(o,20,'일일 임무 완료 · 기여도 +20');rewards={ore:20,stones:20};message='길드 임무 완료 · 길드 코인 +20';break;
   case 'guildNotice': {
    if(!o.guild||guildProfile(o).role!=='leader')return fail('길드장만 공지를 수정할 수 있습니다');
    const value=String(payload.text||'').trim();
    if(!value||value.length>120)return fail('공지는 1~120자로 입력하세요');
    guildProfile(o).notice=value;guildLog(o,'길드 공지를 수정했습니다');message='길드 공지 저장 완료';break;
   }
   case 'shop':return this.command('townExchange',{id:'guild-ore'});
   case 'townExchange': {
    if(!saveGuard.canTransact(true))return fail(TRANSACTION_OFFLINE_MESSAGE);
    const item=TOWN_SHOP_ITEMS.find(i=>i.id===payload.id);
    if(!item)return fail('교환 상품을 확인하세요');
    const currency=HAVEN_COINS[item.kind];
    if(d.shopPurchases[item.id]>=item.limit)return fail('오늘 교환 횟수를 모두 사용했습니다');
    if(o[currency.key]<item.cost)return fail(currency.name+'이 부족합니다');
    o[currency.key]-=item.cost;d.shopPurchases[item.id]++;
    if(item.id==='guild-ore')d.shop=true;
    recordWheelGoal('haven');
    rewards={...item.reward};message=item.name+' 교환 완료';break;
   }
   case 'arena': {
    if(!entryAvailability('arena',d).can)return fail('아레나 입장권이 부족합니다');
    const opponent=onlineArenaOpponents(o).find(x=>x.id===payload.id);
    if(!opponent)return fail('등록된 상대를 선택하세요');
    const fighter=onlineFighter(),official=payload.server;
    if(communityRecords.available()&&(!official||official.name!==opponent.name||!official.id||o.lastArenaId===official.id))return fail('대결 기록을 다시 확인해 주세요.');
    const result=official||simulateArena(fighter,opponent);
    if(!spendEntry('arena',d))return fail('아레나 입장권이 부족합니다');if(official)o.lastArenaId=official.id;o.rating=Math.max(0,o.rating+(result.won?20:-10));o[result.won?'wins':'losses']++;
    rewards=result.won?{gold:1000,stones:10}:{gold:100};
    const coins=result.won?20:10;o.arenaCoins+=coins;
    o.lastResult={kind:'arena',name:opponent.name,won:result.won,rounds:result.rounds,playerMax:official?.playerMax||fighter.hp,enemyMax:official?.enemyMax||opponent.hp,rewards,coinRewards:{arena:coins},at:Date.now()};
    message=(result.won?'아레나 승리 · 점수 +20':'아레나 패배 · 점수 -10')+' · 아레나 코인 +'+coins;break;
   }
   case 'raid': {
    const result=worldBoss.settle(o,payload);
    if(!result.ok)return result;
    message=result.message;rewards=result.rewards;break;
   }
   default:return fail('알 수 없는 동작입니다');
  }
  if(type==='raid'&&saveGuard.usesServer())worldBoss.payWorldReceipt(o,d.raid,d.raidLoot[d.raid],rewards);
  else onlinePay(rewards);
  if(type==='townExchange')saveTransaction();else save();
  return {ok:true,message,rewards};
 }
};
let OnlineService=LocalOnlineService;
function onlineAct(type,payload={}){
 const result=OnlineService.command(type,payload);
 if(!result.ok){notice(result.message);return false}
 paint();
 if(type==='arena'||type==='raid')openMenu('onlineResult');
 const spent=['donate','shop','townExchange'].includes(type);
 if(Object.keys(result.rewards).length){
  if(!spent)rewardNotice(result.rewards,result.message);
  playSound('reward');
 }else if(!spent)notice(result.message);
 return true;
}
function onlineGuildCreate(){return onlineAct('join',{name:$('guildName').value})}
function onlineGuildUI(o){
 const d=o.daily;
 if(!o.guild)return `<section class="online-card"><h3>함께할 기사단 선택</h3><p>기부·일일 임무로 얻은 길드 코인은 성운의 상점에서 교환하세요.</p><button class="gold-button profile-wide" onclick="onlineAct('join',{name:'starlight'})">별빛 기사단 가입</button><div class="online-create"><label for="guildName">새 길드 이름</label><input id="guildName" value="${safeText(onlineGuildDraft)}" oninput="onlineGuildDraft=this.value" maxlength="12" placeholder="1~12자" autocomplete="off"><button class="gold-button purple" onclick="onlineGuildCreate()">길드 만들기</button></div></section>`;
 return `<section class="online-card"><h3>${safeText(o.guild)}</h3><p>내 기여도 <b>${num(o.contribution)}</b> · 길드 코인 <b>${num(o.guildCoins)}</b></p><button class="gold-button profile-wide" onclick="onlineAct('donate')" ${d.donated||s.gold<500?'disabled':''}>${d.donated?'오늘 기부 완료':'기부 · 500 골드 → 길드 코인 20'}</button></section><section class="online-card"><h3>오늘의 기사단 임무</h3>${[[d.donated,'길드 기부'],[d.arena>0,'아레나 1회'],[d.raid>0,'월드 보스 1회']].map(([done,label])=>`<div class="online-task"><span>${label}</span><b>${done?'<ui-mark data-shape=check aria-hidden=true></ui-mark> 완료':'진행 중'}</b></div>`).join('')}<p>성운석 20 · 강화석 20 · 길드 코인 20</p><button class="gold-button profile-wide" onclick="onlineAct('mission')" ${d.mission||!d.donated||!d.arena||!d.raid?'disabled':''}>${d.mission?'보상 수령 완료':'임무 보상 받기'}</button></section><section class="online-card"><h3>길드 상점</h3><p>성운석 20개 · 하루 한 번</p><button class="gold-button purple profile-wide" onclick="onlineAct('shop')" ${d.shop||o.guildCoins<40?'disabled':''}>${d.shop?'오늘 교환 완료':'증표 40개로 교환'}</button></section><button class="muted-button" onclick="onlineAct('leave')">길드 나가기</button>`;
}
function onlineArenaUI(o){
 const tier=o.rating>=1400?'골드':o.rating>=1200?'실버':'브론즈',opponents=onlineArenaOpponents();
 return `<div class="online-score"><strong>${tier} ${num(o.rating)}</strong><span>${o.wins}승 ${o.losses}패</span></div>${entrySummary('arena',o.daily)}
 <p class="online-note">두 기사의 인증된 장비와 능력치로 자동 대결합니다.</p>${opponents.map(p=>`<article class="online-opponent">${CLASSES.some(c=>c.id===p.job)&&typeof faceURL==='function'?'<img class="arena-face" src="'+faceURL(displayFaceIndex(p.portrait,p.job))+'" alt="">':art('arenaHall')}<div><small>비동기 대결</small><h3>${safeText(p.name)}</h3><p>전투력 ${ratingText(p.power)}</p></div><button class="gold-button" onclick="enterArenaOpponent('${p.id}')" ${entryAvailability('arena',o.daily).can?'':'disabled'}>${entryButton('arena','대결',o.daily)}</button></article>`).join('')||communityRecords.message('arena','대결할 다른 기사의 기록이 없습니다.')}`;
}
function onlineRaidUI(o){return worldBoss.lobby(o)}
onlinePopup=function(){
 const id=['guild','arena','raid'].includes(tab)?tab:'guild',p=TOWN_PLACES.find(x=>x.id===id),o=OnlineService.snapshot(),live=typeof communityRecords!=='undefined'&&communityRecords.available();
 return havenBack()+`<section class="online-play ${id==='guild'?'guild-view':''}"><header class="online-header">${art(p.art)}<div><h3>${p.name}</h3>${live?'':'<span class="online-test-badge">테스트 플레이</span>'}</div></header>${live?'':'<p class="online-note">테스트 대전 · 매일 한국 시간 오전 9시 횟수 초기화</p>'}${id==='guild'?onlineGuildUI(o):id==='arena'?onlineArenaUI(o):onlineRaidUI(o)}${o.lastResult?'<button class="muted-button profile-wide" onclick="openMenu(\'onlineResult\')">최근 전투 결과</button>':''}</section>`;
};
function onlineSelect(id){if(!TOWN_PLACES.some(p=>p.id===id)||!guardFeature(featureForHavenPlace(id)))return false;tab=id;render();$('content').scrollTop=0}
function onlineResultPopup(){
 const r=OnlineService.snapshot().lastResult;if(!r)return '<p>아직 전투 기록이 없습니다.</p>';
 return `<section class="online-play"><header class="online-result-header"><h3>${r.kind==='arena'?(r.won?'승리':'패배'):'도전 완료'}</h3><p>${safeText(r.name)} · ${r.rounds.length}턴</p>${r.kind==='raid'?'<strong>누적 피해 +'+num(r.damage)+'</strong>':'<strong>보상 지급 완료</strong>'}</header>${rewardsHTML(r.rewards)}${havenCoinRewards(r.coinRewards)}<div class="online-battle-log">${r.rounds.map((x,i)=>`<div style="--turn:${Math.min(i,12)}"><small>${i+1}턴</small><span>${i%4===3?'강화 공격':'공격'} <b>${num(x.hit)}</b>${r.kind==='arena'?'<br><small>내 체력 '+num(x.player)+' · 상대 '+num(x.enemy)+'</small>':''}</span></div>`).join('')}</div><button class="gold-button profile-wide" onclick="closeMenu()">돌아가기</button></section>`;
}
EXTRA_POPUPS.online=['거점 콘텐츠',onlinePopup];
EXTRA_POPUPS.onlineResult=['전투 결과',onlineResultPopup];
townPlaceStatus=function(){return '테스트 플레이'};
