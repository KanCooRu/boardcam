/* Artwork catalogue and view integration. Purchase catalog intentionally has no local credit path. */
'use strict';
SHORTCUTS.shop=['shop','diamonds'];
let selectedPet=0,lastEncounterKey='';
function paintWorld(){
 document.body.classList.toggle('dungeon-combat',!!dungeonRun);$('dungeonLeave').hidden=$('dungeonHeading').hidden=!dungeonRun;
 if(dungeonRun){
  const r=dungeonRun,floor=r.mode==='tower'||r.mode==='trial',rush=r.mode==='rush';
  // Expeditions and material dungeons carry their own name and progress (they have no daily dungeon index).
  const expedition=r.mode==='expedition'&&typeof ARSENAL_DUNGEONS!=='undefined'?ARSENAL_DUNGEONS[r.d]:null;
  const material=r.mode==='material'&&typeof MATERIAL_DUNGEONS!=='undefined'?MATERIAL_DUNGEONS[r.m]:null;
  const name=floor||rush?DUNGEON_BANNERS[r.mode].name:expedition?expedition.name:material?material.name:DUNGEON_NAMES[r.i];
  const progress=floor?r.n+'층':rush?r.bosses+'보스 돌파':expedition?(EXPEDITION_TIERS[r.t]?.[0]||'')+' · '+(EXPEDITION_PHASE_NAMES[r.phase]||''):material?(r.lvl+1)+'단계':r.n+'단계';
  const seconds=Math.max(0,Math.ceil(r.time))+'초';
  $('stage').textContent=name;
  $('region').textContent=progress+' · '+seconds;
  $('dungeonName').textContent=rush?name:name+' '+progress;
  $('dungeonClock').textContent='남은 시간 '+seconds;
 }
 const e=encounterFor(s.stage,dungeonRun),b=BIOMES[e.region],land=document.querySelector('.landscape'),mob=$('mobActor');
 const key=e.art+':'+e.background+':'+s.activePet;
 if(!dungeonRun)$('region').textContent=b.name+' · '+(e.boss?'지역 보스':((s.stage-1)%10+1)+'/10');
 if(key!==lastEncounterKey){
  lastEncounterKey=key;
  if(e.mini){
   $('battle').dataset.towerMini='true';$('battle').dataset.miniScale=e.scale;
   const field=$('battle');field.style.setProperty('--tower-mini-size',Math.round(Math.min(field.clientWidth*e.scale,field.clientHeight*.53))+'px');
  }else{delete $('battle').dataset.towerMini;delete $('battle').dataset.miniScale}
  land.style.filter='none';land.style.backgroundImage='var(--'+e.background+')';
  $('battle').style.setProperty('--biome-accent',b.color);$('battle').setAttribute('data-region',e.region);
  mob.classList.add('world-creature');
  if(!isDuoBattle()){mob.setAttribute('data-art',e.art);mob.setAttribute('aria-label',e.name);hydrateArt($('battle'))}
  $('mobTwo').hidden=true;$('mobThree').hidden=true;
  const pet=$('battlePet');if(pet){pet.hidden=s.activePet<0;if(s.activePet>=0&&pet.dataset.companion!==String(s.activePet)){pet.dataset.companion=String(s.activePet);pet.innerHTML=petArt(s.activePet,'','battle');pet.setAttribute('aria-label',PETS[s.activePet]);hydrateArt(pet)}}
 }
 mob.classList.toggle('region-boss',e.boss);
 $('battleWeather').className='battle-weather region-weather-'+e.region;
}
function initDiversity(){
 const pet=document.createElement('div');pet.id='battlePet';pet.className='battle-pet';pet.setAttribute('role','img');$('battle').appendChild(pet);
 lastEncounterKey='';paintWorld();
}
function petDisplayOrder(){return PET_TIERS.slice().reverse().flatMap(t=>t.pets)}
petsScreen=function(){const i=s.activePet>=0?s.activePet:selectedPet,p=COMPANIONS[i],lv=s.pets[i]||0;return `<div class="pet-hero"><div class="pet-aura"></div>${petArt(i)}<h2>${p[0]}</h2>${petTierBadge(i)}<p>${p[1]}</p><small>${lv?'Lv.'+lv+' · '+(s.activePet===i?'동행 중':'보유 동료'):'6등급 · 12종의 별의 동료'}</small></div><div class="summary-strip"><span>보유 <b>${Object.keys(s.pets).length} / ${PETS.length}</b></span><button class="muted-button" onclick="openMenu('petRates')">소환 확률 <ui-mark data-shape=info aria-hidden=true></ui-mark></button></div><div class="action-row">${button('1회 소환<small>다이아 '+num(PET_SUMMON_PRICE)+'</small>','animatePetSummon(1)',s.gems<PET_SUMMON_PRICE,true)}${button('10회 소환<small>다이아 '+num(PET_SUMMON_PRICE*10)+'</small>','animatePetSummon(10)',s.gems<PET_SUMMON_PRICE*10)}</div><div class="pet-sort-note">등급 높은 순 · 천상 → 일반</div><div class="pet-grid">${petDisplayOrder().map(j=>`<button class="pet-card ${s.activePet===j?'equipped':''}" style="--pet-tier:${petTier(j).color}" onclick="openMenu('petDetail',${j})">${petArt(j)}${s.activePet===j?'<em>동행</em>':''}${petTierBadge(j)}<b>${PETS[j]}</b><small>${s.pets[j]?'Lv.'+s.pets[j]:'미보유'} · ${Object.keys(COMPANIONS[j][2]).map(key=>PET_EFFECT_LABELS[key]).join(' · ')}</small></button>`).join('')}</div>`};
function petSummonPopup(){return drawResultPanel('pet',petSummonResults)}
function petRatesPopup(){
 const groups=PET_TIERS.map(t=>summonOddsGroup({name:t.name,color:t.color,chance:t.weight/100},
  t.pets.map(i=>({name:PETS[i],icon:petArt(i),chance:petProbability(i)})))).join('');
 return '<p class="small">같은 등급 내 확률 동일 · 10회도 개별 추첨 · 중복 시 동료 조각 10~20개(희귀 ×1.2 · 영웅 ×1.5 · 전설 ×2 · 신화 ×2.5 · 천상 ×3). 강화에 드는 조각도 같은 배수입니다</p>'+groups;
}
function diamondProductPopup(){const i=+tab,p=DIAMOND_PRODUCTS[i];if(!p)return '<p>상품을 선택하세요.</p>';return `<div class="popup-hero diamond-detail">${art(p.art)}<h3>${p.name}</h3><p>다이아 ${num(p.gems)}개</p></div><div class="effect-table"><div><span>기본 수량</span><b>${num(p.gems)} 다이아</b></div><div><span>첫 구매 추가 수량</span><b>+${num(p.gems)} 다이아</b></div><div class="purchase-total"><span>첫 구매 시 총 수량</span><b>${num(p.gems*2)} 다이아</b></div><div><span>상품 가격</span><b>${num(p.price)}원</b></div></div><div class="payment-notice"><b>아직 구매할 수 없습니다</b><p>결제 연결 전입니다. 현재 구매와 다이아 지급은 불가합니다.</p></div><div class="action-row">${button('결제 연결 전','',true)}${button('상점으로 돌아가기','closeMenu()',false,true)}</div>`}
EXTRA_POPUPS.petDetail=['동료 관리',petDetail];
Object.assign(EXTRA_POPUPS,{petSummonResult:['별의 동료 소환',petSummonPopup],petRates:['동료 소환 확률',petRatesPopup],diamondProduct:['다이아 상품',diamondProductPopup]});
// The world map (worldMapPopup, regionDetailPopup, travelToRegion) lives in campaign-difficulties.js.
