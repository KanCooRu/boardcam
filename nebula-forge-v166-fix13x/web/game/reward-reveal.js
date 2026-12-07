/* One purchase/craft, one result, one reveal. Gameplay rewards stay in their original handlers. */
'use strict';
const RESULT_VIEWS=new Set(['loot','summonResult','costumeResult','petSummonResult']);
const RESULT_TIMING={prepare:500,reveal:600};
let resultSnapshot=null,resultSerial=0,resultAction=null,resultTimer=0,resultUnlockTimer=0,resultCommitting=false,resultRepeat=null;
function resultMotion(){return s.effects&&!s.powerSaving&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
function clearResultBusy(){summonSkip=null;delete $('content').dataset.ritualKind;document.body.classList.remove('result-busy');$('resultActivity').hidden=true;forgeBusy=false;wheelBusy=false}
function cancelResultAction(){clearTimeout(resultTimer);clearTimeout(resultUnlockTimer);resultTimer=0;resultUnlockTimer=0;resultAction=null;clearResultBusy()}
const DRAW_WALLETS={
 skill:{key:'summonTickets',label:'소환권',art:'summonTicket'},
 pet:{feature:'pets',key:'petTickets',label:'동료 소환권',art:'summonTicket'},
 costume:{feature:'costume',key:'rouletteCoins',label:'스킨 코인',art:'rouletteCoin'},
 eventCostume:{feature:'roulette',key:'eventCoins',label:'한정 코인'}
};
function drawPayment(kind,n,ticket){
 const wallet=DRAW_WALLETS[kind],stock=kind==='eventCostume'?wheelTokens():(s[wallet.key]||0);
 const useTicket=ticket===undefined?stock>=n:ticket;
 if(useTicket)return {ticket:true,key:wallet.key,label:wallet.label,icon:wallet.art?art(wallet.art):eventTokenArt(),cost:n,balance:stock};
 const cost=drawDiamondCost(kind==='eventCostume'?'roulette':kind,n);
 return {ticket:false,key:'gems',label:'다이아',icon:art('gem'),cost,balance:s.gems};
}
function drawBalance(kind){
 const stock=drawPayment(kind,1,true);
 const unit=kind==='skill'||kind==='pet'?'장':'개';
 return '<span class="draw-balance">'+stock.icon+'<span>보유 '+stock.label+'</span><b>'+num(stock.balance)+unit+'</b></span>';
}
function drawQuote(kind,n){
 const quote=economyDrawQuote(s,kind==='eventCostume'?'roulette':kind,n,Date.now());
 if(quote.payment==='daily')return {ticket:false,method:'daily',freeDay:quote.day};
 const pay=drawPayment(kind,n,quote.payment!=='gems');
 return {...pay,method:pay.ticket};
}
function drawControls(kind){
 const balance=kind==='eventCostume'?'':'<div class="draw-balance-row">'+drawBalance(kind)+'</div>';
 return balance+'<div class="wheel-actions draw-actions">'+[1,10].map(n=>{
  const pay=drawQuote(kind,n),blocked=resultActionBlock({kind,n,ticket:pay.ticket,freeDay:pay.freeDay});
  if(pay.method==='daily')return `<button type="button" class="gold-button" data-guide="summon" data-result-action onclick="startQuotedDraw('skill',1,'daily')" ${transactionAttrs(!!blocked)}>무료 소환<span>일일 1회</span></button>`;
  return `<button type="button" class="gold-button" data-result-action ${kind==='eventCostume'?'data-event-roll':''} onclick="startQuotedDraw('${kind}',${n},${pay.ticket})" ${transactionAttrs(!!blocked)}>${n}회 ${kind==='eventCostume'?'돌리기':kind==='costume'?'뽑기':'소환'}<span>${pay.icon} ${pay.label} ${num(pay.cost)}</span></button>`;
 }).join('')+'</div>';
}
function startQuotedDraw(kind,n,expected){
 const pay=drawQuote(kind,n);
 if(expected!==undefined&&pay.method!==expected){
  if(RESULT_VIEWS.has(view)&&resultSnapshot?.action){
   const footer=$('content').querySelector('.result-actions');if(footer)footer.outerHTML=resultFooter(resultSnapshot.action);
  }else {paint();if(view)render()}
  notice(pay.method==='daily'?'오늘의 무료 소환을 이용하세요':'표시된 소환 비용을 확인하세요');return false;
 }
 return beginResultAction({kind,n,ticket:pay.ticket,freeDay:pay.freeDay});
}
function resultActionBlock(action){
 const {kind,n=1,ticket=false,i,p}=action;
 if(!s.classId)return '직업을 먼저 선택하세요';
 if(action.freeDay!=null)return kind==='skill'&&n===1&&!ticket&&action.freeDay===skillDrawDay()&&dailySkillAvailable()?'':'무료 소환 상태가 바뀌었습니다';
 if(kind==='skill'&&n===1&&dailySkillAvailable())return '오늘의 무료 소환을 이용하세요';
 if(kind==='eventCostume'&&!royalEventActive())return '이벤트 기간이 아닙니다';
 if(kind==='masterwork')return masterworkBlock(i,p);
 if(kind==='forge')return ![1,10,100].includes(n)?'제작 횟수를 확인하세요':s.gear.length>=GEAR_CAPACITY?'장비 가방이 가득 찼습니다. 장비를 정리한 뒤 제작하세요':s.ore<1?'성운석이 부족합니다':'';
 if(!Object.hasOwn(DRAW_WALLETS,kind))return '사용할 수 없는 소환입니다';
 if(![1,10].includes(n))return '소환 횟수를 확인하세요';
 const pay=drawPayment(kind,n,ticket);
 return pay.balance<pay.cost?pay.label+' 부족':'';
}
// Draws and crafts are settled by the account server; the device plays back the receipt.
const CRAFT_KINDS=new Set(['forge','masterwork']);
function serverResult(kind){return !!DRAW_WALLETS[kind]||CRAFT_KINDS.has(kind)}
function beginResultAction(action){
 const feature=DRAW_WALLETS[action.kind]?.feature;
 if(feature&&!guardFeature(feature))return false;
 if(serverResult(action.kind)&&!saveGuard.canTransact())return false;
 if(resultAction||forgeBusy||wheelBusy)return false;
 if(!DRAW_WALLETS[action.kind]||action.ticket||action.freeDay!=null)return runResultAction(action);
 const block=resultActionBlock(action);if(block){notice(block);return false}
 const {kind,n}=action,quote=drawQuote(kind,n);
 if(quote.method!==false){notice('소환 비용이 바뀌었습니다. 다시 선택하세요');return false}
 const label={skill:'스킬 소환',pet:'동료 소환',costume:'스킨 룰렛',eventCostume:'이벤트 룰렛'}[kind];
 return askDiamondUse(label+' '+n+'회',quote.cost,()=>{
  if(feature&&!guardFeature(feature))return false;
  const latest=drawQuote(kind,n);
  if(latest.method!==false||latest.cost!==quote.cost){notice('소환 비용이 바뀌었습니다. 다시 선택하세요');return false}
  return runResultAction({...action,diamondQuote:quote.cost});
 });
}
function drawPaymentCode(action){
 return action.freeDay!=null?'daily':!action.ticket?'gems':action.kind==='skill'||action.kind==='pet'?'ticket':'coin';
}
function drawInput(action){return {kind:action.kind==='eventCostume'?'roulette':action.kind,count:action.n}}
function showDrawReceipt(receipt,open=true){
 const {kind,items}=receipt;
 if(kind==='craft'){
  // The installed record already holds this batch; keep one list so a dismantled item is marked in both.
  const stored=Array.isArray(s.lastLoot)?s.lastLoot:[];
  lastLoot=stored.length===items.length&&stored.every((g,i)=>g?.id===items[i].id)?stored:items.map(g=>({...g}));
  s.lastLoot=lastLoot;paint();
  if(open){playSound('forge');openMenu('loot')}
  return;
 }
 if(kind==='skill')summonResults=items;
 else if(kind==='pet')petSummonResults=items;
 else costumeResults=items;
 paint();
 if(open){
  if(kind==='skill'||kind==='pet')playSound('reward');
  openMenu(kind==='skill'?'summonResult':kind==='pet'?'petSummonResult':'costumeResult');
 }
}
function executeGameDraw(kind,n,ticket=false,freeDay=null,open=true){
 const action={kind,n,ticket,freeDay};
 if(saveGuard.usesServer?.())return beginResultAction(action);
 if(!saveGuard.canTransact()||typeof ticket!=='boolean'||resultAction&&!resultCommitting)return false;
 if(freeDay!=null&&freeDay!==skillDrawDay())return false;
 try{
  const receipt=economyDrawRule(s,drawInput(action),Math.random,Date.now(),{payment:drawPaymentCode(action),testUnlock:featureTestOverride()});
  saveTransaction();showDrawReceipt(receipt,open);return true;
 }catch(error){notice(error.message);return false}
}
function requestGameDraw(action){
 const pending={...action},owner=s,context=spendContext(),craft=CRAFT_KINDS.has(action.kind);
 resultAction=pending;forgeBusy=true;wheelBusy=true;
 // The open result stays inert until the server answers, so a tap cannot leave the paid batch unrevealed.
 document.body.classList.add('result-busy');
 const activity=$('resultActivity');activity.textContent=craft?(action.kind==='masterwork'?'명장 장비 제작 중…':'장비 제작 중…'):'소환 결과 확인 중…';activity.dataset.label=activity.textContent;activity.hidden=false;
 void (craft?saveGuard.command('craft',craftInput(action)):saveGuard.command('draw',drawInput(action),{payment:drawPaymentCode(action)})).then(receipt=>{
  if(resultAction!==pending){if(receipt&&s===owner){paint();refreshResultFooter()}return}
  cancelResultAction();
  if(!receipt||s!==owner||document.hidden||spendContext()!==context){if(receipt&&craft&&s===owner)showDrawReceipt(receipt,false);paint();if(view)render();refreshResultFooter();return}
  runResultAction(action,receipt);
 }).catch(()=>{if(resultAction===pending){cancelResultAction();notice(craft?'제작 결과를 확인하지 못했습니다':'소환 결과를 확인하지 못했습니다')}});
 return true;
}
function runResultAction(action,receipt=null){
 if(resultAction||forgeBusy||wheelBusy)return false;
 const block=receipt?'':resultActionBlock(action);if(block){notice(block);return false}
 if(!receipt&&serverResult(action.kind)&&saveGuard.usesServer?.())return requestGameDraw(action);
 const owner=s,profession=s.classId,eventId=action.kind==='eventCostume'?activeOutfitEventId():null;
 const ritual=isSummonRitual(action);
 const animated=ritual&&resultMotion();
 if(animated){summonRitualKind=action.kind;openMenu('summonRitual')}
 const context=[activeScreen,screenTab,view,tab].join('|');
 resultAction={...action};forgeBusy=true;wheelBusy=true;
 document.body.classList.add('result-busy');
 const activity=$('resultActivity');activity.textContent=({forge:'장비 제작 중',masterwork:'명장 장비 제작 중',skill:'스킬 소환 중',costume:'스킨 룰렛 진행 중',eventCostume:'이벤트 룰렛 진행 중',pet:'동료 소환 중'})[action.kind]+'…';activity.dataset.label=activity.textContent;activity.hidden=ritual;
 const pending=resultAction;
 if(animated&&action.kind==='eventCostume')startRoyalTicks(pending,'spin');
 function abort(){if(view==='summonRitual')closeMenu();else cancelResultAction()}
 function commit(){
  if(resultAction!==pending||resultCommitting||!resultTimer)return;
  clearTimeout(resultTimer);resultTimer=0;summonSkip=null;
  if(s!==owner||s.classId!==profession||(!receipt&&eventId&&activeOutfitEventId()!==eventId)||document.hidden||context!==[activeScreen,screenTab,view,tab].join('|')){abort();return}
  forgeBusy=false;wheelBusy=false;
  if(!receipt&&action.diamondQuote!=null){
   const pay=drawQuote(action.kind,action.n);
   if(pay.method!==false||pay.cost!==action.diamondQuote){abort();notice('소환 비용이 바뀌었습니다. 다시 선택하세요');return}
  }
  const nextBlock=receipt?'':DRAW_WALLETS[action.kind]&&!saveGuard.canTransact(true)?TRANSACTION_OFFLINE_MESSAGE:resultActionBlock(action);if(nextBlock){abort();notice(nextBlock);return}
  resultCommitting=true;forgeBusy=false;wheelBusy=false;resultRepeat={...action};
  try{
   if(receipt)showDrawReceipt(receipt);
   else if(action.kind==='forge')forgeCraft(action.n);
   else if(action.kind==='masterwork')craftMasterwork(action.i,action.p);
   else if(action.kind==='skill')summon(action.n,action.ticket,action.freeDay);
   else if(action.kind==='costume')rollCostume(action.n,action.ticket);
   else if(action.kind==='eventCostume')rollRoyalEvent(action.n,action.ticket);
   else summonPet(action.n,action.ticket);
  }finally{
   resultCommitting=false;activity.hidden=true;
   if(pending.kind==='eventCostume'&&resultMotion()&&!pending.skipMotion&&view==='costumeResult')startRoyalTicks(pending,'release');
   if(RESULT_VIEWS.has(view))resultUnlockTimer=setTimeout(()=>{resultUnlockTimer=0;resultAction=null;clearResultBusy()},resultMotion()&&!pending.skipMotion?(pending.kind==='eventCostume'?2050:RESULT_TIMING.reveal):0);
   else abort();
  }
 }
 // A craft receipt has already waited for the server in place of the forging pause.
 resultTimer=setTimeout(commit,animated?RITUAL_PREP_MS[action.kind]:resultMotion()&&!(receipt&&CRAFT_KINDS.has(action.kind))?RESULT_TIMING.prepare:0);
 if(animated)summonSkip=()=>{pending.skipMotion=true;commit()};

 return true;
}
function animateSummon(n){return startQuotedDraw('skill',n)}
function animatePetSummon(n=1,ticket=drawPayment('pet',n).ticket){return beginResultAction({kind:'pet',n,ticket})}
function animateMasterwork(i,p){return beginResultAction({kind:'masterwork',i,p})}
function repeatResult(expected){
 const a=resultSnapshot?.action;if(!a)return false;
 return DRAW_WALLETS[a.kind]?startQuotedDraw(a.kind,a.n,expected):beginResultAction(a);
}
function resultActionLabel(a){
 if(a.kind==='masterwork')return '같은 명장 장비 제작';
 if(a.kind==='forge')return '한 번 더 제작 · '+a.n+'회';
 const pay=drawQuote(a.kind,a.n);
 if(pay.method==='daily')return '무료 소환';
 return '다시 '+a.n+'회 · '+pay.label+' '+num(pay.cost);
}
// A kept receipt shows the wallet as it is now, not as it was when the batch arrived.
function refreshResultFooter(){
 const footer=$('content').querySelector('.result-actions'),action=resultSnapshot?.action;
 if(footer&&resultSnapshot?.view===view&&DRAW_WALLETS[action?.kind])footer.outerHTML=resultFooter(action);
}
function currentResultAction(kind){return resultCommitting?resultRepeat:defaultResultAction(kind)}
function resultFooter(action){
 const balance=DRAW_WALLETS[action?.kind]?'<div class="draw-balance-row">'+drawBalance(action.kind)+'</div>':'';
 const wallet=action&&DRAW_WALLETS[action.kind]?drawQuote(action.kind,action.n):null;
 const disabled=wallet&&!!resultActionBlock({...action,ticket:wallet.ticket,freeDay:wallet.freeDay});
 return `<div class="result-actions">${balance}${action?button(resultActionLabel(action),"repeatResult("+(wallet?.method==='daily'?"'daily'":wallet?.ticket??'')+")",disabled,false,'',!!wallet):''}${button('확인','closeMenu()',false,true)}</div>`;
}
function defaultResultAction(kind){if(kind!=='loot'||!lastLoot.length)return null;const g=lastLoot[0];return masterworkDef(g)?{kind:'masterwork',i:g.masterwork,p:g.p}:{kind:'forge',n:lastLoot.length}}
render=actionLayer('render','reward-reveal',render,prev=>function(){
 const el=$('content');
 if(view==='summonRitual'&&el.dataset.ritualKind===summonRitualKind)return;
 if(view!=='summonRitual')delete el.dataset.ritualKind;
 if(!RESULT_VIEWS.has(view)){delete el.dataset.resultSession;el.classList.remove('result-surface');el.classList.remove('result-settled');if(view==='summonRitual')el.dataset.ritualKind=summonRitualKind;return prev()}
 if(resultSnapshot?.view===view){
  if(el.dataset.resultSession!==String(resultSnapshot.id)){el.innerHTML=resultSnapshot.html;$('heading').textContent=resultSnapshot.title;el.dataset.resultSession=String(resultSnapshot.id);el.classList.add('result-surface');el.classList.add('result-settled');if(view==='loot')refreshForgeReceipt();else refreshResultFooter();paintTransactionControls(el)}
  return;
 }
 prev();
 // Hydrated markup is the immutable receipt for this batch, even when auto-forging continues.
 const action=currentResultAction(view);
 el.classList.add('result-surface');el.classList.remove('result-settled');
 let receiptHTML=el.innerHTML;
 const video=el.querySelector('video.grimoire-scene');
 if(video?.poster){
  // The stored receipt shows the settled illustration when returning from skill details.
  receiptHTML=receiptHTML.replace(/<video class="grimoire-scene"[^>]*><\/video>/,'<img class="grimoire-scene" alt="" src="'+video.getAttribute('poster')+'">');
 }
 resultSnapshot={id:++resultSerial,view,title:$('heading').textContent,html:receiptHTML,action};if(view==='loot'){resultSnapshot.loot=lastLoot.map(g=>({...g}));resultSnapshot.selected=new Set()}el.dataset.resultSession=String(resultSnapshot.id);
});
openMenu=actionLayer('openMenu','reward-reveal',openMenu,prev=>function(kind,arg){
 if(!resultCommitting&&resultAction)cancelResultAction();
 if(RESULT_VIEWS.has(kind)){
  // Retain a real parent, but discard old receipts and their detail pages on repeat.
  const index=popupStack.findIndex(p=>RESULT_VIEWS.has(p.view));
  if(index>=0)popupStack.splice(index);
  if(index>=0||RESULT_VIEWS.has(view)||view==='summonRitual'){view='';tab=''}
  resultSnapshot=null;
 }
 return prev(kind,arg);
});
dismissPopup=actionLayer('dismissPopup','reward-reveal',dismissPopup,prev=>function(){cancelResultAction();resultSnapshot=null;resultRepeat=null;delete $('content').dataset.resultSession;return prev()});
closeMenu=actionLayer('closeMenu','reward-reveal',closeMenu,prev=>function(){cancelResultAction();return prev()});
switchScreenTab=actionLayer('switchScreenTab','reward-reveal',switchScreenTab,prev=>function(t){cancelResultAction();return prev(t)});
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden||!resultAction)return;
 if(view==='summonRitual')closeMenu();else cancelResultAction();
});
