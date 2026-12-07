/* Persistent discovery receipts, claimable reward indicators, and stable equipment set IDs. */
'use strict';
// IDs 8–12 already belong to masterworks. Append the two remaining regions without renumbering saves.
REGION_SETS.push('천공 성소의 수호자','공허 성채의 추적자');
const REGIONAL_SET_IDS=[0,1,2,3,4,5,6,7,13,14];
let inventorySet=-1;
function discoveryKeys(p,state=s){return RAR.map((_,r)=>p+'_'+r).filter(k=>!!state.unlocked[k])}
function normalizeDiscoveries(a,raw=a){
 const prior=raw.discoveryVersion===1?recordMap(raw.discoveryClaimed):null;a.discoveryClaimed={};
 for(let p=0;p<PARTS.length;p++){
  const keys=discoveryKeys(p,a),count=Math.floor(bounded(a.collectionClaimed[p],0,keys.length));
  for(const [i,k]of keys.entries())if(prior?prior[k]===true:i<count)a.discoveryClaimed[k]=true;
  a.collectionClaimed[p]=keys.filter(k=>a.discoveryClaimed[k]).length;
 }
 a.discoveryVersion=1;delete a.forgeSetChoice;
 return a;
}
addSaveStep('discoveries',{start:function(prior){return normalizeDiscoveries(prior,{})},load:function(prior,data){return normalizeDiscoveries(prior,data||{})}});
function collectionPending(p){return discoveryKeys(p).filter(k=>!s.discoveryClaimed[k])}
function isNewDiscovery(p,r){return !!s.unlocked[p+'_'+r]&&!s.discoveryClaimed[p+'_'+r]}
function newBadge(show){return show?'<span class="discovery-new" aria-label="새로 발견한 장비">NEW</span>':''}
claimCollection=announceRewards(function(p){
 if(!guardFeature('collection')||!Number.isInteger(p)||p<0||p>=PARTS.length)return false;
 const keys=collectionPending(p);if(!keys.length)return false;
 if(saveGuard.usesServer())return claimAccountReward('collection',p);
 for(const k of keys)s.discoveryClaimed[k]=true;s.collectionClaimed[p]=discoveryKeys(p).length;s.gems+=keys.length*20;save();paint();return true;
});
// Discoveries store a slot and grade. Use the same item artwork the player sees in equipment.
function collectionGear(part,grade){
 const worn=equippedItem(part);
 if(worn&&(grade===undefined||worn.r===grade))return worn;
 if(grade!==undefined)return s.gear.find(g=>g.p===part&&g.r===grade)||{p:part,r:grade};
 let best=null;
 for(const item of s.gear)if(item.p===part&&(!best||item.r>best.r))best=item;
 return best||{p:part,r:Math.max(0,RAR.findLastIndex((_,r)=>s.unlocked[part+'_'+r]))};
}
function collectionGearIcon(part,grade){
 const icon=part===0?weaponIcon(s.classId||'warrior',currentWeapon().skin):gearArt(collectionGear(part,grade));
 return '<span class="codex-gear-art">'+icon+'</span>';
}
collectionScreen=function(){
 const rows=PARTS.map((name,p)=>({name,p,found:discoveryKeys(p).length,ready:collectionPending(p).length})).sort((a,b)=>Number(b.ready>0)-Number(a.ready>0)||a.p-b.p);
 return `<div class="summary-strip">장비 발견 기록 <b>${rows.reduce((n,r)=>n+r.found,0)} / 77</b></div><p class="small">NEW 발견당 다이아 20개 · 도감 공격력·체력 +${(collectionBonus()*100).toFixed(1)}%</p>${rows.map(r=>`<div class="pass-row discovery-row">${collectionGearIcon(r.p)}<div><strong>${r.p===0?weaponLabel()+' · 전용 무기':r.name}</strong><small>${r.p===0?'강화 기록':'발견'} ${r.found}/11 · ${r.ready?'수령 가능 '+r.ready+'개':r.found?'보상 수령 완료':'새 장비를 발견하세요'}</small></div><button class="gold-button ${r.ready?'':'purple'}" onclick="openMenu('collectionPart',${r.p})">${r.ready?'보상 확인':'도감 보기'}${rewardDot('collection:'+r.p)}</button></div>`).join('')}`;
};
function collectionPartPopup(){
 const p=Number(tab);if(!Number.isInteger(p)||p<0||p>=7)return '<p>장비 부위를 선택하세요.</p>';
 if(p===0)return weaponCodex();
 const ready=collectionPending(p).length;
 return `<div class="summary-strip">${PARTS[p]} 발견 ${discoveryKeys(p).length}/11 <b>${ready?'다이아 '+ready*20+' 수령 가능':'모든 발견 보상 수령 완료'}</b></div><div class="collection-grid">${RAR.map((name,r)=>`<button class="collection-cell ${s.unlocked[p+'_'+r]?'':'locked'}" onclick="openMenu('collectionItem',${p*11+r})" aria-label="${GEAR_NAMES[p][r]} 상세보기">${collectionGearIcon(p,r)}${newBadge(isNewDiscovery(p,r))}<b class="collection-name">${GEAR_NAMES[p][r]}</b><div class="rar${r}">${name}</div><small>${!s.unlocked[p+'_'+r]?'미발견':isNewDiscovery(p,r)?'발견 · 보상 미수령':'발견 · 수령 완료'}</small><span class="catalog-detail-hint">상세보기 <ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></span></button>`).join('')}</div><div class="collection-claim-dock">${button(ready?'새 발견 보상 · 다이아 '+ready*20:'보상 수령 완료',`claimCollection(${p})`,!ready)}</div>`;
}
EXTRA_POPUPS.collectionPart=['장비 도감',collectionPartPopup];
function collectionItemEffect(p,r,plus=0){
 const value=baseGearValue({p,r},plus);
 if(p===0||p===4)return ['기본 공격력','+'+Number(value.toFixed(2))];
 if(p>=1&&p<=3)return ['기본 체력','+'+Number((value*10).toFixed(2))];
 if(p===5)return ['공격속도 추가','+'+Number((value*.05).toFixed(3))+'%'];
 return ['치명타 확률 추가','+'+Number((value*.005).toFixed(3))+'%p'];
}
function collectionItemPopup(){
 if(!/^\d+$/.test(String(tab)))return '<p>장비를 선택하세요.</p>';
 const key=Number(tab);if(!Number.isInteger(key)||key<0||key>=77)return '<p>장비를 선택하세요.</p>';
 const p=Math.floor(key/11),r=key%11,found=!!s.unlocked[p+'_'+r],owned=s.gear.filter(g=>g.p===p&&g.r===r).length;
 if(p===0)return weaponRecordDetail(r);
 const base=collectionItemEffect(p,r),max=collectionItemEffect(p,r,15),prob=forgeProb(s.forgeLevel)[r];
 return `<div class="popup-hero catalog-item-hero">${collectionGearIcon(p,r)}<div class="badge rar${r}">${RAR[r]} · ${PARTS[p]}</div><h3>${GEAR_NAMES[p][r]}</h3><p>${found?'발견한 장비':'미발견 · 성능 미리보기'} · 보유 ${owned}개</p></div><div class="effect-table"><div><span>+0 ${base[0]}</span><b>${base[1]}</b></div><div><span>+15 ${max[0]}</span><b>${max[1]}</b></div><div><span>제작 등급 해금</span><b>모루 Lv.${FORGE_UNLOCK[r]}</b></div><div><span>현재 모루 등급 확률</span><b>${prob.toFixed(3)}%</b></div><div><span>이 부위·등급 제작 확률</span><b>${(prob/6).toFixed(4)}%</b></div><div><span>세트</span><b>10종 중 랜덤 · 각 10%</b></div></div><p class="small">슬롯 +0·+15의 기본 수치입니다. 성장·세트 보너스 제외, 같은 등급 명장 장비는 기본 효과 +5%. 세트는 별도 추첨합니다.</p><div class="action-row">${button('세트 효과 보기',"openMenu('equipmentSets')",false,true)}${button('보유 장비 보기',"inventoryPart="+p+";inventorySet=-1;openMenu('inventory')",!owned)}</div>`;
}
EXTRA_POPUPS.collectionItem=['장비 상세',collectionItemPopup];


