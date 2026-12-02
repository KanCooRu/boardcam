'use strict';
const guideStarter=starter,guideMigrate=migrate;
function normalizeGuide(a,raw=a){
 const old=recordMap(raw.guidance),legacy=recordMap(a.journey);
 const statuses=['offer','active','paused','done','idle'];
 const status=statuses.includes(old.status)?old.status:statuses.includes(legacy.status)?legacy.status:'idle';
 const step=status==='done'?7:Math.min(old.version===3?6:4,Math.max(0,Math.floor(Number(old.step)||0)));
 a.guidance={version:3,status,step,areaUses:Math.max(0,Math.floor(Number(old.areaUses)||0)),
  completeAt:old.version===3&&Number.isFinite(old.completeAt)?Math.min(Math.max(0,old.completeAt),Date.now()+1500):0,
  rewarded:old.rewarded===true};
 return a;
}
starter=function(){return normalizeGuide(guideStarter())};
migrate=function(raw){return normalizeGuide(guideMigrate(raw),raw||{})};
function guidance(){if(!s.guidance)normalizeGuide(s);return s.guidance}
function guideScreen(page,sub){
 return {here:()=>!view&&activeScreen===page&&(!sub||screenTab===sub),go:()=>navigate(page,sub)};
}
function guideHasAreaSkill(){return classSkillIds().some(k=>skillUnlocked(k)&&skillMeta(k).target==='all')}
function equippedArea(){return s.slots.some((k,i)=>k>=0&&slotOpen(i)&&skillUnlocked(k)&&skillMeta(k).target==='all')}
const QUICK_GUIDE=[
 {...guideScreen('forge','craft'),target:'craft',text:'장비는 모루에서 성운석으로 만듭니다. 더 좋은 장비는 자동으로 장착됩니다.',done:()=>s.crafted>0},
 {...guideScreen('character','growth'),target:'growth',text:'골드로 능력치를 올립니다.',done:()=>s.stats[0]>1},
 {target:'hunt',text:'적 셋을 한 번에 치는 광역 스킬을 장착합니다.',done:equippedArea,
  here:()=>!view&&(guideHasAreaSkill()?activeScreen==='skills'&&screenTab==='library':activeScreen==='shop'&&screenTab==='summon'&&shopSummonKind==='skill'),
  go:()=>guideHasAreaSkill()?navigate('skills','library'):openShopSummons('skill')},
 {...guideScreen('home'),target:'cast',text:'스킬은 직접 누르거나 자동 전투가 사용합니다.',done:()=>guidance().areaUses>0},
 {target:'enhance',text:'전용 무기는 강화할수록 모습이 바뀝니다.',done:()=>currentWeapon()?.plus>=1,
  here:()=>view==='weaponEnhance'||!view&&activeScreen==='forge'&&screenTab==='weapon',go:()=>navigate('forge','weapon')},
 {target:'claim',text:'임무를 끝내면 여기서 보상을 받습니다.',done:()=>orderRows('daily').some(row=>row.claimed),
  here:()=>view==='quests'&&missionTab==='daily',go:()=>openMissions('daily')},
 {target:'dungeon',text:'하루 3번, 강화 재료를 얻는 곳입니다. STAGE 5 클리어 후 열립니다.',
  done:()=>featureOpen('material')&&s.dungeonWins?.some(n=>n>0),here:()=>!view&&activeScreen==='dungeon'&&screenTab==='challenges'||view==='dungeonGuide',
  go:()=>{if(featureOpen('material'))navigate('dungeon','challenges')}}
];
let retryGuideReward=false;
function collectGuideReward(){
 const g=guidance();
 if(g.status!=='active'||g.step!==QUICK_GUIDE.length-1||!g.completeAt||g.rewarded||Date.now()<g.completeAt)return false;
 retryGuideReward=false;
 const command=claimServerReward('guide','first',()=>openMenu('firstAdventureComplete','reward'));
 if(command)command.then(paid=>{if(!paid){retryGuideReward=true;paintJourneyPanel()}});
 return command;
}
function advanceQuickGuide(){
 const g=guidance();
 if(g.status!=='active')return;
 const step=QUICK_GUIDE[g.step],now=Date.now();
 if(!g.completeAt){
  if(step?.done()){g.completeAt=now+1500;save()}
  return;
 }
 if(now<g.completeAt)return;
 if(g.step===QUICK_GUIDE.length-1&&(resultAction||diamondRequest||dungeonRun||forgeBusy||wheelBusy))return;
 if(g.step===QUICK_GUIDE.length-1&&!g.rewarded&&saveGuard.usesServer?.()){
  if(!retryGuideReward)collectGuideReward();
  return;
 }
 g.completeAt=0;g.step++;
 if(g.step<QUICK_GUIDE.length){save();return}
 g.status='done';journeyState().status='done';
 const awarded=!g.rewarded;
 if(awarded){g.rewarded=true;grant({gems:150})}
 save();
 openMenu('firstAdventureComplete',awarded?'reward':'replay');
}
startPlayerJourney=function(){
 const g=guidance();
 if(g.status==='done'){g.step=0;g.areaUses=0;g.completeAt=0}
 g.status='active';journeyState().status='active';
 dismissPopup();guideAction();paint();save();
};
pausePlayerJourney=function(){guidance().status='paused';journeyState().status='paused';save();paint();paintJourneyPanel()};
skipPlayerJourney=function(){guidance().status='idle';journeyState().status='idle';dismissPopup();save();paint();paintJourneyPanel()};
goPlayerJourney=function(){return guideAction()};
nextPlayerJourney=function(){paintJourneyPanel();return guidance().status==='done'};
function guideWaiting(){return guidance().step===6&&!featureOpen('material')}
function guideAction(){
 const g=guidance(),step=QUICK_GUIDE[g.step];
 if(g.status!=='active'||!step||guideWaiting()||g.completeAt||dungeonRun||resultAction)return false;
 if(!step.here())step.go();
 paintJourneyPanel();
 return true;
}
function quickGuideHTML(){
 const g=guidance();
 if(g.status==='offer')return '<div class="quick-guide"><div><small>첫 모험 안내</small><b>일곱 단계를 마치면 다이아 150개를 받습니다.</b></div><button class="gold-button" onclick="startPlayerJourney()">안내 시작</button><button class="guide-skip" onclick="skipPlayerJourney()">나중에</button></div>';
 if(g.status!=='active')return '';
 const step=QUICK_GUIDE[g.step],waiting=guideWaiting();
 const text=waiting?'STAGE 5를 넘으면 이어집니다':step.text;
 const go=retryGuideReward&&g.completeAt&&g.step===QUICK_GUIDE.length-1?'<button onclick="collectGuideReward()">보상 받기</button>':!g.completeAt&&!waiting&&!view&&!step.here()?'<button class="gold-button" onclick="guideAction()">가 보기</button>':'';
 const badge=g.completeAt?'<strong class="guide-complete" role="status">완료</strong>':'';
 return '<div class="quick-guide"><div><small>첫 모험 '+(g.step+1)+'/7 '+badge+'</small><b>'+text+'</b></div>'+go+'<button class="guide-skip" onclick="pausePlayerJourney()" aria-label="안내 잠시 숨기기"><ui-mark data-shape=close aria-hidden=true></ui-mark></button></div>';
}
let lastGuideTarget=null,lastGuideRoute='';
function paintJourneyPanel(){
 if(!s)return;
 advanceQuickGuide();
 const g=guidance(),step=QUICK_GUIDE[g.step],active=g.status==='active'&&!dungeonRun,onHome=activeScreen==='home';
 const feature=$('featureGuide'),popup=$('popupGuide');
 let target=null;
 if(active&&!g.completeAt&&!guideWaiting()&&step.here()){
  const tag=g.step===2&&!guideHasAreaSkill()?'summon':step.target;
  const root=view?'#content':onHome?'#skillbuttons':'#screenContent';
  target=document.querySelector(root+' [data-guide="'+tag+'"]:not(:disabled)');
 }
 if(lastGuideTarget!==target){
  lastGuideTarget?.classList.remove('guide-target');target?.classList.add('guide-target');lastGuideTarget=target;
 }
 const route=[g.status,g.step,activeScreen,screenTab,view,!!target].join('|');
 if(route!==lastGuideRoute&&target&&!onHome)target.scrollIntoView?.({block:'nearest'});
 lastGuideRoute=route;
 const html=quickGuideHTML();
 feature.hidden=!active||onHome||!!view;
 if(!feature.hidden&&feature.innerHTML!==html)feature.innerHTML=html;
 if(popup){
  popup.hidden=!active||!view||!(['quests','weaponEnhance','dungeonGuide','dungeonEntry','challengeResult'].includes(view)||RESULT_VIEWS.has(view));
  if(!popup.hidden&&popup.innerHTML!==html)popup.innerHTML=html;
 }
 if(!onHome||dungeonRun)return;
 const quest=$('homeQuest'),homeHTML=defeatHelpHTML()||html;
 if(homeHTML){
  if(quest.innerHTML!==homeHTML)quest.innerHTML=homeHTML;
  quest.classList.add('guided-quest');
 }else if(quest.classList.contains('guided-quest')){
  quest.classList.remove('guided-quest');dashboardBeforeJourney();
 }
}
// The same six controls move out of the playfield when vertically stacked icons would cover the fight.
function placeBattleShortcuts(){
 // fix13n: one layout at every width - the shortcuts sit in a strip above the field, never over the battle.
 const rail=$('battleShortcuts'),home=$('homeScreen'),field=$('battle');
 if(rail&&home?.insertBefore&&field&&rail.parentElement!==home)home.insertBefore(rail,field);
}
placeBattleShortcuts();
/* fix13o: one proportion for every phone - the UI around the battle scales with the screen height (860px tall = 1). */
function fitUiScale(){
 // The on-screen keyboard shortens the window while typing; that is not a smaller phone.
 if(document.activeElement?.matches?.('input,textarea,[contenteditable="true"]'))return;
 const h=window.innerHeight||860;
 const k=Math.max(.82,Math.min(1,h/860));
 document.documentElement?.style?.setProperty?.('--ui-k',k.toFixed(3));
}
fitUiScale();
if(typeof addEventListener==='function'){addEventListener('resize',fitUiScale,{passive:true});addEventListener('orientationchange',fitUiScale,{passive:true})}
/* fix13o: the battle field's own proportion (height/width against the 412 x 483 design) sizes the actors and their plates. */
function fitFieldScale(){
 const b=$('battle');if(!b?.getBoundingClientRect||!b.style?.setProperty)return;
 const r=b.getBoundingClientRect();if(!r.width||!r.height)return;
 const k=Math.max(.74,Math.min(1,(r.height/r.width)/(483/412)));
 b.style.setProperty('--field-k',k.toFixed(3));
}
fitFieldScale();
if(typeof ResizeObserver==='function'&&$('battle')?.nodeType===1)new ResizeObserver(fitFieldScale).observe($('battle'));
else if(typeof addEventListener==='function')addEventListener('resize',fitFieldScale,{passive:true});
playerJourneyPopup=function(){const g=guidance();return `<section class="simple-guide"><h3>첫 모험 안내</h3><p>장비 제작부터 재료 던전까지 일곱 단계를 따라가세요. 첫 완료 보상은 다이아 150개입니다.</p><button class="gold-button" onclick="startPlayerJourney()">${g.status==='done'?'처음부터 다시 보기':g.status==='paused'?'이어하기':'안내 시작'}</button></section>`};
EXTRA_POPUPS.playerJourney=['첫 모험',playerJourneyPopup];
EXTRA_POPUPS.firstAdventureComplete=['첫 모험 완료',()=>'<section class="simple-guide"><p>'+ (tab==='reward'?'일곱 단계를 마쳤습니다. 다이아 150개를 받았습니다.':'일곱 단계를 다시 마쳤습니다.')+'</p>'+button('확인','closeMenu()')+'</section>'];
const guidedCast=cast;
cast=function(i,automatic=false){
 const g=guidance(),k=s.slots[i];
 const guideCast=g.status==='active'&&g.step===3&&!dungeonRun&&k>=0&&skillMeta(k).target==='all';
 const ok=guidedCast(i,automatic);
 if(ok&&guideCast&&!g.areaUses){g.areaUses++;paintJourneyPanel()}
 return ok;
};
const guidedChooseClass=chooseClass;
chooseClass=function(id){const ok=guidedChooseClass(id);if(ok){tacticsState().selectedPreset='custom';save()}return ok};

