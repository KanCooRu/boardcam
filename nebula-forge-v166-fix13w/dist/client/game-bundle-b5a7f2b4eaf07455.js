"use strict";
/* ./outfit-stats.js */
'use strict';

const OUTFIT_STAT_LABELS={attack:'공격력',hp:'최대 체력',critical:'치명타',penetration:'방어 관통력',speed:'공격속도',critDamage:'치명타 피해'};
// Game design values are integer percentage points in star order. Convert to
// combat fractions only at the stat boundary.
const REGULAR_WEAR_STATS=[
 {},{attack:[1,2,3,4,5,6,7],hp:[1,2,3,4,5,6,7]},
 {attack:[3,4,5,7,9,11,13],critical:[1,2,3,4,5,6,7]},
 {hp:[5,6,8,11,15,18,22],penetration:[3,4,5,6,8,9,10]},
 {attack:[8,9,11,15,20,23,27],critDamage:[10,12,15,19,25,29,34]},
 {attack:[12,13,15,19,27,31,36],hp:[12,13,15,19,27,31,36],critDamage:[12,15,19,24,30,35,40]}
];
const RANK_HOLD_POINTS=[
 {attack:[1],hp:[1]}, {speed:[2,3,4,5,6,7,8]}, {critical:[1,2,3,4,5,6,7]},
 {penetration:[3,4,5,6,7,8,9]}, {attack:[5,6,7,8,10,11,13],critDamage:[5,6,8,11,15,18,22]},
 {hp:[8,9,11,13,15,17,20],penetration:[4,5,6,7,8,9,10]}
];
// Job affinity depends on outfit grade. Only the highest value in each grade
// contributes for each stat, even when several professions own the outfit.
const JOB_AFFINITY_POINTS={
 warrior:['attack',[0,1,1,1,2,2]],shadow:['critical',[0,1,1,1,1,1]],
 paladin:['hp',[0,1,1,2,3,3]],mage:['penetration',[0,1,1,1,1,2]],
 archer:['speed',[0,1,1,1,2,2]]
};
const EVENT_EFFECTS={
 [PHOENIX_EVENT.id]:{
  hold:{critDamage:[5,7,10,14,20,24,30],speed:[2,3,4,5,6,7,8]},
  wear:{attack:[15,16,18,22,30,34,40],hp:[15,16,18,22,30,34,40],critical:[5,6,7,8,10,11,13]}
 },
 [SEASON_TWO_ID]:{
  hold:{penetration:[3,4,5,6,7,8,9],hp:[3,4,5,6,7,8,9]},
  wear:{attack:[12,13,15,19,27,31,36],hp:[12,13,15,19,27,31,36],penetration:[10,11,13,15,18,20,23]}
 }
};
function statAtStar(curves,level){
 return Object.fromEntries(Object.entries(curves).map(([stat,points])=>[stat,points[Math.min(level,points.length)-1]/100]));
}
function regularHoldStats(job,rank,level=1){
 const stats=statAtStar(RANK_HOLD_POINTS[rank],level),affinity=JOB_AFFINITY_POINTS[job];
 if(affinity&&rank){
  const [stat,points]=affinity;
  stats[stat]=(Math.round((stats[stat]||0)*100)+points[rank])/100;
 }
 return stats;
}
// fix13r: a drawn skin starts at 0 stars and climbs to 6. Each star costs as many matching copies as the star's number
// (1, 2, 3, 4, 5, 6 - 21 in all) for every grade. Internally a skin's level is its stars + 1, so level 1 is a fresh skin
// and every level a player already had keeps exactly the stats it gave before.
const SKIN_MAX_LEVEL=7,SKIN_MAX_STARS=SKIN_MAX_LEVEL-1;
const SKIN_STAR_COSTS=[1,2,3,4,5,6];
const SKIN_COPIES_BY_TIER=[[],SKIN_STAR_COSTS,SKIN_STAR_COSTS,SKIN_STAR_COSTS,SKIN_STAR_COSTS,SKIN_STAR_COSTS];
function skinRowId(row){return row.event?(row.job||s.classId)+':'+row.season:String(row.key)}
function skinRowLevel(row,state=s){return state.skinUpgrades?.[skinRowId(row)]||1}
function skinCosts(row){return SKIN_COPIES_BY_TIER[row.event?5:row.tier]}
function skinUpgradeCost(row,level){return skinCosts(row)[level-1]||0}
function skinCopies(row,state=s){return state.skinCopies?.[skinRowId(row)]||0}
function copiesToFinish(row,level=skinRowLevel(row)){
 return skinCosts(row).slice(level-1).reduce((sum,n)=>sum+n,0);
}
function addSkinCopy(row,state=s){
 const id=skinRowId(row),held=skinCopies(row,state);
 if(held>=copiesToFinish(row,skinRowLevel(row,state))){
  state.stones+=10;
  return '강화 재료 수집 완료 · 강화석 +10';
 }
 (state.skinCopies??={})[id]=held+1;
 const level=skinRowLevel(row,state),cost=skinUpgradeCost(row,level);
 return '같은 스킨 +1 · 보유 '+(held+1)+'장'+(cost&&held+1>=cost?' · 별 강화 가능':'');
}
function skinUpgradeReady(row,state=s){
 if(!row?.owned||!skinCosts(row).length)return false;
 const level=skinRowLevel(row,state);
 return level<SKIN_MAX_LEVEL&&skinCopies(row,state)>=skinUpgradeCost(row,level);
}
// Any skin of the current class that has enough copies for its next star.
function skinUpgradeAny(){
 try{return !!s?.classId&&wardrobeRows().some(r=>skinUpgradeReady(r))}catch(e){return false}
}
function skinReadyBadge(row){
 return skinUpgradeReady(row)?'<span class="skin-ready" role="img" aria-label="별 강화 가능">강화 가능</span>':'';
}
function skinStars(row){
 if(!row.owned||!skinCosts(row).length)return '';
 const stars=skinRowLevel(row)-1;
 return '<span class="skin-stars" role="img" aria-label="강화 별 '+stars+'개, 최대 '+SKIN_MAX_STARS+'개">'+
  Array.from({length:SKIN_MAX_STARS},(_,i)=>'<img aria-hidden="true" alt="" src="./assets/ui-masks/skin-star.webp"'+(i>=stars?' class="empty"':'')+'>').join('')+'</span>';
}
function rowHoldStats(row,level=skinRowLevel(row)){
 return row.event?statAtStar(EVENT_EFFECTS[row.season].hold,level):regularHoldStats(s.classId,row.tier,level);
}
function rowWearStats(row,level=skinRowLevel(row)){
 if(row.event)return statAtStar(EVENT_EFFECTS[row.season].wear,level);
 return statAtStar(REGULAR_WEAR_STATS[row.tier],level);
}
const migrateBeforeSkinLevels=migrate;
migrate=function(raw){
 const a=migrateBeforeSkinLevels(raw),levels=recordMap(raw?.skinUpgrades),copies=recordMap(raw?.skinCopies);
 const eligible=a.costumes.filter(key=>key%OUTFIT_STRIDE!==0).map(key=>({key,tier:key%OUTFIT_STRIDE}));
 for(const job of CLASSES)for(const season of Object.keys(EVENT_EFFECTS)){
  if(eventSkinOwned(a,job.id,season))eligible.push({event:true,job:job.id,season});
 }
 a.skinUpgrades={};a.skinCopies={};
 for(const row of eligible){
  const id=skinRowId(row),level=Number.isInteger(levels[id])?Math.max(1,Math.min(SKIN_MAX_LEVEL,levels[id])):1;
  if(level>1)a.skinUpgrades[id]=level;
  if(Number.isSafeInteger(copies[id])&&copies[id]>0){
   const kept=Math.min(copiesToFinish(row,level),copies[id]);
   if(kept)a.skinCopies[id]=kept;
  }
 }
 return a;
};
function wornEventId(job=s?.classId){
 const event=s?.eventWear?.[job];
 return event && Object.hasOwn(EVENT_EFFECTS,event) && eventSkinOwned(s,job,event)?event:null;
}
function wornOutfitStats(){
 const season=wornEventId();
 if(season)return rowWearStats({event:true,season});
 if(!s.classId||!s.costumes.includes(s.wear)||!classOutfitIds().includes(s.wear))return {};
 return rowWearStats({key:s.wear,tier:s.wear%OUTFIT_STRIDE});
}
function outfitEffectText(stats){
 return Object.entries(stats).filter(([,v])=>v>0).map(([k,v])=>OUTFIT_STAT_LABELS[k]+' +'+costumePercent(v)+(k==='critical'?'p':'')).join(' · ')||'없음';
}
let holdingOwner=null,holdingLevels=null,holdingKey='',holdingStats={};
function holdingOutfitStats(){
 const suits=s.costumes||[];
 const seasons=Object.keys(EVENT_EFFECTS).filter(id=>CLASSES.some(c=>eventSkinOwned(s,c.id,id)));
 const key=[suits.join(','),seasons.join(','),s.costumeLegacyFloor||0].join('|');
 if(holdingOwner===s&&holdingLevels===s.skinUpgrades&&holdingKey===key)return holdingStats;
 const perRank=CLASS_RANKS.map(()=>({})),stats={};
 for(const suit of suits){
  const rank=suit%OUTFIT_STRIDE,job=CLASSES[Math.floor(suit/OUTFIT_STRIDE)]?.id;
  if(!Number.isInteger(suit)||!job||!perRank[rank])continue;
  const best=perRank[rank];
  for(const [k,n] of Object.entries(regularHoldStats(job,rank,s.skinUpgrades?.[suit]||1)))best[k]=Math.max(best[k]||0,n);
 }
 const eventBonuses=seasons.map(id=>{
  const level=Math.max(1,...CLASSES.filter(c=>eventSkinOwned(s,c.id,id)).map(c=>s.skinUpgrades?.[c.id+':'+id]||1));
  return statAtStar(EVENT_EFFECTS[id].hold,level);
 });
 for(const effects of [...perRank,...eventBonuses]){
  for(const [k,v] of Object.entries(effects))stats[k]=(stats[k]||0)+v;
 }
 if(perRank.slice(1).every(group=>Object.keys(group).length)){
  stats.attack=(stats.attack||0)+.01;stats.hp=(stats.hp||0)+.01;
 }
 // Round guaranteed legacy bonuses upward to a whole point to preserve earned power.
 const legacy=Math.ceil((s.costumeLegacyFloor||0)*100-1e-9)/100;
 for(const k of ['attack','hp'])stats[k]=Math.max(stats[k]||0,legacy);
 for(const k of Object.keys(stats))stats[k]=Math.round(stats[k]*100)/100;
 holdingKey=key;holdingOwner=s;holdingLevels=s.skinUpgrades;holdingStats=stats;return stats;
}
costumeBonus=function(stat='attack'){return holdingOutfitStats()[stat]||0};
function costumeWearBonus(stat='attack'){return wornOutfitStats()[stat]||0}
function armorPenetration(){
 return Math.min(1,(s.relics[5]||0)*.002+growthBonus(5)+setBonuses().penetration+costumeBonus('penetration')+costumeWearBonus('penetration')+petSpecial('penetration')+weaponEnhancementBonus('penetration')+skinBonus('penetration'));
}
// Existing encounter damage is already scaled for its profile. Recover only the
// share of the target's mitigation bypassed; unarmoured targets keep their damage.
function penetrationMultiplier(reduction,penetration=armorPenetration()){
 return 1+reduction*Math.min(1,Math.max(0,penetration))/(1-reduction);
}
function targetArmorReduction(foe){
 if(foe)return foe.kind==='guard'?.25:0;
 if(dungeonRun)return dungeonRun.mode==='rush'?.30:.15;
 return s.stage%10===0?.30:0;
}
function wardrobeRows(){
 const worn=wornEventId(),current=activeOutfitEventId();
 const regular=classOutfitIds().map(i=>({key:i,name:COSTUME_NAMES[i],rank:CLASS_RANKS[i%OUTFIT_STRIDE],tier:i%OUTFIT_STRIDE,owned:s.costumes.includes(i),worn:!worn&&s.wear===i,image:costumeSprite(i),action:'wear('+i+')',event:false}));
 const limited=[PHOENIX_EVENT.id,SEASON_TWO_ID].map(id=>{
  const upcoming=id===SEASON_TWO_ID&&current!==id;
  return {key:'event:'+id,season:id,name:eventCostumeName(s.classId,id),rank:upcoming?'준비중':'이벤트 한정',tier:5,owned:eventSkinOwned(s,s.classId,id),worn:worn===id,image:eventCostumeSprite(s.classId,'',id),action:"wearEventSkin('"+id+"')",event:true,upcoming};
 });
 return [...regular,...limited];
}
function costumeHoldingUI(){
 return '<details class="card costume-holding"><summary><ui-mark data-shape=info aria-hidden=true></ui-mark> 전체 스킨 보유 효과</summary><p>'+outfitEffectText(holdingOutfitStats())+'</p><p>보유 효과는 전 직업 공통. 상시는 등급별 능력 최댓값, 한정은 시즌별 1회 합산합니다. 희귀~천상 보유 시 공격력·체력 +1%.</p></details>';
}
function costumeStatDetail(row){
 const level=skinRowLevel(row),preview=row.owned&&skinUpgradeCost(row,level)>0;
 const detail=(label,read)=>{
  const stats=read(row,level),next=preview?read(row,level+1):null;
  const entries=Object.entries(stats).map(([key,n])=>{
   const value=v=>'+'+costumePercent(v)+(key==='critical'?'p':'');
   return '<div><dt>'+OUTFIT_STAT_LABELS[key]+'</dt><dd>'+value(n)+(next&&next[key]!==n?'<small class="skin-next">→ '+value(next[key])+'</small>':'')+'</dd></div>';
  });
  return '<section><h3>'+label+'</h3><dl>'+(entries.join('')||'<div><dt>없음</dt></div>')+'</dl></section>';
 };
 return '<div class="costume-detail-stats">'+detail('보유 효과',rowHoldStats)+detail('착용 효과',rowWearStats)+'</div>';
}
function upgradeSkin(key,expectedLevel){
 if(view!=='costumeDetail'||String(key)!==String(tab))return false;
 const row=wardrobeRows().find(r=>String(r.key)===String(key));
 if(!row?.owned||skinRowLevel(row)!==expectedLevel||expectedLevel>=SKIN_MAX_LEVEL)return false;
 const cost=skinUpgradeCost(row,expectedLevel);
 if(!cost||skinCopies(row)<cost)return false;
 return applyCostumeWear(()=>{
  s.skinCopies[skinRowId(row)]-=cost;
  s.skinUpgrades={...s.skinUpgrades,[skinRowId(row)]:expectedLevel+1};
 });
}
function skinUpgradeControls(row){
 if(!row.owned||view!=='costumeDetail'||!skinCosts(row).length)return '';
 const level=skinRowLevel(row);
 if(level===SKIN_MAX_LEVEL)return '<div class="summary-strip"><b>최대 강화</b></div>';
 const cost=skinUpgradeCost(row,level),held=skinCopies(row);
 return '<div class="skin-upgrade-box"><div class="skin-copy-tile" aria-hidden="true">'+row.image+
  '</div><div class="skin-copy-count"><span>같은 스킨 · ★'+(level-1)+' → ★'+level+'</span><b aria-label="보유 '+held+'장, 필요 '+cost+'장">'+held+' / '+cost+'</b></div>'+
  button('별 강화',`upgradeSkin('${row.key}',${level})`,held<cost)+'</div>';

}
function costumeDetailUI(row=wardrobeRows().find(r=>String(r.key)===String(tab))){
 if(!row)return '<p>스킨을 선택하세요.</p>';
 const rank=row.event?(row.season===SEASON_TWO_ID?'season2':'event'):row.tier;
 const source=row.event?(row.upcoming?'':row.season===activeOutfitEventId()?'이 직업의 이벤트 룰렛에서 획득':'지난 시즌 한정 스킨'):row.tier===0?'직업 기본 스킨':'상점의 상시 스킨 뽑기에서 획득';
 return '<div class="costume-detail-hero">'+skinFrame(row.event?'event':row.tier)+row.image+'<div><span>' +row.rank+' · '+currentClass().name+'</span><h3>'+row.name+'</h3>'+skinStars(row)+'<b>'+(row.worn?'착용 중':row.owned?'보유':'미보유')+'</b><br><a href="./skin-preview.html?skin='+s.classId+'-'+rank+'&amp;weapon='+(currentWeapon()?.skin||0)+'" target="_blank" rel="noopener">전투 동작 보기 ↗</a></div></div>'+costumeStatDetail(row)+skinUpgradeControls(row)+(source?'<p class="costume-detail-note">'+source+'</p>':'')+'<div class="action-row">'+button(row.worn?'착용 중':row.owned?'착용':'미보유',row.action,!row.owned||row.worn)+button('스킨 목록',"navigate('character','costume')",false,true)+'</div>';
}
EXTRA_POPUPS.costumeDetail=['스킨 상세',costumeDetailUI];