function regionalSetAt(stage=s.stage){return REGIONAL_SET_IDS[campaignPosition(stage).area]}
function regionalSetUnlocked(id){return REGIONAL_SET_IDS.includes(id)}
function rollCraftSet(random=Math.random()){
 const point=Number.isFinite(random)?Math.max(0,Math.min(1-Number.EPSILON,random)):0;
 return REGIONAL_SET_IDS[Math.floor(point*REGIONAL_SET_IDS.length)];
}
function setEffectText(count){return count>=7?'공격력 +25% · 체력 +30%':count>=4?'공격력 +5% · 체력 +10%':count>=2?'공격력 +5%':'2부위부터 효과 적용'}
function equippedSetSummary(){const b=setBonuses();return `<div class="section-label"><span>착용 세트</span><button class="muted-button" onclick="openMenu('equipmentSets')">전체 세트 안내 <ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></button></div><div class="effect-table">${REGION_SETS.map((name,id)=>b.counts[id]?`<div><span>${name}<small>${b.counts[id]} / 7부위 · ${REGIONAL_SET_IDS.includes(id)?'지역 세트':'명장 세트'}</small></span><b>${setEffectText(b.counts[id])}</b></div>`:'').join('')}</div>`}
function equipmentSetsPopup(){
 const b=setBonuses();
 const card=(id,source,unlocked)=>`<article class="equipment-set-card ${unlocked?'':'set-locked'}"><div><h3>${REGION_SETS[id]}</h3><span>${unlocked?'해금':'미해금'} · 착용 ${b.counts[id]||0}/7</span></div><p>${source}</p><div class="set-parts">${PARTS.map((name,p)=>{const g=equippedItem(p);return `<span class="${g?.set===id?'worn':''}">${name}</span>`}).join('')}</div><div class="set-bonus-list">${[[2,'공격력 +5%'],[4,'체력 +10% 추가'],[7,'공격력·체력 +20% 추가']].map(([count,effect])=>`<div class="${(b.counts[id]||0)>=count?'bonus-active':''}"><span>${count}부위</span><b>${effect}</b><small>${(b.counts[id]||0)>=count?'적용 중':'미적용'}</small></div>`).join('')}</div><small>완성 효과 · 공격력 +25% · 체력 +30%</small></article>`;
 return `<div class="set-rules"><b>같은 세트 2 / 4 / 7부위</b><p>2부위 공격력 +5% · 4부위 체력 +10% 추가<br>7부위 공격력·체력 +20% 추가</p><small>세트명이 같으면 이름·등급과 관계없이 적용됩니다.</small></div><h3>지역 세트 · 10종</h3><p class="small">스테이지와 관계없이 지역 세트별 제작 확률은 10%입니다.</p>${REGIONAL_SET_IDS.map((id,area)=>card(id,BIOMES[area].name+' 테마 · 제작 확률 10%',regionalSetUnlocked(id))).join('')}<h3>명장 세트 · 5종</h3><p class="small">명장 제작에서 지정 재료를 사용하세요.</p>${MASTERWORKS.map((t,i)=>card(MASTERWORK_SET_OFFSET+i,stageText(t.stage)+' 클리어 · 캐릭터 Lv.'+t.level+' · 모루 Lv.'+t.forge,masterworkUnlocked(i))).join('')}`;
}
EXTRA_POPUPS.equipmentSets=['장비 세트 안내',equipmentSetsPopup];
function filterInventorySet(id){if(id!==-1&&(!Number.isInteger(id)||id<0||id>=REGION_SETS.length))return;inventorySet=id;refreshBagFilter()}
function bagComparison(item,worn){
 if(item.p===0||item.id===worn?.id)return null;
 const stat=gearStat(item),delta=stat.value-(worn?gearStat(worn).value:0);
 const label=stat.label.replace('기본 ','');
 return {direction:delta>0?'up':delta<0?'down':'same',text:delta?label+' '+signedNumber(delta,stat.digits)+stat.unit:label+' 동일'};
}
inventoryPopup=function(){
 if(inventorySet>=0&&!s.gear.some(g=>g.set===inventorySet))inventorySet=-1;
 const worn=PARTS.map((_,i)=>equippedItem(i));
 const list=s.gear.filter(g=>matchesBagFilters(g)&&(!bagSalvageSelection||s.equipped[g.p]!==g.id)).sort((a,b)=>b.r-a.r||a.p-b.p||a.set-b.set);
 const sets=[...new Set(s.gear.map(g=>g.set).filter(id=>SET_PROFILES[id]))].sort((a,b)=>a-b);
 return materialHUD('stone','강화석',s.stones,'',false)+`<div class="filter-chips"><button class="${inventoryPart<0?'active':''}" onclick="inventoryFilter(-1)">전체</button>${PARTS.map((n,p)=>`<button class="${inventoryPart===p?'active':''}" onclick="inventoryFilter(${p})">${n}</button>`).join('')}</div><label class="inventory-set-filter">세트별 보기<select onchange="filterInventorySet(Number(this.value))"><option value="-1">전체 세트</option>${sets.map(id=>`<option value="${id}" ${inventorySet===id?'selected':''}>${REGION_SETS[id]}</option>`).join('')}</select></label>${bagSalvageSelection?salvageBar(bagSalvageSelection,true):`<div class="bag-tools"><span class="small">보유 ${s.gear.length}/${GEAR_CAPACITY}</span><button class="gold-button" onclick="salvageLow()" ${list.some(g=>canSalvage(g)&&g.r<=1)?'':'disabled'}>일반 · 매직 분해</button><button class="gold-button" onclick="startBagSelection()"${list.some(canSalvage)?'':' disabled'}>분해</button></div>`}<div class="collection-grid4">${list.map(g=>equipmentTile(g,g,bagSalvageSelection,false,bagSalvageSelection?null:bagComparison(g,worn[g.p]))).join('')}</div>${list.length?'':`<div class="empty-state">${bagSalvageSelection?'이 조건에 맞는 미착용 장비가 없습니다.':'이 조건의 장비가 없습니다.'}</div>`}`;
};

