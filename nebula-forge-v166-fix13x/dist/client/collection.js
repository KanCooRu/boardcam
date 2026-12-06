'use strict';
const gradeColors=['#b7aba4','#69c8de','#b98bf3','#f0bb61'];
function collectionTile({name,icon,level,grade,color,equipped,action,empty=false,upgrade=false}){
 const status=empty?'빈 슬롯':!level?'미획득':(equipped?'장착 중 · ':'')+'Lv.'+level;
 // fix13s: an equipped skill that can level up shows the up arrow (the gold rim already says it is equipped).
 const mark=empty?'':!level?skillLock():upgrade?'<ui-mark data-shape=chevron-up aria-hidden=true></ui-mark>':equipped?'<ui-mark data-shape=check aria-hidden=true></ui-mark>':'';
 return '<button type="button" class="collection-tile '+(!level&&!empty?'undiscovered ':'')+(equipped?'worn':'')+'" style="--rim:'+color+'" onclick="'+action+'" aria-label="'+name+(grade?' · '+grade:'')+' · '+status+'"><span class="tile-art">'+icon+(mark?'<i class="tile-mark">'+mark+'</i>':'')+(level?'<b class="tile-level">Lv.'+level+'</b>':'')+'</span><span class="tile-name">'+name+'</span></button>';
}
function skillTile(k){
 const grade=SKILL_RULES[k].tier,lv=s.skills[k]||0;
 return collectionTile({name:SK[k][0],icon:skillArt(k),level:lv,grade:SKILL_GRADES[grade],color:gradeColors[grade],equipped:s.slots.includes(k),action:"openMenu('skillDetail',"+k+")",upgrade:lv>0&&lv<100&&s.shards>=skillCost(k)});
}
function slotTile(i,k,choosing){
 const open=slotOpen(i),action=choosing===undefined?k<0?"openMenu('availableSkills',"+i+")":"openMenu('skillDetail',"+k+")":"equipAt("+i+","+choosing+")";
 if(!open)return '<button class="collection-tile slot-off" disabled><span class="tile-art">'+skillLock()+'</span><span class="tile-name">STAGE '+SLOT_GATES[i]+'</span></button>';
 return collectionTile({name:k<0?'슬롯 '+(i+1):SK[k][0],icon:k<0?'<span class="slot-plus"><ui-mark data-shape=plus aria-hidden=true></ui-mark></span>':skillArt(k),level:k<0?0:s.skills[k],grade:k<0?'':SKILL_GRADES[SKILL_RULES[k].tier],color:k<0?'#625769':gradeColors[SKILL_RULES[k].tier],equipped:false,empty:k<0,action,upgrade:k>=0&&s.skills[k]>0&&s.skills[k]<100&&s.shards>=skillCost(k)});
}
skillsScreen=function(){
 unlockClassSkills();
 const ids=classSkillIds();
 return skillMaterialHUD()+'<section class="codex-block"><div class="codex-heading"><h3>스킬 프리셋</h3><div class="skill-build-actions"><button type="button" class="gold-button" data-guide="hunt" onclick="autoEquipSkills()">'+(guidance().status==='active'&&guidance().step===2?'사냥 구성 장착':'추천 스킬')+'</button></div></div>'+presetCards('skill')+'</section><section class="codex-block"><div class="codex-heading"><h3>스킬 도감</h3><span>'+ids.filter(k=>s.skills[k]).length+' / '+ids.length+'</span></div><div class="collection-grid4">'+ids.sort((a,b)=>SKILL_RULES[a].tier-SKILL_RULES[b].tier).map(skillTile).join('')+'</div></section>';
};
function equipAt(i,k){if(!setSlot(i,k))return false;dismissPopup();renderScreen();return true}
function removeAt(i){
 if(!slotOpen(i)||s.slots[i]<0)return false;
 s.slots[i]=-1;cooldowns[i]=0;keepPresetEdit();rememberClass();save();dismissPopup();paint();renderScreen();return true;
}
function beginEquip(k){
 if(!skillUnlocked(k))return;
 const free=s.slots.findIndex((v,i)=>v<0&&slotOpen(i));
 if(free>=0)equipAt(free,k);else openMenu('replaceSkill',k);
}
EXTRA_POPUPS.replaceSkill=['교체할 슬롯',()=>'<div class="collection-grid4">'+s.slots.map((v,i)=>slotTile(i,v,Number(tab))).join('')+'</div>'];
EXTRA_POPUPS.availableSkills=['장착할 스킬',()=>{
 const i=Number(tab),ids=classSkillIds().filter(k=>skillUnlocked(k)&&!s.slots.includes(k));
 return ids.length?'<div class="collection-grid4">'+ids.map(k=>collectionTile({name:SK[k][0],icon:skillArt(k),level:s.skills[k],grade:SKILL_GRADES[SKILL_RULES[k].tier],color:gradeColors[SKILL_RULES[k].tier],action:'equipAt('+i+','+k+')'})).join('')+'</div>':button('상점에서 스킬 소환',"openShopSummons('skill')");
}];
skillPopup=function(){
 const k=Number(tab);if(!skillBelongs(k))return '';
 const r=SKILL_RULES[k],lv=s.skills[k]||0,slot=s.slots.indexOf(k),cost=skillCost(k);
 const actions=lv?button(slot>=0?'장착 해제':'장착',slot>=0?'removeAt('+slot+')':'beginEquip('+k+')')+button(lv>=100?'최대 레벨':'강화 · 조각 '+cost,'skillLevel('+k+');render()',lv>=100||s.shards<cost,true):button('상점에서 스킬 소환',"openShopSummons('skill')");
 return skillMaterialHUD(k)+'<div class="ability-sheet" style="--rim:'+gradeColors[r.tier]+'">'+skillArt(k)+'<div><small>'+SKILL_GRADES[r.tier]+' · '+skillRoleLabel(k)+'</small><h3>'+SK[k][0]+'</h3><b>'+(lv?'Lv.'+lv:'미획득')+'</b></div></div><p class="ability-copy">'+CLASS_SKILLS[k][5]+'</p><div class="ability-metrics"><b>'+skillSummary(k)+'</b></div><div class="action-row">'+actions+'</div>';
};
function skillOddsRows(){
 return SKILL_GRADES.map((name,tier)=>({name,color:gradeColors[tier],chance:SKILL_RATES[tier]}));
}
summonRates=function(){
 const ids=classSkillIds();
 const groups=skillOddsRows().map((row,tier)=>{
  const pool=ids.filter(id=>SKILL_RULES[id].tier===tier);
  return summonOddsGroup(row,pool.map(id=>({name:SK[id][0],icon:skillArt(id),chance:row.chance/pool.length})));
 });
 return '<p class="small">한국 시간 0시 무료 1회. 첫 무료 소환은 미보유 기본 광역 스킬을 보장합니다. 결제 수단별 확률 동일 · 10회도 개별 추첨 · 중복 시 스킬 조각 10~20개(희귀 ×1.5 · 영웅 ×2 · 전설 ×3). 강화에 드는 조각도 같은 배수입니다</p>'+groups.join('');
};
EXTRA_POPUPS.summonRates=['스킬 소환 확률',summonRates];
summonScreen=function(){
 const ids=classSkillIds();
 const banner=`<section class="skill-observatory"><div><h2>${currentClass().name} 스킬 소환</h2><span>수집 ${ids.filter(id=>s.skills[id]>0).length} / ${ids.length}</span></div></section>`;
 return banner+summonOddsPanel(skillOddsRows(),'스킬 등급별·개별 확률',"openMenu('summonRates')")+drawControls('skill');
};
EXTRA_POPUPS.summonResult=['스킬 소환 결과',summonResult];
petsScreen=function(){
 const count=PETS.filter((_,i)=>s.pets[i]>0).length,j=s.activePet;
 return petMaterialHUD()+'<section class="codex-block"><div class="codex-heading"><h3>동료 프리셋</h3><button class="muted-button" onclick="openShopSummons(\'pet\')">상점에서 소환</button></div>'+(count?presetCards('pet'):'<div class="no-partner">'+skillLock()+' 동행할 동료를 소환하세요</div>')+'</section><section class="codex-block"><div class="codex-heading"><h3>동료 도감</h3><span>'+count+' / '+PETS.length+'</span></div><div class="collection-grid4">'+petDisplayOrder().map(i=>collectionTile({name:PETS[i],icon:petArt(i),grade:petTier(i).name,color:petTier(i).color,level:s.pets[i]||0,equipped:i===j,upgrade:s.pets[i]>0&&s.pets[i]<50&&s.petShards>=petCost(i),action:"openMenu('petDetail',"+i+")"})).join('')+'</div></section>';
};
const dailyGifts={gems:{art:'gem',label:'다이아',flag:'shopGift',amount:()=>30},gold:{art:'coin',label:'골드',flag:'shopGold',amount:()=>Math.max(100,Math.round(goldGain()*6))}};
function giftAds(kind){return Math.min(2,Math.max(0,Math.floor(Number(s.daily.giftAds?.[kind])||0)))}
function dailyShopCards(){
 return Object.entries(dailyGifts).map(([kind,g])=>{
  const free=!!s.daily[g.flag],n=giftAds(kind),action=free?"startGiftAd('"+kind+"')":"claimFreeGift('"+kind+"')";
  return '<div class="offer-card daily-gift"><small>일일 선물</small><strong>'+g.label+' '+num(g.amount())+'</strong>'+art(g.art)+button(!free?'무료 수령':n<2?'광고 · '+(2-n)+'회 남음':'오늘 수령 완료',action,n>=2)+'</div>';
 }).join('');
}
function claimFreeGift(kind){
 resetDay();const g=dailyGifts[kind];if(!g||s.daily[g.flag])return false;
 if(kind==='gems'){const result=claimShopDaily();return saveGuard.usesServer()?result:true}
 s.daily[g.flag]=true;const n=g.amount();s[kind]+=n;save();paint();notice(g.label+' +'+num(n));return true;
}
let pendingGiftAd=null;
function finishGiftAd(ad){
 if(pendingGiftAd!==ad||!ad||s!==ad.owner||s.day!==ad.day||today()!==ad.day||!s.daily[dailyGifts[ad.kind].flag]||giftAds(ad.kind)>=2)return false;
 if(ad.kind==='gems'&&saveGuard.usesServer()){
  if(ad.settling)return false;
  ad.settling=true;render();
  return claimAccountReward('shopAd','gems:'+(giftAds('gems')+1)).then(receipt=>{
   if(pendingGiftAd===ad){
    if(receipt){pendingGiftAd=null;if(view==='rewardAd')dismissPopup()}
    else {ad.settling=false;if(view==='rewardAd')render()}
   }
   return !!receipt;
  });
 }
 pendingGiftAd=null;const g=dailyGifts[ad.kind];s.daily.giftAds||={};s.daily.giftAds[ad.kind]=giftAds(ad.kind)+1;s[ad.kind]+=ad.amount;
 save();dismissPopup();paint();notice(g.label+' +'+num(ad.amount));return true;
}
function startGiftAd(kind){
 resetDay();const g=dailyGifts[kind];if(!g||!s.daily[g.flag]||giftAds(kind)>=2||pendingGiftAd)return false;
 const ad={kind,owner:s,day:s.day,amount:g.amount(),ends:Date.now()+3000};pendingGiftAd=ad;openMenu('rewardAd');
 const arm=()=>{ad.timer=setTimeout(()=>{if(pendingGiftAd===ad&&view==='rewardAd')render()},Math.max(0,ad.ends-Date.now())+20)};
 if(kind==='gems'&&saveGuard.usesServer()){
  // The server starts the ad: its clock decides when the reward opens, and its nonce (ad.nonce) is what an
  // ad network's server-side verification will be asked about.
  ad.ends=Infinity;
  claimAccountReward('shopAdStart','gems:'+(giftAds('gems')+1),true).then(receipt=>{
   if(pendingGiftAd!==ad)return;
   if(!receipt){if(view==='rewardAd')dismissPopup();else cancelGiftAd();return}
   ad.nonce=receipt.ad?.nonce;ad.ends=Date.now()+(receipt.ad?.seconds||3)*1000;arm();if(view==='rewardAd')render();
  });
 }else arm();
 return true;
}
function collectTestAd(){const ad=pendingGiftAd;if(!ad||view!=='rewardAd'||document.hidden||Date.now()<ad.ends)return false;return finishGiftAd(ad)}
function cancelGiftAd(){if(pendingGiftAd)clearTimeout(pendingGiftAd.timer);pendingGiftAd=null}
EXTRA_POPUPS.rewardAd=['광고 보상',()=>{
 const a=pendingGiftAd;if(!a)return '';
 const done=Date.now()>=a.ends;
 return '<div class="test-ad">'+art(dailyGifts[a.kind].art)+'<h3>'+dailyGifts[a.kind].label+' '+num(a.amount)+'</h3><p>'+(testSession?'테스트 재생 · 3초':'광고 시청 중 · 3초')+'</p><i></i></div><div class="action-row">'+button('닫기','closeMenu()',false,true)+button('보상 받기','collectTestAd()',!done||a.settling)+'</div>';
}];
const closeBeforeGift=closeMenu,dismissBeforeGift=dismissPopup;
closeMenu=function(...args){if(view==='rewardAd')cancelGiftAd();return closeBeforeGift(...args)};
dismissPopup=function(...args){
 if(view==='rewardAd')cancelGiftAd();
 const result=dismissBeforeGift(...args);
 if(activeScreen==='home'&&s?.guidance?.status==='active')paintJourneyPanel();
 return result;
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&pendingGiftAd){cancelGiftAd();if(view==='rewardAd')closeMenu()}});
// Preset cards: tap a slot to change it, 적용 for hunting, 사용처 picks the contents that use it.
const PRESET_LABEL={skill:'전투 스킬',pet:'동료'};
function presetUseNames(kind,i){const list=CONTENT_KEYS.filter(c=>contentPresetIndex(c,kind)===i);return list.length?list.map(c=>CONTENT_NAMES[c]).join(' · '):'없음'}
function presetPreview(kind,i){
 if(kind==='pet'){const pet=presetPet(i);return pet<0?'동행 없음':PETS[pet]}
 const names=presetSlots(i).filter(k=>k>=0).map(k=>SK[k][0]);return names.length?names.join(' · '):'빈 프리셋';
}
function presetIcons(kind,i){
 if(kind==='pet'){const pet=presetPet(i);return '<span class="preset-mini">'+(pet<0?'<i class="preset-mini-empty"></i>':petArt(pet))+'</span>'}
 return '<span class="preset-mini">'+presetSlots(i).map(k=>k<0?'<i class="preset-mini-empty"></i>':skillArt(k)).join('')+'</span>';
}
function presetSlotTile(i,slot,k){
 if(!slotOpen(slot))return '<button class="collection-tile slot-off" disabled><span class="tile-art">'+skillLock()+'</span><span class="tile-name">STAGE '+SLOT_GATES[slot]+'</span></button>';
 return collectionTile({name:k<0?'빈 슬롯':SK[k][0],icon:k<0?'<span class="slot-plus"><ui-mark data-shape=plus aria-hidden=true></ui-mark></span>':skillArt(k),level:k<0?0:s.skills[k],grade:k<0?'':SKILL_GRADES[SKILL_RULES[k].tier],color:k<0?'#625769':gradeColors[SKILL_RULES[k].tier],empty:k<0,action:"openMenu('presetSlot','"+i+':'+slot+"')"});
}
function presetCard(kind,i){
 const book=presetBook(kind),card=book.list[i],live=contentPresetIndex('hunt',kind)===i,pet=kind==='pet'?presetPet(i):-1;
 const body=kind==='pet'?'<div class="pet-preset-body">'+collectionTile({name:pet<0?'동행 없음':PETS[pet],icon:pet<0?'<span class="slot-plus"><ui-mark data-shape=plus aria-hidden=true></ui-mark></span>':petArt(pet),level:pet<0?0:s.pets[pet],grade:pet<0?'':petTier(pet).name,color:pet<0?'#625769':petTier(pet).color,empty:pet<0,action:"openMenu('presetPet',"+i+")"})+'</div>'
  :'<div class="collection-grid4">'+presetSlots(i).map((k,slot)=>presetSlotTile(i,slot,k)).join('')+'</div>';
 return '<article class="preset-card'+(kind==='pet'?' pet-card':'')+(live?' live':'')+'"><header><button type="button" class="preset-name" onclick="openMenu(\'presetName\',\''+kind+':'+i+'\')" aria-label="'+safeText(card.name)+' 이름 바꾸기"><i>'+(i+1)+'</i><b>'+safeText(card.name)+'</b><ui-mark data-shape=edit aria-hidden=true></ui-mark></button>'+
  (live?'<span class="preset-live">사용 중</span>':'<button type="button" class="gold-button preset-apply" onclick="applyPreset(\''+kind+'\','+i+')">적용</button>')+'</header>'+body+
  '<footer><button type="button" class="preset-uses" onclick="openMenu(\'presetUse\',\''+kind+':'+i+'\')"><small>사용처</small><b>'+presetUseNames(kind,i)+'</b><ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></button>'+
  (live?'':'<button type="button" class="muted-button" onclick="copyCurrentToPreset(\''+kind+'\','+i+')">현재 장착 복사</button>')+'</footer></article>';
}
// One row of numbered buttons picks the preset; only that preset is shown as a card (the hunting one at first).
// The five presets used to be five stacked rows and took the whole screen.
const presetOpen={skill:null,pet:null};
function presetCards(kind){
 const book=presetBook(kind);if(!book)return '';
 const hunt=contentPresetIndex('hunt',kind),open=book.list[presetOpen[kind]]?presetOpen[kind]:hunt;
 return '<div class="preset-list"><div class="preset-strip" role="group" aria-label="'+PRESET_LABEL[kind]+' 프리셋 선택">'+book.list.map((card,i)=>
  '<button type="button" class="preset-chip'+(i===open?' active':'')+(i===hunt?' live':'')+'" aria-pressed="'+(i===open)+'" aria-label="'+(i+1)+'번 '+safeText(card.name)+(i===hunt?' · 사냥에 사용 중':'')+'" onclick="openPresetCard(\''+kind+'\','+i+')">'+(i+1)+'</button>').join('')+'</div>'+presetCard(kind,open)+'</div>';
}
// The presets sit on the skills/companion screen, not in a popup: render() alone repaints only popups,
// so the screen must be redrawn too or the number buttons do nothing.
function openPresetCard(kind,i){if(!presetBook(kind)?.list[i])return false;presetOpen[kind]=i;if(view)render();else renderScreen();return true}
// Entry screens: one row per loadout; the row opens a sheet that changes it in one tap.
function contentPresetPicker(content){
 if(!s?.classId||!CONTENT_NAMES[content])return '';
 const row=kind=>{const i=contentPresetIndex(content,kind);return '<button type="button" class="preset-line" onclick="openMenu(\'presetPick\',\''+kind+':'+content+'\')" aria-label="'+CONTENT_NAMES[content]+' '+PRESET_LABEL[kind]+' 바꾸기"><span>'+PRESET_LABEL[kind]+' · <b>'+safeText(presetBook(kind).list[i].name)+'</b></span>'+presetIcons(kind,i)+'<ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></button>'};
 return '<div class="content-preset" role="group" aria-label="'+CONTENT_NAMES[content]+' 프리셋">'+row('skill')+(PETS.some((_,i)=>s.pets[i]>0)?row('pet'):'')+'</div>';
}
function presetArgs(){const [kind,rest]=String(tab).split(':');return {kind:kind==='pet'?'pet':'skill',rest}}
EXTRA_POPUPS.presetPick=[()=>{const {kind,rest}=presetArgs();return (CONTENT_NAMES[rest]||'사냥')+' · '+PRESET_LABEL[kind]},()=>{
 const {kind,rest}=presetArgs(),content=CONTENT_NAMES[rest]?rest:'hunt',now=contentPresetIndex(content,kind);
 return '<div class="preset-pick">'+presetBook(kind).list.map((card,i)=>'<button type="button" class="preset-pick-row'+(i===now?' on':'')+'" aria-pressed="'+(i===now)+'" onclick="assignPreset(\''+kind+'\',\''+content+'\','+i+');closeMenu()"><i>'+(i+1)+'</i><span class="preset-pick-text"><b>'+safeText(card.name)+'</b><small>'+presetPreview(kind,i)+'</small></span>'+presetIcons(kind,i)+'</button>').join('')+'</div>';
}];
EXTRA_POPUPS.presetUse=['사용처',()=>{
 const {kind,rest}=presetArgs(),i=Number(rest),book=presetBook(kind);if(!book.list[i])return '';
 return '<p class="preset-sheet-head"><i>'+(i+1)+'</i><b>'+safeText(book.list[i].name)+'</b></p><div class="preset-pick">'+CONTENT_KEYS.map(c=>{const now=contentPresetIndex(c,kind),on=now===i;
  return '<button type="button" class="preset-use-row'+(on?' on':'')+'" aria-pressed="'+on+'" '+(on?'disabled':'onclick="assignPreset(\''+kind+'\',\''+c+'\','+i+')"')+'><b>'+CONTENT_NAMES[c]+'</b><small>'+(on?'사용 중':safeText(book.list[now].name))+'</small>'+(on?'<ui-mark data-shape=check aria-hidden=true></ui-mark>':'')+'</button>'}).join('')+'</div>';
}];
EXTRA_POPUPS.presetName=['프리셋 이름',()=>{
 const {kind,rest}=presetArgs(),i=Number(rest),card=presetBook(kind).list[i];if(!card)return '';
 return '<form class="preset-rename" id="presetNameForm" onsubmit="event.preventDefault();renamePreset(\''+kind+'\','+i+',this.elements.name.value);closeMenu()"><input class="profile-input" id="presetNameInput" name="name" maxlength="8" autocomplete="off" value="'+safeText(card.name)+'" aria-label="프리셋 이름 · 최대 8자"><div class="action-row">'+button('취소','closeMenu()')+'<button class="gold-button purple" type="submit">저장</button></div></form>';
}];
EXTRA_POPUPS.presetSlot=['스킬 선택',()=>{
 const [i,slot]=String(tab).split(':').map(Number),slots=presetSlots(i),now=slots[slot];if(!skillBook()?.list[i]||!slotOpen(slot))return '';
 const ids=classSkillIds().filter(k=>skillUnlocked(k)&&s.skills[k]);
 return '<p class="preset-sheet-head"><i>'+(i+1)+'</i><b>'+safeText(skillBook().list[i].name)+'</b> · '+(slot+1)+'번 슬롯</p>'+(ids.length?'<div class="collection-grid4">'+ids.map(k=>collectionTile({name:SK[k][0],icon:skillArt(k),level:s.skills[k],grade:SKILL_GRADES[SKILL_RULES[k].tier],color:gradeColors[SKILL_RULES[k].tier],equipped:slots.includes(k),action:'setPresetSlot('+i+','+slot+','+k+');closeMenu()'})).join('')+'</div>':'')+
  '<div class="action-row">'+(now>=0?button('슬롯 비우기','setPresetSlot('+i+','+slot+',-1);closeMenu()'):'')+button('상점에서 스킬 소환',"openShopSummons('skill')")+'</div>';
}];
EXTRA_POPUPS.presetPet=['동료 선택',()=>{
 const i=Number(tab),now=presetPet(i);if(!petBook()?.list[i])return '';
 const owned=petDisplayOrder().filter(p=>s.pets[p]>0);
 return '<p class="preset-sheet-head"><i>'+(i+1)+'</i><b>'+safeText(petBook().list[i].name)+'</b></p><div class="collection-grid4">'+owned.map(p=>collectionTile({name:PETS[p],icon:petArt(p),grade:petTier(p).name,color:petTier(p).color,level:s.pets[p],equipped:p===now,action:'setPresetPet('+i+','+p+');closeMenu()'})).join('')+'</div>'+
  '<div class="action-row">'+(now>=0?button('동행 없음','setPresetPet('+i+',-1);closeMenu()'):'')+button('상점에서 소환',"openShopSummons('pet')")+'</div>';
}];
const presetRender=render;
// Combat repaints popups on a timer; keep the name being typed.
render=function(){if(view==='presetName'&&document.getElementById('presetNameInput'))return;return presetRender()};
