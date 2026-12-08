/* Visible combat feedback, coherent shop values and isolated VIP previews. */
'use strict';
let enemyRespawnUntil=0,defeatTimer=0,noticeRewardTimer=0,noticeRewards={},vipPreview=1;
function paintBattleSwitch(id,label,on){const el=$(id);el.classList.toggle('orb-on',on);el.classList.toggle('orb-off',!on);el.innerHTML='<span class="orb-symbol">'+(id==='auto'?'<ui-mark data-shape=swords aria-hidden=true></ui-mark>':'<ui-mark data-shape=crown aria-hidden=true></ui-mark>')+'</span><span class="orb-label">'+label+'</span>';el.setAttribute('role','switch');el.setAttribute('aria-checked',String(on));el.setAttribute('aria-label',label+' '+(on?'켜짐':'꺼짐'));}

function rewardNotice(rewards,title='보상 수령 완료'){
 for(const [k,n] of Object.entries(rewards))if(Number.isFinite(n)&&n>0)noticeRewards[k]=(noticeRewards[k]||0)+n;
 if(!Object.keys(noticeRewards).length)return;
 clearTimeout(noticeRewardTimer);noticeRewardTimer=setTimeout(()=>{const el=$('notice'),rows=Object.entries(noticeRewards);noticeRewards={};el.className='notice reward-notice show';el.innerHTML='<span class="notice-confirm"><ui-mark data-shape=check aria-hidden=true></ui-mark></span><div class="notice-body"><strong>'+safeText(title)+'</strong><div class="notice-items">'+rows.map(([k,n])=>'<span>'+art(RESOURCE_ART[k]||'quests')+'<b>+'+compact(n)+'</b><small>'+safeText(RESOURCE_NAMES[k]||k)+'</small></span>').join('')+'</div></div>';hydrateArt(el);clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3800)},40);
}
// Condition not met (locked, short of something, a step to do first): a wide band across the middle of the screen
// that cannot be missed, instead of the small notice at the bottom. Errors (no connection, bad save) stay small notices.
const CONDITION_TEXT=/부족|필요합니다|먼저|클리어 시 열립니다|조건을 달성|이후 열립니다|이상부터/;
let conditionBandTimer=0;
function conditionBand(message){
 const text=String(message);
 if(!CONDITION_TEXT.test(text)||typeof document==='undefined'||typeof document.createElement!=='function'||!document.body?.appendChild)return false;
 let band=document.getElementById('conditionBand');
 if(!band){band=document.createElement('div');band.id='conditionBand';band.setAttribute('role','status');band.setAttribute('aria-live','polite');
  band.innerHTML='<p><i class="cb-mark" aria-hidden="true"></i><span></span></p>';document.body.appendChild(band)}
 const span=band.querySelector('span'),mark=band.querySelector('.cb-mark');if(!span)return false;
 // A lock only for what opens later; a shortage needs no lock.
 if(mark)mark.innerHTML=/열립니다/.test(text)&&typeof lockMark==='function'?lockMark():'';
 span.textContent=text;fitBand(band);band.classList.remove('show');void band.offsetWidth;band.classList.add('show');
 clearTimeout(conditionBandTimer);conditionBandTimer=setTimeout(()=>band.classList.remove('show'),1900);
 if(s?.haptics&&typeof navigator!=='undefined'&&navigator.vibrate)try{navigator.vibrate([20,40,20])}catch{}
 return true;
}
// Bands fitted to the phone: under the stage line on the adventure screen (a little above the middle elsewhere), always inside the
// screen and its safe area, and a line too long for the band shrinks to fit (down to 70% and never under 9 px, then it wraps). Refitted on resize/rotation.
function fitBand(el){
 if(!el?.getBoundingClientRect)return;
 const p=el.querySelector('p');
 const route=typeof activeScreen==='undefined'||activeScreen==='home'?document.getElementById('route')?.getBoundingClientRect?.():null;
 const h=el.offsetHeight||48,H=typeof innerHeight==='number'?innerHeight:0;
 if(!H||!el.style)return;
 el.style.top=route&&route.height&&route.bottom>0?Math.round(Math.max(8,Math.min(route.bottom+4,H-h-8)))+'px':'';
 if(!p)return;
 p.style.setProperty('--fit','1');p.style.whiteSpace='';
 const room=el.offsetWidth*.84,need=p.scrollWidth;
 // Never below 9 px on any phone: past that floor the line wraps into two inside the band.
 if(need>room){const base=parseFloat(getComputedStyle(p).fontSize)||12,floor=Math.min(1,Math.max(.7,9/base)),k=Math.max(floor,room/need);
  p.style.setProperty('--fit',k.toFixed(3));if(room/need<floor)p.style.whiteSpace='normal'}
}
if(typeof addEventListener==='function')addEventListener('resize',()=>{for(const id of ['conditionBand','powerRise']){const el=document.getElementById(id);if(el?.classList.contains('show'))fitBand(el)}},{passive:true});
// The band's art loads with the game, so the first band already has it.
if(typeof Image==='function')try{new Image().src='./assets/ui-kit/condition-band.webp'}catch{}
// Where the finger landed: a small burst of starlight at every tap, everywhere in the game (kept off with less motion or power saving).
const tapSpark=(()=>{
 let pool=[],next=0,last=0;
 function quiet(){return document.body.classList.contains('low-motion')||document.body.classList.contains('power-saving')||matchMedia?.('(prefers-reduced-motion: reduce)').matches}
 function at(e){
  if(!e.isPrimary&&e.pointerType!=='mouse'||quiet())return;
  const now=performance.now();if(now-last<40)return;last=now;
  if(!pool.length)for(let i=0;i<5;i++){const x=document.createElement('div');x.className='tap-spark';x.setAttribute('aria-hidden','true');
   x.innerHTML='<b></b>'+'<i></i>'.repeat(6);document.body.appendChild(x);pool.push(x)}
  const x=pool[next++%pool.length];
  x.style.left=e.clientX+'px';x.style.top=e.clientY+'px';x.style.setProperty('--turn',Math.round(Math.random()*60)+'deg');
  x.classList.remove('go');void x.offsetWidth;x.classList.add('go');
 }
 if(typeof document!=='undefined'&&typeof document.addEventListener==='function'&&typeof matchMedia==='function')
  document.addEventListener('pointerdown',at,{capture:true,passive:true});
 return {at};
})();
function notice(message){if(conditionBand(message))return;const el=$('notice');el.className='notice info-notice show';el.innerHTML='<span class="notice-confirm"><ui-mark data-shape=diamond aria-hidden=true></ui-mark></span><div class="notice-body">'+safeText(String(message))+'</div>';clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);
 // The 진동 setting: a short buzz with each notice.
 if(s?.haptics&&typeof navigator!=='undefined'&&navigator.vibrate)try{navigator.vibrate(20)}catch{}}