function rewardReady(key){
 const [type,arg]=key.split(':'),i=Number(arg);
 if(type==='collection')return arg===undefined?PARTS.some((_,p)=>collectionPending(p).length>0):Number.isInteger(i)&&i>=0&&i<7&&collectionPending(i).length>0;
 if(type==='daily'||type==='weekly'){const rows=seasonMissionRows(type);return rows.some(r=>(arg===undefined||r.key===arg)&&!r.claimed&&r.value>=r.goal)}
 if(type==='achievements')return (arg===undefined&&nightmareTourOpen()&&s.nightmareTour.step===10&&!nightmareTourPaidToday())||ACTIVE_ACHIEVEMENT_IDS.some(j=>(arg===undefined||j===i)&&!s.achievements[j]&&achieveValue(ACHIEVEMENTS[j][0])>=ACHIEVEMENTS[j][2]);
 if(type==='quests')return arg==='daily'||arg==='weekly'?adventureRewardReady(arg):arg==='achievements'?rewardReady(arg):arg==='main'?!!Q[s.quest]?.[1]():rewardReady('quests:main')||adventureRewardReady('daily')||adventureRewardReady('weekly')||rewardReady('achievements');
 if(type==='event')return arg===undefined?Array.from({length:7},(_,j)=>j).some(newbieReady):newbieReady(i);
 if(type==='attendance')return arg==='seven'?s.attendanceBook.pending>0:arg==='month'?monthlyPending()>0:s.attendanceBook.pending>0||monthlyPending()>0;
 if(type==='growth')return passRewardRows('growth',false).some(r=>r.priority===0);
 if(type==='season'&&arg==='all')return rewardReady('daily')||rewardReady('weekly')||rewardReady('season:free')||rewardReady('season:premium');
 if(type==='season')return passRewardRows('season',false,arg||'free').some(r=>r.priority===0&&!r.locked);
 if(type==='pass')return rewardReady('growth')||rewardReady('season:all');
 if(type==='shopGift')return !s.daily.shopGift||!s.daily.shopGold;
 if(type==='mine')return !!s.mineRun&&Date.now()>=s.mineRun.end;
 if(type==='explore')return s.expeditions.some((e,j)=>e&&(arg===undefined||i===j)&&Date.now()>=e.end);
 if(type==='offline')return s.offlineRewards.seconds>0;
 if(type==='vip')return gmAllowed()&&VIP_LEVELS.some((v,j)=>vipSpend()>=v.threshold&&!s.vipRewards.gifts[j+1]);
 if(type==='mail')return mailboxEntries('pending').length>0;
 if(type==='nav'){
  if(arg==='character')return featureOpen('collection')&&rewardReady('collection')||typeof skinUpgradeAny==='function'&&skinUpgradeAny()||featureOpen('pets')&&rewardReady('petUp');
  if(arg==='dungeon')return (featureOpen('mine')&&rewardReady('mine'))||(featureOpen('explore')&&rewardReady('explore'))||rewardReady('trialFloor');
  if(arg==='content')return featureOpen('guild')&&rewardReady('guild');
  if(arg==='skills')return rewardReady('skillUp');
  return arg==='shop'&&(rewardReady('shopGift')||rewardReady('freeSummon'));
 }
 // fix13s: the daily free skill summon and what the server guild offers now.
 if(type==='skillUp')return !!s.classId&&classSkillIds().some(k=>s.skills[k]>0&&s.skills[k]<100&&s.shards>=skillCost(k));
 if(type==='petUp')return PETS.some((_,i)=>s.pets[i]>0&&s.pets[i]<difficultyLevelCap()&&s.petShards>=petCost(i));
 if(type==='notices')return typeof hasUnreadNotices==='function'&&hasUnreadNotices();
 if(type==='royalEvent')return typeof wheelMissionRows==='function'&&featureOpen('roulette')&&wheelMissionRows().some(r=>r.ready);
 if(type==='trialFloor')return featureOpen('trial')&&typeof TRIAL_FLOOR_PRIZES!=='undefined'&&TRIAL_FLOOR_PRIZES.some(([floor])=>!trialFloorPaid(floor)&&trialPeakFloors()>=floor);
 if(type==='inscribe'){try{const w=currentWeapon();return !!w&&canInscribe(w)}catch(e){return false}}
 if(type==='freeSummon')return !!s.classId&&typeof dailySkillAvailable==='function'&&dailySkillAvailable();
 if(type==='guild')return typeof guildHall!=='undefined'&&!!guildHall.ready?.();
 if(type==='tab')return arg==='collection'?rewardReady('collection'):arg==='costume'?typeof skinUpgradeAny==='function'&&skinUpgradeAny():arg==='content'?rewardReady('mine')||rewardReady('explore')||rewardReady('trialFloor'):arg==='weapon'?rewardReady('inscribe'):arg==='exchange'?rewardReady('shopGift'):arg==='summon'?rewardReady('freeSummon'):arg==='pets'?rewardReady('petUp'):false;
 return false;
}
function rewardDot(key){return `<i class="reward-indicator" data-reward-key="${key}" role="img" aria-label="보상 수령 가능" ${rewardReady(key)?'':'hidden'}></i>`}
function rewardKeyForAction(fn){
 const simple={'claimShopDaily()':'shopGift','claimAttendance()':'attendance:seven','claimMonthDay()':'attendance:month','claimMine()':'mine','claimOffline()':'offline','claimQuest()':'quests:main'};if(simple[fn])return simple[fn];if(/^claimQuest\(\d+\)$/.test(fn))return 'quests:main';
 const match=/^(claimCollection|dailyClaim|weeklyClaim|claimAchievement|claimNewbie|claimExpedition)\(['"]?([\w]+)['"]?\)$/.exec(fn);return match?({claimCollection:'collection',dailyClaim:'daily',weeklyClaim:'weekly',claimAchievement:'achievements',claimNewbie:'event',claimExpedition:'explore'}[match[1]]+':'+match[2]):'';
}
function buttonRewardDot(fn){const key=rewardKeyForAction(fn);return key?rewardDot(key):''}
function refreshRewardDots(){
 if(!s)return;const cache=new Map();document.querySelectorAll('[data-reward-key]').forEach(el=>{const key=el.dataset.rewardKey;if(!cache.has(key))cache.set(key,rewardReady(key));el.hidden=!cache.get(key)});
 $('questDot').hidden=!rewardReady('quests');$('attendanceDot').hidden=!rewardReady('attendance');$('vipLabel').classList.toggle('reward-ready',!!rewardReady('vip'));
}
const discoveryPaint=paint,discoveryClocks=refreshRewardClocks;
paint=function(){discoveryPaint();refreshRewardDots()};
renderScreen=actionLayer('renderScreen','equipment-collection',renderScreen,prev=>function(keepScroll=true){prev(keepScroll);refreshRewardDots()});
render=actionLayer('render','equipment-collection',render,prev=>function(){prev();if(view==='collectionPart'&&PARTS[Number(tab)])$('heading').textContent=PARTS[Number(tab)]+' 도감';refreshRewardDots()});
refreshRewardClocks=function(){discoveryClocks();if(!document.hidden)refreshRewardDots()};
openMenu=actionLayer('openMenu','equipment-collection',openMenu,prev=>function(kind,arg){if(kind==='inventory'&&view!=='inventory'){inventorySet=-1;bagSalvageSelection=null;}return prev(kind,arg)});
