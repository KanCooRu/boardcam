'use strict';

// A stage boss has 30 seconds of combat time. The wall deadline survives suspension and reload.
const STAGE_BOSS_LIMIT_MS=30000;
let stageBossResolving=false;
function stageBossActive(){return !!s?.classId&&!dungeonRun&&s.stage%10===0}
function stageBossAttempt(now=Date.now()){
 if(!stageBossActive())return null;
 let a=s.stageBossAttempt;
 const speed=s.speed===2?2:1;
 if(!a||a.stage!==s.stage||a.battle!==(s.battleCount||0)||!Number.isFinite(a.deadline)||!Number.isFinite(a.started)||a.started>now||a.deadline>a.started+STAGE_BOSS_LIMIT_MS+1){
  a=s.stageBossAttempt={stage:s.stage,battle:s.battleCount||0,started:now,speed,deadline:now+STAGE_BOSS_LIMIT_MS/speed};save();
 }else if(a.speed!==speed){
  // Old saves measured the original deadline in real seconds. Consume elapsed
  // time at the old rate before converting the remainder, including on reload.
  const left=Math.max(0,Math.min(STAGE_BOSS_LIMIT_MS,(a.deadline-now)*(a.speed===2?2:1)));
  a.speed=speed;a.deadline=now+left/speed;save();
 }
 return a;
}
function stageBossTick(now=Date.now()){
 if(stageBossResolving)return false;
 if(!stageBossActive()){
  if(!dungeonRun&&s?.stageBossAttempt)s.stageBossAttempt=null;
  paintStageBossHUD(now);return true;
 }
 const a=stageBossAttempt(now);
 if(now>=a.deadline){retreatBoss('timeout');return false}
 paintStageBossHUD(now);return true;
}
function canChallengeStageBoss(){
 return !!s?.classId&&!dungeonRun&&s.stage%10===9&&s.stage<CAMPAIGN_LIMIT&&(s.campaignCleared>=s.stage||s.maxStage>s.stage);
}
function paintStageBossHUD(now=Date.now()){
 const retry=$('retryBoss'),clock=$('stageBossClock');
 if(retry){retry.hidden=!canChallengeStageBoss();retry.setAttribute('aria-label','보스 도전 · 30초 안에 처치');}
 if(!clock)return;
 const a=s.stageBossAttempt,active=stageBossActive()&&a?.stage===s.stage;
 clock.hidden=!active;
 if(!active)return;
 const left=Math.max(0,a.deadline-now)*(a.speed===2?2:1),seconds=Math.ceil(left/1000);
 $('stageBossSeconds').textContent=String(seconds).padStart(2,'0');
 $('stageBossTimeFill').style.width=(left/STAGE_BOSS_LIMIT_MS*100)+'%';
 clock.classList.toggle('urgent',seconds<=10);
 clock.setAttribute('aria-label','보스 제한시간 '+seconds+'초 남음');
}
const paintBattleBeforeBossClock=paintBattle;
paintBattle=function(){paintBattleBeforeBossClock();stageBossTick()};
const retreatBeforeBossClock=retreatBoss;
retreatBoss=function(reason='defeated'){
 if(stageBossResolving||!stageBossActive())return false;
 stageBossResolving=true;
 const defeated=s.stage;
 s.campaignCleared=Math.max(s.campaignCleared||0,defeated-1);
 tacticsState().encounter=null;
 s.stageBossAttempt=null;
 try{retreatBeforeBossClock()}finally{stageBossResolving=false}
 s.lastStageBossFailure={stage:defeated,reason,at:Date.now()};save();
 const message=reason==='timeout'?'제한시간 30초 초과':'캐릭터 체력 소진';
 banner('보스 도전 실패 · '+message);
 offerDefeatHelp(defeated,true);
 paintStageBossHUD();return true;
};
const retryBeforeBossClock=retryBoss;
retryBoss=function(){
 if(dungeonRun||!s.classId)return false;
 if(stageBossActive()){notice('이미 보스에 도전 중입니다');return false}
 if(!canChallengeStageBoss())return false;
 s.stageKills=0;tacticsState().encounter=null;
 s.maxStage=Math.max(s.maxStage,s.stage+1);s.stageBossAttempt=null;
 retryBeforeBossClock();stageBossTick();return true;
};
const damageBeforeBossClock=applyDamage;
applyDamage=function(...args){
 if(stageBossActive()&&!stageBossTick())return false;
 const result=damageBeforeBossClock(...args);
 stageBossTick();return result;
};
const attackBeforeBossClock=performClassAttack;
performClassAttack=function(...args){if(stageBossActive()&&!stageBossTick())return false;return attackBeforeBossClock(...args)};
const expansionBeforeBossClock=initExpansion;
initExpansion=function(){
 expansionBeforeBossClock();
 const retry=$('retryBoss');
 retry.innerHTML='<img src="./assets/boss-challenge.webp" alt=""><span>지역 보스</span><strong>도전 터치</strong>';
 const clock=document.createElement('div');clock.id='stageBossClock';clock.className='stage-boss-clock';clock.setAttribute('role','timer');
 clock.innerHTML='<i id="stageBossTimeFill" aria-hidden="true"></i><em id="stageBossSeconds" aria-hidden="true">30</em>';
 $('battle').appendChild(clock);stageBossTick();
 document.addEventListener('visibilitychange',()=>stageBossTick());
};

