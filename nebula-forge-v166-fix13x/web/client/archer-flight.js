'use strict';
// Coordinates refer to the arrowhead. Each skill keeps its nocked arrow when the string releases it.
const archerFlight=(()=>{
 const normal={name:null,scale:1,release:137,arc:.025};
 const shots={
  16:{name:'wind',scale:1.19,release:119,arc:.06},
  17:{name:'star',scale:1.06,release:111,arc:.045},
  18:{name:'piercing',scale:1.78,release:169,arc:0},
  19:{name:'star',scale:1.19,release:112,rain:true},
  36:{name:'ember',scale:1.42,release:149,arc:.14},
  37:{name:'star',scale:1.28,release:153,arc:.035},
  38:{name:'venom',scale:1.21,release:127,arc:.26},
  39:{name:'piercing',scale:1.33,release:161,arc:.013},
  56:{name:'wind',scale:1.43,release:106,arc:.015},
  57:{name:'twilight',scale:1.43,release:112,rain:true,elevation:50},
  58:{name:'frost',scale:1.31,release:129,arc:.21},
  59:{name:'phoenix',scale:1.64,release:134,arc:.077}
 };
 const art=new Map();
 const spec=id=>shots[id]||normal;
 function texture(id){
  const name=spec(id).name,key=name||'physical';
  if(!art.has(key)){
   const im=new Image();im.decoding='async';im.src=name?'./assets/arrow-skills/'+name+'.webp?v=128':'./assets/adventure-fx/archer-arrow.webp';art.set(key,im);
  }
  return art.get(key);
 }
 texture(-1);
 function length(width,id=-1){return Math.min(58,Math.max(46,55*width/390))*spec(id).scale}
 const clamp=t=>Math.max(0,Math.min(1,t));
 function parabola(from,to,t,rise){
  const dx=to.x-from.x,dy=to.y-from.y;
  return {x:from.x+dx*t,y:from.y+dy*t-4*rise*t*(1-t),angle:Math.atan2(dy-4*rise*(1-2*t),dx)};
 }
 function pose(from,to,t,kind,width,id=-1,beat=0){
  const shot=spec(id),dx=to.x-from.x,dy=to.y-from.y;
  if(shot.rain){
   if(t<.37){
    const u=t/.37;
    // The seed arrow leaves the raised bow, then wheels upward and dissolves into the falling volley.
    const vx=shot.elevation ? .16 : .23;
    const vy=shot.elevation ? vx*Math.tan(shot.elevation*Math.PI/180) : .095;
    const ax=.14-vx,ay=.31-vy;
    return {x:from.x+width*(vx*u+ax*u*u),y:from.y-width*(vy*u+ay*u*u),
     angle:Math.atan2(-vy-2*ay*u,vx+2*ax*u)};
   }
   // Each volley falls from above its own landing point, along the direction of the shaft.
   const height=Math.min(width*.43,180),sweep=height*(id===57?.46:.25)+(beat%3-1)*width*.024;
   const u=clamp((t-.37)/.63),drop=.42*u+.58*u*u;
   return {x:to.x-sweep*(1-u),y:to.y-height*(1-drop),angle:Math.atan2(height*(.42+1.16*u),sweep)};
  }
  if(id===36){
   const dip=dx*.24;
   return {x:from.x+dx*t,y:from.y+dip*t+(dy-dip)*t*t,
    angle:Math.atan2(dip+2*(dy-dip)*t,dx)};
  }
  const arc=shots[id]?shot.arc:({pierce:.008,rain:.32,ice:.06})[kind]??normal.arc;
  return parabola(from,to,t,Math.min(Math.hypot(dx,dy),width*.75)*arc);
 }
 // The pressure wake is painted behind the vanes and tapers into the traced trajectory.
 const wake={16:'wind',18:'wind',36:'fire',38:'poison',39:'wind',56:'wind',58:'snare',59:'phoenix'};
 function draw(ctx,from,to,t,kind,width,opacity=1,id=-1,beat=0,lead=true){
  if(opacity<=0)return;
  const s=spec(id),p=pose(from,to,t,kind,width,id,beat);
  if(s.rain&&t<.37){
   if(!lead||beat!==0)return;
   opacity*=clamp((.37-t)/.104);
  }
  if(s.rain&&t>=.37)opacity*=clamp((t-.37)/.09);
  if(t>1&&id!==18&&id!==56&&id!==59)return;
  const im=texture(id),full=length(width,id);
  // Let the energy shaft extend out of the drawn bow. A full-length streak on the first
  // flight frame would stretch backward through the archer on a close target.
  const distance=Math.hypot(p.x-from.x,p.y-from.y);
  const span=id<0?full:Math.min(full,Math.min(37,width*.09)+distance*.90);
  const wakeOn=clamp(distance/(width*.20));
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);
  if(wake[id]&&id!==18){
   ctx.save();
   if(id===59)ctx.scale(-1,1);
   combatEffects.cell(ctx,wake[id],.22+.46*Math.min(1,t),span*(id===59?.72:-.78),0,span*(id===59?1.42:.95),span*(id===59?.65:.32),0,opacity*.69*wakeOn);
   ctx.restore();
  }
  if(id===18){
   // Two narrow, dissipating pressure ribbons spiral around the single crystal shaft.
   for(let side=-1;side<=1;side+=2){
    ctx.globalAlpha=opacity*.72*wakeOn;ctx.strokeStyle=side>0?'#a4f4ff':'#afa5ff';ctx.lineWidth=Math.max(1,span*.018);
    ctx.beginPath();
    for(let j=0;j<=16;j++){
     const u=j/16,x=-span*(.10+1.12*u),y=side*Math.sin(5.9*u-Math.min(1.6,t)*6)*span*.068*Math.sin(Math.PI*u);
     if(!j)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();
   }
  }
  if(im.naturalWidth){
   const h=span*im.naturalHeight/im.naturalWidth;
   const sprite=window.NebulaEnemyUnity?.heroReady()&&window.NebulaHeroUnity?.scheduleSprite?.(im)||im;
   ctx.globalAlpha=opacity;ctx.drawImage(sprite,-span,-h/2,span,h);
  }else if(s.name){
   // The cold-load silhouette still shows a head, shaft and fletching.
   const physical=texture(-1);
   if(physical.naturalWidth){const h=span*physical.naturalHeight/physical.naturalWidth;ctx.globalAlpha=opacity;ctx.drawImage(physical,-span,-h/2,span,h)}
  }
  ctx.restore();
 }
 function nocked(ctx,nock,rest,hand,id=-1){
  const selected=texture(id),im=selected.naturalWidth?selected:texture(-1);if(!im.naturalWidth)return;
  const angle=Math.atan2(rest[1]-hand[1],rest[0]-hand[0]);
  const span=Math.max(20,Math.hypot(rest[0]-hand[0],rest[1]-hand[1]));
  const h=span*im.naturalHeight/im.naturalWidth;
  ctx.save();ctx.translate(nock[0],nock[1]);ctx.rotate(angle);ctx.drawImage(im,0,-h/2,span,h);ctx.restore();
 }
 function tailMs(id){return id===18?178:id===56||id===59?108:0}
 return {spec,texture,length,pose,draw,nocked,tailMs};
})();