;
/* ./player-experience.js */
/* Player-facing guidance. Existing combat, rewards, and test event rules remain authoritative. */
'use strict';
function playerCombatStats(){const attack=power(),hp=health(),speed=attackSpeed(),crit=criticalChance();return {attack,hp,speed,crit,critDamage:100*criticalDamageBonus(),penetration:100*armorPenetration(),dps:attack*adventureBasicMultiplier()*weaponModifier('storm')*(1+crit*(criticalDamageMultiplier()-1))*speed/1.15,gold:detailedStats().goldFactor}}
// fix13s: when gold is short the preview still shows the next level and its price, not "current -> current".
function growthCombatPreview(i,count,offers){let p=growthPreview(i,count,offers);if(!p.count&&!p.capped){const at=s.stats[i]??1;p={...p,level:at+1,after:growthBonus(i,at+1),need:growthCostAt(i,at)}}const before=playerCombatStats(),level=s.stats[i];let after;try{s.stats[i]=p.level;after=playerCombatStats()}finally{s.stats[i]=level}return {p,before,after}}
function playerMetric(value,digits=0){return digits?value.toLocaleString('ko-KR',{minimumFractionDigits:digits,maximumFractionDigits:digits}):num(Math.round(value))}
growthScreen=function(){
 const v=playerCombatStats(),offers=STAT_NAMES.map((_,i)=>growthOffers(i));
 const available=GROWTH_BATCHES.filter(n=>offers.some(row=>row.has(n)));
 const selected=available.filter(n=>n<=s.growthBatch).pop();
 return `<section class="player-stat-overview" aria-label="현재 전투 능력">${statReading('공격력',num(v.attack))}${statReading('모험 평타 초당 피해',playerMetric(v.dps,1))}${statReading('최대 체력',num(v.hp))}</section><div class="stat-chips">${statReading('치명타 확률',(v.crit*100).toFixed(2)+'%')}${statReading('공격속도',v.speed.toFixed(2)+'×')}${statReading('골드 배율',v.gold.toFixed(2)+'×')}</div>${head('기본 능력 강화')}<div class="batch-controls">${GROWTH_BATCHES.map(n=>`<button class="${selected===n?'active':''}" aria-pressed="${selected===n}" ${available.includes(n)?'':'disabled'} onclick="growthBatch(${n})">×${n}</button>`).join('')}</div>${STAT_NAMES.map((name,i)=>{const {p,before,after}=growthCombatPreview(i,undefined,offers[i]),key=i===0?'attack':i===5?'penetration':i===3?'hp':i===2?'gold':'dps',label=i===0?'최종 공격력':i===5?'최종 방어 관통력':i===3?'최대 체력':i===2?'골드 배율':'기대 피해 / 초',digits=i===5||i===2?2:i===3||i===0?0:1;return `<article class="growth-row growth-comparison"><span class="growth-stat-icon">${growthStatIcon(i)}</span><div><b>${termButton(({'체력':'최대 체력','골드 획득':'골드 배율'})[name]||name,name+' Lv.'+(s.stats[i]??1))}</b><span class="growth-values">${i===6?criticalDamageText(before.critDamage):growthPercent(i,p.before)} → <strong>${i===6?criticalDamageText(after.critDamage):growthPercent(i,p.after)}</strong></span><small>${growthStepHint(i)+(p.count>1?' · Lv.'+p.level:'')}${i===4?' · 확률 가산':''}</small></div>${button(p.capped?'최대 효과':p.count?p.count+'회 강화<small>'+num(p.cost)+' 골드</small>':'골드 부족'+(p.need?'<small>'+num(p.need)+' 골드</small>':''),`upgrade(${i},${p.count},${p.cost})`,!p.count,false,i===0?'growth':'')}<div class="growth-final"><span>${label}</span><b>${playerMetric(before[key],digits)} → ${playerMetric(after[key],digits)}${i===2?'×':i===5?'%':''}</b></div></article>`}).join('')}<details class="balance-help"><summary>성장 보너스 안내</summary><p>선택한 배수 안에서 가능한 50·10·1회 중 가장 큰 횟수만큼 강화합니다.</p><p>전투력은 모험 평타·장착 스킬의 예상 초당 피해에 생존 보너스(최대 5%)를 더합니다.</p><p>전투 능력은 Lv.25부터 강화 폭이 커집니다. 골드는 회당 +1%.</p><p>치명타 확률은 최대 60%(섀도우 68%)이며, 넘는 만큼은 치명타 피해로 더해집니다. 치명타 확률 강화는 Lv.100까지 가능합니다.</p><p>모험 평타 기본 피해는 Lv.50에 공격력의 4배, Lv.100에 6배입니다.</p></details>`};


