'use strict';
// Job change (직업 변경). Free, with no waiting period for the player; the records stay with the knight.
// - Kept: level, stages, star heritage, stats, currencies, companions, guild and the armor made at the anvil.
// - Every skin moves to the new job at the same grade, with its stars and copies, so a skin bought with
//   diamonds is never lost: a warrior's legend skin becomes the mage's legend skin. A limited skin moves the same way.
// - The job's own weapon, skills and skill loadout stay with that job and come back when the knight returns to it.
// A signed-in knight changes job only through the server's rule (this file runs there too). The rule accepts one
// change a minute, which an honest player never meets; the device adds a short 5-second change so a stray tap
// can still be undone.
const CLASS_CHANGE_GAP_MS=60000,CLASS_CHANGE_WAIT_MS=5000;
function classChangeWait(state=s,now=Date.now()){
 const at=Number(state?.classChangedAt)||0;
 return at>now?CLASS_CHANGE_GAP_MS:Math.max(0,at+CLASS_CHANGE_GAP_MS-now);
}
// Skins of the old job move to the same grade of the new one. A grade the new job already holds (an old account
// can own skins of several jobs) stays where it is, so nothing is merged away.
function moveClassSkins(state,from,to){
 const a=classIndex(from),b=classIndex(to),owned=new Set(state.costumes),moved=new Map();
 const levels={...state.skinUpgrades},copies={...state.skinCopies};
 const carry=(book,src,dst)=>{if(Object.hasOwn(book,src)){book[dst]=book[src];delete book[src]}};
 for(let tier=0;tier<OUTFIT_STRIDE;tier++){
  const src=a*OUTFIT_STRIDE+tier,dst=b*OUTFIT_STRIDE+tier;
  if(!owned.has(src)||owned.has(dst))continue;
  owned.delete(src);owned.add(dst);moved.set(src,dst);
  carry(levels,String(src),String(dst));carry(copies,String(src),String(dst));
 }
 for(const [id,event] of Object.entries(state.costumeEvents||{})){
  const old=event?.classes?.[from],next=event?.classes?.[to];
  if(!old?.owned||!next||next.owned)continue;
  old.owned=false;next.owned=true;
  carry(levels,from+':'+id,to+':'+id);carry(copies,from+':'+id,to+':'+id);
  if(state.eventWear?.[from]===id){state.eventWear[to]=id;delete state.eventWear[from]}
 }
 state.costumes=[...owned].sort((x,y)=>x-y);state.skinUpgrades=levels;state.skinCopies=copies;
 return moved;
}
// The change itself, on the record given. Throws a message the player can read when it cannot happen.
function changeClassRule(state,input,now){
 const to=input?.job,from=state?.classId;
 if(!from)throw Error('직업을 먼저 선택하세요');
 if(typeof to!=='string'||classIndex(to)<0)throw Error('직업을 확인해 주세요');
 if(to===from)throw Error('지금 직업입니다');
 const wait=classChangeWait(state,now);
 if(wait>0)throw Error(Math.ceil(wait/1000)+'초 뒤에 다시 바꿀 수 있습니다');
 const active=s;s=state;
 try{
  rememberClass();
  const worn=s.wear,moved=moveClassSkins(s,from,to),b=classIndex(to);
  s.classId=to;
  if(!s.costumes.includes(b*OUTFIT_STRIDE))s.costumes=[...s.costumes,b*OUTFIT_STRIDE].sort((x,y)=>x-y);
  const loadout=s.classLoadouts[to]||{slots:[-1,-1,-1,-1]};
  s.slots=[...loadout.slots];
  // The skin worn now, in the new job's design; else the one last worn as that job; else its basic skin.
  const carried=moved.get(worn);
  s.wear=carried!==undefined?carried:s.costumes.includes(loadout.wear)&&Math.floor(loadout.wear/OUTFIT_STRIDE)===b?loadout.wear:b*OUTFIT_STRIDE;
  unlockClassSkills();rememberClass();
  s.classChangedAt=now;
  return {from,to};
 }finally{s=active}
}
runEconomyRule=actionLayer('runEconomyRule','class-change',runEconomyRule,prev=>function(state,action,input,random,now,meta={}){
 return action==='classChange'?changeClassRule(state,input,now):prev(state,action,input,random,now,meta);
});

