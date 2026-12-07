'use strict';
const PROFILE_FACES=[
 '껄껄대공','방긋펀치','수염꽈배기','칼퇴일섬',
 '피식 공작','귀가 금값','한눈 감정사','웃참자객',
 '왕관은 셀프','빛의 정수리','꽃따귀 부인','수습 전설',
 '별꼴도사','불장난 초범','뒷북예언가','명상인 척',
 '딸기 밀수꾼','곰네 맏형','귀만 만렙','과녁아 튀어'
];
function faceIndex(n){return Number.isInteger(n)&&n>=0&&n<PROFILE_FACES.length?n:-1}
function displayFaceIndex(portrait,job){
 const selected=faceIndex(portrait);
 return selected>=0?selected:Math.max(0,classIndex(job))*4;
}
function faceURL(n){return './assets/profile-portraits/'+String(n).padStart(2,'0')+'.webp?v=145'}
function profileFace(cls=''){
 const n=displayFaceIndex(s.profileFace,s.classId);
 return '<img class="art custom-face '+cls+'" src="'+faceURL(n)+'" alt="'+PROFILE_FACES[n]+'">';
}
function faceControl(){return '<button class="face-control" onclick="openMenu(\'profileFaces\')" aria-label="프로필 초상화 변경">'+profileFace()+'<span aria-hidden="true"><ui-mark data-shape=edit aria-hidden=true></ui-mark></span></button>'}
function facePicker(){
 const selected=faceIndex(s.profileFace);
 return '<div class="face-grid">'+PROFILE_FACES.map((name,i)=>'<button type="button" onclick="selectProfileFace('+i+')" aria-pressed="'+(selected===i)+'"><img src="'+faceURL(i)+'" alt=""><span>'+name+'</span></button>').join('')+'</div>'+
 '<button class="muted-button face-default" onclick="selectProfileFace(-1)" '+(selected<0?'disabled':'')+'>기본 초상화</button>';
}
function paintProfileFace(){
 const n=displayFaceIndex(s.profileFace,s.classId),el=document.querySelector('.profile .portrait');
 if(!el||el.dataset.face===String(n))return;
 el.dataset.face=String(n);
 el.innerHTML='<img alt="" src="'+faceURL(n)+'">';
}
function selectProfileFace(n){
 if(view!=='profileFaces'||(n!==-1&&faceIndex(n)<0))return false;
 s.profileFace=n;save();closeMenu();paint();return true;
}
EXTRA_POPUPS.dungeonExit=['전투 포기',()=>{
 if(dungeonRun?.mode==='trial')return '<p class="trial-exit-note">이번 판의 보상을 받을 수 없고, 사용한 입장 횟수 1회도 돌아오지 않습니다. 정말 포기하시겠습니까?</p><div class="action-row trial-exit-actions">'+button('계속 도전','cancelTrialExit()',false,true)+button('포기하기','confirmDungeonExit()')+'</div>';

 const note=dungeonRun?.mode==='rush'?'입장권은 이미 사용했습니다. 포기 시 보상은 없습니다.':'포기하면 도전 횟수 1회가 차감됩니다.';
 return '<p>'+note+'</p><div class="action-row">'+button('계속 전투','closeMenu()',false,true)+button('포기','confirmDungeonExit()')+'</div>';
}];
EXTRA_POPUPS.profileFaces=['초상화 선택',facePicker];
paint=actionLayer('paint','raid-profiles',paint,prev=>function(){const result=prev();paintProfileFace();return result});

const raidRecords=(()=>{
 let written='',writing=false,timer=null,owner=null,retryAfter=0;
 function snapshot(){
  if(!s?.classId)return null;
  return {level:s.level,job:s.classId,outfit:String(outfitRigRank()),weapon:s.weapons?.[s.classId]?.skin||0,portrait:faceIndex(s.profileFace)};
 }
 async function request(path,record,signal){
  const res=await fetch('/api/raid/'+path,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(record),signal});
  if(!res.ok)throw Error('기록 연결 실패');return res.json();
 }
 function schedule(){
  if(!s?.classId||!accountName||typeof fetch==='undefined'||writing||timer!==null||Date.now()<retryAfter)return;
  if(owner!==s){owner=s;written=''}
  const body=JSON.stringify(snapshot());if(body===written)return;
  timer=setTimeout(async()=>{
   timer=null;if(!s?.classId||!accountName)return;
   const current=s,r=snapshot();writing=true;
   try{await request('profile',r);if(current===s)written=JSON.stringify(r)}
   catch{retryAfter=Date.now()+30000}
   finally{writing=false;schedule()}
  },300);
 }
 async function recruit(signal){
  const r=snapshot(),data=await request('recruit',r,signal);
  if(!Array.isArray(data.members))throw Error('기사 기록 형식 오류');
  return data.members.filter(m=>m&&typeof m.name==='string'&&Object.hasOwn(SKIN_RIGS,m.job+'-'+m.outfit)&&
   Number.isInteger(m.level)&&Math.abs(m.level-r.level)<=10).slice(0,4);
 }
 return {snapshot,schedule,recruit};
})();
save=actionLayer('save','raid-profiles',save,prev=>function(){const value=prev();raidRecords.schedule();return value});
syncAccountNickname=actionLayer('syncAccountNickname','raid-profiles',syncAccountNickname,prev=>async function(){await prev();raidRecords.schedule()});

