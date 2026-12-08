'use strict';
let nameBusy=false,nameRevision=0,accountName=null,legacyNamePending=false;
let nicknameSyncOwner=null,nicknameSyncTask=null;
const NICKNAME_MIN=2,NICKNAME_LIMIT=12;
const EXTRA_NICKNAMES=[
 '전설의 세입자','은신 중 재채기','주문은 곱빼기','칼집에 단무지','용용 죽겠지',
 '힐은 셀프','보스도 식후경','포션은 국물만','과녁이 피했어','한 대만 장군',
 '왕년에 슬라임','갑옷은 찬물세탁','퇴마는 칼퇴 후','치명적 길치','강화의 목격자',
 '법사인데 주먹','전리품 영수증','검 뽑다 담 걸림','투구 속 까치','길 잃은 길마',
 '마나 한 잔 외상','도끼는 찍먹','활시위는 고무줄','막타만 출근','용 비늘 때밀이',
 '성검 대여 중','보물상자 집주인','탱커 뒤의 탱커','수상한 감별사','방패로 전 부침'
];
let remainingNicknames=[];
function nicknameField(value){
 return `<div class="nickname-heading"><label class="field-label" for="nicknameInput">기사 이름 · ${NICKNAME_MIN}~${NICKNAME_LIMIT}자</label><button type="button" class="muted-button" data-live-input="true" onclick="suggestNickname()">추천 이름</button></div>
 <div class="nickname-field"><input class="profile-input" id="nicknameInput" data-live-input="true" inputmode="text" autocomplete="off" placeholder="닉네임 입력" aria-describedby="nameFeedback" value="${safeText(value||'')}" oninput="editNicknameDraft(this,event.isComposing)" oncompositionend="editNicknameDraft(this)"><button type="button" class="muted-button" data-live-input="true" onclick="checkNickname()">중복 확인</button></div><span id="nameFeedback" role="status" aria-live="polite"></span>`;
}
function editNicknameDraft(field,composing=false){
 if(!composing){
  const letters=Array.from(field.value.normalize('NFKC'));
  if(letters.length>NICKNAME_LIMIT)field.value=letters.slice(0,NICKNAME_LIMIT).join('');
 }
 profileNameDraft=field.value;nameRevision++;nameFeedback('');
}
function suggestNickname(){
 const field=$('nicknameInput');
 if(nameBusy||!field)return;
 let choices=remainingNicknames.filter(name=>name!==field.value);
 if(!choices.length){
  remainingNicknames=[...PROFILE_FACES,...EXTRA_NICKNAMES];
  choices=remainingNicknames.filter(name=>name!==field.value);
 }
 const name=choices[Math.floor(Math.random()*choices.length)];
 remainingNicknames.splice(remainingNicknames.indexOf(name),1);
 field.value=name;editNicknameDraft(field);
 freeSuggestion(field,name);
}
// The pool is small, so other knights may already hold a suggestion: ask the server, and when the name
// is taken, offer it with a number after it. A draft typed in the meantime is left alone.
async function freeSuggestion(field,name){
 if(testSession||s.testOnly)return;
 const owner=s;
 for(let tries=0;tries<3;tries++){
  const candidate=tries?numberedNickname(name):name;
  if(tries){field.value=candidate;editNicknameDraft(field)}
  const revision=nameRevision,current=()=>owner===s&&revision===nameRevision&&$('nicknameInput')===field;
  nameFeedback('확인 중…');
  try{await nameRequest('check',candidate);if(current())nameFeedback('사용할 수 있는 이름입니다.');return}
  catch(error){if(!current())return;if(error.status!==409){nameFeedback('');return}}
 }
 nameFeedback('이미 사용 중인 이름입니다. 추천 이름을 다시 눌러 주세요.');
}
function numberedNickname(name){const n=String(100+Math.floor(Math.random()*900));return Array.from(name).slice(0,NICKNAME_LIMIT-n.length).join('').trim()+n}
function nameFeedback(message){const el=$('nameFeedback');if(el)el.textContent=message}
async function nameRequest(action,name){
 const options={cache:'no-store'};
 if(action)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,name})});
 let res,data;
 try{res=await fetch('/api/nickname',options);data=await res.json()}catch{throw Error('이름 서버에 연결할 수 없습니다. 다시 시도해 주세요.')}
 if(!res.ok)throw Object.assign(Error(data.error||'이름을 확인하지 못했습니다.'),{status:res.status});
 return data.name;
}
async function checkNickname(){
 if(nameBusy)return false;
 const name=validNickname(profileNameDraft,NICKNAME_MIN);
 if(!name){nameFeedback(`한글·영문·숫자·공백·_·-로 ${NICKNAME_MIN}~${NICKNAME_LIMIT}자를 입력하세요.`);return false}
 if(testSession||s.testOnly){nameFeedback('테스트 이름으로 사용할 수 있습니다.');return true}
 const owner=s,revision=nameRevision;nameFeedback('확인 중…');
 try{await nameRequest('check',name);if(owner===s&&revision===nameRevision)nameFeedback('사용할 수 있는 이름입니다.')}
 catch(error){if(owner===s&&revision===nameRevision)nameFeedback(error.message)}
}
async function submitNickname(id){
 if(nameBusy||id&&(s.classId||classPreview!==id||pendingClassChoice!==id))return false;
 const resumingName=id&&accountName&&profileNameDraft===accountName;
 const name=validNickname(profileNameDraft,resumingName?1:NICKNAME_MIN);
 if(!name){
  // Too short or too long is said as such; otherwise the name holds a character that is not allowed.
  const length=Array.from(String(profileNameDraft||'').trim()).length,sized=length>=NICKNAME_MIN&&length<=NICKNAME_LIMIT;
  nameFeedback(sized?`한글·영문·숫자·공백·_·-로 ${NICKNAME_MIN}~${NICKNAME_LIMIT}자를 입력하세요.`:`닉네임을 ${NICKNAME_MIN}~${NICKNAME_LIMIT}자로 입력하세요.`);$('nicknameInput')?.focus();return false}
 const owner=s;nameBusy=true;nameRevision++;nameFeedback('등록 중…');
 const field=$('nicknameInput');if(field)field.disabled=true;
 try{
  const localTest=!!(testSession||s.testOnly);
  const registered=localTest?name:await nameRequest(id||legacyNamePending?'claim':'rename',name);
  if(s!==owner)return false;
  s.nickname=registered;profileNameDraft=null;
  if(!localTest){accountName=registered;legacyNamePending=false}
  let success=true;
  if(id){pendingClassChoice='';success=chooseClass(id)}
  else{save();closeMenu();paint();notice('기사 이름을 등록했습니다.')}
  if(!localTest)void saveGuard.accountReady();
  return success;
 }catch(error){nameFeedback(error.message);return false}
 finally{nameBusy=false;if(field)field.disabled=false}
}
function syncAccountNickname(){
 const owner=s;
 if(!owner||testSession||owner.testOnly||nameBusy)return Promise.resolve();
 if(nicknameSyncOwner===owner&&nicknameSyncTask)return nicknameSyncTask;
 nicknameSyncOwner=owner;
 nicknameSyncTask=readAccountNickname(owner).finally(()=>{
  if(nicknameSyncOwner===owner){nicknameSyncOwner=null;nicknameSyncTask=null}
 });
 return nicknameSyncTask;
}
function promptLegacyNickname(message){
 if(!legacyNamePending){legacyNamePending=true;openNameEditor()}
 if(view==='editName')nameFeedback(message);
}
async function readAccountNickname(owner){
 try{
  let name=await nameRequest();
  if(s!==owner||nameBusy||testSession)return;
  if(!name&&s.classId){
   if(!s.nickname||s.nickname==='성운기사'){promptLegacyNickname('서버에 진행을 저장할 닉네임을 등록해 주세요.');return}
   try{name=await nameRequest('claim',s.nickname)}catch(error){
    if(error.status!==400&&error.status!==409)throw error;
    if(s===owner&&!nameBusy&&!testSession)promptLegacyNickname(error.message);
    return;
   }
  }
  if(s!==owner||nameBusy||testSession)return;
  accountName=name;
  if(!name)return;
  legacyNamePending=false;
  if(s.classId&&name&&s.nickname!==name){s.nickname=name;save();paint()}
  if(!s.classId&&name&&!profileNameDraft){profileNameDraft=name;const input=$('nicknameInput');if(input)input.value=name}
  void saveGuard.accountReady();
 }catch(error){if(s===owner&&!testSession)notice(error.message)}
}
window.addEventListener('online',syncAccountNickname);
