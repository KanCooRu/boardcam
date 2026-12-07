'use strict';

const SHOP_SUMMONS={skill:'스킬',pet:'동료'};
let shopSummonKind='skill';

function openShopSummons(kind){
 if(!Object.hasOwn(SHOP_SUMMONS,kind)||kind==='pet'&&!guardFeature('pets'))return false;
 shopSummonKind=kind;
 navigate('shop','summon');return true;
}
function selectShopSummon(kind){
 if(resultAction||!Object.hasOwn(SHOP_SUMMONS,kind)||kind==='pet'&&!guardFeature('pets'))return false;
 shopSummonKind=kind;renderScreen(false);
}
function summonOddsGrid(rows){
 return '<div class="summon-odds-grid">'+rows.map(({name,color,chance})=>
  `<span style="--rarity:${color}"><i aria-hidden="true"></i><span>${name}</span><b>${petPercent(chance)}</b></span>`
 ).join('')+'</div>';
}
function summonOddsPanel(rows,label,openAction,heading='등급별 확률'){
 return `<section class="summon-odds-panel" aria-label="${label}"><header><h3>${heading}</h3><button type="button" class="odds-info" aria-label="${label}" onclick="${openAction}"><span aria-hidden="true"><ui-mark data-shape=bang aria-hidden=true></ui-mark></span></button></header>${summonOddsGrid(rows)}</section>`;
}
function summonOddsGroup(row,items){
 const entries=items.map(item=>`<div>${item.icon}<span>${item.name}</span><b>${petPercent(item.chance)}</b></div>`).join('');
 return `<section class="summon-rate-group"><h3><i style="--rarity:${row.color}"></i>${row.name}<b>${petPercent(row.chance)}</b></h3>${entries}</section>`;
}
function petSummonCounter(){
 const owned=PETS.filter((_,i)=>s.pets[i]>0).length;
 return '<section class="companion-sanctuary"><div><h2>별의 동료 소환</h2><span>수집 '+owned+' / '+PETS.length+'</span></div></section>'+
 summonOddsPanel(PET_TIERS.map(t=>({name:t.name,color:t.color,chance:t.weight/100})),'동료 등급별·개별 확률',"openMenu('petRates')")+drawControls('pet');
}
function weaponSkinGrid(){
 const w=currentWeapon(),job=s.classId;
 const appearances=WEAPON_APPEARANCE_LEVELS.map((level,id)=>{
  const current=id===w.skin;
  const status=current?' · 현재':level<=w.peakPlus?' · 달성':' 달성 시';
  return `<li class="skin-specimen"${current?' aria-current="true"':''}>${weaponIcon(job,id)}<b>${weaponSkinName(id,job)}</b><small>+${level}${status}</small></li>`;
 });
 return '<ul class="weapon-catalog-grid">'+appearances.join('')+'</ul>';
}
shopScreen=actionLayer('shopScreen','summon-shop',shopScreen,prev=>function(){
 if(screenTab!=='summon')return prev();
 if(shopSummonKind==='pet'&&!featureOpen('pets'))shopSummonKind='skill';
 if(shopSummonKind==='skill')primeGrimoireAssets();
 if(shopSummonKind==='pet')primeHatchAssets();
 const tabs=Object.entries(SHOP_SUMMONS).map(([key,title])=>'<button aria-pressed="'+(shopSummonKind===key)+'" onclick="selectShopSummon(\''+key+'\')">'+title+'</button>').join('');
 return '<nav class="shop-summon-tabs" aria-label="소환 종류">'+tabs+'</nav>'+
  (shopSummonKind==='pet'?petSummonCounter():summonScreen());
});

function weaponCodex(){
 const w=currentWeapon(),ready=collectionPending(0).length,icon=collectionGearIcon(0);
 const cells=RAR.map((_,r)=>{
  const found=!!s.unlocked['0_'+r],fresh=isNewDiscovery(0,r);
  return '<button class="weapon-milestone '+(found?'found':'')+'" onclick="openMenu(\'collectionItem\','+r+')">'+icon+'<b>+'+WEAPON_CODEX_LEVELS[r]+'</b><small>'+(fresh?'보상 가능':found?'수령 완료':'미발견')+'</small></button>';
 }).join('');
 return '<div class="weapon-codex-intro">'+icon+'<div><small>'+currentClass().name+' 전용 무기</small><h2>'+weaponLabel()+' +'+w.plus+'</h2><span>숙련 '+weaponRank(w)+'단계 · '+weaponSkinName(w.skin)+'</span></div></div>'+
 '<div class="codex-heading"><h3>무기 모습</h3></div>'+weaponSkinGrid()+
 '<div class="codex-heading weapon-record-heading"><h3>강화 기록</h3><span>'+discoveryKeys(0).length+' / 11</span></div>'+
 '<p class="small">+25까지 강화 기록 11개를 수집합니다. 기존에 발견한 무기 등급도 포함됩니다.</p>'+
 '<div class="weapon-milestone-grid">'+cells+'</div><div class="action-row">'+button(ready?'발견 보상 · 다이아 '+num(ready*20):'보상 수령 완료','claimCollection(0)',!ready)+button('무기 성장',"navigate('forge','weapon')",false,true)+'</div>';
}
function weaponRecordDetail(r){
 const stage=WEAPON_CODEX_LEVELS[r],found=!!s.unlocked['0_'+r];
 return '<div class="weapon-codex-intro">'+collectionGearIcon(0)+'<div><small>전용 무기 강화 기록</small><h2>'+weaponLabel()+' +'+stage+'</h2><span>'+(found?(isNewDiscovery(0,r)?'보상 수령 가능 · 다이아 20':'발견 보상 수령 완료'):'강화 +'+stage+' 달성 시 발견')+'</span></div></div>'+
 '<div class="action-row">'+button('무기 성장',"navigate('forge','weapon')")+button('무기 도감',"openMenu('collectionPart',0)",false,true)+'</div>';
}
