/* Licensed soundtrack transport. Shared AudioContext with SFX, independent music bus. */
'use strict';
const BGM_TRACKS={"starlit-path":{"title":"어둠숲의 여정","scene":"스테이지 · 스테이지 보스","src":"./assets/9331195598f14cc5d0cc.mp3","duration":91.561875},"moonlit-forge":{"title":"별빛 마을","scene":"성운의 거점 · 거점 시설 전용","src":"./assets/ccf14e009d00642b53e9.mp3","duration":95.85171875},"astral-trial":{"title":"시련의 서막","scene":"보스 러시 · 던전","src":"./assets/c9e784074a503e8300ba.mp3","duration":94.227}};
Object.assign(BGM_TRACKS,{
 'lunar-vanguard':{title:'월식의 선봉',scene:'레이드',src:'./assets/music/lunar-vanguard.mp3',duration:53.33334375,encounter:true},
 'caldera-throne':{title:'용암 왕좌',scene:'월드보스',src:'./assets/music/caldera-throne.mp3',duration:56.84209375,encounter:true},
 'arena-counterstep':{title:'결투의 박자',scene:'아레나',src:'./assets/music/arena-counterstep.mp3',duration:54.85715625,encounter:true}
});
const bgm={bus:null,context:null,active:null,outgoing:null,pending:'',generation:0,cache:new Map(),positions:new Map(),status:'off',retryAt:0,errorTrack:''};
const HAVEN_MUSIC_VIEWS=new Set(['online','onlineResult','havenShop','raidComing','guildMember','guildNotice','guildLeave','arenaFoes','arenaLog','arenaPreset','arenaHelp']);
function inHavenMusicScene(){return view?HAVEN_MUSIC_VIEWS.has(view):activeScreen==='content'}
function encounterMusicScene(){
 if(partyRaid.inBattle())return 'lunar-vanguard';
 if(worldBoss.inBattle())return 'caldera-throne';
 const pages=[{view,tab},...popupStack.slice().reverse()];
 for(const page of pages){
  if(page.view==='raidComing'||page.view==='partyRaidHelp')return 'lunar-vanguard';
  if(page.view==='wbRanks'||page.view==='wbRewards')return 'caldera-throne';
  if(page.view==='onlineResult'){
   const kind=s.onlineTest?.lastResult?.kind;
   if(kind==='arena')return 'arena-counterstep';if(kind==='raid')return 'caldera-throne';
  }
  if(page.view==='online')return ({arena:'arena-counterstep',raid:'caldera-throne'})[page.tab]||'';
 }
 return '';
}
function bgmScene(){
 const encounter=encounterMusicScene();if(encounter)return encounter;
 const haven=inHavenMusicScene();
 if(s.musicTrack&&BGM_TRACKS[s.musicTrack]&&!BGM_TRACKS[s.musicTrack].encounter&&(s.musicTrack!=='moonlit-forge'||haven))return s.musicTrack;
 if(haven)return 'moonlit-forge';
 if(dungeonRun)return 'astral-trial';
 return 'starlit-path';
}
function bgmVolume(){return (Number.isFinite(s.musicVolume)?Math.max(0,Math.min(100,s.musicVolume)):45)/100}
function musicStatus(){
 if(!s.music)return '배경음 OFF';
 if(bgm.status==='error')return '음원을 불러오지 못했습니다. 다시 재생을 눌러 주세요.';
 if(bgm.status==='unsupported')return '이 브라우저에서는 배경음을 지원하지 않습니다.';
 if(document.hidden)return '화면을 벗어나 일시 정지 중';
 if(!soundContext||soundContext.state!=='running')return '화면을 터치하면 배경음이 시작됩니다';
 if(bgm.pending)return '선율을 불러오는 중…';
 return '재생 중 · '+BGM_TRACKS[bgm.active?.id||bgmScene()].title;
}
function paintMusicStatus(){const el=document.getElementById('musicStatus');if(el)el.textContent=musicStatus()}
function releaseBgm(voice){
 if(!voice)return;
 if(voice.timer)clearTimeout(voice.timer);
 try{voice.source.stop()}catch(e){}
 try{voice.source.disconnect();voice.gain.disconnect()}catch(e){}
}
function rememberBgmPosition(voice){
 if(voice&&soundContext)bgm.positions.set(voice.id,(voice.offset+Math.max(0,soundContext.currentTime-voice.startedAt))%voice.source.loopEnd);
}
function stopMusic(){
 bgm.generation++;bgm.pending='';rememberBgmPosition(bgm.active);releaseBgm(bgm.active);releaseBgm(bgm.outgoing);
 bgm.active=null;bgm.outgoing=null;bgm.status='off';paintMusicStatus();
}
function musicBus(){
 if(bgm.context!==soundContext){
  releaseBgm(bgm.active);releaseBgm(bgm.outgoing);bgm.active=bgm.outgoing=null;
  bgm.bus?.disconnect();bgm.context=soundContext;bgm.bus=soundContext.createGain();bgm.bus.connect(soundContext.destination);
 }
 return bgm.bus;
}
function applyMusicVolume(){
 if(bgm.bus&&soundContext){const now=soundContext.currentTime;bgm.bus.gain.cancelScheduledValues(now);bgm.bus.gain.setTargetAtTime(bgmVolume(),now,.04)}
}
async function loadBgmTrack(id){
 if(bgm.cache.has(id)){const value=bgm.cache.get(id);bgm.cache.delete(id);bgm.cache.set(id,value);return value}
 const controller=typeof AbortController==='function'?new AbortController():null;
 const timeout=controller?setTimeout(()=>controller.abort(),15000):0;
 try{
  const response=await fetch(BGM_TRACKS[id].src,controller?{signal:controller.signal}:{});
  if(!response.ok)throw Error('BGM unavailable');
  const bytes=await response.arrayBuffer();
  // Callbacks also cover older iOS implementations without Promise decode support.
  const buffer=await new Promise((resolve,reject)=>soundContext.decodeAudioData(bytes,resolve,reject));
  bgm.cache.set(id,buffer);
  while(bgm.cache.size>2)bgm.cache.delete(bgm.cache.keys().next().value);
  return buffer;
 }finally{if(timeout)clearTimeout(timeout)}
}
function startBgm(id,buffer){
 const ctx=soundContext,bus=musicBus(),now=ctx.currentTime;
 bus.gain.setValueAtTime(bgmVolume(),now);
 // Never accumulate more than two voices, even on rapid menu taps.
 releaseBgm(bgm.outgoing);bgm.outgoing=null;
 if(bgm.active){
  const old=bgm.active;rememberBgmPosition(old);old.gain.gain.cancelScheduledValues(now);old.gain.gain.setValueAtTime(old.gain.gain.value,now);old.gain.gain.linearRampToValueAtTime(0,now+1.2);
  old.timer=setTimeout(()=>{releaseBgm(old);if(bgm.outgoing===old)bgm.outgoing=null},1250);bgm.outgoing=old;
 }
 const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;source.loop=true;
 source.loopStart=0;source.loopEnd=Math.min(buffer.duration,BGM_TRACKS[id].duration);
 const offset=(bgm.positions.get(id)||0)%source.loopEnd;
 source.connect(gain);gain.connect(bus);gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(1,now+1.2);source.start(now,offset);
 bgm.active={id,source,gain,timer:0,offset,startedAt:now};bgm.status='playing';paintMusicStatus();
}
function syncMusic(){
 if(!s?.music||document.hidden){if(bgm.active||bgm.outgoing||bgm.pending)stopMusic();return}
 // The village track cannot spill into other screens while the next file loads
 // or during the usual crossfade. This also covers a saved manual selection.
 if(!inHavenMusicScene()||encounterMusicScene()){
  for(const key of ['active','outgoing'])if(bgm[key]?.id==='moonlit-forge'){rememberBgmPosition(bgm[key]);releaseBgm(bgm[key]);bgm[key]=null}
  if(bgm.pending==='moonlit-forge'){bgm.generation++;bgm.pending=''}
 }
 if(!soundContext||soundContext.state!=='running')return;
 const id=bgmScene();
 if(bgm.pending===id)return;
 // Invalidate an in-flight scene load even when returning to the current track.
 if(bgm.pending){bgm.generation++;bgm.pending=''}
 if(bgm.active?.id===id){bgm.status='playing';paintMusicStatus();return}
 if(bgm.errorTrack===id&&Date.now()<bgm.retryAt)return;
 const generation=++bgm.generation;bgm.pending=id;bgm.status='loading';paintMusicStatus();
 loadBgmTrack(id).then(buffer=>{
  if(generation!==bgm.generation)return;
  bgm.pending='';
  if(!s.music||document.hidden||soundContext.state!=='running'||bgmScene()!==id)return;
  bgm.errorTrack='';bgm.retryAt=0;startBgm(id,buffer);
 }).catch(()=>{
  if(generation!==bgm.generation)return;
  bgm.pending='';bgm.errorTrack=id;bgm.retryAt=Date.now()+30000;bgm.status='error';paintMusicStatus();
 });
}
function wakeAudio(){
 if(!s.music&&!s.sound)return;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio){bgm.status='unsupported';paintMusicStatus();return}
  if(!soundContext||soundContext.state==='closed')soundContext=new Audio();
  if(soundContext.state!=='running'){
   const resume=soundContext.resume();
   if(resume&&typeof resume.then==='function')resume.then(()=>{syncMusic();paintMusicStatus()}).catch(()=>paintMusicStatus());
  }else syncMusic();
 }catch(e){bgm.status='unsupported';paintMusicStatus()}
}
function setMusicVolume(value,commit=false){
 const n=Number(value);if(!Number.isFinite(n))return;
 s.musicVolume=Math.max(0,Math.min(100,Math.round(n)));applyMusicVolume();
 const label=document.getElementById('musicVolumeValue');if(label)label.textContent=s.musicVolume+'%';
 if(commit)save();
}
function setMusicTrack(id){if(id!=='auto'&&!BGM_TRACKS[id])return false;s.musicTrack=id;bgm.retryAt=0;syncMusic();save();paintMusicStatus();return true}
function retryMusic(){bgm.retryAt=0;bgm.errorTrack='';wakeAudio()}
function musicSettings(){return `<section class="music-settings" aria-label="배경음 설정"><div class="music-volume-label"><label for="musicVolume">배경음 볼륨</label><output id="musicVolumeValue" for="musicVolume">${Math.round(bgmVolume()*100)}%</output></div><input id="musicVolume" data-music-control="true" type="range" min="0" max="100" step="5" value="${Math.round(bgmVolume()*100)}" oninput="setMusicVolume(this.value)" onchange="setMusicVolume(this.value,true)"><label for="musicTrack">배경음 선택</label><select id="musicTrack" data-music-control="true" onchange="setMusicTrack(this.value)">${[['auto','장면에 맞춰 자동 전환'],...Object.entries(BGM_TRACKS).filter(([,track])=>!track.encounter).map(([id,t])=>[id,t.title+' · '+t.scene])].map(([id,title])=>`<option value="${id}" ${s.musicTrack===id?'selected':''}>${title}</option>`).join('')}</select><p id="musicStatus" role="status">${musicStatus()}</p>${s.music?'<button class="gold-button purple music-retry" onclick="retryMusic()">다시 재생</button>':''}<small>화면을 벗어나면 멈추고, 돌아오면 이어집니다.<br>전투 배속과 관계없이 원래 속도로 재생됩니다.</small><details class="audio-credits"><summary>음원 크레딧</summary><small>BGM: cynicmusic · The Cynic Project<br>Dark Forest Theme / Town Theme RPG / Battle Theme A<br>검: StarNinjas · 마법: JaggedStone, rubberduck<br>기타 효과음: Kenney · 악기: Versilian Studios<br>활·화살·얼음·동전: Joseph Sardin / BigSoundBank · CC0<br>기타 검 바람 소리: artisticdude · CC0<br>일반 공격·모루·보상 등 기존 효과음은 길이·믹스 편집</small><a href="https://opengameart.org/users/cynicmusic" target="_blank" rel="noopener noreferrer">cynicmusic</a> · <a href="https://pixelsphere.org" target="_blank" rel="noopener noreferrer">Pixelsphere</a><small>모루(이전 대검 강타음): <a href="https://freesound.org/people/EminYILDIRIM/sounds/536104/" target="_blank" rel="noopener noreferrer">Sword Hit Heavy — EminYILDIRIM</a>, <a href="https://freesound.org/people/Artninja/sounds/699986/" target="_blank" rel="noopener noreferrer">Heavy Sword Hit — Artninja</a><br><a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> · 길이·속도·음량 편집 및 레이어 믹스</small><small>일반 공격: 검 타격 — remaxim / qubodup (CC0), 단검 베기 — Tuomo Untinen (CC BY 3.0), 성기사 타격 — Brandon Morris (CC BY 3.0), 마법 투사체 — artisticdude (CC BY 3.0), 활시위 — artisticdude (CC0).<br>게임 출처: Flare · Heroes of Hawks Haven · Summoning Wars.<br><a href="https://opengameart.org/content/osare-10-sound-pack" target="_blank" rel="noopener noreferrer">성기사 타격 원본</a> · <a href="https://opengameart.org/content/fire-evil-spell" target="_blank" rel="noopener noreferrer">마법 투사체 원본</a></small><small>분쇄 연격: <a href="https://opengameart.org/content/medieval-sound-effects-weapon-impacts" target="_blank" rel="noopener noreferrer">Medieval Weapon Impacts — Ben Jaszczak &amp; Brian Nelson</a> · 연속된 세 타격 구간 발췌, 음량·형식 변경<br>분쇄 연격: <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener noreferrer">CC0</a><br>대지 가르기: <a href="https://opengameart.org/content/2-high-quality-explosions" target="_blank" rel="noopener noreferrer">2 High Quality Explosions / explode — Michel Baradari</a> · <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a> · 원본 전체 사용, 음역·음량·형식 변경</small><small>기본 스킬 20종: 기존 게임용 효과음 사용 · 분쇄 연격은 연속 녹음 구간 발췌 · 그 외 원본 전체 사용 · 대지 가르기 음역 조정<br>Flare: Brandon Morris (Augmentality) · Blender Foundation<br>Heroes of Hawks Haven: Tuomo Untinen (Reemax)<br>Summoning Wars 전투음: artisticdude · CC0<br>검 타격: remaxim / Iwan “qubodup” Gabovitch · CC0<br>치유: ViRiX Dreamcore (David Mckee)<br>Archers shooting: copyc4t (Paolo D’Emilio), 원본 녹음 Anton · qubodup · Benboncan<br>전술·발견 스킬 40종은 위 녹음을 재편집했습니다. 스킬별로 준비음과 접촉음을 나누고 두 가지 변주를 믹스했습니다.<br>CC0 표시 외 위 스킬 음원: <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a></small><small><a href="https://github.com/flareteam/flare-game/wiki/Credits" target="_blank" rel="noopener noreferrer">Flare 원본·크레딧</a> · <a href="https://opengameart.org/content/rpg-sound-package" target="_blank" rel="noopener noreferrer">Heroes of Hawks Haven</a> · <a href="https://opengameart.org/content/battle-sound-effects" target="_blank" rel="noopener noreferrer">Summoning Wars</a> · <a href="https://opengameart.org/content/3-melee-sounds" target="_blank" rel="noopener noreferrer">검 타격 원본</a> · <a href="https://opengameart.org/content/magic-sfx-sample" target="_blank" rel="noopener noreferrer">ViRiX Magic SFX</a> · <a href="https://soundcloud.com/virix" target="_blank" rel="noopener noreferrer">ViRiX Dreamcore</a> · <a href="https://opengameart.org/users/copyc4t" target="_blank" rel="noopener noreferrer">copyc4t</a> · <a href="https://opengameart.org/content/archers-shooting" target="_blank" rel="noopener noreferrer">Archers shooting</a><br>Archers shooting 원본 녹음: <a href="https://freesound.org/people/Anton/sounds/54/" target="_blank" rel="noopener noreferrer">Anton</a> · <a href="https://freesound.org/people/qubodup/sounds/60030/" target="_blank" rel="noopener noreferrer">qubodup</a> · <a href="https://freesound.org/people/Benboncan/sounds/85019/" target="_blank" rel="noopener noreferrer">Benboncan</a><br>무기 녹음 · Ben Jaszczak, Brian Nelson (Medieval Weapon Textures &amp; Impacts) · Wareya (RPG Foley)<br>재질·환경 녹음 · Joseph SARDIN, Axeline T. (BigSoundBank) · StarNinjas (책장) · HaelDB (기합) · Iwan Gabovitch (눈) · CC0</small></details></section>`}
paint=actionLayer('paint','soundtrack',paint,prev=>function(){prev();syncMusic()});
navigate=actionLayer('navigate','soundtrack',navigate,prev=>function(...args){const result=prev(...args);syncMusic();return result});
openMenu=actionLayer('openMenu','soundtrack',openMenu,prev=>function(...args){const result=prev(...args);syncMusic();return result});
dismissPopup=actionLayer('dismissPopup','soundtrack',dismissPopup,prev=>function(...args){const result=prev(...args);syncMusic();return result});
closeMenu=actionLayer('closeMenu','soundtrack',closeMenu,prev=>function(...args){const result=prev(...args);syncMusic();return result});
switchScreenTab=actionLayer('switchScreenTab','soundtrack',switchScreenTab,prev=>function(key){
 if(!guardFeature(featureForScreen(activeScreen,key)))return false;
 const result=prev(key);syncMusic();return result;
});
render=actionLayer('render','soundtrack',render,prev=>function(){if(document.activeElement?.dataset?.musicControl&&(view==='settings'||(view==='profile'&&tab==='settings')))return;prev()});
applyPreferences=actionLayer('applyPreferences','soundtrack',applyPreferences,prev=>function(){prev();applyMusicVolume()});
document.addEventListener('keydown',wakeAudio,{passive:true});
window.addEventListener('pagehide',stopMusic);
window.addEventListener('pageshow',()=>syncMusic());