// Device: the 직업 tab shows every job; another job's card has the 직업 변경 button.
let classChangeTarget='',classChangeTask=null;
function browseClass(id){
 if(!s.classId||classIndex(id)<0)return;
 classPreview=id;classPreviewTier=0;warmClassArt(id);renderScreen(false);
}
function classChangeBlocked(){
 if(dungeonRun)return '던전에서 나온 뒤 바꿀 수 있습니다';
 if(typeof stageBossActive==='function'&&stageBossActive())return '보스 전투가 끝난 뒤 바꿀 수 있습니다';
 if(forgeBusy||wheelBusy||typeof arsenalFight!=='undefined'&&arsenalFight.busy)return '진행 중인 일이 끝난 뒤 바꿀 수 있습니다';
 return '';
}
function classPlayedBefore(id){
 const i=classIndex(id);
 return [0,20,40].some(group=>(s.skills?.[group+i*4+0]||0)+(s.skills?.[group+i*4+1]||0)+(s.skills?.[group+i*4+2]||0)+(s.skills?.[group+i*4+3]||0)>0)||
  (s.weapons?.[id]?.plus||0)>0||(s.weapons?.[id]?.xp||0)>0;
}
function classChangeChooser(){
 const current=CLASSES[classIndex(s.classId)],shown=CLASSES[Math.max(0,classIndex(classPreview))];
 const choices='<div class="class-selector class-change-selector" role="group" aria-label="직업 보기">'+CLASSES.map(d=>
  `<button class="${d.id===shown.id?'selected':''}" onclick="browseClass('${d.id}')" aria-pressed="${d.id===shown.id}">${classSprite(d.id)}<b>${d.name}</b>${d.id===current.id?'<em class="class-now">현재</em>':''}</button>`).join('')+'</div>';
 const action=shown.id===current.id
  ?'<p class="class-change-note">지금 직업입니다. 다른 직업을 눌러 살펴보고 바꿀 수 있습니다.</p>'
  :`<button class="gold-button class-change-open" onclick="openClassChange('${shown.id}')">${shown.name}로 직업 변경</button>`;
 return choices+classPicker()+action;
}
characterScreen=actionLayer('characterScreen','class-change',characterScreen,prev=>function(){
 return screenTab==='class'&&s.classId?classChangeChooser():prev();
});
function openClassChange(id){
 if(!s.classId||id===s.classId||classIndex(id)<0)return false;
 const blocked=classChangeBlocked();if(blocked){notice(blocked);return false}
 classChangeTarget=id;classChangeTask=null;openMenu('classChange');return true;
}
function classChangePopup(){
 const c=CLASSES[classIndex(classChangeTarget)];if(!c)return '';
 const back=classPlayedBefore(c.id);
 if(classChangeTask){
  const left=Math.max(0,classChangeTask.at-Date.now());
  return `<div class="class-change-run"><div class="class-change-figure">${classSprite(c.id,s.wear%OUTFIT_STRIDE)}</div><h3>${c.name}로 전환 중</h3>
   <i class="class-change-bar" style="--wait:${CLASS_CHANGE_WAIT_MS}ms;--spent:-${CLASS_CHANGE_WAIT_MS-left}ms"><b></b></i>
   <p>${classChangeTask.sending?'서버에서 확인하고 있습니다':Math.ceil(left/1000)+'초 뒤 바뀝니다'}</p>
   <div class="action-row">${button('취소','cancelClassChange()',!!classChangeTask.sending,true)}</div></div>`;
 }
 return `<div class="class-change-confirm"><div class="class-change-figure">${classSprite(c.id,s.wear%OUTFIT_STRIDE)}</div><h3>${c.name}로 직업을 바꿀까요?</h3>
  <dl class="class-change-rows"><div><dt>유지</dt><dd>레벨·스테이지·능력치·방어구·재화·동료</dd></div>
  <div><dt>스킨</dt><dd>가진 스킨이 같은 등급의 ${c.name} 디자인으로 바뀝니다(별·능력치 그대로)</dd></div>
  <div><dt>${back?'돌아옴':'새로 시작'}</dt><dd>${back?'예전 '+c.name+'의 전용 무기·스킬이 그대로 돌아옵니다':'전용 무기·직업 스킬(기본 스킬 지급)'}</dd></div></dl>
  <p class="class-change-free">비용 없음 · 언제든 다시 바꿀 수 있습니다</p>
  <div class="action-row">${button('취소','closeMenu()',false,true)}${button('직업 변경','startClassChange()',false,false,'',true)}</div></div>`;
}
EXTRA_POPUPS.classChange=['직업 변경',classChangePopup];
function startClassChange(){
 const blocked=classChangeBlocked();if(blocked){notice(blocked);return false}
 const wait=classChangeWait();if(wait>0){notice(Math.ceil(wait/1000)+'초 뒤에 다시 바꿀 수 있습니다');return false}
 const task={to:classChangeTarget,at:Date.now()+CLASS_CHANGE_WAIT_MS,owner:s,timer:0,tick:0};
 classChangeTask=task;
 task.tick=setInterval(()=>{if(classChangeTask===task&&view==='classChange'&&!task.sending)render()},1000);
 task.timer=setTimeout(()=>finishClassChange(task),CLASS_CHANGE_WAIT_MS);
 render();return true;
}
function cancelClassChange(){
 const task=classChangeTask;if(!task||task.sending)return false;
 clearTimeout(task.timer);clearInterval(task.tick);classChangeTask=null;closeMenu();notice('직업 변경을 취소했습니다');return true;
}
async function finishClassChange(task){
 clearInterval(task.tick);
 if(classChangeTask!==task||s!==task.owner)return false;
 const blocked=classChangeBlocked();
 if(blocked){classChangeTask=null;closeMenu();notice(blocked);return false}
 task.sending=true;if(view==='classChange')render();
 const from=s.classId,hpRatio=health()?heroCurrentHp/health():1;
 recordPower();cancelCombatAnimation();
 let ok=false;
 try{
  if(saveGuard.usesServer()){
   const result=await saveGuard.command('classChange',{job:task.to});
   ok=!!result&&s.classId===task.to;
  }else{
   changeClassRule(s,{job:task.to},Date.now());ok=true;saveTransaction();
  }
 }catch(error){notice(error.message||'직업을 바꾸지 못했습니다')}
 if(classChangeTask===task)classChangeTask=null;
 if(view==='classChange')closeMenu();
 if(!ok)return false;
 warmClassArt(s.classId);warmSoundEffects(s.classId);cooldowns=[0,0,0,0];
 heroCurrentHp=Math.min(health(),Math.max(1,health()*Math.max(0,Math.min(1,hpRatio))));
 selectedCostume=s.wear;classPreview=s.classId;classPreviewTier=0;
 paint();renderScreen(false);
 // Raid and arena cards show the job played now.
 if(typeof raidRecords!=='undefined')raidRecords.schedule();
 if(typeof milestoneBand==='function')milestoneBand(CLASSES[classIndex(s.classId)].name+'로 직업 변경','heritage');
 else notice(CLASSES[classIndex(s.classId)].name+'로 직업을 바꿨습니다');
 return from!==s.classId;
}
function dropClassChange(){
 if(view==='classChange'&&classChangeTask&&!classChangeTask.sending){clearTimeout(classChangeTask.timer);clearInterval(classChangeTask.tick);classChangeTask=null}
}
closeMenu=actionLayer('closeMenu','class-change',closeMenu,prev=>function(...args){dropClassChange();return prev(...args)});
dismissPopup=actionLayer('dismissPopup','class-change',dismissPopup,prev=>function(...args){dropClassChange();return prev(...args)});
