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
// A new save has no skin levels yet; loading keeps only levels and copies for skins the save owns.
addSaveStep('skin-levels',{start:function(prior){return prior},load:function(prior,raw){
 const a=prior,levels=recordMap(raw?.skinUpgrades),copies=recordMap(raw?.skinCopies);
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
}});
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
function costumeBonus(stat='attack'){return holdingOutfitStats()[stat]||0}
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
