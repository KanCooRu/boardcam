'use strict';
function normalizeGuide(a,raw=a){
 const old=recordMap(raw.guidance),legacy=recordMap(a.journey);
 const statuses=['offer','active','paused','done','idle'];
 const status=statuses.includes(old.status)?old.status:statuses.includes(legacy.status)?legacy.status:'idle';
 const step=status==='done'?7:Math.min(old.version===3?6:4,Math.max(0,Math.floor(Number(old.step)||0)));
 a.guidance={version:3,status,step,areaUses:Math.max(0,Math.floor(Number(old.areaUses)||0)),
  completeAt:old.version===3&&Number.isFinite(old.completeAt)?Math.min(Math.max(0,old.completeAt),Date.now()+1500):0,
  rewarded:old.rewarded===true,tried:old.version===3&&old.tried===true};
 return a;
}
addSaveStep('guide',{start:function(prior){return normalizeGuide(prior)},load:function(prior,raw){return normalizeGuide(prior,raw||{})}});
function guidance(){if(!s.guidance)normalizeGuide(s);return s.guidance}
function guideScreen(page,sub){
 return {here:()=>!view&&activeScreen===page&&(!sub||screenTab===sub),go:()=>navigate(page,sub)};
}
function guideHasAreaSkill(){return classSkillIds().some(k=>skillUnlocked(k)&&skillMeta(k).target==='all')}
function equippedArea(){return s.slots.some((k,i)=>k>=0&&slotOpen(i)&&skillUnlocked(k)&&skillMeta(k).target==='all')}
// The button one tap closer to a screen and tab: its tab, the bottom menu, or the button on the adventure screen.
const FORGE_DOCK='.forge-dock [onclick="navigate(\'forge\')"]',HOME_TAB='#bottomNav [data-screen="home"]';
function guideWayTo(page,sub,homeButton){
 if(view)return null;
 if(activeScreen===page)return sub&&screenTab!==sub?'#screenTabs [data-guide="tab-'+sub+'"]':null;
 if(PRIMARY_NAV.includes(page))return '#bottomNav [data-screen="'+page+'"]';
 return activeScreen!=='home'?HOME_TAB:homeButton||null;
}
const QUICK_GUIDE=[
 {...guideScreen('forge','craft'),target:'craft',text:'장비는 모루에서 성운석으로 만듭니다. 더 좋은 장비는 자동으로 장착됩니다.',done:()=>s.crafted>0,way:()=>guideWayTo('forge','craft',FORGE_DOCK)},
 {...guideScreen('character','growth'),target:'growth',text:'골드로 능력치를 올립니다.',done:()=>s.stats[0]>1,way:()=>guideWayTo('character','growth')},
 {target:'hunt',text:'적 셋을 한 번에 치는 광역 스킬을 장착합니다.',done:equippedArea,
  here:()=>!view&&(guideHasAreaSkill()?activeScreen==='skills':activeScreen==='shop'&&screenTab==='summon'&&shopSummonKind==='skill'),
  go:()=>guideHasAreaSkill()?navigate('skills','library'):openShopSummons('skill'),
  way:()=>guideHasAreaSkill()?guideWayTo('skills'):!view&&activeScreen==='shop'&&screenTab==='summon'?'#screenContent [onclick="selectShopSummon(\'skill\')"]':guideWayTo('shop','summon')},
 {...guideScreen('home'),target:'cast',text:'스킬은 직접 누르거나 자동 전투가 사용합니다.',done:()=>guidance().areaUses>0,way:()=>guideWayTo('home')},
 {target:'enhance',text:'전용 무기는 강화할수록 모습이 바뀝니다.',done:()=>currentWeapon()?.plus>=1,
  // The weapon tab opens on Bron's smithy; its enhance page (smithEnhance) holds the weapon's own enhance button.
  here:()=>view==='weaponEnhance'||!view&&activeScreen==='forge'&&screenTab==='weapon'&&smithMode==='enhance',go:()=>{navigate('forge','weapon');smithEnhance()},
  way:()=>!view&&activeScreen==='forge'&&screenTab==='weapon'?'#screenContent .smith-request[onclick="smithEnhance()"]':guideWayTo('forge','weapon',FORGE_DOCK)},
 {target:'claim',text:'임무를 끝내면 여기서 보상을 받습니다.',done:()=>orderRows('daily').some(row=>row.claimed),
  here:()=>view==='quests'&&missionTab==='daily',go:()=>openMissions('daily'),
  way:()=>view==='quests'?'#content .mission-tabs [onclick="showMissionTab(\'daily\')"]':view?null:activeScreen!=='home'?HOME_TAB:'.right-nav [onclick="openMissions()"]'},
 {target:'dungeon',text:'고대 무기고에서 강화 재료를 얻습니다. 입장권은 매일 3장 충전됩니다.',pick:'[data-dungeon="armory"] [data-guide="dungeon"]',
  done:()=>featureOpen('material')&&(guidance().tried||s.dungeonWins?.some(n=>n>0)),way:()=>guideWayTo('dungeon','challenges'),here:()=>!view&&activeScreen==='dungeon'&&screenTab==='challenges'||view==='dungeonGuide'||view==='dungeonEntry',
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
 if(g.step===QUICK_GUIDE.length-1&&dungeonRun&&featureOpen('material')&&!g.tried){g.tried=true;save()}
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
function startPlayerJourney(){
 const g=guidance();
 if(g.status==='done'){g.step=0;g.areaUses=0;g.completeAt=0;g.tried=false}
 g.status='active';journeyState().status='active';
 // The pointing hand leads from here, one tap at a time (guideFocus); nothing is opened for the player.
 dismissPopup();paint();save();
}
function pausePlayerJourney(){guidance().status='paused';journeyState().status='paused';save();paint();paintJourneyPanel()}
function skipPlayerJourney(){guidance().status='idle';journeyState().status='idle';dismissPopup();save();paint();paintJourneyPanel()}
function nextPlayerJourney(){paintJourneyPanel();return guidance().status==='done'}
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
// Focus guide: while the first adventure runs, everything but the one button to press is dimmed and takes no taps.
// A hand points at that button with the step's sentence beside it, one tap at a time: the menu, the tab, then the step's own button.
// Popups the game opens on its own (rewards, results) stay usable; if no button can be found the guide steps aside rather than lock the game.
const guideFocus=(()=>{
 const HAND='<svg viewBox="0 0 40 48"><path d="M15 5a4 4 0 0 1 8 0v15l1.6-.4a3.8 3.8 0 0 1 4.6 2.8l.2 1 1-.2a3.8 3.8 0 0 1 4.5 3l.6 3.2c.3 1.6.5 3.2.5 4.8v1.3C36 41.3 30.8 46 24.6 46h-3.2c-4 0-7.4-1.9-9.6-5.1L5 31a3.4 3.4 0 0 1 5.3-4.3l4.7 4.7z" fill="#fff3d4" stroke="#3b2715" stroke-width="2.4" stroke-linejoin="round"/></svg>';
 let box=null,shades=[],ring,hand,bubble,skip,el=null,since=0,picked=0,raf=0,placed='';
 function build(){
  box=document.createElement('div');box.id='guideFocus';box.hidden=true;
  box.innerHTML='<i class="gf-shade"></i><i class="gf-shade"></i><i class="gf-shade"></i><i class="gf-shade"></i><i class="gf-ring"></i>'+
   '<span class="gf-hand" aria-hidden="true">'+HAND+'</span><p class="gf-bubble" role="status"><small></small><b></b></p><button type="button" class="gf-skip" hidden>안내 끄기</button>';
  shades=[...box.querySelectorAll('.gf-shade')];ring=box.querySelector('.gf-ring');hand=box.querySelector('.gf-hand');bubble=box.querySelector('.gf-bubble');skip=box.querySelector('.gf-skip');
  const stop=e=>{e.preventDefault();e.stopPropagation();hand.classList.remove('gf-nudge');void hand.offsetWidth;hand.classList.add('gf-nudge')};
  shades.forEach(x=>{x.addEventListener('pointerdown',stop);x.addEventListener('click',stop);x.addEventListener('touchstart',stop,{passive:false})});
  skip.addEventListener('click',()=>{hide();pausePlayerJourney()});
  document.body.appendChild(box);
 }
 const usable=x=>x&&x.isConnected&&!x.disabled&&x.getClientRects().length?x:null;
 // The one button to press now.
 function pick(){
  const g=guidance(),step=QUICK_GUIDE[g.step];
  if(g.status!=='active'||!step||g.completeAt||guideWaiting()||dungeonRun||resultAction||diamondRequest||forgeBusy||$('classOnboarding')?.hidden===false)return null;
  if(step.here())return usable(guideStepTarget());
  const way=step.way?.();
  return way?usable(document.querySelector(way)):null;
 }
 function hide(){if(box&&!box.hidden){box.hidden=true;document.body.classList.remove('guide-focus-on')}placed=''}
 const at=(x,l,tp,w,h)=>{x.style.cssText='left:'+l+'px;top:'+tp+'px;width:'+Math.max(0,w)+'px;height:'+Math.max(0,h)+'px'};
 function place(now){
  const r=el.getBoundingClientRect(),W=innerWidth,H=innerHeight,p=5;
  if(!r.width||!r.height||r.bottom<0||r.top>H){hide();return}
  const g=guidance(),step=QUICK_GUIDE[g.step];
  const L=Math.max(0,r.left-p),T=Math.max(0,r.top-p),R=Math.min(W,r.right+p),B=Math.min(H,r.bottom+p);
  skip.hidden=now-since<20000;
  const key=[L,T,R,B,W,H,g.step,skip.hidden].map(Math.round).join();
  if(key===placed)return;placed=key;
  if(box.hidden){box.hidden=false;document.body.classList.add('guide-focus-on')}
  at(shades[0],0,0,W,T);at(shades[1],0,B,W,H-B);at(shades[2],0,T,L,B-T);at(shades[3],R,T,W-R,B-T);at(ring,L,T,R-L,B-T);
  bubble.querySelector('small').textContent='첫 모험 '+(g.step+1)+'/'+QUICK_GUIDE.length;
  bubble.querySelector('b').textContent=step.text;
  const down=H-B>=T,cx=(L+R)/2,bw=Math.min(300,W-24),bl=Math.min(Math.max(12,cx-bw/2),W-bw-12);
  hand.classList.toggle('gf-up',!down);
  hand.style.left=Math.round(Math.min(W-40,Math.max(0,cx-20)))+'px';
  hand.style.top=Math.round(down?B-4:T-44)+'px';
  bubble.style.width=bw+'px';bubble.style.left=Math.round(bl)+'px';
  const bh=bubble.offsetHeight||56;
  bubble.style.top=Math.round(down?Math.min(H-bh-8,B+46):Math.max(8,T-48-bh))+'px';
 }
 function frame(now){
  raf=0;
  if(!s||guidance().status!=='active'){hide();el=null;return}
  if(now-picked>180){
   picked=now;const next=pick();
   if(next!==el){el=next;since=now;placed='';if(el&&activeScreen!=='home')el.scrollIntoView?.({block:'nearest'})}
  }
  if(el)place(now);else hide();
  raf=requestAnimationFrame(frame);
 }
 return {start(){if(typeof requestAnimationFrame!=='function'||!document.body)return;if(!box)build();if(!raf)raf=requestAnimationFrame(frame)},
  get target(){return box&&!box.hidden?el:null}};
})();
// The step's own button, when the player is where the step happens.
function guideStepTarget(){
 const g=guidance(),step=QUICK_GUIDE[g.step];
 if(g.status!=='active'||dungeonRun||!step||g.completeAt||guideWaiting()||!step.here())return null;
 const tag=g.step===2&&!guideHasAreaSkill()?'summon':step.target;
 const root=view?'#content':activeScreen==='home'?'#skillbuttons':'#screenContent';
 return document.querySelector(step.pick&&!view?'#screenContent '+step.pick+':not(:disabled)':root+' [data-guide="'+tag+'"]:not(:disabled)');
}
// A new knight's first adventure starts by itself once the class is chosen (older knights keep their choice).
function autoStartGuide(){
 const g=guidance();
 if(g.status==='offer'&&activeScreen==='home'&&!view&&!dungeonRun&&(s.maxStage||1)<=5&&$('classOnboarding')?.hidden!==false)startPlayerJourney();
}
function paintJourneyPanel(){
 if(!s)return;
 autoStartGuide();
 advanceQuickGuide();
 const g=guidance(),active=g.status==='active'&&!dungeonRun,onHome=activeScreen==='home';
 const feature=$('featureGuide'),popup=$('popupGuide');
 const target=guideStepTarget();
 if(g.status==='active')guideFocus.start();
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
function playerJourneyPopup(){const g=guidance();return `<section class="simple-guide"><h3>첫 모험 안내</h3><p>장비 제작부터 재료 던전까지 일곱 단계를 따라가세요. 첫 완료 보상은 다이아 150개입니다.</p><button class="gold-button" onclick="startPlayerJourney()">${g.status==='done'?'처음부터 다시 보기':g.status==='paused'?'이어하기':'안내 시작'}</button></section>`}
EXTRA_POPUPS.playerJourney=['첫 모험',playerJourneyPopup];
EXTRA_POPUPS.firstAdventureComplete=['첫 모험 완료',()=>'<section class="simple-guide"><p>'+ (tab==='reward'?'일곱 단계를 마쳤습니다. 다이아 150개를 받았습니다.':'일곱 단계를 다시 마쳤습니다.')+'</p>'+button('확인','closeMenu()')+'</section>'];
cast=actionLayer('cast','guided-ui',cast,prev=>function(i,automatic=false){
 const g=guidance(),k=s.slots[i];
 const guideCast=g.status==='active'&&g.step===3&&!dungeonRun&&k>=0&&skillMeta(k).target==='all';
 const ok=prev(i,automatic);
 if(ok&&guideCast&&!g.areaUses){g.areaUses++;paintJourneyPanel()}
 return ok;
});
chooseClass=actionLayer('chooseClass','guided-ui',chooseClass,prev=>function(id){const ok=prev(id);if(ok){tacticsState().selectedPreset='custom';save()}return ok});

// Stable navigation: useful default landing pages and explicit, searchable routes.
SCREEN_META.character[0]='성장';SCREEN_META.content[0]='거점';
navigate=actionLayer('navigate','guided-ui',navigate,prev=>function(page,sub){if(page==='character'&&!sub)sub='growth';if(page==='shop'&&!sub)sub='exchange';if(page==='skills'&&!sub)sub='library';const result=prev(page,sub);paintJourneyPanel();return result});
const SYSTEM_TILES=[
 ['설정','settings',"openMenu('settings')"],['보상 코드','ticket',"openMenu('rewardCode')"],
 ['랭킹','ranking',"openMenu('ranking')"],
 ['공지','quests','openGameNotices()'],['도움말','skills',"openMenu('support')"],
 ['서버','dungeon',"openMenu('servers')"]
];
function convenientMenu(){
 return '<nav class="system-tiles" aria-label="전체 메뉴">'+SYSTEM_TILES.map(([name,icon,action])=>
  `<button type="button" onclick="${action}">${art(icon)}<strong>${name}</strong>${action==='openGameNotices()'?rewardDot('notices'):''}</button>`).join('')+'</nav>';
}
EXTRA_POPUPS.more=['전체 메뉴',convenientMenu];
openMenu=actionLayer('openMenu','guided-ui',openMenu,prev=>function(kind,...args){if(kind==='more'){dismissPopup();}return prev(kind,...args)});
// fix13s: the 11.06 two-monster / eight-skill notice was replaced the same day (three monsters, twelve skills); it is no longer shown.
initClassesCombat=actionLayer('initClassesCombat','guided-ui',initClassesCombat,prev=>function(){prev();document.body.classList.add('guided-ui');const header=document.querySelector('button[aria-label="전체 메뉴"]');if(header)header.setAttribute('title','전체 메뉴');paintJourneyPanel();setInterval(()=>{if(s&&guidance().status==='active'&&!document.hidden)paintJourneyPanel()},500)});

GAME_NOTICES.unshift({id:'triple-arrival-20261106',date:'2026.11.06',tag:'전투 개선',title:'3마리씩 3웨이브 · 몬스터 등장 모션',body:'몬스터가 오른쪽 화면 밖에서 순서대로 들어옵니다. 한 무리 3마리를 처치하고 총 3웨이브를 완료하면 다음 스테이지로 진행합니다. 광역 스킬은 세 적을 함께 공격합니다.'});
// Combat power rise: when a tap (gear, stats, enhancing, crafting that equips) raises combat power, a short band under the stage line
// says by how much, counting up. Rises in a row add up; changes nobody tapped for (buffs in a fight, level ups) are not shown.
const powerRise=(()=>{
 let lastState=null,lastPower=0,lastTouch=-1e9,shown=0,from=0,to=0,started=0,raf=0,hideTimer=0,box=null;
 if(typeof document!=='undefined'&&typeof document.addEventListener==='function')
  document.addEventListener('pointerdown',()=>{lastTouch=performance.now()},{capture:true,passive:true});
 function build(){
  box=document.createElement('div');box.id='powerRise';box.setAttribute('role','status');
  box.innerHTML='<p><small>전투력</small><b class="pr-total"></b><strong class="pr-gain"></strong></p>';document.body.appendChild(box);
 }
 function count(now){
  const k=Math.min(1,(now-started)/520),v=Math.round(from+(to-from)*(1-Math.pow(1-k,3)));
  box.querySelector('.pr-total').textContent=ratingText(v);
  raf=k<1?requestAnimationFrame(count):0;
 }
 function show(before,after){
  if(typeof requestAnimationFrame!=='function'||!document.body?.appendChild)return;
  if(!box)build();
  const now=performance.now(),open=box.classList.contains('show');
  shown=open?shown+(after-before):after-before;from=open?to:before;to=after;started=now;
  box.querySelector('.pr-gain').textContent='▲ '+ratingText(shown);box.querySelector('.pr-total').textContent=ratingText(to);fitBand(box);
  if(!open){box.classList.remove('show');void box.offsetWidth}
  box.classList.add('show');box.classList.remove('bump');void box.offsetWidth;box.classList.add('bump');
  if(!raf)raf=requestAnimationFrame(count);
  clearTimeout(hideTimer);hideTimer=setTimeout(()=>box.classList.remove('show'),1800);
 }
 function check(){
  if(!s)return;
  const value=Math.round(combatPower());
  if(lastState===s&&value>lastPower&&performance.now()-lastTouch<2000&&!dungeonRun)show(lastPower,value);
  lastState=s;lastPower=value;
 }
 return {check};
})();
paint=actionLayer('paint','power-rise',paint,prev=>function(...args){const result=prev.apply(this,args);try{powerRise.check()}catch{}return result});