// 07. Saving and safe preview before replacing a local adventure.
let lastConfirmedSaveAt=0,pendingPlayerImport=null;
const saveBeforeBackupExperience=save;
save=function(){saveBeforeBackupExperience();if(storageOK)lastConfirmedSaveAt=s.last};
function playerDate(value){return Number.isFinite(value)&&value>0?new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'기록 없음'}
const saveManagerBeforeExperience=saveManager;
saveManager=function(){return `<div class="backup-times"><p><span>기기에 마지막 저장</span><b>${playerDate(lastConfirmedSaveAt||s.last)}</b></p><p><span>마지막 파일 내보내기</span><b>${playerDate(s.backupInfo?.exportedAt)}</b></p><small>한국 시간 · 백업 파일은 다운로드 목록에서 확인하세요.</small></div>`+saveManagerBeforeExperience()};
EXTRA_POPUPS.saveManager=['저장 · 백업 관리',saveManager];
exportSave=function(){
 if(testSession){notice('테스트 저장본은 내보낼 수 없습니다');return false}
 const previous=s.backupInfo;s.backupInfo={...recordMap(previous),exportedAt:Date.now(),reminderSeen:true};
 let url;try{save();url=URL.createObjectURL(new Blob([JSON.stringify(s,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='성운의모루_저장_'+new Date().toISOString().slice(0,10)+'.json';a.click();notice('저장 파일 내보내기를 요청했습니다');if(view==='saveManager')render();return true}catch(e){s.backupInfo=previous;save();notice('파일을 내보내지 못했습니다. 다시 시도하세요');return false}finally{if(url)setTimeout(()=>URL.revokeObjectURL(url),1000)}
};
function playerSaveSummary(a){return `<dl class="import-summary"><div><dt>기사</dt><dd>${safeText(a.nickname||'성운기사')}</dd></div><div><dt>진행</dt><dd>Lv.${a.level} · ${stageText(a.stage)}</dd></div><div><dt>재화</dt><dd>골드 ${num(a.gold)}<br>다이아 ${num(a.gems)} · 성운석 ${num(a.ore)}</dd></div><div><dt>파일 저장 시각</dt><dd>${playerDate(a.last)}</dd></div></dl>`}
function stagePlayerImport(raw){
 if(testSession||dungeonRun||forgeBusy||resultAction)throw Error('진행 중인 도전·제작·소환 또는 테스트가 끝난 뒤 가져오세요');
 const data=validateImport(raw);
 pendingPlayerImport={data,owner:s,localId:s.localId,busy:false};
 return data;
}
async function previewImportFile(e){
 const file=e.target.files[0],owner=s;
 if(!file)return;
 try{
  if(file.size>1500000)throw Error('저장 파일이 너무 큽니다');
  const raw=JSON.parse(await file.text());
  if(s!==owner)return;
  stagePlayerImport(raw);openMenu('playerImport');
 }catch(error){notice(error.message||'저장 파일을 읽을 수 없습니다')}
 finally{e.target.value=''}
}
function cancelPlayerImport(){if(pendingPlayerImport?.busy)return;pendingPlayerImport=null;closeMenu()}
function confirmPlayerImport(){
 const choice=pendingPlayerImport;
 if(!choice||choice.busy||testSession||choice.owner!==s||choice.localId!==s.localId||dungeonRun||forgeBusy||resultAction)return false;
 choice.busy=true;if(view==='playerImport')render();
 return saveGuard.importLocal(JSON.stringify(choice.data)).then(restored=>{
  if(restored&&choice===pendingPlayerImport){pendingPlayerImport=null;if(view==='playerImport')closeMenu()}
  return restored;
 }).catch(error=>{notice(error.message||'저장 기록을 불러오지 못했습니다');return false})
 .finally(()=>{choice.busy=false;if(choice===pendingPlayerImport&&view==='playerImport')render()});
}
function playerImportPopup(){
 const choice=pendingPlayerImport;
 if(!choice)return '<p>선택한 저장 파일이 없습니다.</p>';
 const disabled=choice.busy?'disabled':'';
 return `<p>서버 기록을 먼저 확인합니다. 서버에 저장이 없을 때만 선택한 파일을 복구합니다.</p><div class="import-columns"><section><h3>현재 모험</h3>${playerSaveSummary(s)}</section><section><h3>선택한 파일</h3>${playerSaveSummary(choice.data)}</section></div><div class="action-row"><button class="gold-button purple" onclick="cancelPlayerImport()" ${disabled}>취소</button><button class="gold-button" onclick="confirmPlayerImport()" ${disabled}>${choice.busy?'서버 확인 중':'복구하기'}</button></div>`;
}
EXTRA_POPUPS.playerImport=['저장 기록 비교',playerImportPopup];
function dismissBackupReminder(){s.backupInfo={...recordMap(s.backupInfo),reminderSeen:true};save();paint()}
function backupReminderHTML(){return !testSession&&s.maxStage>=10&&!s.backupInfo?.reminderSeen&&!s.backupInfo?.exportedAt?`<section class="journey-card backup-reminder"><b>모험 기록을 파일로 보관해 보세요</b><p>기기 변경·브라우저 데이터 삭제 전에 백업하세요.</p><button class="gold-button purple" onclick="openMenu('saveManager')">백업 관리</button><button class="muted-button" onclick="dismissBackupReminder()">알겠어요</button></section>`:''}

// 02. Optional guided first adventure, with completion tied to real game state.
function freshJourney(status='offer'){return {version:1,status,step:0,attacks:0,skills:0}}
const starterBeforeJourney=starter,migrateBeforeJourney=migrate;
starter=function(){const a=starterBeforeJourney();a.journey=freshJourney();return a};
migrate=function(raw){const a=migrateBeforeJourney(raw),j=recordMap(raw?.journey);a.journey={version:1,status:['offer','active','paused','done','idle'].includes(j.status)?j.status:'idle',step:Math.max(0,Math.min(6,Math.floor(Number(j.step)||0))),attacks:Math.max(0,Math.min(100,Number(j.attacks)||0)),skills:Math.max(0,Math.min(100,Number(j.skills)||0))};if(a.journey.step===6)a.journey.status='done';a.backupInfo=recordMap(raw?.backupInfo);return a};
function journeyState(){return s.journey||(s.journey=freshJourney('idle'))}
const JOURNEY_STEPS=[
 {title:'나의 직업 고르기',text:'전투 방식을 살펴보고 첫 직업을 확정하세요. 직업은 확정 후 고정됩니다.',done:()=>!!s.classId,go:()=>navigate('character','class'),target:'캐릭터 · 직업'},
 {title:'첫 전투 경험하기',text:'일반 공격이나 자동 전투로 몬스터를 처치하세요.',done:()=>journeyState().attacks>0,go:()=>navigate('home'),target:'모험 · 일반 공격'},
 {title:'모루에서 장비 만들기',text:'성운석으로 장비를 제작하세요. 자동 장착을 켜면 더 좋은 장비로 교체합니다.',done:()=>s.crafted>0,go:()=>navigate('forge','craft'),target:'모루 · 장비 제작'},
 {title:'내 장비 확인하기',text:'장비를 비교하고 장착하세요. 자동 장착도 인정됩니다.',done:()=>Object.keys(s.equipped).length>0,go:()=>navigate('character','equipment'),target:'캐릭터 · 장비'},
 {title:'능력을 한 번 강화하기',text:'강화 비용과 효과를 비교하고 원하는 능력을 올리세요.',done:()=>s.stats.some(n=>n>1),go:()=>navigate('character','growth'),target:'캐릭터 · 성장'},
 {title:'스킬로 강하게 공격하기',text:'모험 하단의 스킬을 사용하세요. 자동 발동도 인정됩니다.',done:()=>journeyState().skills>0,go:()=>navigate('home'),target:'모험 · 스킬 버튼'}
];
function startPlayerJourney(){const j=journeyState();if(j.status==='done'){s.journey=freshJourney('active')}else j.status='active';save();openMenu('playerJourney')}
function pausePlayerJourney(){journeyState().status='paused';save();closeMenu();paint();notice('언제든 설정에서 모험 안내를 이어 볼 수 있습니다')}
function skipPlayerJourney(){journeyState().status='idle';save();closeMenu();paint()}
function nextPlayerJourney(){const j=journeyState(),step=JOURNEY_STEPS[j.step];if(j.status!=='active'||!step?.done())return false;j.step++;if(j.step>=JOURNEY_STEPS.length)j.status='done';save();paint();if(j.status==='done'&&view!=='playerJourney')openMenu('playerJourney');return true}
function goPlayerJourney(){const j=journeyState();if(j.status!=='active')return;if(j.step>=JOURNEY_STEPS.length)return;JOURNEY_STEPS[j.step].go();paintJourneyPanel()}
function playerJourneyPopup(){const j=journeyState();if(j.status==='done')return `<section class="journey-card"><h3>첫 모험 준비 완료</h3><p>STAGE 10·30에서 스킬 슬롯이 열립니다. 메인 퀘스트를 따라 진행하세요.</p><button class="gold-button" onclick="navigate('home')">모험 계속하기</button><button class="muted-button" onclick="startPlayerJourney()">처음부터 다시 보기</button></section>`;const step=JOURNEY_STEPS[j.step]||JOURNEY_STEPS[0];return `<section class="journey-card"><small>첫 모험 안내 · ${j.step+1} / ${JOURNEY_STEPS.length}</small><h3>${step.title}</h3><p>${step.text}</p><small>${step.target}</small><div class="action-row">${button(step.done()?(j.step===5?'안내 마치기':'다음 단계'):'완료 후 다음 단계','nextPlayerJourney()',!step.done())}<button class="gold-button purple" onclick="goPlayerJourney()">해보러 가기</button></div><button class="muted-button" onclick="pausePlayerJourney()">나중에 이어하기</button><button class="muted-button" onclick="skipPlayerJourney()">건너뛰기</button></section><p class="small">완료는 자동 반영됩니다. 멈춘 안내는 설정에서 이어갈 수 있습니다.</p>`}
EXTRA_POPUPS.playerJourney=['첫 모험 안내',playerJourneyPopup];
const screenBeforeJourney=renderScreen,dashboardBeforeJourney=paintDashboard;
renderScreen=function(keep=true){screenBeforeJourney(keep);paintJourneyPanel()};
paintDashboard=function(){dashboardBeforeJourney();paintJourneyPanel()};
const damageBeforeJourney=applyDamage;
applyDamage=function(...args){const r=damageBeforeJourney(...args);if(s&&journeyState().status==='active'&&!s.journey.attacks){s.journey.attacks=1;paintJourneyPanel()}return r};
const castBeforeJourney=cast;
cast=function(i,...args){const before=cooldowns[i];const r=castBeforeJourney(i,...args);if(s&&journeyState().status==='active'&&!s.journey.skills&&cooldowns[i]>before){s.journey.skills=1;paintJourneyPanel()}return r};
const newbieBeforeJourney=eventPopup;
eventPopup=function(){return `<section class="journey-card"><h3>첫 모험부터 차근차근</h3><p>7대 미션은 기간 제한이 없습니다.</p><button class="gold-button purple" onclick="startPlayerJourney()">첫 모험 안내</button></section>`+newbieBeforeJourney()};
// Use the original period counters and claim ledgers for saves from either mission list.
const SEASON_MISSIONS={
 daily:[
  ['kills','몬스터 처치',100,10,'home',true],
  ['crafted','장비 제작',10,5,'forge',true],
  ['dungeons','던전 클리어',1,10,'dungeon',true],
  ['upgrades','능력·스킬·장비 강화',20,5,'growth',true],
  ['skill','전투 스킬 사용',10,10,'skills'],
  ['arena','아레나 대련',1,5,'arena'],
  ['worldBoss','월드보스 도전',1,10,'raid'],
  ['guild','길드 기부',1,5,'guild'],
  ['skillDraw','스킬 소환',1,5,'skillDraw'],
  ['petDraw','동료 소환',1,5,'petDraw']
 ],
 weekly:[
  ['bosses','스테이지 보스 토벌',10,40,'home',true],
  ['crafted','장비 제작',300,40,'forge',true],
  ['skill','전투 스킬 사용',100,20,'skills'],
  ['dungeon','재료 던전 클리어',5,35,'dungeon'],
  ['arena','아레나 대련',5,25,'arena'],
  ['worldBoss','월드보스 도전',5,30,'raid'],
  ['guild','길드 기부',3,20,'guild']
 ]
};
function playerPassState(state=s){
 let p=state.playerPass;
 if(!p||p.version!==1)p=state.playerPass={version:1};
 for(const [kind,key] of [['daily',today()],['weekly',weekKey()]]){
  if(p[kind]?.key!==key)p[kind]={key};
  p[kind].count=recordMap(p[kind].count);
  p[kind].claimed=recordMap(p[kind].claimed);
 }
 return p;
}
function recordPlayerActivity(key,n=1,state=s){
 if(!Number.isFinite(n)||n<=0)return;
 trackOrderEvent(key,n,state);
 const p=playerPassState(state);
 for(const kind of ['daily','weekly']){
  if(SEASON_MISSIONS[kind].some(([metric,,,,,base])=>!base&&metric===key))
   p[kind].count[key]=bounded(p[kind].count[key])+n;
 }
}
function seasonMissionRows(kind){
 const activities=playerPassState()[kind];
 return SEASON_MISSIONS[kind].map(([key,name,goal,points,target,base])=>{
  const ledger=base?s[kind]:activities;
  const value=bounded((base?ledger:ledger.count)[key]),claimed=!!ledger.claimed[key];
  return {key,name,goal,points,target,coins:kind==='daily'&&base?5:0,value,claimed,ledger,priority:missionPriority(value,goal,claimed)};
 }).sort((a,b)=>a.priority-b.priority);
}
const resetBeforePlayerPass=resetDay;
resetDay=function(){resetBeforePlayerPass();if(s){playerPassState();adventureBook()}};
const castBeforePlayerPass=cast;
cast=function(...args){const ok=castBeforePlayerPass(...args);if(ok)recordPlayerActivity('skill');return ok};
const finishBeforePlayerPass=finishDungeon;
finishDungeon=function(win){const run=dungeonRun,result=finishBeforePlayerPass(win);if(run&&win&&run.mode==='daily'){recordPlayerActivity('dungeon');save()}return result};
const commandBeforePlayerPass=LocalOnlineService.command;
LocalOnlineService.command=function(type,payload={}){const r=commandBeforePlayerPass.call(this,type,payload);if(r.ok){if(type==='donate')recordWheelGoal('guild');const key={arena:'arena',raid:'worldBoss',donate:'guild'}[type];if(key){recordPlayerActivity(key);save()}}return r};
function featureForMission(target){
 if(target==='petDraw')return 'pets';
 if(target==='dungeon')return 'material';
 return featureForHavenPlace(target);
}
function playerMissionGo(target){
 if(!guardFeature(featureForMission(target)))return false;
 if(target==='growth')return navigate('character','growth');
 if(target==='weapon')return navigate('forge','weapon');
 if(target==='orders')return openMissions('daily');
 if(target==='skillDraw')return openShopSummons('skill');
 if(target==='petDraw')return openShopSummons('pet');
 if(['arena','raid','guild'].includes(target)){
  navigate('content','town');return openTownPlace(target);
 }
 if(target==='skills'){navigate('home');notice('장착 스킬을 사용하세요. 자동 사용도 집계됩니다.');return}
 if(target==='dungeon')return navigate('dungeon','challenges');
 if(target==='forge')return navigate('forge','craft');
 return navigate('home');
}
// 03. Explain each existing reset clock without changing earned progress.
function playerResetTime(kind,now=Date.now()){
 const d=new Date(now);
 if(kind==='online')return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+1);
 if(kind==='season')return passSeasonEnd();
 return nextGameReset(kind,now);
}
resetCountdown=function(kind='daily',now=Date.now()){const total=Math.max(0,Math.ceil((playerResetTime(kind,now)-now)/1000));return (total>=86400?Math.floor(total/86400)+'일 ':'')+[Math.floor(total%86400/3600),Math.floor(total%3600/60),total%60].map(n=>String(n).padStart(2,'0')).join(':')};
function playerResetBanner(kind){const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'기기 시간',rule={daily:'매일 00:00 · 기기 시간',weekly:'매주 월요일 00:00 · 기기 시간',online:'매일 09:00 · 한국 시간',season:'28일 시즌 · 한국 시간'}[kind];return `<aside class="player-reset"><div><b>${rule}</b><small>${kind==='daily'||kind==='weekly'?safeText(zone)+' · ':''}다음 초기화 ${playerDate(playerResetTime(kind))} (한국)</small></div><strong data-reset-clock="${kind}">${resetCountdown(kind)}</strong></aside>`}
const questsBeforeClocks=questsPopup;
questsPopup=function(){return (tab==='daily'?playerResetBanner('daily'):'')+questsBeforeClocks()};

// 04. Currency acquisition retains the originating shop, tab and scroll position.
function acquireHavenCoin(kind){if(kind==='raid'){openMenu('raidComing');return true}const destination={guild:'guild',arena:'arena',worldBoss:'raid'}[kind];if(!destination)return false;if(kind==='guild')guildSection='missions';openMenu('online',destination);return true}
const onlineBeforeCurrencyGuide=onlinePopup;
onlinePopup=function(){const returning=popupStack.some(p=>p.view==='havenShop');return (returning?'<button class="haven-return" onclick="returnToHavenShop()"><ui-mark data-shape=chevron-left aria-hidden=true></ui-mark> 교환하던 성운의 상점으로</button>':'')+playerResetBanner('online')+onlineBeforeCurrencyGuide()};
EXTRA_POPUPS.online=['거점 콘텐츠',onlinePopup];
function returnToHavenShop(){const i=popupStack.map(p=>p.view).lastIndexOf('havenShop');if(i<0)return false;popupStack.splice(i+1);closeMenu();return true}
havenShopPopup=function(){
 const o=OnlineService.snapshot(),kind=Object.hasOwn(HAVEN_COINS,tab)?tab:'guild',c=HAVEN_COINS[kind];
 return havenBack()+`<div class="nebula-wallet" aria-label="보유 전용 코인">${Object.entries(HAVEN_COINS).map(([id,c])=>`<div>${havenCoin(id)}<small>${c.name}</small><b>${num(o[c.key])}</b></div>`).join('')}</div><nav class="nebula-shop-tabs" aria-label="교환 코인">${[['guild','길드'],['arena','아레나'],['worldBoss','월드보스'],['raid','레이드']].map(([id,n])=>`<button class="${kind===id?'active':''}" onclick="selectHavenShop('${id}')" aria-pressed="${kind===id}">${n}</button>`).join('')}</nav><p class="nebula-shop-note">${c.source}</p>${playerResetBanner('online')+`<button class="gold-button purple profile-wide" onclick="acquireHavenCoin('${kind}')">${c.name} 얻으러 가기 <ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></button>`}<div class="nebula-shop-items" data-pass-shop-day="${o.day}">${TOWN_SHOP_ITEMS.filter(i=>i.kind===kind).map(item=>{
 const count=o.daily.shopPurchases[item.id],sold=count>=item.limit,missing=Math.max(0,item.cost-o[c.key]);
 return `<article class="nebula-shop-item">${art(item.art)}<div><h3>${item.name} ×${item.quantity}</h3><small>하루 ${item.limit}회 · 오늘 ${Math.max(0,item.limit-count)}회 남음</small>${missing&&!sold?`<p class="coin-shortage">${c.name} ${num(missing)}개 더 필요</p>`:''}</div><button class="gold-button purple" onclick="exchangeHavenItem('${item.id}')" ${transactionAttrs(sold||missing)}>${sold?'오늘 교환 완료':havenCoin(kind)+c.name+' '+item.cost+' · '+(missing?'코인 부족':'교환')}</button></article>`;
 }).join('')}</div>`;
};
EXTRA_POPUPS.havenShop=['성운의 상점',havenShopPopup];

// 06. Regenerated display portraits follow the original adult identity and costume design.
// Combat atlases retain their animation frames; all display contexts share these clean assets.
const CLEAN_DISPLAY_PORTRAITS={"warrior-event":{"x":0.50071,"y":0.9382,"height":0.77344,"span":0.5625},"shadow-event":{"x":0.5,"y":0.9375,"height":0.81445,"span":0.82422},"paladin-event":{"x":0.50041,"y":0.9366,"height":0.79102,"span":0.50586},"mage-event":{"x":0.5,"y":0.9375,"height":0.87695,"span":0.50195},"archer-event":{"x":0.5,"y":0.93706,"height":0.80469,"span":0.51953},"archer-4":{"x":0.4815,"y":0.9414,"height":0.9091,"span":0.6527},"archer-5":{"x":0.4946,"y":0.9426,"height":0.9067,"span":0.8138}};
const DISPLAY_SILHOUETTES={"warrior": [[0.8881, 0.6261], [0.8822, 0.6229], [0.8849, 0.6101], [0.8917, 0.818], [0.9165, 0.6812], [0.9144, 0.8098]], "shadow": [[0.6901, 0.6932], [0.6847, 0.69], [0.6959, 0.706], [0.6816, 0.6902], [0.6411, 0.6285], [0.6397, 0.6344]], "paladin": [[0.8914, 0.6614], [0.8758, 0.6582], [0.885, 0.6773], [0.8758, 0.6795], [0.9233, 0.7449], [0.9144, 0.7426]], "mage": [[0.6741, 0.4793], [0.6865, 0.4989], [0.6516, 0.5342], [0.6719, 0.5959], [0.7313, 0.6738], [0.7027, 0.7088]], "archer": [[0.9042, 0.6475], [0.9045, 0.6358], [0.9202, 0.6965], [0.9045, 0.7924], [0.9278, 0.6143], [0.9189, 0.8623]]};
function playerPortraitStyle(id,rank){const key=id+'-'+(rank===6?'event':rank),clean=CLEAN_DISPLAY_PORTRAITS[key],size=clean?[clean.height,clean.span]:DISPLAY_SILHOUETTES[id][rank];return `--display-height:${size[0]};--display-span:${Math.max(.7,size[1])};--display-body:${id==='shadow'?'170px':'200px'};`+(clean?`--class-atlas:url('./assets/portraits/${key}.webp?v=${id==='archer'?142:134}');--atlas-size:100% 100%;--rank-y:0%;--sprite-scale:1;--foot-x:${-clean.x*100}%;--foot-y:${-clean.y*100}%;`:'')}
const classSpriteBeforePortraits=classSprite;
classSprite=function(id,rank=0,extra=''){const c=CLASSES[Math.max(0,classIndex(id))],r=Math.max(0,Math.min(5,rank));return classSpriteBeforePortraits(c.id,r,extra).replace(' role="img"',` data-display-class="${c.id}" data-display-rank="${r}" role="img"`).replace(/style="([^"]*)"/,(_,style)=>`style="${style};${playerPortraitStyle(c.id,r)}"`)};
const eventSpriteBeforePortraits=eventCostumeSprite;
eventCostumeSprite=function(id=s.classId,extra=''){const c=CLASSES[Math.max(0,classIndex(id))];return eventSpriteBeforePortraits(c.id,extra).replace(/style="([^"]*)"/,(_,style)=>`style="${style};${playerPortraitStyle(c.id,6)}"`)};
// The portrait element replaces the atlas, so static menus never retain the costume's painted weapon.
function withPlayerWeaponPortrait(markup,job,rank){
 const still=weaponPortraitMarkup(job,rank);
 return still?markup.replace(' role="img"',' data-weapon-outfit role="img"').replace('</div>',still+'</div>'):markup;
}
const classPortraitBeforeWeapons=classSprite,eventPortraitBeforeWeapons=eventCostumeSprite;
classSprite=function(id,rank=0,extra='',showPlayerWeapon=true){
 const markup=classPortraitBeforeWeapons(id,rank,extra);
 return showPlayerWeapon?withPlayerWeaponPortrait(markup,id,rank):markup;
};
eventCostumeSprite=function(id=s.classId,extra='',season=activeOutfitEventId()){
 if(season===SEASON_TWO_ID){
  const job=CLASSES[Math.max(0,classIndex(id))].id;
  const markup='<div class="class-sprite paperdoll costume-sprite event-costume-sprite '+extra+'" data-event-profession="'+job+'" style="--display-height:.91;--display-span:.9;--display-body:200px;--class-atlas:'+hairVolume.background(seasonTwoArt(job,'display'),job+'-season2','still')+';--atlas-size:100% 100%;--rank-y:0%;--sprite-scale:1;--foot-x:-50%;--foot-y:-94%" role="img" aria-label="'+eventCostumeName(job,season)+'"></div>';
  return withPlayerWeaponPortrait(markup,job,'season2');
 }
 return withPlayerWeaponPortrait(eventPortraitBeforeWeapons(id,extra),id,'event');
};

;
/* ./art-metadata.js */
const MATURE_ART={"warrior-0":{"x":0.49946,"y":0.9375,"height":0.83203,"span":0.45117},"warrior-1":{"x":0.50098,"y":0.9375,"height":0.81055,"span":0.49023},"warrior-2":{"x":0.50029,"y":0.93945,"height":0.84766,"span":0.52539},"warrior-3":{"x":0.5,"y":0.93945,"height":0.85352,"span":0.625},"warrior-4":{"x":0.50088,"y":0.9375,"height":0.86328,"span":0.52539},"warrior-5":{"x":0.49902,"y":0.9375,"height":0.85742,"span":0.5918},"warrior-event":{"x":0.50071,"y":0.9382,"height":0.77344,"span":0.5625},"shadow-0":{"x":0.5,"y":0.93945,"height":0.86523,"span":0.73438},"shadow-1":{"x":0.50391,"y":0.9375,"height":0.87109,"span":0.75391},"shadow-2":{"x":0.5019,"y":0.9375,"height":0.86523,"span":0.72656},"shadow-3":{"x":0.49951,"y":0.9375,"height":0.77344,"span":0.68359},"shadow-4":{"x":0.50093,"y":0.9375,"height":0.83789,"span":0.7207},"shadow-5":{"x":0.50098,"y":0.9375,"height":0.84375,"span":0.74023},"shadow-event":{"x":0.5,"y":0.9375,"height":0.81445,"span":0.82422},"paladin-0":{"x":0.49805,"y":0.9375,"height":0.85156,"span":0.48828},"paladin-1":{"x":0.50068,"y":0.93555,"height":0.86328,"span":0.48633},"paladin-2":{"x":0.50166,"y":0.93555,"height":0.83008,"span":0.50586},"paladin-3":{"x":0.49902,"y":0.93555,"height":0.82031,"span":0.55273},"paladin-4":{"x":0.50098,"y":0.9375,"height":0.76758,"span":0.48242},"paladin-5":{"x":0.49917,"y":0.9375,"height":0.79492,"span":0.48633},"paladin-event":{"x":0.50041,"y":0.9366,"height":0.79102,"span":0.50586},"mage-0":{"x":0.5,"y":0.93555,"height":0.86914,"span":0.42969},"mage-1":{"x":0.50024,"y":0.9375,"height":0.86914,"span":0.4375},"mage-2":{"x":0.50078,"y":0.9375,"height":0.84375,"span":0.5},"mage-3":{"x":0.50098,"y":0.93555,"height":0.86914,"span":0.57031},"mage-4":{"x":0.5,"y":0.9375,"height":0.87109,"span":0.55469},"mage-5":{"x":0.49902,"y":0.9375,"height":0.87305,"span":0.57227},"mage-event":{"x":0.5,"y":0.9375,"height":0.87695,"span":0.50195},"archer-0":{"x":0.5,"y":0.9375,"height":0.83008,"span":0.39844},"archer-1":{"x":0.49922,"y":0.9375,"height":0.8457,"span":0.39648},"archer-2":{"x":0.5,"y":0.9375,"height":0.82031,"span":0.50977},"archer-5":{"x":0.49902,"y":0.9375,"height":0.85938,"span":0.57422},"archer-4":{"x":0.5,"y":0.9375,"height":0.8125,"span":0.44336},"archer-3":{"x":0.5,"y":0.9375,"height":0.85742,"span":0.57031},"archer-event":{"x":0.5,"y":0.93706,"height":0.80469,"span":0.51953}};

;
/* ./boss-and-art.js */
'use strict';

// A stage boss has 30 seconds of combat time. The wall deadline survives suspension and reload.
const STAGE_BOSS_LIMIT_MS=30000;
let stageBossResolving=false;
function stageBossActive(){return !!s?.classId&&!dungeonRun&&s.stage%10===0}
function stageBossAttempt(now=Date.now()){
 if(!stageBossActive())return null;
 let a=s.stageBossAttempt;
 const speed=s.speed===2?2:1;
 if(!a||a.stage!==s.stage||a.battle!==(s.battleCount||0)||!Number.isFinite(a.deadline)||!Number.isFinite(a.started)||a.started>now||a.deadline>a.started+STAGE_BOSS_LIMIT_MS+1){
  a=s.stageBossAttempt={stage:s.stage,battle:s.battleCount||0,started:now,speed,deadline:now+STAGE_BOSS_LIMIT_MS/speed};save();
 }else if(a.speed!==speed){
  // Old saves measured the original deadline in real seconds. Consume elapsed
  // time at the old rate before converting the remainder, including on reload.
  const left=Math.max(0,Math.min(STAGE_BOSS_LIMIT_MS,(a.deadline-now)*(a.speed===2?2:1)));
  a.speed=speed;a.deadline=now+left/speed;save();
 }
 return a;
}
function stageBossTick(now=Date.now()){
 if(stageBossResolving)return false;
 if(!stageBossActive()){
  if(!dungeonRun&&s?.stageBossAttempt)s.stageBossAttempt=null;
  paintStageBossHUD(now);return true;
 }
 const a=stageBossAttempt(now);
 if(now>=a.deadline){retreatBoss('timeout');return false}
 paintStageBossHUD(now);return true;
}
function canChallengeStageBoss(){
 return !!s?.classId&&!dungeonRun&&s.stage%10===9&&s.stage<CAMPAIGN_LIMIT&&(s.campaignCleared>=s.stage||s.maxStage>s.stage);
}
function paintStageBossHUD(now=Date.now()){
 const retry=$('retryBoss'),clock=$('stageBossClock');
 if(retry){retry.hidden=!canChallengeStageBoss();retry.setAttribute('aria-label','보스 도전 · 30초 안에 처치');}
 if(!clock)return;
 const a=s.stageBossAttempt,active=stageBossActive()&&a?.stage===s.stage;
 clock.hidden=!active;
 if(!active)return;
 const left=Math.max(0,a.deadline-now)*(a.speed===2?2:1),seconds=Math.ceil(left/1000);
 $('stageBossSeconds').textContent=String(seconds).padStart(2,'0');
 $('stageBossTimeFill').style.width=(left/STAGE_BOSS_LIMIT_MS*100)+'%';
 clock.classList.toggle('urgent',seconds<=10);
 clock.setAttribute('aria-label','보스 제한시간 '+seconds+'초 남음');
}
const paintBattleBeforeBossClock=paintBattle;
paintBattle=function(){paintBattleBeforeBossClock();stageBossTick()};
const retreatBeforeBossClock=retreatBoss;
retreatBoss=function(reason='defeated'){
 if(stageBossResolving||!stageBossActive())return false;
 stageBossResolving=true;
 const defeated=s.stage;
 s.campaignCleared=Math.max(s.campaignCleared||0,defeated-1);
 tacticsState().encounter=null;
 s.stageBossAttempt=null;
 try{retreatBeforeBossClock()}finally{stageBossResolving=false}
 s.lastStageBossFailure={stage:defeated,reason,at:Date.now()};save();
 const message=reason==='timeout'?'제한시간 30초 초과':'캐릭터 체력 소진';
 banner('보스 도전 실패 · '+message);
 offerDefeatHelp(defeated,true);
 paintStageBossHUD();return true;
};
const retryBeforeBossClock=retryBoss;
retryBoss=function(){
 if(dungeonRun||!s.classId)return false;
 if(stageBossActive()){notice('이미 보스에 도전 중입니다');return false}
 if(!canChallengeStageBoss())return false;
 s.stageKills=0;tacticsState().encounter=null;
 s.maxStage=Math.max(s.maxStage,s.stage+1);s.stageBossAttempt=null;
 retryBeforeBossClock();stageBossTick();return true;
};
const damageBeforeBossClock=applyDamage;
applyDamage=function(...args){
 if(stageBossActive()&&!stageBossTick())return false;
 const result=damageBeforeBossClock(...args);
 stageBossTick();return result;
};
const attackBeforeBossClock=performClassAttack;
performClassAttack=function(...args){if(stageBossActive()&&!stageBossTick())return false;return attackBeforeBossClock(...args)};
const expansionBeforeBossClock=initExpansion;
initExpansion=function(){
 expansionBeforeBossClock();
 const retry=$('retryBoss');
 retry.innerHTML='<img src="./assets/boss-challenge.webp" alt=""><span>지역 보스</span><strong>도전 터치</strong><small>제한시간 30초</small>';
 const clock=document.createElement('div');clock.id='stageBossClock';clock.className='stage-boss-clock';clock.setAttribute('role','timer');
 clock.innerHTML='<i id="stageBossTimeFill" aria-hidden="true"></i><em id="stageBossSeconds" aria-hidden="true">30</em>';
 $('battle').appendChild(clock);stageBossTick();
 document.addEventListener('visibilitychange',()=>stageBossTick());
};

// Individually bounded pet images avoid atlas cell bleed and rounded-corner clipping.
petArt=function(i,cls='',scene='menu'){
 const id=Number.isInteger(+i)&&COMPANIONS[+i]?+i:0;
 const folder=scene==='battle'?'pets':'court-art/pets';
 return `<img class="art companion-art pet-image ${cls}" src="./assets/${folder}/companion-${id}.webp" width="320" height="320" alt="${COMPANIONS[id][0]}" decoding="async">`;
};

// Shared new artwork for selection, wardrobe, rewards and the four combat poses.
function matureArtURL(key,combat=false){
 const revision=key.startsWith('archer-')?142:combat&&(key==='mage-1'||key==='mage-2')?135:134;
 return './assets/proportions/'+key+(combat?'-combat':'')+'.webp?v='+revision;
}
const atlasBeforeMatureArt=classAtlas;
classAtlas=function(id,rank){
 const key=id+'-'+rank;
 return MATURE_ART[key]?{image:hairVolume.background(matureArtURL(key,true),key,'strip'),size:'400% 100%',scale:1,y:0}:atlasBeforeMatureArt(id,rank);
};
const portraitBeforeMatureArt=playerPortraitStyle;
playerPortraitStyle=function(id,rank){
 const key=id+'-'+(rank===6?'event':rank),a=MATURE_ART[key];
 if(!a)return portraitBeforeMatureArt(id,rank);
 return `--display-height:${a.height};--display-span:${Math.max(.7,a.span)};--display-body:${id==='shadow'?'165px':'200px'};--class-atlas:${hairVolume.background(matureArtURL(key),key,'still')};--atlas-size:100% 100%;--rank-y:0%;--sprite-scale:1;--foot-x:${-a.x*100}%;--foot-y:${-a.y*100}%;`;
};
const heroBeforeMatureArt=paintHeroCostume;
paintHeroCostume=function(){
 heroBeforeMatureArt();
 if(outfitRigRank()==='season2'){
  const hero=$('heroActor');hero.style.setProperty('--class-atlas',hairVolume.background(seasonTwoArt(s.classId,'combat'),s.classId+'-season2','strip'));
  hero.style.setProperty('--atlas-size','400% 100%');hero.style.setProperty('--rank-y','0%');hero.style.setProperty('--sprite-scale',1);return;
 }
 const key=s.classId+'-'+outfitRigRank(),a=MATURE_ART[key];
 if(!a)return;
 const hero=$('heroActor');
 hero.style.setProperty('--class-atlas',hairVolume.background(matureArtURL(key,true),key,'strip'));
 hero.style.setProperty('--atlas-size','400% 100%');hero.style.setProperty('--rank-y','0%');hero.style.setProperty('--sprite-scale',1);
 $('battle').style.setProperty('--hero-health-height',(a.height*34.3+1.5)+'cqw');
};
CLASSES[4].outfits[3]=COSTUME_NAMES[27]='월광 별자리의 사수';
CLASSES[4].outfits[5]=COSTUME_NAMES[29]='왕실의 명궁';

;
