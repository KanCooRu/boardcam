'use strict';
const communityRecords=(()=>{
 const cache=new Map();
 let player=null;
 function available(){return typeof fetch==='function'&&!testSession&&!s.testOnly&&!!accountName}
 function invalidate(kind){if(kind)cache.delete(kind);else cache.clear();if(!kind||kind==='arena')arenaView=null}
 function rows(kind,scope=''){
  if(player!==s){invalidate();player=s}
  if(!available())return [];
  let state=cache.get(kind);
  if(!state||state.scope!==scope){state={scope,until:0,rows:[],loading:false,error:false};cache.set(kind,state)}
  if(!state.loading&&Date.now()>=state.until){
   state.loading=true;
   fetch('/api/community/'+kind,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)})
    .then(async response=>{if(!response.ok)throw Error();const data=await response.json();
     state.rows=kind==='roster'&&data.guild!==scope?[]:data.rows;state.error=false;state.until=Date.now()+30000;
     if(kind==='roster'&&data.guild===scope)state.notice=data.notice||'';
    }).catch(()=>{state.rows=[];state.error=true;state.until=Date.now()+10000})
    .finally(()=>{state.loading=false;if(cache.get(kind)===state&&player===s&&['online','guildMember','wbRanks'].includes(view))render()});
  }
  return state.rows;
 }
 function message(kind,empty){
  const state=cache.get(kind),label=!available()?'계정 연결 후 이용할 수 있습니다.':state?.error?'서버 기록을 불러오지 못했습니다.':state?.loading&&!state.rows.length?'서버 기록을 불러오는 중…':empty;
  return '<p class="online-note" role="status">'+safeText(label)+'</p>';
 }
 function roster(name){return rows('roster',name.toLowerCase())}
 function guildNotice(name){
  roster(name);const state=cache.get('roster');return state?.scope===name.toLowerCase()?state.notice||'등록된 공지가 없습니다.':'';
 }
 async function editGuildNotice(notice){
  const res=await fetch('/api/community/guild-notice',{method:'POST',credentials:'same-origin',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json'},body:JSON.stringify({notice})});
  if(!res.ok)throw Error((await res.json()).error||'공지 저장 실패');
  invalidate('roster');
 }
 // The arena screen comes in one answer (/api/community/arena): the board, the player's own place, five opponents
 // and the player's latest duels. page asks for the next five nearest opponents.
 let arenaView=null;
 function arenaScreen(){
  if(player!==s){invalidate();player=s}
  if(!arenaView||arenaView.player!==s)arenaView={player:s,page:0,until:0,loading:false,error:false,data:null};
  const state=arenaView;
  if(available()&&!state.loading&&Date.now()>=state.until){
   state.loading=true;
   fetch('/api/community/arena?page='+state.page,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)})
    .then(async response=>{if(!response.ok)throw Error();const data=await response.json();
     if(!Array.isArray(data.rows)||!Array.isArray(data.board)||!Array.isArray(data.log)||!data.me)throw Error();
     // An empty later page means the nearest knights are all there are: the first page is shown again.
     if(!data.rows.length&&state.page>0){state.page=0;state.until=0;state.wrapped=true;return}
     state.data=data;state.error=false;state.until=Date.now()+30000;
    }).catch(()=>{state.error=true;state.until=Date.now()+10000})
    .finally(()=>{state.loading=false;if(arenaView===state&&player===s&&(view==='online'&&tab==='arena'||view==='arenaFoes'||view==='arenaLog'))render()});
  }
  return state;
 }
 function arenaRefresh(nextPage=false){
  const state=arenaScreen();
  if(state.loading)return false;
  if(nextPage)state.page=(state.page+1)%4;
  state.until=0;arenaScreen();return true;
 }
 function arena(){return (arenaScreen().data?.rows||[]).map(p=>({...p,id:'peer-'+encodeURIComponent(p.name).replace(/'/g,'%27')}))}
 let dueling=false;
 // The server spends the entry, fights both verified sheets and pays the rewards (/api/arena/duel). Its receipt
 // replaces the save here; the battle then plays that settled timeline and the device grants nothing itself.
 async function duel(id){
  if(dueling||arenaDuel.busy()||!guardFeature('arena'))return false;
  const opponent=arena().find(p=>p.id===id),actor=s;
  if(!opponent||!entryAvailability('arena',onlineState().daily).can||dungeonRun||forgeBusy)return false;
  dueling=true;
  try{
   const result=await saveGuard.command('arenaDuel',{name:opponent.name,skills:contentSlots('arena'),pet:contentPet('arena')});
   if(!result)return false;
   paint();
   if(s!==actor)return false;
   const announce=()=>{if(Object.keys(result.rewards||{}).length){rewardNotice(result.rewards,result.message);playSound('reward')}};
   // The duel is settled: the board, the player's place and the log are read again behind the battle.
   if(arenaView)arenaView.until=0;
   if(view==='arenaFoes')closeMenu();
   arenaDuel.play(onlineState().lastResult,()=>{if(view==='online'&&tab==='arena')openMenu('onlineResult');announce()});
   return true;
  }finally{dueling=false}
 }
 async function worldAction(data){
  const res=await fetch('/api/community/worldboss',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000),
   headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const json=await res.json();
  if(!res.ok)throw Error(json.error||'서버 기록을 저장하지 못했습니다.');
  return json;
 }
 function startWorld(run){
  if(!available())return;
  run.trialCasts=[];
  run.ticket=worldAction({action:'start',skills:run.skills.map(sk=>sk?.id??null),pet:run.pet??-1}).then(x=>x.id).catch(()=>null);
 }
 async function endWorld(run,result){
  const id=await run.ticket;if(!id)return;
  try{
   if(!result){await worldAction({action:'cancel',id});return}
   const data=await worldAction({action:'finish',id,casts:run.trialCasts});
   result.trialDamage=data.damage;invalidate('worldboss');
   // The user can have switched screens or completed another fight in the meantime.
   if(s.onlineTest?.lastRaidResult===result && !testSession){save();const label=document.querySelector('[data-world-trial]');if(label)label.textContent=num(data.damage);}
  }catch{if(result && s.onlineTest?.lastRaidResult===result){const label=document.querySelector('[data-world-trial]');if(label)label.textContent='미등록'}}
 }
 return {roster,arena,arenaScreen,arenaRefresh,duel,message,invalidate,rows,available,guildNotice,editGuildNotice,startWorld,endWorld};
})();