// Capture actual wallet deltas, so every successful claim displays the exact paid amounts.
function announceRewards(fn){const wrapped=function(...args){const before={};for(const k of Object.keys(RESOURCE_NAMES))if(k!=='tickets')before[k]=s[k]||0;const result=fn.apply(this,args),reward={};for(const k of Object.keys(before)){const after=s[k]||0;if(after>before[k])reward[k]=after-before[k]}rewardNotice(reward);return result};wrapped.original=fn;return wrapped}
claimQuest=actionLayer('claimQuest','combat-feedback',claimQuest,announceRewards);claimAttendance=actionLayer('claimAttendance','combat-feedback',claimAttendance,announceRewards);claimMonthDay=actionLayer('claimMonthDay','combat-feedback',claimMonthDay,announceRewards);claimShopDaily=actionLayer('claimShopDaily','combat-feedback',claimShopDaily,announceRewards);claimNewbie=actionLayer('claimNewbie','combat-feedback',claimNewbie,announceRewards);claimMine=actionLayer('claimMine','combat-feedback',claimMine,announceRewards);claimExpedition=actionLayer('claimExpedition','combat-feedback',claimExpedition,announceRewards);claimOffline=actionLayer('claimOffline','combat-feedback',claimOffline,announceRewards);claimPass=actionLayer('claimPass','combat-feedback',claimPass,announceRewards);claimSeason=actionLayer('claimSeason','combat-feedback',claimSeason,announceRewards);claimAllPass=actionLayer('claimAllPass','combat-feedback',claimAllPass,announceRewards);claimAllMail=actionLayer('claimAllMail','combat-feedback',claimAllMail,announceRewards);claimMailById=actionLayer('claimMailById','combat-feedback',claimMailById,announceRewards);
// Bulk mail wraps individual claims: suppress inner presentation to avoid double counts.
claimMailById=actionLayer('claimMailById','combat-feedback-2',claimMailById,prev=>function(id,quiet=false){return quiet?prev.original(id,quiet):prev(id,quiet)});

