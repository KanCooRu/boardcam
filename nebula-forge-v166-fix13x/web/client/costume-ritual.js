'use strict';

const ATELIER_ASSET='./assets/summon-ritual/atelier-';
const ATELIER_COLORS=['#ada29c','#70b9e4','#b690eb','#efbf74','#e78c98','#e9d08e'];

function costumeRitualTitle(kind){
 return kind==='eventCostume'?eventCostumeName():'별빛 스킨 뽑기';
}
function atelierNormalChances(roll){
 // Apply the actual draw's guarantee to the midpoint of each weighted interval.
 const chances=Array(COSTUME_RATES.length).fill(0);
 let cumulative=0;
 for(const weight of COSTUME_RATES){
  if(weight)chances[rollCostumeTier((cumulative+weight/2)/100,roll)]+=weight;
  cumulative+=weight;
 }
 return chances;
}
function atelierEventChances(){
 const pool=royalDrawPool(),due=royalDue(pool);
 const total=royalDrawWeightTotal(pool);
 const rows=pool.map(slot=>{
  const rate=due.length?(slot.id===due[0].id?100:0):100*slot.drawWeight/total;
  return {...slot,rate,bonusDue:due.slice(1).some(bonus=>bonus.id===slot.id)};
 });
 // Distribute the remaining thousandths so every displayed slot still adds up to 100%.
 const units=rows.map(row=>Math.floor(row.rate*1000));
 const remaining=100000-units.reduce((sum,n)=>sum+n,0);
 const remainders=rows.map((row,index)=>({index,fraction:row.rate*1000-units[index]}));
 remainders.sort((a,b)=>b.fraction-a.fraction);
 for(const {index} of remainders.slice(0,remaining))units[index]++;
 return rows.map((row,index)=>({...row,displayRate:units[index]/1000}));
}
function atelierOdds(event){
 if(!event){
  const chances=atelierNormalChances(s.normalCostumeRolls+1);
  return CLASS_RANKS.slice(1).map((name,index)=>({name,color:ATELIER_COLORS[index+1],chance:chances[index+1]}));
 }
 const slots=atelierEventChances();
 return [['eventSkin','한정 스킨','#efaa75'],['title','전용 칭호','#d1aceb'],['resource','재화','#80b7c6']]
  .map(([kind,name,color])=>({name,color,chance:slots.reduce((total,slot)=>total+(slot.kind===kind?slot.displayRate:0),0)}));
}
const atelierPrimed=new Set();
function primeAtelier(event){
 if(event)return;
 const file=ATELIER_ASSET+(event?'phoenix':'standard');
 if(atelierPrimed.has(file)||!document.head||!resultMotion()||navigator.connection?.saveData)return;
 atelierPrimed.add(file);
 const video=document.createElement('video');
 video.muted=true;video.preload='auto';video.src=file+'.mp4';video.load();
 const poster=new Image();poster.src=file+'-dormant.webp';
}
function atelierPlate(event,phase,animate){
 const file=ATELIER_ASSET+(event?'phoenix':'standard');
 const still=file+(phase==='prepare'?'-dormant':'-lit')+'.webp';
 return phase==='prepare'&&animate
  ? '<video class="atelier-backdrop" autoplay muted playsinline disablepictureinpicture preload="auto" poster="'+still+'" src="'+file+'.mp4" aria-hidden="true"></video>'
  : '<img class="atelier-backdrop" alt="" src="'+still+'">';
}
function royalDialMarkup(phase,highlight,animate=true){
 const pool=royalDrawPool(),index=Math.max(0,pool.findIndex(slot=>slot.id===highlight?.slot));
 const step=360/pool.length,target=(360-index*step)%360;
 const inks={eventSkin:'#763d58',title:'#463659',resource:'#243342'};
 const sectors=pool.map((slot,i)=>inks[slot.kind]+' '+(i*step)+'deg '+((i+1)*step-.75)+'deg,#b29769 '+((i+1)*step-.75)+'deg '+((i+1)*step)+'deg').join(',');
 const icons=pool.map((slot,i)=>{
  const theta=i*step*Math.PI/180,x=50+38*Math.sin(theta),y=50-38*Math.cos(theta);
  return '<i class="royal-dial-icon '+slot.kind+'" style="left:'+x+'%;top:'+y+'%">'+royalSlotArt(slot)+'</i>';
 }).join('');
 const motes=animate&&phase==='release'?'<span class="royal-motes">'+Array.from({length:10},(_,i)=>'<i style="--ray:'+i*36+'deg;--delay:'+(i%3)*35+'ms"></i>').join('')+'</span>':'';
 return '<div class="royal-engine '+phase+(animate?' moving':'')+'" aria-hidden="true" style="--slices:conic-gradient(from '+(-step/2)+'deg,'+sectors+');--stop:'+target+'deg">'+
  '<div class="royal-chassis"><div class="royal-flywheel">'+icons+'</div><i class="royal-axis"></i><i class="royal-needle"></i>'+motes+'</div></div>';
}
function atelierFeatured(rows){
 return rows.reduce((best,row)=>atelierRank(row)>atelierRank(best)?row:best);
}
function atelierRehearsal(event){
 if(event)return '<section class="event-dial-stage royal-dial-landing">'+
  '<div class="event-dial-heading"><span>'+currentClass().name+' · 이벤트 룰렛</span><h2>'+safeText(eventCostumeName().split(' · ')[0])+'</h2></div>'+royalDialMarkup('rest')+'</section>';
 const selected=event?eventCostumeSprite(s.classId):costumeSprite(classIndex(s.classId)*OUTFIT_STRIDE+3);
 const title=costumeRitualTitle('costume');
 const subtitle=currentClass().name+' · 희귀~천상';
 return '<section class="atelier-stage atelier-landing '+(event?'phoenix':'standard')+'">'+atelierPlate(event,'arrived',false)+
  '<div class="atelier-display" aria-hidden="true">'+selected+'</div><div class="atelier-caption"><h2>'+title+'</h2><span>'+subtitle+'</span></div></section>';
}
function eventHonorProgress(){
 const t=TITLE_DEFS.find(title=>title.milestone&&!titleOwned(title.id));
 if(!t)return '';
 const count=lifetimeEventDraws();
 const buttonHtml=count>=t.goal?button('칭호 받기',`claimTitle('${t.id}');render()`):'';
 return '<div class="wheel-guarantees"><div><span>'+safeText(t.name)+' 칭호</span><b>'+num(Math.min(count,t.goal))+' / '+num(t.goal)+'회</b></div>'+buttonHtml+'</div>';
}
function atelierShop(event){
 primeAtelier(event);

 const guarantee=event?royalPityPanel():'<div class="wheel-guarantees"><div><span>전설 이상 보장까지</span><b>'+(100-s.normalCostumeRolls%100)+'회</b></div><div><span>천상 보장까지</span><b>'+(500-s.normalCostumeRolls%500)+'회</b></div></div>';
 const info=event?"openMenu('royalRates')":"openMenu('normalCostumeRates')";
 const header=event?'<div class="atelier-event-clock"><span data-royal-clock>'+royalCountdown()+'</span></div>':'';
 const controls=event?button('상시 스킨 소환',"navigate('shop','costumes')",false,true):'';

 return '<div class="atelier-shop"'+(event?' data-wheel-season="'+activeOutfitEventId()+'" data-wheel-active="'+royalEventActive()+'"':'')+'>'+atelierRehearsal(event)+
  summonOddsPanel(atelierOdds(event),event?'이벤트 보상별 확률과 보장 안내':'스킨 등급별 확률과 보장 안내',info,event?'보상별 확률':'등급별 확률')+
  header+(event?wheelEventActions():wheelActions(false))+guarantee+(event?eventHonorProgress():'')+
  '<div class="action-row">'+button('보유 스킨',"navigate('character','costume')",false,true)+controls+'</div></div>';
}
function costumeRitualPreparation(kind){
 const event=kind==='eventCostume';
 if(event)return '<section class="event-dial-stage preparing" aria-label="이벤트 룰렛 회전 중">'+royalDialMarkup('spin',null,resultMotion())+'</section>'+
  '<div class="ritual-controls">'+button('연출 건너뛰기','summonSkip?.()',false,true)+'</div>';
 return '<section class="atelier-stage atelier-preparing '+(event?'phoenix':'standard')+'" aria-label="스킨 소환 중">'+atelierPlate(event,'prepare',resultMotion())+'</section>'+
  '<div class="ritual-controls">'+button('연출 건너뛰기','summonSkip?.()',false,true)+'</div>';
}
function atelierRewardArt(row,extra=''){
 if(row.kind==='skin')return costumeSprite(row.i,extra);
 if(row.kind==='eventSkin')return eventCostumeSprite(row.profession,extra,row.season);
 if(row.kind==='title')return titleEmblem(extra);
 return art(RESOURCE_ART[Object.keys(row.reward)[0]],extra);
}
function atelierRank(row){
 if(row.kind==='skin')return COSTUME_TIERS[row.i];
 return row.kind==='eventSkin'?7:row.kind==='title'?1:0;
}
function atelierGrade(row){
 if(row.kind==='skin')return CLASS_RANKS[COSTUME_TIERS[row.i]];
 return row.kind==='eventSkin'?'이벤트 한정 스킨':row.kind==='title'?'전용 칭호':'재화';
}
function atelierReceipt(){
 if(!costumeResults.length)return resultFooter(currentResultAction('costumeResult'));
 const event=costumeResults[0].source==='event',multi=costumeResults.length>1;
 const best=atelierFeatured(costumeResults);
 const name=safeText(best.name),status=safeText(best.result),motion=resultMotion()&&!resultAction?.skipMotion;
 const caption='<div class="atelier-caption"><span>'+atelierGrade(best)+'</span><h2>'+name+'</h2></div>';
 const hero=event?
  '<section class="event-dial-stage event-arrived'+(motion?' moving':'')+'">'+royalDialMarkup('release',best,motion)+
  '<div class="event-center-prize"><div class="event-winning-tile">'+skinRewardFrame(best)+atelierRewardArt(best)+'</div><b>'+name+'</b></div></section>':
  '<section class="atelier-stage atelier-arrival '+(event?'phoenix':'standard')+(motion?' moving':'')+'">'+atelierPlate(event,'arrived',false)+
  '<div class="atelier-display '+(best.kind==='resource'||best.kind==='title'?'object':'')+'">'+atelierRewardArt(best)+'</div>'+caption+'</section>';
 const receipt=multi?'<div class="loot-grid royal-results">'+costumeResults.map((row,index)=>
  '<div class="loot-card royal-result-'+row.kind+'" style="--result-delay:'+Math.min(index,8)*35+'ms">'+skinRewardFrame(row)+atelierRewardArt(row,'costume-result-hero')+
  '<b>'+safeText(row.name)+'</b><small>'+atelierGrade(row)+' · '+safeText(row.result)+'</small>'+(row.guaranteed?'<small class="royal-guarantee">'+safeText(row.guaranteed)+'</small>':'')+'</div>'
 ).join('')+'</div>':'<div class="atelier-receipt">'+(best.kind==='title'?titleBadge(best.title):'')+'<b>'+status+'</b>'+
  (best.guaranteed?'<span>'+safeText(best.guaranteed)+'</span>':'')+'</div>';
 return hero+receipt+resultFooter(currentResultAction('costumeResult'));
}

