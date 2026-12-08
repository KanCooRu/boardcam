'use strict';
// Monster debuffs as small painted marks on the creature instead of words under the HP bar:
// burn = embers at the feet, slow = frost tint and ice shards, break = cracked shield,
// weaken = notched blade, stun = stars circling the head, poison = rising green bubbles.
// The marks only read the combat state (tactics.js); they never change it.
const foeStatusMarks=(()=>{
 const LABELS={burn:'화상',slow:'둔화',break:'약화',weaken:'공격 감소',stun:'기절',poison:'중독'};
 const ORDER=['burn','slow','break','weaken','stun','poison'];
 const MARKUP='<i class="fm-burn"><b></b><b></b><b></b><s></s><s></s><s></s></i>'+
  '<i class="fm-frost"><b></b><b></b><b></b></i>'+
  '<i class="fm-poison"><b></b><b></b><b></b></i>'+
  '<i class="fm-stun"><b></b><b></b><b></b></i>'+
  '<span class="fm-icons"><i class="fm-break"></i><i class="fm-weaken"></i></span>';
 const layers=new WeakMap();
 function clock(){return (typeof trialPausedAt==='function'?trialPausedAt():null)??Date.now()}
 function elsewhere(){
  return (typeof worldBoss!=='undefined'&&worldBoss.inBattle?.())||(typeof partyRaid!=='undefined'&&partyRaid.inBattle?.());
 }
 // Active marks of the i-th field slot: wave monsters carry their own status, the stage boss
 // and dungeon target share bossStatus(). A slow from frost skills holds every monster.
 function active(i,now=clock()){
  if(typeof s==='undefined'||!s?.classId||elsewhere())return [];
  const e=typeof ensureEncounter==='function'?ensureEncounter():null;
  const foe=e?e.foes[i]:i===0?bossStatus():null;
  if(!foe||e&&!(foe.hp>0))return [];
  const status=foe.status||{},on=k=>!!status[k]&&status[k].until>now;
  const out=[];
  for(const k of ORDER){
   if(k==='slow'){if(typeof battleSlowUntil==='number'&&battleSlowUntil>Date.now())out.push(k)}
   else if(on(k))out.push(k);
  }
  return out;
 }
 // The frost tint keeps the creature's own colours and cools them (no hue rotation).
 let tint=false;
 function frostFilter(){
  if(tint||typeof document.createElementNS!=='function'||!document.body?.appendChild)return;
  tint=true;
  const holder=document.createElement('div');holder.setAttribute('aria-hidden','true');holder.style.cssText='position:absolute;width:0;height:0;overflow:hidden';
  holder.innerHTML='<svg width="0" height="0" focusable="false"><filter id="fmFrostTint" color-interpolation-filters="sRGB">'+
   '<feColorMatrix type="matrix" values=".86 .04 .04 0 0  .03 .90 .06 0 .01  .04 .09 .93 0 .05  0 0 0 1 0"/></filter></svg>';
  document.body.appendChild(holder);
 }
 function layer(node){
  frostFilter();
  let el=layers.get(node);
  if(el&&el.parentNode===node)return el;
  if(typeof node.appendChild!=='function'||typeof document.createElement!=='function')return null;
  el=document.createElement('div');el.className='foe-marks';el.setAttribute?.('aria-hidden','true');el.innerHTML=MARKUP;
  node.appendChild(el);layers.set(node,el);return el;
 }
 // Place the marks on the painted body: feet line, body centre and head, as fractions of the node.
 function place(node,el){
  let body=[.5,.54],feet=[.5,.875];
  try{
   const cel=typeof actorMotion!=='undefined'&&actorMotion.canvas?.(node);
   const padded=cel||node.dataset?.restArt&&node.dataset.restArt!=='creature_0_0';
   const fit=v=>padded?v*1.25-.125:v;
   const b=actorMotion.targetMark(node,false),f=actorMotion.targetMark(node,true);
   if(b&&f){body=b.map(fit);feet=f.map(fit)}
  }catch(error){}
  const head=Math.max(.04,body[1]-(feet[1]-body[1])*.72);
  const key=[body[0],body[1],feet[0],feet[1]].map(v=>v.toFixed(3)).join(',');
  if(el.dataset.place===key)return;
  el.dataset.place=key;
  el.style.setProperty('--fm-x',(body[0]*100).toFixed(1)+'%');
  el.style.setProperty('--fm-body',(body[1]*100).toFixed(1)+'%');
  el.style.setProperty('--fm-feet',(Math.min(.97,feet[1])*100).toFixed(1)+'%');
  el.style.setProperty('--fm-head',(head*100).toFixed(1)+'%');
 }
 function paint(){
  if(typeof foeNode!=='function')return;
  const now=clock();
  for(let i=0;i<3;i++){
   const node=foeNode(i);if(!node)continue;
   const marks=node.hidden||node.dataset?.dying?[]:active(i,now);
   const value=marks.join(' ');
   if((node.dataset.marks||'')===value){if(value){const el=layers.get(node);if(el)place(node,el)}continue}
   if(!value){delete node.dataset.marks;continue}
   const el=layer(node);if(!el)continue;
   place(node,el);node.dataset.marks=value;
  }
 }
 function clear(){if(typeof foeNode!=='function')return;for(let i=0;i<3;i++){const n=foeNode(i);if(n?.dataset)delete n.dataset.marks}}
 return {paint,clear,active,LABELS,ORDER};
})();
// paintTactics runs on every 250 ms combat tick and on every battle repaint.
const paintTacticsBeforeStatusMarks=paintTactics;
paintTactics=function(...args){
 const out=paintTacticsBeforeStatusMarks.apply(this,args);
 try{foeStatusMarks.paint()}catch(error){}
 return out;
};
// A world boss or raid can take the field without a tactics repaint: drop marks there too.
setInterval(()=>{if(typeof document!=='undefined'&&!document.hidden)try{foeStatusMarks.paint()}catch(error){}},500);
