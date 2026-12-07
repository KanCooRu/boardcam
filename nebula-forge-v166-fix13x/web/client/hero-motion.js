'use strict';
// Base outfits (skin index 0) play baked 15 fps films (idle, attack, run) instead of swapping
// four rigid poses. Each clip is a grid sheet (tools/bake-hero-motion.py) that this module
// steps through on the actor's pose clock, so hit-stop, attack speed and battle speed apply.
// Other outfits, reduced effects / power saving, and a forged weapon appearance keep the rig.
const heroMotion=(()=>{
 const CLIPS=['idle','attack','run'];
 const VERSION=1;
 // A forged appearance (+5 and above) replaces the painted blade. The films paint the
 // default weapon, so the forged weapon keeps the rig unless this switch is turned on.
 const FILMS_WITH_FORGED_WEAPON=false;
 const FADE_MS=110;
 const sheets=new Map();
 let enabled=true;
 const table=()=>typeof HERO_FILMS!=='undefined'?HERO_FILMS:null;
 const clamp=n=>Math.max(0,Math.min(1,n));
 function url(job,clip){return './assets/hero-motion/'+job+'-'+clip+'.webp?v='+VERSION}
 function load(job,clip){
  const key=job+'-'+clip;
  let item=sheets.get(key);
  if(item)return item;
  const image=new Image();item={image,ready:false,failed:false};sheets.set(key,item);
  image.decoding='async';
  image.onload=()=>{
   const done=()=>{item.ready=true;if(typeof actorMotion!=='undefined')actorMotion.refreshAppearance?.()};
   if(image.decode)image.decode().then(done,()=>{if(image.naturalWidth)done()});else done();
  };
  image.onerror=()=>{item.failed=true};
  image.src=url(job,clip);
  return item;
 }
 // identity is '<class>-<outfit rank>' as bound by actorMotion; replacement is the selected weapon appearance.
 function eligible(identity,replacement){
  if(!enabled||!table())return false;
  const m=/^(warrior|shadow|paladin|mage|archer)-0$/.exec(identity||'');
  if(!m||!table()[m[1]])return false;
  if(!FILMS_WITH_FORGED_WEAPON&&replacement&&replacement.skin>0)return false;
  return true;
 }
 function prepare(job){for(const clip of CLIPS)load(job,clip)}
 function ready(job,clip){const item=sheets.get(job+'-'+clip);return !!item?.ready&&!item.failed&&!!item.image.naturalWidth}
 function failed(job){return CLIPS.some(clip=>sheets.get(job+'-'+clip)?.failed)}
 function count(job,clip){return table()?.[job]?.[clip]?.count||1}
 // Looping clips: elapsed pose milliseconds to a frame, at 15 fps times rate.
 function loop(job,clip,ms,rate=1){
  const n=count(job,clip),f=Math.floor(Math.max(0,ms)*15*rate/1000);
  return f%n;
 }
 // The 650-unit attack clock (skillMotion.clock) to a film frame. The painted contact lands
 // on the combat hit time: the wind-up is compressed or stretched to reach it, extra hits
 // pulse around the contact, and the recovery fills what remains of the swing.
 function attackFrame(job,t,contact=270,hits=1){
  const clip=table()?.[job]?.attack;if(!clip)return 0;
  const start=clip.start,key=clip.contact,last=clip.count-1;
  const c=Math.max(40,Math.min(560,contact)),repeat=70*Math.max(0,hits-1);
  if(t<=0)return start;
  if(t<c)return Math.min(key,start+Math.floor((key-start)*t/c));
  if(t<c+repeat){const beat=(t-c)%70;return Math.min(last,key+Math.round(2*Math.sin(Math.PI*beat/70)))}
  const rest=Math.max(1,650-c-repeat);
  return Math.min(last,key+Math.floor((last-key+1)*clamp((t-c-repeat)/rest)));
 }
 function draw(ctx,job,clip,index,alpha=1){
  const film=table()?.[job],c=film?.[clip],item=sheets.get(job+'-'+clip);
  if(!c||!item?.ready)return false;
  const i=Math.max(0,Math.min(c.count-1,index|0)),sx=(i%c.cols)*c.w,sy=Math.floor(i/c.cols)*c.h;
  const k=film.scale;
  if(alpha<1){ctx.save();ctx.globalAlpha=alpha}
  ctx.drawImage(item.image,sx,sy,c.w,c.h,film.x+c.ox*k,film.y+c.oy*k,c.w*k,c.h*k);
  if(alpha<1)ctx.restore();
  return true;
 }
 // film={clip,index,fade:{clip,index,k}} painted in the 512-unit rig cell.
 function paint(ctx,job,film){
  if(film.fade&&film.fade.k<1)draw(ctx,job,film.fade.clip,film.fade.index,1-film.fade.k);
  return draw(ctx,job,film.clip,film.index);
 }
 // The forward weapon point (staff orb, bow, blade) of the painted contact, in rig cell units.
 function tip(job){
  const film=table()?.[job],t=film?.attack?.tip;
  return t?[film.x+t[0]*film.scale,film.y+t[1]*film.scale]:null;
 }
 // Per-actor clip bookkeeping: restart idle and run from their first frame, and blend clip changes.
 function choose(state,clip,index,now){
  if(state.clip!==clip){
   if(state.clip)state.fade={clip:state.clip,index:state.index,at:now};
   state.clip=clip;state.since=now;
  }
  state.index=index;
  const fade=state.fade&&now-state.fade.at<FADE_MS?{clip:state.fade.clip,index:state.fade.index,k:(now-state.fade.at)/FADE_MS}:null;
  if(!fade)state.fade=null;
  return {clip,index,fade};
 }
 return {CLIPS,eligible,prepare,ready,failed,count,loop,attackFrame,paint,tip,choose,url,
  get enabled(){return enabled},set enabled(v){enabled=!!v},
  stats:()=>({sheets:sheets.size,ready:[...sheets.values()].filter(v=>v.ready).length})};
})();