function startRoyalTicks(action,phase){
 const wheel=document.querySelector('.royal-engine.'+phase+' .royal-flywheel');
 if(!wheel||!resultMotion())return;
 const count=royalDrawPool().length,step=360/count;
 let prev=0,rotation=0,peg=0,lastSound=-Infinity;
 const started=performance.now(),length=phase==='spin'?1500:1630;
 function frame(now){
  if(resultAction!==action||!wheel.isConnected||document.hidden||!resultMotion())return;
  const transform=getComputedStyle(wheel).transform;
  if(transform!=='none'){
   const m=new DOMMatrixReadOnly(transform),angle=Math.atan2(m.b,m.a)*180/Math.PI;
   rotation+=(angle-prev+540)%360-180;prev=angle;
   const next=Math.floor(rotation/step+.5);
   if(next!==peg){
    peg=next;
    if(now-lastSound>34&&s.sound&&soundContext?.state==='running'){
     const audio=soundContext,at=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();
     osc.type='triangle';osc.frequency.setValueAtTime(1040,at);osc.frequency.exponentialRampToValueAtTime(420,at+.025);
     gain.gain.setValueAtTime(.105,at);gain.gain.exponentialRampToValueAtTime(.001,at+.032);
     osc.connect(gain);gain.connect(soundBus());osc.start(at);osc.stop(at+.035);osc.onended=()=>{osc.disconnect();gain.disconnect()};
     lastSound=now;
    }
    const needle=wheel.parentElement.querySelector('.royal-needle');
    needle?.animate?.([{transform:'rotate(-8deg)'},{transform:'rotate(0deg)'}],{duration:78,easing:'ease-out'});
   }
  }
  if(now-started<length)requestAnimationFrame(frame);
  else if(phase==='release')playSound('reward');
 }
 requestAnimationFrame(frame);
}
