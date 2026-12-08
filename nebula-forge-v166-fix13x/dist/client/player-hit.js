'use strict';
// Incoming damage is reported at the same point that HP is deducted.
// Presentation never changes attack scheduling, mitigation, or player cooldowns.
const playerHitFeedback=(()=>{
 const slots=[];
 let layer=null,lane=0,sequence=0,flash=null,barFlash=null;
 const visible=()=>!!s?.classId&&activeScreen==='home'&&!view&&!document.hidden;
 function release(slot){slot.version++;clearTimeout(slot.timer);slot.animation?.cancel();slot.animation=null;slot.busy=false;slot.node.hidden=true}
 function clear(){slots.forEach(release);flash?.cancel();barFlash?.cancel();flash=null;barFlash=null}
 function show(amount){
  if(!Number.isFinite(amount)||amount<=0||!visible())return false;
  const battle=$('battle'),hero=$('heroActor'),bar=$('heroHealth');if(!battle||!hero||!bar)return false;
  if(!layer){layer=document.createElement('div');layer.id='playerDamageLayer';layer.setAttribute('aria-hidden','true')}
  if(layer.parentNode!==battle)battle.appendChild(layer);
  let slot=slots.find(x=>!x.busy);
  if(!slot&&slots.length<4){const node=document.createElement('span');node.className='player-damage-number';slot={node,busy:false,version:0,used:0,timer:null,animation:null};slots.push(slot)}
  if(!slot)slot=slots.reduce((a,b)=>a.used<b.used?a:b);
  release(slot);slot.busy=true;slot.used=++sequence;slot.node.hidden=false;
  if(slot.node.parentNode!==layer)layer.appendChild(slot.node);
  const bounds=battle.getBoundingClientRect(),anchor=bar.getBoundingClientRect(),column=lane++%3-1;
  const x=Math.max(38,Math.min(bounds.width-38,anchor.left-bounds.left+anchor.width/2+column*12));
  const y=Math.max(32,anchor.top-bounds.top-33-(column+1)*12);
  slot.node.style.left=x+'px';slot.node.style.top=y+'px';
  slot.node.textContent='−'+(amount<1000?amount.toLocaleString('ko-KR',{maximumFractionDigits:amount<1?2:1}):compact(amount));
  const version=slot.version,finish=()=>{if(slot.version===version)release(slot)};
  // Keep essential damage information visible even with effects disabled.
  if(motionAllowed()&&slot.node.animate){
   slot.animation=slot.node.animate([{offset:0,transform:'translate(-50%,4px) scale(.9)',opacity:0},{offset:.12,transform:'translate(-50%,0) scale(1.08)',opacity:1},{offset:.65,transform:'translate(-50%,-10px) scale(1)',opacity:1},{offset:1,transform:'translate(-50%,-19px) scale(.98)',opacity:0}],{duration:900,fill:'both',easing:'ease-out'});
   slot.animation.onfinish=finish;
   flash?.cancel();barFlash?.cancel();
   const base=hero.style.filter||'drop-shadow(0 7px 5px #1119)';
   if(hero.animate)flash=hero.animate([{filter:base},{offset:.18,filter:base+' brightness(1.2) sepia(.3) drop-shadow(0 0 5px #ff526c)'},{filter:base}],{duration:220,easing:'ease-out'});
   if($('heroHealthFill')?.animate)barFlash=$('heroHealthFill').animate([{filter:'brightness(1)'},{offset:.15,filter:'brightness(1.8)',boxShadow:'0 0 7px #ff6079'},{filter:'brightness(1)',boxShadow:'none'}],{duration:260});
  }
  slot.timer=setTimeout(finish,950);return true;
 }
 function init(){document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change',clear)}
 return {show,clear,init,stats:()=>({nodes:slots.length,active:slots.filter(x=>x.busy).length,uses:sequence})};
})();
function applyHeroDamage(amount,source){
 if(trialCombatPaused()||!Number.isFinite(amount)||amount<=0||!Number.isFinite(heroCurrentHp)||heroCurrentHp<=0)return 0;
 const actual=Math.min(heroCurrentHp,amount*(1-armorMitigation())*weaponModifier('frost'));heroCurrentHp=Math.max(0,heroCurrentHp-actual);
 actorMotion.hurt($('heroActor'),1/Math.max(1,s.speed||1));if(!source||isDuoBattle())paintAdventureImpact($('heroActor'),'impact',-1,'steel',false,false,false,true,source);paintHeroHealth();playerHitFeedback.show(actual);return actual;
}
paintHeroHealth=actionLayer('paintHeroHealth','player-hit',paintHeroHealth,prev=>function(){prev();$('heroHealth')?.classList.toggle('low-health',heroCurrentHp/Math.max(1,health())<=.3)});
cancelCombatAnimation=actionLayer('cancelCombatAnimation','player-hit',cancelCombatAnimation,prev=>function(...args){playerHitFeedback.clear();return prev(...args)});
navigate=actionLayer('navigate','player-hit',navigate,prev=>function(page,sub){
 if(!guardFeature(featureForScreen(page,sub)))return false;
 playerHitFeedback.clear();
 const result=prev(page,sub);
 updateAdventureUnlocks();return result;
});
openMenu=actionLayer('openMenu','player-hit',openMenu,prev=>function(kind,arg){
 if(!guardFeature(featureForMenu(kind,arg)))return false;
 playerHitFeedback.clear();
 const result=prev(kind,arg);
 updateAdventureUnlocks();return result;
});
applyPreferences=actionLayer('applyPreferences','player-hit',applyPreferences,prev=>function(...args){playerHitFeedback.clear();return prev(...args)});
initClassesCombat=actionLayer('initClassesCombat','player-hit',initClassesCombat,prev=>function(){prev();playerHitFeedback.init()});
