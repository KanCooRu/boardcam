'use strict';
// Ranged skills resolve on the simulation's hit beat. This is their approach to that beat.
// The art is shared with the character's own element and the registered impact paintings.
const spellTrails=(()=>{
 const books={
  warrior:{41:['stone','upheaval']},
  shadow:{6:['spectral','brand'],24:['dagger','venomKnife'],44:['dagger','jadeKnife'],47:['dagger','raven']},
  paladin:{11:['light','judgment'],28:['light','sanctuary'],29:['light','chains'],
   31:['light','purify'],48:['light','sunLance'],49:['light','silverSeal'],51:['light','seraph']},
  mage:{12:['ember','fireball'],13:['ice','frozenPage'],14:['storm','lightning'],15:['comet','meteor'],
   32:['ember','firefield'],33:['ice','frostPrison'],34:[null,null],35:['spectral','barrier'],
   52:['ice','splinters'],53:['ember','cinders'],54:['storm','fork'],55:['comet','blueComet']}
 };
 const skills=new Map();
 for(const book of Object.values(books))for(const [id,spec] of Object.entries(book))skills.set(+id,spec[1]);
 const clamp=t=>Math.max(0,Math.min(1,t));
 const bank=new Map();
 const layers={
  upheaval:['boss-fx/fault','adventure-fx/dust'],brand:['skill-motion/mist','boss-fx/rift'],
  venomKnife:['adventure-fx/dagger','adventure-fx/mist'],jadeKnife:['season-weapons/shadow-3','skill-motion/wind','adventure-fx/mist'],
  raven:['season-weapons/shadow-4','boss-fx/souls'],judgment:['boss-fx/lances','adventure-fx/gold'],
  sanctuary:['skill-motion/heal','skill-motion/ward'],chains:[],
  purify:['skill-motion/heal','adventure-fx/gold'],sunLance:['boss-fx/lances','adventure-fx/gold'],
  silverSeal:['skill-motion/snare','skill-motion/ward'],seraph:['boss-fx/lances','skill-motion/wind'],
  barrier:['adventure-fx/plasma']
 };
 function picture(key){
  let im=bank.get(key);
  if(!im){im=new Image();bank.set(key,im);im.decoding='async';im.src='./assets/'+key+'.webp'}
  return im;
 }
 function preload(id){for(const key of layers[skills.get(id)]||[])picture(key)}
 function style(job,id){return books[job]?.[id]?.[0]}
 // Position the painted landmark (tip, base, or core) rather than the texture rectangle.
 function stamp(ctx,key,x,y,w,h,angle,alpha,px=.5,py=.5,frame=0){
  if(alpha<=0||w<=0||h<=0)return;
  const im=picture(key);
  if(!im.naturalWidth)return;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=alpha;
  if(key.startsWith('skill-motion/')){
   const f=Math.min(15,Math.max(0,Math.floor(frame*16))),u=im.naturalWidth/4;
   const sheet=window.NebulaEnemyUnity?.heroReady()&&window.NebulaHeroUnity?.scheduleCel(im,f)||im;
   ctx.drawImage(sheet,(f%4)*u,Math.floor(f/4)*u,u,u,-w*px,-h*py,w,h);
  }else ctx.drawImage(im,-w*px,-h*py,w,h);
  ctx.restore();
 }
 function flight(a,b,t,rise){
  const dx=b.x-a.x,dy=b.y-a.y;
  return {x:a.x+dx*t,y:a.y+dy*t-4*rise*t*(1-t),angle:Math.atan2(dy-4*rise*(1-2*t),dx)};
 }
 function draw(ctx,from,to,t,kind,width,alpha,id,ordinal=0){
  const name=skills.get(id);
  if(!name)return false;
  t=clamp(t);
  const u=Math.max(.78,Math.min(1.40,width/390)),phase=.17+.52*t;
  const tex=(key,x,y,w,h,angle=0,opacity=1,px=.5,py=.5,frame=phase)=>
   stamp(ctx,key,x,y,w*u,h*u,angle,alpha*opacity,px,py,frame);
  // Local paths are expressed in CSS pixels at 390px, and finish at the game's own target.
  const path=(rise=0,delta=0)=>flight(from,to,clamp(t+delta),rise*u);
  function sky(height,drift){
   const side=from.x<=to.x?1:-1;
   return {x:to.x+(drift+(ordinal%3-1)*12)*u*side,y:to.y-height*u};
  }
  const paint=(cel,x,y,w,h=w,px=.5,py=.58,angle=0,opacity=1)=>
   combatEffects.approach(ctx,id,cel,x,y,w*u,h*u,px,py,angle,alpha*opacity);
  function lamp(point){
   const grow=(1-t)*.36;
   tex('adventure-fx/gold',point.x,point.y,24+grow*20,26+grow*20,t*1.3,.65);
  }
  switch(name){
   case 'lightning':case 'fork':{
    const origin=sky(name==='fork'?124:139,-16),q=flight(origin,to,1-(1-t)**1.5,0);
    const reach=Math.hypot(q.x-origin.x,q.y-origin.y)/u;
    if(reach>1)paint(1+3*t,q.x,q.y,name==='fork'?82:54,reach*1.14,.50,.85,Math.atan2(q.y-origin.y,q.x-origin.x)-Math.PI/2);
    break;
   }
   case 'meteor':case 'blueComet':{
    const cold=name==='blueComet',p=flight(sky(cold?142:130,54),to,.08*t+.92*t*t,0);
    paint(cold?0:Math.min(2,Math.floor(3*t)),p.x,p.y,cold?77:83,cold?77:83,.4,.66);
    break;
   }
   case 'judgment':{
    const p=flight(sky(114,(ordinal%2?1:-1)*21),to,t*t,0);
    tex('boss-fx/lances',p.x,p.y,36,78,p.angle-Math.PI*.5,1,.50,.97);break;
   }
   case 'sunLance':case 'seraph':{
    const seraph=name==='seraph',p=path(seraph?(ordinal%2?12:-8):2);
    if(seraph){
     const reach=12*u,cx=p.x-Math.cos(p.angle)*reach,cy=p.y-Math.sin(p.angle)*reach;
     for(const wing of [-1,1])tex('skill-motion/wind',cx,cy,75,29,p.angle+wing*(.20+.15*Math.sin(t*Math.PI)),.91,.92,.51);
    }
    else tex('adventure-fx/gold',p.x,p.y,68,25,p.angle,.82,.86,.50);
    tex('boss-fx/lances',p.x,p.y,seraph?33:43,seraph?91:83,p.angle-Math.PI*.5,1,.50,.97);
    break;
   }
   case 'chains':{
    const p=path(-9),n=Math.hypot(p.x-from.x,p.y-from.y)/u;
    paint(3,p.x,p.y,Math.max(1,n),40,.90,.47,p.angle-.40,.93);
    break;
   }
   case 'venomKnife':case 'jadeKnife':case 'raven':{
    const raven=name==='raven',jade=name==='jadeKnife';
    const p=path(raven?(ordinal%2?37:-15):jade?21:5),angle=p.angle;
    // The steel edge stays opaque over the moving vapour and turns edge-on in flight.
    if(raven)tex('boss-fx/souls',p.x,p.y,81,31,angle+Math.PI,.86,.12,.53);
    else tex('adventure-fx/mist',p.x,p.y,jade?68:43,jade?30:20,angle+.17*Math.sin(t*7),.91,.88,.51);
    if(jade)tex('skill-motion/wind',p.x,p.y,58,15,angle,.63,.93,.51);
    const roll=.69+.31*Math.abs(Math.cos(t*Math.PI*2));
    if(jade||raven){
     // Current season daggers that match each skill's colour: green thorn for jade, violet moon for raven.
     const blade=jade?'season-weapons/shadow-3':'season-weapons/shadow-4';
     tex(blade,p.x,p.y,(jade?20:26)*roll,jade?54:65,angle+Math.PI*.5,1,jade?.35:.47,0);
    }else tex('adventure-fx/dagger',p.x,p.y,45,10*roll,angle,1,.99,.50);
    break;
   }
   case 'fireball':{
    const p=path(14);paint(1+t*2,p.x,p.y,43+9*t);break;
   }
   case 'splinters':{
    for(let i=-1;i<=1;i++){
     const p=flight(from,to,t,(i*17+4)*u);
     paint(1,p.x,p.y,i?28:43,i?18:25,.76,.45,p.angle,.9);
    }
    break;
   }
   case 'upheaval':{
    const base={x:from.x+(to.x-from.x)*.17,y:to.y},p=flight(base,to,t,0);
    tex('adventure-fx/dust',p.x,p.y,68,24,0,.81,.76,.82);
    tex('boss-fx/fault',p.x,p.y,29+31*t,17+39*t,0,.98,.49,.87);
    break;
   }
   case 'brand':{
    tex('boss-fx/rift',to.x,to.y,23+22*t,18+15*t,t*1.45,.62);
    tex('skill-motion/mist',to.x,to.y,53,42,0,.36+.55*t,.59,.77);break;
   }
   case 'barrier':{
    const p=path(4);tex('adventure-fx/plasma',p.x,p.y,31,24,p.angle+2*t,.72);break;
   }
   case 'frozenPage':case 'frostPrison':case 'silverSeal':case 'sanctuary':case 'firefield':case 'cinders':{
    const size=45+53*t;
    paint(t*2,to.x,to.y,size,size,.50,.77,0,.36+.48*t);break;
   }
   case 'purify':{
    const p=path(16);lamp(p);tex('skill-motion/heal',p.x,p.y,38,54,p.angle+Math.PI*.5,.83,.5,.8);break;
   }
  }
  return true;
 }
 return {style,draw,preload};
})();