function clearDefeatFeedback(){clearTimeout(defeatTimer);enemyRespawnUntil=0;const layer=$('defeatFx');if(layer)layer.remove();$('mobActor').classList.remove('awaiting-spawn');$('mobActor').classList.remove('enemy-arrival');$('battle').classList.remove('enemy-defeated')}
function showDefeatFeedback(e){
 if(activeScreen!=='home'||view||document.hidden)return;
 clearDefeatFeedback();
 // The successor already owns this lane and has its own entrance.
 if(e.actorWave!==$('mobActor').dataset.wave)return;
 const layer=document.createElement('div');layer.id='defeatFx';layer.className='defeat-feedback '+(e.boss?'boss-defeat':'')+(motionAllowed()?'':' minimal-defeat');
 layer.innerHTML='<div class="fallen-creature '+(e.boss?'fallen-boss':'')+'">'+art(e.art)+'</div><div class="defeat-caption"><b>'+(e.boss?'BOSS CLEAR':'처치 완료')+'</b><span>'+safeText(e.name)+'</span></div>';
 $('battle').appendChild(layer);hydrateArt(layer);
 if(e.fallAt){
  const fallen=layer.querySelector('.fallen-creature'),r=e.fallAt;
  if(r.still)fallen.hidden=true;
  Object.assign(fallen.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',right:'auto',bottom:'auto'});
  adventureFx.defeat(r,e.region,weaponAudio.surface(e.region,e.boss?3:e.variant),e.boss);
 }
 $('battle').classList.add('enemy-defeated');$('mobActor').classList.add('awaiting-spawn');enemyRespawnUntil=Date.now()+460;
 defeatTimer=setTimeout(()=>{layer.remove();$('battle').classList.remove('enemy-defeated');$('mobActor').classList.remove('awaiting-spawn');$('mobActor').classList.add('enemy-arrival');enemyRespawnUntil=0;setTimeout(()=>$('mobActor').classList.remove('enemy-arrival'),280)},460);
}
// Dungeon bosses advance or open their result screen on death. Only campaign
// defeats have a respawn interval during which the fallen actor can be shown.
function captureCampaignDefeat(){
 const e=encounterFor(s.stage,null),target=$('mobActor');
 e.fallAt=adventureFx.deathAnchor(target);
 e.actorWave=target.dataset.wave;
 if(e.boss&&warriorMotion.visible())actorMotion.hitStop(190,target);
 return e;
}
travel=actionLayer('travel','combat-feedback',travel,prev=>function(d){clearDefeatFeedback();return prev(d)});
navigate=actionLayer('navigate','combat-feedback',navigate,prev=>function(page,sub){if(page!=='home')clearDefeatFeedback();return prev(page,sub)});
load=actionLayer('load','combat-feedback',load,prev=>function(){clearDefeatFeedback();return prev()});

const VIP_LEVELS=[
 {threshold:1200,gift:{gems:22,ore:11}},
 {threshold:5900,gift:{gems:66,ore:22,summonTickets:1}},
 {threshold:14000,gift:{gems:110,ore:33,summonTickets:2}},
 {threshold:33000,gift:{gems:200,ore:55,summonTickets:3}},
 {threshold:55000,gift:{gems:275,ore:77,relicShards:33}},
 {threshold:100000,gift:{gems:440,ore:110,summonTickets:5}},
 {threshold:200000,gift:{gems:770,ore:154,rouletteCoins:5}},
 {threshold:350000,gift:{gems:1100,ore:220,summonTickets:10}},
 {threshold:500000,gift:{gems:1650,ore:308,rouletteCoins:10}}
];
function normalizeBenefits(a){a.vipLifetimeSpent=Math.floor(bounded(Math.max(a.vipLifetimeSpent||0,a.season?.spent||0)));a.vipRewards=recordMap(a.vipRewards);a.vipRewards.gifts=recordMap(a.vipRewards.gifts);a.vipRewards.daily=typeof a.vipRewards.daily==='string'?a.vipRewards.daily:'';return a}
addSaveStep('benefits',{start:function(prior){return normalizeBenefits(prior)},load:function(prior,data){return normalizeBenefits(prior)}});
resetDay=actionLayer('resetDay','combat-feedback',resetDay,prev=>function(){if(s)normalizeBenefits(s);prev()});
function vipSpend(){return gmAllowed()&&Number.isFinite(testSession.vipSpend)?testSession.vipSpend:s.vipLifetimeSpent||0}
function vipLevel(){return VIP_LEVELS.filter(v=>vipSpend()>=v.threshold).length}
function setVipPreview(i){vipPreview=Math.max(1,Math.min(VIP_LEVELS.length,i));render()}
function previewVipEntitlement(){if(!gmAllowed())return false;testSession.vipSpend=VIP_LEVELS[vipPreview-1].threshold;paint();return true}
// Old cached controls cannot grant the removed daily benefit.

openMenu=actionLayer('openMenu','combat-feedback',openMenu,prev=>function(kind,arg){if(kind==='vip')vipPreview=Math.max(1,vipLevel());return prev(kind,arg)});

// Additional main quests continue the first difficulty without changing old IDs.
const EXTRA_MAIN_STAGES=[150,200,250,300],legacyQuestCount=Q.length;
for(const stage of EXTRA_MAIN_STAGES)Q.push(['노말 STAGE '+stage+' 도달',()=>s.maxStage>=stage]);
questProgress=actionLayer('questProgress','combat-feedback',questProgress,prev=>function(i){return i>=legacyQuestCount&&i<Q.length?[Math.min(s.maxStage,300),EXTRA_MAIN_STAGES[i-legacyQuestCount]]:prev(i)});
