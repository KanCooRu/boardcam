/* Recorded weapon hits and distinct skill cues. No oscillator fallback. */
'use strict';
const SFX_ASSET='./assets/048c959f1c5abcf00835.mp3';
const SFX_CUES={"swing1":{"start":0.15,"duration":0.32},"swing2":{"start":0.65,"duration":0.34},"blade1":{"start":1.17,"duration":0.52},"blade2":{"start":1.87,"duration":0.54},"heavy":{"start":2.59,"duration":0.8},"arrow":{"start":3.57,"duration":0.28},"pierce":{"start":4.03,"duration":0.32},"fire":{"start":4.53,"duration":0.85},"ice":{"start":5.56,"duration":0.8},"lightning":{"start":6.54,"duration":0.65},"holy":{"start":7.37,"duration":0.9},"heal":{"start":8.45,"duration":1.3},"skill0":{"start":9.93,"duration":0.53878125},"skill1":{"start":53.364125,"duration":1.82},"skill2":{"start":56.16146875,"duration":1.7230625},"skill3":{"start":13.31003125,"duration":0.575},"skill4":{"start":14.06503125,"duration":1.05034375},"skill5":{"start":15.295375,"duration":0.375},"skill6":{"start":15.850375,"duration":1.8740625},"skill7":{"start":17.9044375,"duration":1.0866875},"skill8":{"start":19.171125,"duration":1.55628125},"skill9":{"start":20.90740625,"duration":0.458625},"skill10":{"start":21.54603125,"duration":3.92790625},"skill11":{"start":25.6539375,"duration":1.19040625},"skill12":{"start":27.02434375,"duration":0.85915625},"skill13":{"start":28.0635,"duration":1.8760625},"skill14":{"start":30.1195625,"duration":1.92165625},"skill15":{"start":32.22121875,"duration":3.36},"skill16":{"start":35.76121875,"duration":1.0200625},"skill17":{"start":36.96128125,"duration":0.54859375},"skill18":{"start":37.689875,"duration":0.95975},"skill19":{"start":38.829625,"duration":0.81303125},"forge":{"start":39.82265625,"duration":1.2},"reward":{"start":41.20265625,"duration":1.05},"victory":{"start":42.43265625,"duration":1.9},"defeat":{"start":44.51265625,"duration":1.35},"click":{"start":46.04265625,"duration":0.12},"attackWarrior":{"start":46.52265625,"duration":0.53878125},"attackShadow":{"start":47.2414375,"duration":0.3985625},"attackPaladin":{"start":47.82,"duration":0.7384375},"attackMage":{"start":48.7384375,"duration":0.82890625},"attackArcher":{"start":49.74734375,"duration":0.54859375}};
const actionBanks=Object.fromEntries(CLASSES.map(({id})=>[id,{url:'./assets/combat-'+id+(id==='warrior'?'-v60.mp3':'-v59.mp3'),buffer:null,pending:null,retryAt:0}]));
const sfx={url:SFX_ASSET,buffer:null,pending:null,bus:null,context:null,voices:[],last:new Map(),counter:0,retryAt:0};
const skillTakes=new Map();
const NORMAL_ATTACK_SOUNDS={warrior:'attackWarrior',shadow:'attackShadow',paladin:'attackPaladin',mage:'attackMage',archer:'attackArcher'};
function normalAttackSound(classId=s.classId){return NORMAL_ATTACK_SOUNDS[classId]||NORMAL_ATTACK_SOUNDS.warrior}
function soundVolume(){return (Number.isFinite(s.soundVolume)?Math.max(0,Math.min(100,s.soundVolume)):55)/100}
function stopSoundEffects(){
 for(const v of sfx.voices){try{v.source.stop();v.source.disconnect();v.gain.disconnect()}catch(e){}if(v.timer)clearTimeout(v.timer)}
 sfx.voices=[];sfx.last.clear();
}
function warmSoundEffects(job=s?.classId){
 if(!s?.sound||!soundContext||document.hidden)return;
 const ctx=soundContext;enemySound.warm();
 for(const bank of [sfx,actionBanks[job]]){
  if(!bank||bank.buffer||bank.pending||Date.now()<bank.retryAt)continue;
  bank.pending=fetch(bank.url).then(r=>{if(!r.ok)throw Error('SFX unavailable');return r.arrayBuffer()})
   .then(bytes=>new Promise((resolve,reject)=>ctx.decodeAudioData(bytes,resolve,reject)))
   .then(buffer=>{bank.buffer=buffer;bank.retryAt=0})
   .catch(()=>{bank.retryAt=Date.now()+15000}).finally(()=>{bank.pending=null});
 }
}
function chooseSound(type,options={}){
 const alternating=++sfx.counter%2+1;
 const skill=Number.isInteger(options.skillId)&&options.skillId>=0&&options.skillId<CLASS_SKILLS.length;
 if(skill&&weaponAudio.recipe(options.skillId)){
  if(type==='swing')return 'cast'+options.skillId;
  if(type==='impact')return 'hit'+options.skillId;
 }
 // Other original recordings already contain their full attack.
 if(skill&&type==='impact')return options.echo?null:'skill'+options.skillId;
 if(skill&&type==='swing')return null;
 // Normal attacks have their own class cue, including critical hits. Do not
 // double it with the legacy sword/arrow windup or generic critical-hit sound.
 if(options.skillId===-1&&(type==='swing'||type==='impact'))return type==='impact'&&!options.echo?normalAttackSound(options.classId||s.classId):null;
 if(type==='swing')return options.effect==='arrow'||['volley','rain','pierce'].includes(options.effect)?'arrow':['fire','ice','lightning','meteor','heal','holy','shield','judgment'].includes(options.effect)?null:'swing'+alternating;
 if(type==='impact'){
  const effect=options.effect||'cleave';
  if(['arrow','volley','pierce','rain'].includes(effect))return 'pierce';
  if(['fire','meteor'].includes(effect))return 'fire';
  if(effect==='ice')return 'ice';
  if(['lightning','storm'].includes(effect))return 'lightning';
  if(['holy','shield','judgment'].includes(effect))return 'holy';
  if(effect==='heal')return 'heal';
  if(effect==='quake'||options.crit)return 'heavy';
  return 'blade'+alternating;
 }
 if(type==='hit')return normalAttackSound(options.classId||s.classId);
 if(type==='skill')return 'fire';
 return Object.hasOwn(SFX_CUES,type)?type:null;
}
function combatSoundGain(id){if(id==='skill2')return .5625;if(id==='forge')return 1.35;if(id==='reward')return 1.5;if(id==='click')return .6;return /^(skill\d+|attack[A-Z]\w*)$/.test(id)||['arrow','pierce','swing1','swing2','blade1','blade2','heavy','fire','ice','lightning','holy','heal'].includes(id) ? .8 : 1}
function soundBus(){
 if(sfx.context!==soundContext){stopSoundEffects();sfx.bus?.disconnect();sfx.context=soundContext;sfx.bus=soundContext.createGain();sfx.bus.connect(soundContext.destination)}
 return sfx.bus;
}
function applySoundVolume(){if(sfx.bus&&soundContext){sfx.bus.gain.cancelScheduledValues(soundContext.currentTime);sfx.bus.gain.setTargetAtTime(soundVolume()*.65,soundContext.currentTime,.025)}}
function playSoundClip(buffer,clip,when,volume,rate,bus){
 const source=soundContext.createBufferSource(),gain=soundContext.createGain();
 source.buffer=buffer;source.playbackRate.value=rate;gain.gain.value=volume;
 source.connect(gain);gain.connect(bus);
 const voice={source,gain,timer:0};
 const release=()=>{const i=sfx.voices.indexOf(voice);if(i>=0)sfx.voices.splice(i,1);try{source.disconnect();gain.disconnect()}catch(e){}clearTimeout(voice.timer)};
 source.onended=release;
 sfx.voices.push(voice);source.start(when,clip[0],clip[1]);
 voice.timer=setTimeout(release,(when-soundContext.currentTime+clip[1]/rate+.15)*1000);
}
function playSound(type,options={}){
 if(!s?.sound||document.hidden||!soundContext||soundContext.state!=='running')return false;
 const id=chooseSound(type,options);if(!id)return false;
 const k=options.skillId,phased=!!weaponAudio.recipe(k)&&(type==='swing'||type==='impact');
 const job=phased?CLASSES[skillOwnerIndex(k)].id:s.classId,bank=phased?actionBanks[job]:sfx;
 if(!bank.buffer){warmSoundEffects(job);return false}
 const group=phased||/^skill\d+$/.test(id)?id:type==='swing'?'swing':type==='impact'?'impact':id;
 const bus=soundBus(),now=Date.now();
 if(!(phased&&options.echo)&&now-(sfx.last.get(group)??-Infinity)<(group==='impact'?95:70))return false;
 sfx.last.set(group,now);
 const at=soundContext.currentTime+Math.max(0,Math.min(.65,options.delay||0));
 bus.gain.setValueAtTime(soundVolume()*.65,soundContext.currentTime);
 // Keep all components of one strike together, including the second impact at double game speed.
 if(phased&&type==='swing')skillTakes.set(k,((skillTakes.get(k)||0)+1)>>>0);
 const layers=phased?weaponAudio.layers(k,type==='swing'?'cast':'hit',options,skillTakes.get(k)||0):null;
 const count=layers?layers.length:1;
 while(sfx.voices.length+count>24){const old=sfx.voices.shift();try{old.source.stop();old.source.disconnect();old.gain.disconnect()}catch(e){}clearTimeout(old.timer)}
 if(phased){
  for(const layer of layers)playSoundClip(bank.buffer,layer.clip,at+layer.delay,layer.gain*.76,1,bus);
 }else{
  const cue=SFX_CUES[id];if(!cue)return false;
  const rate=/^(skill\d+|attack[A-Z]\w*)$/.test(id)?1:['impact','swing','hit'].includes(type)?[.98,1,1.02][sfx.counter%3]:1;
  playSoundClip(bank.buffer,[cue.start,cue.duration],at,(options.big ? .95 : .82)*combatSoundGain(id),rate,bus);
 }
 return true;
}
function setSoundVolume(value,commit=false){const n=Number(value);if(!Number.isFinite(n))return;s.soundVolume=Math.max(0,Math.min(100,Math.round(n)));applySoundVolume();const label=document.getElementById('soundVolumeValue');if(label)label.textContent=s.soundVolume+'%';if(commit)save()}
function previewSound(id){
 if(!TEST_TOOLS_ENABLED)return;
 wakeAudio();
 if(!s.sound){notice('효과음을 먼저 켜 주세요');return}
 const skill=/^skill(\d+)$/.exec(id),k=skill?Number(skill[1]):-1;
 const job=weaponAudio.recipe(k)?CLASSES[skillOwnerIndex(k)].id:null;
 if(!(job?actionBanks[job]:sfx).buffer){warmSoundEffects(job||s.classId);notice('효과음을 불러오는 중입니다. 잠시 후 눌러 주세요');return}
 if(job){
  playSound('swing',{skillId:k,big:true,hitCount:SKILL_RULES[k].hits});
  for(let i=0;i<SKILL_RULES[k].hits;i++)playSound('impact',{skillId:k,big:true,echo:i>0,ordinal:i,delay:.27+i*.07});
 }else playSound(id,{big:!!skill});
}
function soundSettings(){return `<section class="music-settings sound-settings" aria-label="효과음 설정"><div class="music-volume-label"><label for="soundVolume">효과음 볼륨</label><output id="soundVolumeValue" for="soundVolume">${Math.round(soundVolume()*100)}%</output></div><input id="soundVolume" data-music-control="true" type="range" min="0" max="100" step="5" value="${Math.round(soundVolume()*100)}" oninput="setSoundVolume(this.value)" onchange="setSoundVolume(this.value,true)"></section>`}
function soundPreviewTools(){return `<section class="music-settings sound-settings"><div class="sound-preview" style="grid-template-columns:repeat(3,minmax(0,1fr))">${[[normalAttackSound(),'일반 공격'],['forge','모루'],['reward','보상']].map(([id,label])=>`<button class="gold-button purple" onclick="previewSound('${id}')">${label}</button>`).join('')}</div>${s.classId?`<p>${currentClass().name} · 스킬 소리 미리듣기</p><div class="sound-preview skill-sound-preview">${classSkillIds().map(k=>`<button class="gold-button purple" onclick="previewSound('skill${k}')">${SK[k][0]}</button>`).join('')}</div>`:''}<small class="sound-mix-note">스킬을 눌러 효과음을 들어보세요.</small></section>`}
wakeAudio=actionLayer('wakeAudio','attack-audio',wakeAudio,prev=>function(){prev();warmSoundEffects()});
applyPreferences=actionLayer('applyPreferences','attack-audio',applyPreferences,prev=>function(){prev();if(!s.sound)stopSoundEffects();else warmSoundEffects();applySoundVolume()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSoundEffects()});
window.addEventListener('pagehide',stopSoundEffects);
// Button taps play the recorded click cue.
document.addEventListener('pointerup',event=>{
 const button=event.target.closest?.('button,[role=button]');
 if(button&&!button.disabled&&!button.closest('#battle,#skillbuttons'))playSound('click');
},true);
