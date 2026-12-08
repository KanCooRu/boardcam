/* Round reward wheels: equal visual sectors, explicitly weighted draws. */
'use strict';
function normalWheelSlots(){
 const chances=atelierNormalChances(s.normalCostumeRolls+1);
 return classOutfitIds().slice(1).map((i,n)=>({kind:'skin',i,name:COSTUME_NAMES[i],short:CLASS_RANKS[n+1],amount:CLASS_RANKS[n+1],rate:chances[n+1],image:costumeSprite(i)}));
}
function wheelRateText(rate){return Number(rate.toFixed(3))}
function eventWheelSlots(){
 return atelierEventChances().map(slot=>({...slot,short:ROYAL_LABELS[slot.kind]||slot.name,
  amount:royalSlotDetail(slot),
  image:royalSlotArt(slot)}));
}
function wheelActions(event=false){return drawControls(event?'eventCostume':'costume')}
function costumeRoulette(){return atelierShop(false)}
function royalCountdown(now=Date.now()){
 if(PHOENIX_EVENT.start===null)return '기간 한정';
 if(now<PHOENIX_EVENT.start)return '오픈 예정';
 if(!royalEventActive(now))return '이벤트 종료';
 const end=activeOutfitEventId(now)===PHOENIX_EVENT.id?PHOENIX_EVENT.end:PHOENIX_EVENT.end+PHOENIX_EVENT.duration;
 const seconds=Math.ceil((end-now)/1000),days=Math.floor(seconds/86400),h=Math.floor(seconds/3600)%24,m=Math.floor(seconds/60)%60;
 return '종료까지 '+days+'일 '+String(h).padStart(2,'0')+'시간 '+String(m).padStart(2,'0')+'분';
}
function royalPityPanel(){
 const rows=royalDrawPool().filter(slot=>ROYAL_LIMITS[slot.kind]);
 return '<div class="event-guarantees" aria-label="보상별 확정 획득까지">'+rows.map(slot=>{
  const limit=ROYAL_LIMITS[slot.kind],pity=royalPityFor(slot.kind);
  return '<div><span>'+ROYAL_LABELS[slot.kind]+'</span><b>'+(slot.closed?'수집 완료':num(limit-pity)+'회 남음')+'</b><small>'+num(limit)+'회 확정</small><i style="--progress:'+(slot.closed?100:pity/limit*100)+'%"></i></div>';
 }).join('')+'</div>';
}
function royalEventUI(){return atelierShop(true)}
EXTRA_POPUPS.royalEvent=['한정 룰렛',royalEventUI];
function wheelRatesList(event){const slots=event?eventWheelSlots():normalWheelSlots();return `<div class="wheel-rate-list">${slots.map((r,i)=>`<button onclick="openMenu('${event?'royalSlot':'normalSkin'}',${i})"><span class="wheel-rate-art">${r.image}${skinRewardFrame(r)}</span><span><b>${r.name}</b><small>${r.closed?'<ui-mark data-shape=check aria-hidden=true></ui-mark> 수집 완료 · 추첨 제외':r.bonusDue?'이번 회차 추가 확정':r.amount}</small></span><strong>${wheelRateText(r.displayRate??r.rate)}%</strong></button>`).join('')}</div>`}
function normalCostumeRates(){return `<div class="summary-strip">다음 1회 · 기본복 제외 <b>합계 100%</b></div>${wheelRatesList(false)}<div class="card"><h3>상시 소환 보장</h3><p>100회마다 전설 이상, 500회마다 천상 확정. 조기 획득해도 횟수는 유지됩니다.</p><p>코인·다이아 소환 횟수는 합산합니다. 한정 룰렛은 별도입니다.</p><p>중복은 별 강화에 사용합니다. 필요 수량을 모두 모으면 중복당 강화석 10개.</p></div>`}
EXTRA_POPUPS.normalCostumeRates=['상시 스킨 소환 확률',normalCostumeRates];
function normalSkinUI(){const slot=normalWheelSlots()[Number(tab)];if(!slot)return '<p>스킨을 선택하세요.</p>';return `<p class="costume-detail-note">상시 소환 다음 1회 확률 ${slot.rate}%</p>`+costumeDetailUI(wardrobeRows().find(r=>r.key===slot.i))}
EXTRA_POPUPS.normalSkin=['상시 스킨 안내',normalSkinUI];
function royalRatesUI(){
 const pool=royalDrawPool(),due=royalDue(pool),extra=due.slice(1).map(slot=>ROYAL_LABELS[slot.kind]).join(' · ');
 return '<div class="summary-strip">다음 1회 <b>합계 100%</b></div>'+wheelRatesList(true)+
  (extra?'<p>이번 회차에 '+extra+'도 함께 지급됩니다.</p>':'')+
  '<div class="card"><h3>한정 보상과 확정 횟수</h3><p>한정 스킨은 최대 강화에 필요한 수량까지 등장합니다. 수집을 마친 보상의 확률은 재화에 배분됩니다.</p>'+
  '<p>한정 스킨은 직업별 '+num(ROYAL_SKIN_PITY)+'회, 칭호는 계정당 '+num(ROYAL_TITLE_PITY)+'회 이내에 확정됩니다. 스킨을 얻으면 해당 직업의 보장 횟수가 초기화됩니다.</p>'+
  '<p>10회 소환도 순서대로 추첨합니다. 확정 보상이 겹치면 모두 지급합니다.</p></div>';
}
EXTRA_POPUPS.royalRates=['이벤트 룰렛 확률',royalRatesUI];
function royalSlotPopup(){
 const slot=eventWheelSlots()[Number(tab)];if(!slot)return '<p>보상을 선택하세요.</p>';
 const detail=slot.closed?'수집 완료 · 추첨 제외':slot.bonusDue?'이번 회차 추가 확정':'다음 1회 확률 '+wheelRateText(slot.displayRate)+'%';
 if(slot.kind==='eventSkin'){
  const row=wardrobeRows().find(r=>r.event&&(r.key==='event:'+activeOutfitEventId()||r.season===activeOutfitEventId()||r.seasonId===activeOutfitEventId()));
  if(row)return '<p class="costume-detail-note">'+detail+'</p>'+costumeDetailUI(row);
 }
 return '<div class="popup-hero event-slot-info">'+royalSlotArt(slot)+'<h3>'+slot.name+'</h3><p>'+royalSlotDetail(slot)+' · '+detail+'</p></div>'+
  (slot.reward?.forgeGuards?'<p class="small">무기 강화 +15부터 사용할 수 있습니다. 방지권 사용을 켜면 파괴를 막을 때만 1장이 소모됩니다.</p>':
   slot.kind==='title'?titleBadge(slot.title):slot.kind==='resource'?rewardsHTML(slot.reward):'');
}
EXTRA_POPUPS.royalSlot=['이벤트 보상 안내',royalSlotPopup];
const fateTitle=titleDefinition('roulette-fate');if(fateTitle)fateTitle.condition='이벤트 룰렛에서 획득 · 300회 확정';
function wheelPreparing(){return resultAction&&['costume','eventCostume'].includes(resultAction.kind)&&!resultCommitting}
render=actionLayer('render','reward-wheel',render,prev=>function(){if(wheelPreparing()&&view==='royalEvent')return;return prev()});
renderScreen=actionLayer('renderScreen','reward-wheel',renderScreen,prev=>function(keepScroll=true){if(wheelPreparing()&&activeScreen==='shop'&&screenTab==='costumes')return;return prev(keepScroll)});
function refreshRoyalClock(){
 const active=royalEventActive(),screen=document.querySelector('[data-wheel-season]');
 if(view==='royalEvent'&&screen?.dataset.wheelSeason&&
    (screen.dataset.wheelSeason!==activeOutfitEventId()||screen.dataset.wheelActive!==String(active)))render();
 document.querySelectorAll('[data-royal-clock]').forEach(el=>el.textContent=royalCountdown());
 if(!active)document.querySelectorAll('[data-event-roll]').forEach(el=>el.disabled=true);
 const button=$('royalEventButton');if(button)button.classList.toggle('event-ended',!active);
}
let lastSkillClockDay=skillDrawDay();
function refreshSkillResultFooter(){
 const footer=$('content').querySelector('.result-actions');
 if(footer&&view==='summonResult'&&resultSnapshot?.action?.kind==='skill')footer.outerHTML=resultFooter(resultSnapshot.action);
}
function refreshSkillDrawClock(){
 const day=skillDrawDay();if(day===lastSkillClockDay)return;
 lastSkillClockDay=day;
 if(activeScreen==='shop'&&screenTab==='summon'&&shopSummonKind==='skill')renderScreen();
 refreshSkillResultFooter();
}
refreshRewardClocks=actionLayer('refreshRewardClocks','reward-wheel',refreshRewardClocks,prev=>function(){prev();refreshRoyalClock();refreshSkillDrawClock()});
paint=actionLayer('paint','reward-wheel',paint,prev=>function(){prev();refreshRoyalClock()});
