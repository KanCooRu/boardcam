'use strict';

let summonRitualKind='skill',summonSkip=null;
const isCostumeRitual=kind=>kind==='costume'||kind==='eventCostume';
const isSummonRitual=action=>action.kind==='skill'||action.kind==='pet'||isCostumeRitual(action.kind)||action.kind==='forge'&&action.n>=10;
const RITUAL_PREP_MS={forge:950,skill:1600,pet:1550,costume:1500,eventCostume:1500};

const GRIMOIRE_ART='./assets/summon-ritual/observatory-';
let grimoirePrimed=false;
function primeGrimoireAssets(){
 if(grimoirePrimed||!document.head)return;
 grimoirePrimed=true;
 for(const state of ['dormant','lit']){
  const image=new Image();image.src=GRIMOIRE_ART+state+'.webp';
 }
 // The static artwork is sufficient on low-motion and data-saving devices.
 if(!resultMotion()||navigator.connection?.saveData)return;
 for(const phase of ['awaken','reveal']){
  const video=document.createElement('video');video.muted=true;video.preload='auto';
  video.src=GRIMOIRE_ART+phase+'.mp4';video.load();
 }
}
function grimoireTableau(reward,motion){
 const plate=GRIMOIRE_ART+(reward?'lit':'dormant')+'.webp';
 const clip=GRIMOIRE_ART+(reward?'reveal':'awaken')+'.mp4';
 const scene=motion?`<video class="grimoire-scene" muted autoplay playsinline disablepictureinpicture poster="${plate}" src="${clip}"></video>`:
  `<img class="grimoire-scene" alt="" src="${plate}">`;
 const skill=reward?'<div class="ritual-drop">'+drawRewardArt('skill',reward,motion)+'</div>':'';
 return '<div class="grimoire-plate" style="background-image:url('+plate+')">'+scene+'</div>'+skill;
}
function summonScene(kind,reward=null,animate=true){
 const pet=kind==='pet';
 const tableau=pet?hatchTableau(reward,animate):grimoireTableau(reward,animate);
 return '<section class="summon-cinema '+(pet?'hatch':'invocation')+(reward?' arrived':' preparing')+(animate?' moving':'')+'" data-tier="'+(reward?.tier||0)+'" style="--aura:'+
  (reward?.color||(pet?'#9af0df':'#e0b5ff'))+'"><div class="ritual-tableau" aria-hidden="true">'+tableau+'</div>'+
  (reward?'<div class="arrival-label"><span>'+reward.grade+'</span><strong>'+reward.name+'</strong></div>':'')+'</section>';
}
function batchForgeScene(){
 return '<section class="forge-shot batch-strike" data-phase="working" data-metal="tempered" aria-label="모루에 쇠를 두드리는 대장장이" style="--shot-time:'+RITUAL_PREP_MS.forge+'ms">'+
  '<div class="forge-camera"><div class="forge-bounce-light"></div><img class="batch-ingot" alt="" src="./assets/weapon-forge/iron.webp">'+
  '<img class="forge-mallet" alt="" src="./assets/weapon-forge/smith-strike.webp"></div></section>';
}
function ritualPreparation(){
 const kind=summonRitualKind;
 if(isCostumeRitual(kind))return costumeRitualPreparation(kind);
 const scene=kind==='forge'?batchForgeScene():summonScene(kind);
 return scene+'<div class="ritual-controls">'+button('연출 건너뛰기','summonSkip?.()',false,true)+'</div>';
}
EXTRA_POPUPS.summonRitual=[()=>isCostumeRitual(summonRitualKind)?costumeRitualTitle(summonRitualKind):
 summonRitualKind==='forge'?'장비 제작':summonRitualKind==='pet'?'동료 소환':'스킬 소환',ritualPreparation];

function forgeBatchHighlight(item,count){
 if(count<10||!item)return '';
 const tier=item.r>=6?3:item.r>=4?2:item.r>=2?1:0;
 return '<div class="forge-highlight rar'+item.r+'" data-tier="'+tier+'"><span class="forge-prize">'+gearArt(item)+'</span><div><small>'+RAR[item.r]+'</small><b>'+safeText(equipmentTitle(item))+'</b></div></div>';
}

function drawRewardArt(kind,item,animate){
 const pet=kind==='pet',original=pet?petArt(item.id):skillArt(item.id);
 if(item.newly)return original;
 const icon=art(pet?'petShard':'shard');
 return `<span class="draw-change${animate?' transforming':''}" aria-hidden="true"><span class="draw-original">${original}</span><span class="draw-fragment">${icon}</span><b class="tile-level draw-quantity">×${item.shards}</b></span>`;
}
function summonArrival(kind,items,animate=resultMotion()&&!resultAction?.skipMotion){
 if(!items.length)return '';
 const pet=kind==='pet',tier=id=>pet?PET_TIERS.indexOf(petTier(id)):SKILL_RULES[id].tier;
 const best=items.reduce((a,b)=>tier(b.id)>tier(a.id)?b:a);
 const id=best.id,grade=tier(id);
 return summonScene(kind,{...best,tier:grade,name:pet?PETS[id]:SK[id][0],grade:pet?PET_TIERS[grade].name:SKILL_GRADES[grade],
  color:pet?PET_TIERS[grade].color:gradeColors[grade]},animate);
}
function drawResultPanel(kind,items){
 if(!items.length)return '';
 const pet=kind==='pet',viewName=pet?'petSummonResult':'summonResult',detail=pet?'petDetail':'skillDetail';
 const label=pet?'동료 조각':'스킬 조각',action=currentResultAction(viewName);
 const animate=resultMotion()&&!resultAction?.skipMotion;
 const total=items.reduce((sum,item)=>sum+item.shards,0);
 const fresh=items.filter(item=>item.newly).length;
 const payment=pet?drawPayment(kind,items.length,!!action?.ticket):null;
 const acquired=fresh?(items.length===1?'신규 · Lv.1':'신규 '+fresh+'종'):'';
 const summary=[items.length+'회',acquired,total?label+' +'+num(total):'',payment?payment.label+' '+num(payment.cost)+' 사용':''].filter(Boolean).join(' · ');
 const tiles=items.map(item=>{
  const id=item.id,name=pet?PETS[id]:SK[id][0],color=pet?petTier(id).color:gradeColors[SKILL_RULES[id].tier];
  const badge=item.newly?'<i class="tile-mark draw-new">신규</i><b class="tile-level">Lv.1</b>':'';
  return `<button type="button" class="collection-tile" style="--rim:${color}" onclick="openMenu('${detail}',${id})" aria-label="${name} · ${item.newly?'신규':label+' '+item.shards+'개'}"><span class="tile-art">${drawRewardArt(kind,item,animate)}${badge}</span><span class="tile-name">${name}</span></button>`;
 });
 const grid=items.length>1?'<div class="collection-grid4">'+tiles.join('')+'</div>':
  `<button class="muted-button draw-detail" onclick="openMenu('${detail}',${items[0].id})">상세 보기</button>`;
 return summonArrival(kind,items,animate)+'<div class="summary-strip">'+summary+'</div>'+grid+resultFooter(action);
}
