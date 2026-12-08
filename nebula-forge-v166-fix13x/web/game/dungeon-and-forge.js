'use strict';
SCREEN_META.dungeon=['모험 콘텐츠','REALMS OF STARLIGHT','dungeon'];
let missionTab='daily',attendanceMode='seven',passMode='growth';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(label,fn,disabled=false,alt=false,guide='',transaction=false)=>`<button${guide?' data-guide="'+guide+'"':''} class="gold-button ${alt?'purple':''}" onclick="${fn}" ${/^(animateForge|animateSummon|animatePetSummon|animateMasterwork|spinCostume|repeatResult)\(/.test(fn)?'data-result-action':''} ${transaction?transactionAttrs(disabled):disabled?'disabled':''}>${label}${buttonRewardDot(fn)}</button>`;
const purchaseButton=(label,fn,disabled=false,alt=false)=>button(label,fn,disabled,alt,'',true);
const head=(title,desc='')=>`<div class="section-label"><span>${title}</span>${desc?'<small>'+desc+'</small>':''}</div>`;
const RESOURCE_NAMES={gold:'골드',gems:'다이아',ore:'성운석',stones:'강화석',shards:'스킬 조각',petShards:'동료 조각',relicShards:'유물 조각',summonTickets:'소환권',petTickets:'동료 소환권',rouletteCoins:'스킨 코인',costumeShards:'스킨 조각',passCoins:'패스 코인',tickets:'던전 입장권'};
const RESOURCE_ART={gold:'coin',gems:'gem',ore:'ore',stones:'stone',shards:'shard',petShards:'petShard',relicShards:'relicShard',summonTickets:'summonTicket',petTickets:'summonTicket',rouletteCoins:'rouletteCoin',costumeShards:'costumeShard',passCoins:'passCoin',tickets:'ticket'};
function rewardsHTML(r){return `<div class="reward-chips">${Object.entries(r).filter(([,n])=>n>0).map(([k,n])=>`<span>${art(RESOURCE_ART[k]||'gem')}<b>${num(n)}</b><small>${RESOURCE_NAMES[k]||k}</small></span>`).join('')}</div>`}
function backContent(){return `<button class="muted-button content-back" onclick="navigate('dungeon','content')"><ui-mark data-shape=chevron-left aria-hidden=true></ui-mark> 모험 콘텐츠 목록</button>`}
characterScreen=actionLayer('characterScreen','dungeon-and-forge',characterScreen,prev=>function(){if(screenTab==='pets')return petsScreen();return prev()});
equipmentScreen=actionLayer('equipmentScreen','dungeon-and-forge',equipmentScreen,prev=>function(){return prev()+equippedSetSummary()+`<div class="action-row">${button('진열장',"openMenu('showcase')",false,true)}</div>`});
// Forge: the anvil, its level and experience on one row; rates and the set guide as small buttons on it. The bag count
// rides on the bag button. How crafting works lives in the screen's help.
forgeScreen=actionLayer('forgeScreen','dungeon-and-forge',forgeScreen,prev=>function(){if(screenTab==='records')return prev();return `<div class="forge-showcase"><button class="muted-button" onclick="forgePreviewLevel=s.forgeLevel;openMenu('forgeRates')">등급 확률 <ui-mark data-shape=info aria-hidden=true></ui-mark></button>${art('forge','forge-hd')}<strong>천공의 모루 Lv.${s.forgeLevel}</strong><small>무기를 제외한 6부위 · 10종 세트 랜덤 제작</small></div><div class="forge-random-note"><span>세트별 10% · 전 지역 공통</span><button class="muted-button" onclick="openMenu('equipmentSets')">세트 효과 보기 <ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></button></div><div class="forge-experience"><div class="between"><b>제작 경험치</b><span>${s.forgeLevel>=FORGE_MAX_LEVEL?'MAX':num(s.forgeExp)+' / '+num(NEED[s.forgeLevel-1])}</span></div><div class="bar"><i style="width:${s.forgeLevel>=FORGE_MAX_LEVEL?100:s.forgeExp/NEED[s.forgeLevel-1]*100}%"></i></div></div><div class="resource-note"><span>가방 ${s.gear.length} / ${GEAR_CAPACITY}</span></div><div class="forge-actions">${[1,10,100].map(n=>button(n+'회 제작<small>성운석 '+n+'</small>',`animateForge(${n})`,s.ore<1||s.gear.length>=GEAR_CAPACITY,n===1,n===1?'craft':'')).join('')}</div><div class="action-row">${button('가방',"openMenu('inventory')",false,true)}</div><div class="switch-list compact-switches">${settingRow('autoForge','자동 제작',autoCraftLabel(),'forgeIcon')}${settingRow('autoEquip','좋은 장비 자동 장착','획득한 장비의 성능 비교','equipment')}</div>`});
function forgePreview(d){forgePreviewLevel=Math.max(1,Math.min(FORGE_MAX_LEVEL,(forgePreviewLevel||s.forgeLevel)+d));render()}
function forgeRatesPopup(){const level=forgePreviewLevel||s.forgeLevel,p=forgeProb(level),next=forgeProb(Math.min(FORGE_MAX_LEVEL,level+1));return `<div class="level-preview">${button('<ui-mark data-shape=chevron-left role=img aria-label=이전></ui-mark>','forgePreview(-1)',level===1,true)}<div><b>모루 Lv.${level}</b><small>현재 보유 Lv.${s.forgeLevel}</small></div>${button('<ui-mark data-shape=chevron-right role=img aria-label=다음></ui-mark>','forgePreview(1)',level===FORGE_MAX_LEVEL,true)}</div><div class="prob-head"><b>등급</b><b>Lv.${level}</b><b>${level===FORGE_MAX_LEVEL?'MAX':'Lv.'+(level+1)}</b></div>${RAR.map((r,i)=>`<div class="prob-row"><span class="rar${i}">${r}</span><span>${p[i].toFixed(3)}%</span><strong>${next[i].toFixed(3)}%</strong></div>`).join('')}<div class="card"><p class="small">등급·부위·세트는 별도 추첨. 6부위는 균등하며 지역 세트 10종은 각각 10%입니다.</p></div>`}
function slotPopup(){const k=Number(tab);return `<p class="small">${SK[k][0]}을 장착할 슬롯을 선택하세요.</p>${s.slots.map((v,i)=>`<div class="pass-row">${art(!slotOpen(i)?'lock':v<0?'skills':'s'+v)}<div><strong>슬롯 ${i+1}</strong><small>${!slotOpen(i)?'STAGE '+(i===2?10:30)+' 해금':v<0?'빈 슬롯':SK[v][0]}</small></div>${button('장착',`setSlot(${i},${k})`,!slotOpen(i))}</div>`).join('')}`}
function relicsScreen(){const opened=REL.filter((r,i)=>s.maxStage>=r[2]||s.relics[i]>0).length;return `<div class="tidy-line">${art('relicShard')}<span>유물 조각 <b>${num(s.relicShards)}</b></span><small>${opened} / ${REL.length} 해금</small></div><div class="relic-vault-grid">${REL.map(([n,,stage],i)=>{const unlocked=s.maxStage>=stage||s.relics[i]>0,lv=s.relics[i];return `<button class="relic-vault-card ${unlocked?'unlocked':'locked'}" onclick="openMenu('relicDetail',${i})" aria-label="${n} · ${unlocked?'레벨 '+lv:'스테이지 '+stage+' 해금'}"><div class="relic-vault-icon codex-gear-art">${art('relic'+i)}${!unlocked?'<span class="relic-vault-lock">'+lockMark()+' 잠김</span>':''}</div><strong>${n}</strong><b>${unlocked?'Lv.'+lv+' / '+Math.max(lv,difficultyLevelCap()):stageText(stage)}</b><em>${unlocked&&!lv?'Lv.1 · '+relicEffectText(i,1):relicEffectText(i,lv)}</em></button>`}).join('')}</div>`}
function relicEffectText(i,lv){return ['공격력 +'+lv*3+'%','체력 +'+lv*4+'%','스킬 피해 +'+lv*3+'%','골드 +'+lv*3+'% · 치명타 +'+(lv*.5).toFixed(1)+'%p','공격속도 +'+lv+'%','방어 관통력 +'+(lv*.2).toFixed(1)+'%p','오프라인 시간 +'+lv*6+'분','치명타 피해 +'+lv+'%'][i]}
function relicPopup(){
 const i=+tab;if(!Number.isInteger(i)||!REL[i])return '';
 const lv=s.relics[i]||0,cost=5+lv*2,locked=s.maxStage<REL[i][2]&&lv===0,cap=difficultyLevelCap(),top=lv>=cap;
 return `<div class="popup-hero relic-item-hero"><span class="codex-gear-art">${art('relic'+i)}</span><h3>${REL[i][0]}</h3><p>${locked?'STAGE '+REL[i][2]+' 해금':'Lv.'+lv+' / '+Math.max(lv,cap)}</p></div><div class="effect-table"><div><span>현재 효과</span><b>${relicEffectText(i,lv)}</b></div>${lv<50?`<div><span>다음 효과</span><b>${relicEffectText(i,lv+1)}</b></div>`:''}<div><span>유물 조각</span><b>${num(s.relicShards)} / ${lv>=50?'MAX':cost}</b></div></div>${top&&lv<50?`<p class="small">${difficultyCapText()}</p>`:''}<div class="action-row">${button('1회 강화',`relicLevel(${i})`,locked||top||s.relicShards<cost)}${button('최대 강화',`relicLevel(${i},true)`,locked||top||s.relicShards<cost,true)}</div>`;
}
function petDetail(){
 const i=Number(tab),p=COMPANIONS[i];if(!p)return '';
 const lv=s.pets[i]||0,cap=difficultyLevelCap(),next=lv>0&&lv<cap,cost=petCost(i);
 const previewLevel=lv||1;
 const row=(label,read,kind)=>`<div><span>${label}</span><b>+${petEffectText(kind,read(previewLevel))}${next?' <i>→</i> +'+petEffectText(kind,read(lv+1)):''}</b></div>`;
 const heldRow=row('공격력·골드',level=>petHoldingEffect(i,level));
 const activeRows=Object.keys(p[2]).map(kind=>row(PET_EFFECT_LABELS[kind],level=>petEffectValue(i,kind,level),kind)).join('');
 const buttonText=!lv?'미보유':lv>=50?'최대 강화':lv>=cap?difficultyCapText().split(' · ')[0]:'강화 · '+cost+'개';
 return petMaterialHUD(i)+`<div class="ability-sheet pet-sheet" style="--rim:${petTier(i).color}">${petArt(i)}<div><small>${petTier(i).name}</small><h3>${p[0]}</h3><b>${lv?'Lv.'+lv:'미보유'}</b></div></div>
 <div class="pet-effect-heading">${next?'현재 → 다음 레벨':lv?'현재 효과':'획득 시 효과'}</div>
 <div class="effect-table pet-effects"><h4>보유 효과 <small>수집 시 상시 적용</small></h4>${heldRow}<h4>동행 효과 <small>${s.activePet===i?'적용 중':'동행 시 적용'}</small></h4>${activeRows}</div>
 <div class="action-row">${button(s.activePet===i?'동행 중':'동행하기','equipPet('+i+')',!lv||s.activePet===i,true)}${button(buttonText,'levelPet('+i+')',!next||s.petShards<cost)}</div>`;
}
function dungeonScreen(){if(screenTab==='content')return contentHub();if(screenTab==='mine')return mineScreen();if(screenTab==='explore')return expeditionScreen();if(screenTab==='rush')return rushScreen();if(screenTab==='records')return `${head('내 도전 기록')}<div class="effect-table"><div><span>최고 클리어 스테이지</span><b>${s.maxStage>1?stageText(s.maxStage-1):'없음'}</b></div><div><span>보스 러시 최고 피해</span><b>${compact(s.rushBest)}</b></div><div><span>이번 주 러시 피해</span><b>${compact(s.rushWeekly)}</b></div></div>${DUNGEON_NAMES.map((n,i)=>`<div class="pass-row">${art('dungeon'+i)}<div><strong>${n}</strong><small>해금 ${materialTopLevel(i)}단계${s.dungeonLevel[i]>materialLevelCap(i)?' · 최고 단계 클리어':''} · 클리어 ${s.dungeonWins[i]}회</small></div></div>`).join('')}`;return `<div class="resource-note">입장권 <b>${s.tickets.reduce((a,b)=>a+b,0)}장</b><small>매일 자정 충전 · 제한 30초</small></div>${DUNGEON_NAMES.map((n,i)=>{const lv=s.dungeonSelected[i];return `<article class="dungeon-banner">${art('dungeon'+i)}<div><h3>${n}</h3><div class="difficulty"><button aria-label="이전 난이도" onclick="selectDifficulty(${i},-1)" ${lv===1?'disabled':''}><ui-mark data-shape=minus aria-hidden=true></ui-mark></button><b>${lv}단계</b><button aria-label="다음 난이도" onclick="selectDifficulty(${i},1)" ${lv>=materialTopLevel(i)?'disabled':''}><ui-mark data-shape=plus aria-hidden=true></ui-mark></button></div><small>권장 공격력 ${compact(recommendedPower(lv))}</small><small>입장권 ${s.tickets[i]}장 · ${materialLootLabel(i,lv)}</small>${button('도전하기',`startDungeon(${i})`,s.tickets[i]<1||!!dungeonRun)}</div></article>`}).join('')}<p class="small">클리어하면 다음 단계가 열립니다. 무기고 보상은 강화석과 별철입니다.</p>${dungeonRun?button('진행 중인 전투로',"navigate('home')"):''}`}
function mineScreen(){return mineScene.render()}
function expeditionScreen(){return backContent()+`<div class="shop-banner">${art('explore')}<div><h3>별길 탐험대</h3><p>최대 3개 지역 동시 파견<br>접속하지 않아도 시간이 흐릅니다.</p></div></div>${EXPEDITIONS.map(([name,hours,days,a],i)=>{const e=s.expeditions[i],ready=e&&Date.now()>=e.end,available=days.includes(new Date().getDay());return `<div class="card expedition-card">${art(a)}<div><h3>${name}</h3><small>${hours}시간 · ${days.length===7?'매일':days.map(d=>'일월화수목금토'[d]).join('·')}</small><p data-expedition-clock="${i}">${e?durationLeft(e.end-Date.now()):available?'파견 가능':'오늘은 휴식 중'}</p></div>${rewardsHTML(expeditionRewards(hours))}<div class="action-row">${e?`<button id="expClaim${i}" class="gold-button" onclick="claimExpedition(${i})" ${ready?'':'disabled'}>탐험 보상 수령${rewardDot('explore:'+i)}</button>`:button('파견',`sendExpedition(${i})`,!available)}</div></div>`}).join('')}`}
function rushScreen(){return `<button class="muted-button content-back" onclick="navigate('dungeon','challenges')"><ui-mark data-shape=chevron-left aria-hidden=true></ui-mark> 던전 목록</button>`+`<div class="content-hero">${art('dungeon2')}<h2>보스 러시</h2><p>60초 동안 보스에게 준 피해를 합산합니다.</p></div>${recommendedPowerHTML(rushRecommendedPower(),'시작 보스 기준 · 자동 조정')}${entrySummary('rush')}<div class="effect-table"><div><span>최고 누적 피해</span><b>${compact(s.rushBest)}</b></div><div><span>이번 주 누적 피해</span><b>${compact(s.rushWeekly)}</b></div></div><div class="action-row">${button(entryButton('rush','러시 시작'),'startRush()',!!dungeonRun||!entryAvailability('rush').can)}</div><p class="small">입장권 1장 소모. 돌파 수에 따라 다이아·소환권 지급.</p>`}