// Individually bounded pet images avoid atlas cell bleed and rounded-corner clipping.
petArt=function(i,cls='',scene='menu'){
 const id=Number.isInteger(+i)&&COMPANIONS[+i]?+i:0;
 const folder=scene==='battle'?'pets':'court-art/pets';
 return `<img class="art companion-art pet-image ${cls}" src="./assets/${folder}/companion-${id}.webp" width="320" height="320" alt="${COMPANIONS[id][0]}" decoding="async">`;
};

// Shared new artwork for selection, wardrobe, rewards and the four combat poses.
function matureArtURL(key,combat=false){
 const revision=key.startsWith('archer-')?142:combat&&(key==='mage-1'||key==='mage-2')?135:134;
 return './assets/proportions/'+key+(combat?'-combat':'')+'.webp?v='+revision;
}
const atlasBeforeMatureArt=classAtlas;
classAtlas=function(id,rank){
 const key=id+'-'+rank;
 return MATURE_ART[key]?{image:hairVolume.background(matureArtURL(key,true),key,'strip'),size:'400% 100%',scale:1,y:0}:atlasBeforeMatureArt(id,rank);
};
const portraitBeforeMatureArt=playerPortraitStyle;
playerPortraitStyle=function(id,rank){
 const key=id+'-'+(rank===6?'event':rank),a=MATURE_ART[key];
 if(!a)return portraitBeforeMatureArt(id,rank);
 return `--display-height:${a.height};--display-span:${Math.max(.7,a.span)};--display-body:${id==='shadow'?'165px':'200px'};--class-atlas:${hairVolume.background(matureArtURL(key),key,'still')};--atlas-size:100% 100%;--rank-y:0%;--sprite-scale:1;--foot-x:${-a.x*100}%;--foot-y:${-a.y*100}%;`;
};
const heroBeforeMatureArt=paintHeroCostume;
paintHeroCostume=function(){
 heroBeforeMatureArt();
 if(outfitRigRank()==='season2'){
  const hero=$('heroActor');hero.style.setProperty('--class-atlas',hairVolume.background(seasonTwoArt(s.classId,'combat'),s.classId+'-season2','strip'));
  hero.style.setProperty('--atlas-size','400% 100%');hero.style.setProperty('--rank-y','0%');hero.style.setProperty('--sprite-scale',1);return;
 }
 const key=s.classId+'-'+outfitRigRank(),a=MATURE_ART[key];
 if(!a)return;
 const hero=$('heroActor');
 hero.style.setProperty('--class-atlas',hairVolume.background(matureArtURL(key,true),key,'strip'));
 hero.style.setProperty('--atlas-size','400% 100%');hero.style.setProperty('--rank-y','0%');hero.style.setProperty('--sprite-scale',1);
 $('battle').style.setProperty('--hero-health-height',(a.height*34.3+1.5)+'cqw');
};
CLASSES[4].outfits[3]=COSTUME_NAMES[27]='월광 별자리의 사수';
CLASSES[4].outfits[5]=COSTUME_NAMES[29]='왕실의 명궁';