// Stable navigation: useful default landing pages and explicit, searchable routes.
SCREEN_META.character[0]='성장';SCREEN_META.content[0]='거점';
SCREEN_TABS.character.splice(0,SCREEN_TABS.character.length,['growth','능력'],['equipment','장비'],['class','직업'],['relics','유물'],['pets','동료'],['costume','스킨'],['collection','도감']);
SCREEN_TABS.dungeon.splice(0,SCREEN_TABS.dungeon.length,['challenges','던전'],['content','도전'],['regions','지역'],['records','기록']);
const simplifiedNavigate=navigate;
navigate=function(page,sub){if(page==='character'&&!sub)sub='growth';if(page==='shop'&&!sub)sub='exchange';if(page==='skills'&&!sub)sub='library';const result=simplifiedNavigate(page,sub);paintJourneyPanel();return result};
const SYSTEM_TILES=[
 ['설정','settings',"openMenu('settings')"],['보상 코드','ticket',"openMenu('rewardCode')"],
 ['랭킹','ranking',"openMenu('ranking')"],
 ['공지','quests','openGameNotices()'],['도움말','skills',"openMenu('support')"],
 ['서버','dungeon',"openMenu('servers')"]
];
function convenientMenu(){
 return '<nav class="system-tiles" aria-label="전체 메뉴">'+SYSTEM_TILES.map(([name,icon,action])=>
  `<button type="button" onclick="${action}">${art(icon)}<strong>${name}</strong></button>`).join('')+'</nav>';
}
EXTRA_POPUPS.more=['전체 메뉴',convenientMenu];
const convenientOpen=openMenu;
openMenu=function(kind,...args){if(kind==='more'){dismissPopup();}return convenientOpen(kind,...args)};
infoPopup=function(){const text={character:'능력·장비·직업을 탭으로 전환하세요.',skills:'스킬을 눌러 장착·강화하세요. 사냥·보스·생존 구성을 저장할 수 있습니다.',dungeon:'필요한 보상을 고른 뒤 도전하세요.',shop:'재화를 확인하고 교환하세요.',home:'적을 누르면 집중 공격. 광역기는 모든 적을 공격해요.'};return `<div class="simple-guide"><h3>${SCREEN_META[tab]?.[0]||'모험'}</h3><p>${text[tab]||'하단 메뉴에서 이동할 곳을 선택하세요.'}</p></div>`};
EXTRA_POPUPS.regionDetail=['지역 정보',regionDetailPopup];
GAME_NOTICES.unshift({id:'tactical-pairs-20261106',date:'2026.11.06',tag:'전투 개편',title:'두 마리 전투와 직업별 8개 스킬',body:'일반 전투가 2마리씩 3웨이브로 바뀌었습니다. 적을 눌러 공격 대상을 선택하고 방어형·회복형·돌격형에 맞춰 공략하세요. 각 직업은 8개 중 4개를 장착하며 사냥·보스·생존 구성을 저장할 수 있습니다. 전체 메뉴에 기능 검색을 추가하고 첫 모험 안내를 4가지 직접 행동으로 줄였습니다.'});
const guidedInit=initClassesCombat;
initClassesCombat=function(){guidedInit();document.body.classList.add('guided-ui');const header=document.querySelector('button[aria-label="전체 메뉴"]');if(header)header.setAttribute('title','전체 메뉴');paintJourneyPanel();setInterval(()=>{if(s&&guidance().status==='active'&&!document.hidden)paintJourneyPanel()},500)};

GAME_NOTICES.unshift({id:'triple-arrival-20261106',date:'2026.11.06',tag:'전투 개선',title:'3마리씩 3웨이브 · 몬스터 등장 모션',body:'몬스터가 오른쪽 화면 밖에서 순서대로 들어옵니다. 한 무리 3마리를 처치하고 총 3웨이브를 완료하면 다음 스테이지로 진행합니다. 광역 스킬은 세 적을 함께 공격합니다.'});