function dungeonFollowup(r){
 if(!r||!['daily','rush'].includes(r.mode))return null;
 // After clearing the last level the follow-up repeats it.
 const daily=r.mode==='daily',n=daily&&r.win?Math.min(r.n+1,materialLevelCap(r.i)):r.n;
 const label=daily?n+'단계 '+(n>r.n?'도전':'재도전'):'러시 재도전';
 const can=entryAvailability(daily?MATERIAL_ENTRIES[r.i]:'rush').can;
 const action=can?label:'입장권 부족';
 return {label:daily?materialEntryLabel(r.i,n,action):action,disabled:!can,n};
}
function continueDungeonResult(){
 const r=challengeResult;
 if(view!=='challengeResult'||dungeonRun||!r||!['daily','rush'].includes(r.mode))return false;
 resetDay();
 const next=dungeonFollowup(r);
 if(next.disabled)return false;
 if(r.mode==='daily'){s.dungeonSelected[r.i]=next.n;startDungeon(r.i)}
 else startRush();
 return !!dungeonRun;
}
function challengePopup(){const r=challengeResult;if(r?.mode==='trial')return trialResultPopup(r);const next=dungeonFollowup(r);if(!next)return '<p>도전 기록이 없습니다.</p>';return `<div class="popup-hero">${art('dungeon'+r.i)}<div class="badge">${r.mode==='rush'?'누적 피해 '+compact(r.damage):r.win?'CLEAR':'도전 종료'}</div><h3>${r.mode==='rush'?'보스 '+r.bosses+'마리 돌파':DUNGEON_NAMES[r.i]+' '+r.n+'단계'}</h3></div>${(r.win||Object.keys(r.rewards||{}).length)?rewardsHTML(r.rewards):r.abandoned?'<p class="small">전투를 포기했습니다.</p>':'<p class="small">시간 초과 또는 체력 소진으로 도전이 끝났습니다.</p>'}<div class="action-row">${button('확인','closeMenu()',false,true)}${button(next.label,'continueDungeonResult()',next.disabled||!!dungeonRun)}</div>` }
function summonResult(){return drawResultPanel('skill',summonResults)}
let wheelBusy=false;
function spinCostume(n,useCoin=false){return beginResultAction({kind:'costume',n,ticket:useCoin})}
function shopScreen(){
 if(screenTab==='summon')return summonScreen();
 if(screenTab==='costumes')return costumeRoulette();
 if(screenTab==='pass')return passPopup();
 return ''; // diamonds, exchange and packages are drawn by shop-shelf.js
}
function passExchange(){return `<div class="summary-strip">보유 패스 코인 <b>${s.passCoins}</b></div>${PASS_COIN_OFFERS.map(([k,n,c])=>`<div class="pass-row">${art(RESOURCE_ART[k])}<div><strong>${RESOURCE_NAMES[k]} ${n}</strong><small>패스 코인 ${c}</small></div>${purchaseButton('교환',`buyItem('${k}',${n},${c},'passCoins')`,s.passCoins<c)}</div>`).join('')}`}
function attendancePopup(){return `<div class="tabs"><button class="${attendanceMode==='seven'?'active':''}" onclick="attendanceMode='seven';render()">7일 출석${rewardDot('attendance:seven')}</button><button class="${attendanceMode==='month'?'active':''}" onclick="attendanceMode='month';render()">월 출석${rewardDot('attendance:month')}</button></div>${attendanceMode==='seven'?sevenAttendance():monthAttendance()}`}
function sevenAttendance(){
 const pending=s.attendanceBook.pending,paid=s.attendance%7;
 const claimed=!pending&&s.attendance>0&&paid===0?7:paid;
 return `<p class="monthly-caption">접속한 날마다 한 칸씩 진행됩니다.</p><div class="attendance-grid">${SEVEN_ATTENDANCE_REWARDS.map((reward,i)=>{
  const ready=i>=claimed&&i<claimed+pending;
  return `<div class="day-card ${i<claimed?'claimed':''} ${ready?'today':''} ${i===6?'final-day':''}"><strong>${i+1}일차</strong>${rewardsHTML(reward)}${ready?'<small>수령 가능</small>':''}</div>`;
 }).join('')}</div><div class="action-row">${button(attendanceButton(pending),'claimAttendance()',!pending)}</div>`;
}
let selectedMonthReward=0,selectedMonthKey='';
function selectMonthlyReward(day){if(!Number.isInteger(day)||day<1||day>28)return false;selectedMonthReward=day;selectedMonthKey=attendanceDay().slice(0,7);render();return true}
function monthAttendance(){
 const key=attendanceDay().slice(0,7),m=monthlyRecord(key),pending=monthlyPending(),carry=pending-(m.earned-m.count);
 if(selectedMonthKey!==key||!selectedMonthReward){selectedMonthKey=key;selectedMonthReward=m.count<m.earned?m.count+1:Math.max(1,m.count)}
 const selected=selectedMonthReward,reward=monthlyReward(selected,m);
 return `<div class="summary-strip">이번 달 출석 <b>${m.earned} / 28일</b></div><p class="monthly-caption">매 7일 특별 보너스 · 칸을 눌러 확인</p><div class="month-calendar monthly-rewards" role="group" aria-label="28일 월 출석 보상">${MONTHLY_ATTENDANCE_REWARDS.map((_,i)=>{
  const day=i+1,r=monthlyReward(day,m),entries=Object.entries(r),[resource,n]=entries[0],received=day<=m.count,ready=!received&&day<=m.earned;
  const label=received?'수령 완료':ready?'수령 가능':'예정';
  return `<button class="month-day ${received?'claimed':''} ${day%7===0?'special':''} ${selected===day?'selected':''} ${ready?'ready':''}" onclick="selectMonthlyReward(${day})" aria-pressed="${selected===day}" aria-label="${day}일차 · ${passRewardText(r)} · ${label}"><span class="month-day-number">${day}</span>${art(RESOURCE_ART[resource])}<b>${num(n)}</b><small>${received?'<ui-mark data-shape=check aria-hidden=true></ui-mark> 수령':ready?'받기':entries.length>1?'+1종':'예정'}</small></button>`;
 }).join('')}</div><p class="monthly-selection-line" aria-live="polite"><b>${selected}일차</b> ${passRewardText(reward)}${selected<=m.count?' · <ui-mark data-shape=check aria-hidden=true></ui-mark> 수령':selected<=m.earned?' · 수령 가능':''}${selected<=m.legacyCount?' · 업데이트 전에 수령한 기존 보상':''}</p>${carry?'<p class="monthly-caption">이전 달 미수령 '+carry+'일분 포함</p>':''}<div class="action-row">${button(!pending&&m.count===28?'이번 달 28일 완료':attendanceButton(pending),'claimMonthDay()',!pending)}</div><details class="monthly-totals"><summary>이번 달 전체 보상 구성</summary>${rewardsHTML(monthlyRewardTotals(m))}</details>`;
}
function morePopup(){return `<div class="menu-directory">${[['attendance','출석','attendance'],['quests','미션·업적','quests'],['pass','성장·시즌 패스','pass'],['event','이벤트','event'],['ranking','랭킹','ranking'],['resources','재화 가방','inventory'],['vip','누적 VIP','vip'],['online','온라인 안내','guild'],['settings','설정','settings']].map(([k,n,a])=>`<button onclick="openMenu('${k}')">${art(a)}${n}</button>`).join('')}</div><div class="action-row">${button('모험 콘텐츠',"navigate('dungeon','content')",false,true)}${button('오프라인 보상',"openMenu('offline')",false,true)}</div>`}
function resourcePopup(){return `<div class="effect-table">${Object.entries(RESOURCE_NAMES).filter(([k])=>k!=='tickets'&&(k!=='costumeShards'||s[k]>0)).map(([k,n])=>`<div><span>${art(RESOURCE_ART[k])}${n}</span><b>${num(s[k])}</b></div>`).join('')}</div>`}
function offlinePopup(){const r=s.offlineRewards,ready=r.seconds>0,used=s.daily.fastBattle||0;return `<div class="popup-hero offline-hero">${art('offlineChest')}<h3>모험가의 보물상자</h3><div class="offline-duration"><span>적립 시간</span><strong>${offlineTime()}</strong><small>최대 ${offlineTime(offlineCap())}</small></div></div>${rewardsHTML({gold:r.gold,ore:r.ore})}<div class="summary-strip">경험치 <b>+${num(r.xp)}</b>무기 숙련 <b>+${num(Math.floor(r.seconds/60))}</b></div><button class="gold-button profile-wide" onclick="claimOffline()" ${ready?'':'disabled'}>${ready?'오프라인 보상 수령':'적립된 보상 없음'}</button><p class="small offline-help">게임을 1분 이상 비우면 보상이 쌓입니다.</p><section class="offline-quick"><div><b>빠른 전투</b><span>30분 보상을 즉시 획득</span><small>오늘 ${used} / 5회 사용 · 오프라인 적립과 별개</small></div><button class="gold-button purple" onclick="askDiamondUse('빠른 전투',${FAST_BATTLE_OFFER.cost},()=>fastBattle())" ${transactionAttrs(s.gems<FAST_BATTLE_OFFER.cost||used>=FAST_BATTLE_OFFER.limit)}>${art('gem')} ${FAST_BATTLE_OFFER.cost}</button></section>`}
const EXTRA_POPUPS={petDetail:['동료 관리',petDetail],summonResult:['스킬 소환 결과',summonResult],passExchange:['패스 코인 교환',passExchange],challengeResult:['도전 결과',challengePopup],resources:['재화 가방',resourcePopup],offline:['오프라인 보상',offlinePopup]};
render=actionLayer('render','dungeon-and-forge',render,prev=>function(){
 if(!view)return;
 const entry=EXTRA_POPUPS[view],el=$('content');
 el.dataset.surface=/skill|^slot$|saveBuild|summonResult|summonRates/i.test(view)?'skills':'interface';
 if(!entry){delete el.dataset.disclosureView;return prev()}
 // Combat refreshes the popup periodically. Keep this form, its caret and receipt intact.
 if(view==='rewardCode' && document.getElementById('rewardCodeForm'))return;
 // The paused choice is stable until a floor changes. Keep keyboard and screen-reader focus.
 if(view==='trialChoice'&&dungeonRun?.choosing&&el.querySelector('[data-trial-choice]')?.dataset.trialChoice===trialChoiceIdentity(dungeonRun))return;
 if(view==='settings' && el.querySelector('.pref-sheet')?.dataset.page===(settingsIsTest()?'test':'basic')){
  for(const row of el.querySelectorAll('[data-pref]')){
   const on=!!s[row.dataset.pref];
   if(row.getAttribute('aria-checked')===String(on))continue;
   row.setAttribute('aria-checked',String(on));
   row.querySelector('.switch-face').outerHTML=switchFace(on);
  }
  return;
 }
 if(view==='audioOptions' && el.querySelector('#musicVolume'))return;
 if(view==='testDiagnostics' && el.querySelector('#diagnosticCopy'))return;
 const [name,fn]=entry;
 const keepDetails=['support','notices','ranking'].includes(view);
 $('heading').textContent=typeof name==='function'?name():name;
 const markup=fn(),rankingView=['ranking','wbRanks'].includes(view);
 if(rankingView&&el.firstElementChild?.rankMarkup===markup)return;
 // Nothing changed: leave the panel alone and do not even read its scroll (that alone forces a layout).
 if(el.dataset.extraView===view&&sameMarkup(el,markup)){setPopupInert(true);return}
 const scroll=el.scrollTop,states=keepDetails&&el.dataset.disclosureView===view?Array.from(el.querySelectorAll('details'),x=>x.open):[];
 // Same markup as on screen: keep the panel as it is (a rebuild makes the phone lay it all out again).
 setMarkup(el,markup,true);
 el.dataset.extraView=view;
 if(rankingView&&el.firstElementChild)el.firstElementChild.rankMarkup=markup;
 el.dataset.disclosureView=keepDetails?view:'';
 if(states.length)el.querySelectorAll('details').forEach((x,i)=>{if(i<states.length)x.open=states[i]});
 hydrateArt(el);if(scroll||el.scrollTop)el.scrollTop=scroll;setPopupInert(true);
});
SCREEN_META.dungeon[0]='던전';
