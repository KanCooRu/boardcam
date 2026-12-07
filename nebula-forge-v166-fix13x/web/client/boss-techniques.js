'use strict';

// One cast follows one existing combat deadline. Only the combat tick changes HP.
// Coordinates identify the painted mouth, horn, hand or blade in each boss portrait.
const bossTechniques=(()=>{
 const styles=[
  {name:'별뿔 가르기',type:'antler',color:'#82d6eb',origin:[.23,.23],travel:.92,load:.29,lift:3,drop:-1,turn:-6,coil:4},
  {name:'뒤엉킨 뿌리',type:'roots',color:'#85c884',origin:[.19,.69],travel:0,load:.40,lift:0,drop:0,turn:-1.2,coil:1.6},
  {name:'단층 파쇄',type:'fault',color:'#e8ac65',origin:[.18,.64],travel:.07,load:.47,lift:4,drop:2,turn:-4,coil:3},
  {name:'삼두 맹독',type:'venom',color:'#99d659',origin:[.11,.45],travel:0,load:.26,lift:1,drop:0,turn:1.8,coil:-1},
  {name:'심핵 분출',type:'magma',color:'#ff692d',origin:[.44,.40],travel:0,load:.43,lift:1,drop:2,turn:-2.4,coil:2.6},
  {name:'서리 상아',type:'frost',color:'#75c8f9',origin:[.23,.57],travel:.23,load:.34,lift:2,drop:1,turn:-3.8,coil:2.5},
  {name:'망령 소환',type:'souls',color:'#a5aecf',origin:[.28,.53],travel:0,load:.45,lift:.5,drop:0,turn:-1,coil:1},
  {name:'흑철 참격',type:'blade',color:'#ef5750',origin:[.23,.69],travel:.86,load:.44,lift:1.4,drop:.6,turn:-5,coil:3},
  {name:'성광 낙창',type:'lances',color:'#efc874',origin:[.42,.40],travel:0,load:.34,lift:6,drop:-2,turn:-1.4,coil:1.3},
  {name:'검은별 붕괴',type:'rift',color:'#bd76fe',origin:[.44,.52],travel:0,load:.48,lift:3.2,drop:-1.6,turn:-1.8,coil:2.1}
 ];
 const wind=680,fall=380;
 const textures=new Map();
 function texture(type){
  if(!textures.has(type)){
   const img=new Image();img.decoding='async';img.src=(type.startsWith('artillery/')?'./assets/':'./assets/boss-fx/')+type+'.webp';textures.set(type,img);
  }
  return textures.get(type);
 }
 const aftermath={antler:'wind',roots:'earth',fault:'earth',venom:'poison',magma:'fire',frost:'ice',souls:'mist',blade:'slash',lances:'lance',rift:'vortex'};
 function preload(region){if(styles[region])texture(styles[region].type)}

 let current=null,canvas,ctx,width,height,host,dirty=false;
 const unit=t=>Math.max(0,Math.min(1,t));
 const smooth=t=>{const n=unit(t);return n*n*(3-2*n)};
 const lerp=(a,b,t)=>a+(b-a)*t;
 const point=(a,b,t,dy=0)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)+dy});
 function clear(){
  current=null;
  if(dirty&&ctx){ctx.clearRect(0,0,width,height);dirty=false}
 }
 function valid(c){
  return c&&s===c.save&&s.stage===c.stage&&dungeonRun===c.run&&c.foe===bossTacticState&&
   (dungeonRun?dungeonRun.bosses===c.wave:s.stageBossAttempt===c.attempt)&&
   !statusOn(c.foe.status,'stun')&&warriorMotion.visible();
 }
 function size(){
  if(!ctx)return;
  const w=host.clientWidth,h=host.clientHeight;
  const scale=Math.min(1.5,window.devicePixelRatio||1);
  const px=Math.max(1,Math.round(w*scale)),py=Math.max(1,Math.round(h*scale));
  if(width===w&&height===h&&canvas.width===px&&canvas.height===py)return;
  width=w;height=h;canvas.width=px;canvas.height=py;ctx.setTransform(scale,0,0,scale,0,0);
  if(current){current.release=null;current.contact=null}
 }
 function surface(){
  if(ctx)return true;
  if(typeof HTMLCanvasElement==='undefined')return false;
  const node=document.createElement('canvas'),context=node.getContext('2d');
  if(!context?.createRadialGradient)return false;
  canvas=node;ctx=context;host=$('battle');canvas.className='boss-technique-layer';canvas.setAttribute('aria-hidden','true');
  host.appendChild(canvas);size();new ResizeObserver(size).observe(host);return true;
 }
 function start(node,foe,wall,hit){
  if(!warriorMotion.visible()||document.hidden||!motionAllowed()||!s?.classId){clear();return}
  const speed=Math.max(1,s.speed||1),remaining=foe.nextAttack-wall;
  if(!hit&&(remaining<=0||remaining*speed>wind+250))return;
  if(current?.foe!==foe||current.deadline!==foe.nextAttack){
   const enemy=encounterFor(s.stage,dungeonRun),region=enemy.region;
   const style=enemy.mini?{...styles[region],origin:enemy.origin,shot:enemy.shot,singleSource:true,...(enemy.shot?{travel:0,turn:1.5,coil:-3}:null)}:styles[region];
   preload(region);
   if(enemy.shot==='shell')for(const key of ['muzzle','shell','smoke','impact'])texture('artillery/'+key);
   if(enemy.shot==='flame'||enemy.shot==='breath')loadWorldBossFlame();
   current={save:s,stage:s.stage,run:dungeonRun,wave:dungeonRun?.bosses,attempt:s.stageBossAttempt,region,style,foe,node,
    speed,deadline:foe.nextAttack,impact:performance.now()+Math.max(0,250*Math.ceil(remaining/250))};
  }
  if(hit){
   // Preserve the predicted arrival for delayed callbacks and avoid rewinding the body.
   current.impact=Math.min(performance.now(),current.impact);
  }
 }
 function timing(c,now){
  if(!c)return null;
  const elapsed=(now-c.impact)*c.speed;
  if(elapsed < -wind || elapsed>fall)return null;
  return elapsed<0?.64*unit(1+elapsed/wind):.64+.36*unit(elapsed/fall);
 }
 function pose(foe,now){
  const c=current;if(!c||c.foe!==foe||!valid(c))return null;
  const phase=timing(c,now);if(phase===null)return null;
  const style=c.style,ready=smooth(phase/style.load),strike=smooth((phase-style.load)/(.64-style.load));
  const recover=unit((phase-.64)/.36);
  const load=ready*(1-strike),settle=(1-recover)**2*(1+2*recover),weight=strike*settle;
  const arc=style.type==='antler'?4*Math.sin(Math.PI*strike):0;
  if(style.shot==='shell'){
   const kick=phase<.32?0:Math.sin(unit((phase-.32)/.14)*Math.PI)*(1-unit((phase-.32)/.19));
   return {phase,advance:0,back:5.8*kick,y:0,angle:-1.7*kick};
  }
  const rebound=Math.sin(Math.PI*recover*2)*(1-recover)**2;
  return {phase,advance:style.travel*weight,back:style.travel*4*load+2.7*rebound,
   y:-style.lift*load+style.drop*weight-arc+.85*rebound,angle:style.coil*load+style.turn*weight-1.60*rebound};
 }
 // Sample the transformed actors at release. A launched missile keeps its source,
 // while the contact point follows the target's actual stance until impact.
 function box(c){
  const field=host.getBoundingClientRect(),mob=c.node.getBoundingClientRect(),hero=$('heroActor').getBoundingClientRect();
  const k=width/(field.width||width),p=(r,x,y)=>({x:(r.left-field.left+r.width*x)*k,y:(r.top-field.top+r.height*y)*k});
  const origin=actorMotion.towerMuzzle(c.node,c.style.origin);
  return {from:p(mob,...origin),enemyFoot:p(mob,.45,.89),to:p(hero,.50,.54),foot:p(hero,.51,.88),
   heads:[[.13,.46],[.35,.22],[.58,.39]].map(xy=>p(mob,...xy)),scale:Math.min(1.5,Math.max(.64,width/390))};
 }
 function light(p,r,color,alpha){
  if(alpha<=.005||r<=0)return;
  const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
  g.addColorStop(0,'#fff4e4');g.addColorStop(.15,color+'dd');g.addColorStop(.52,color+'50');g.addColorStop(1,color+'00');
  ctx.globalCompositeOperation='lighter';ctx.globalAlpha=unit(alpha);ctx.fillStyle=g;ctx.fillRect(p.x-r,p.y-r,r*2,r*2);
 }
 // Reveal the original pixels upward for roots, rock and ice, with no stretching.
 function stamp(type,p,size,alpha,anchor=.5,angle=0,reveal=1){
  const img=texture(type);
  if(alpha<=.006||!img.naturalWidth||!ctx.drawImage||reveal<=0)return;
  const h=img.naturalHeight,w=img.naturalWidth,shown=Math.min(1,reveal);
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);ctx.globalAlpha=unit(alpha);ctx.globalCompositeOperation='source-over';
  ctx.drawImage(img,0,h*(1-shown),w,h*shown,-size*.5,size*(1-shown-anchor),size,size*shown);ctx.restore();
 }
 const terrain={
  roots:{steps:3,size:85,angle:.08},fault:{steps:3,size:93,angle:-.12},
  magma:{steps:4,size:87,angle:.06},frost:{steps:3,size:83,angle:.12}
 };
 function ground(c,t,a,b){
  const type=c.style.type,cue=terrain[type];
  // The final, largest eruption breaches at the damage beat.
  for(let i=0;i<cue.steps;i++){
   const f=i/(cue.steps-1),at=.33+f*.25,age=t-at;
   if(age<0)continue;
   const root=point(a.enemyFoot,b.foot,.13+.87*f,Math.sin(i*2.5)*2*b.scale);
   const extent=cue.size*b.scale*(.37+.63*f);
   const emerged=smooth(age/(type==='roots'?.13:.092));
   const opacity=(1-smooth((age-.15)/.27))*(.6+.4*f);
   if(opacity<=0)continue;
   light(root,extent*.32,c.style.color,opacity*(type==='magma'?.5:.15));
   stamp(type,root,extent,opacity,.92,cue.angle*Math.sin(1.7+i*2.3),emerged);
  }
 }
 function artillery(key,p,size,alpha,anchorX,anchorY,angle=0){
  const img=texture('artillery/'+key);if(alpha<=0||!img.naturalWidth)return;
  const h=size*img.naturalHeight/img.naturalWidth;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);ctx.globalAlpha=unit(alpha);ctx.globalCompositeOperation='source-over';
  ctx.drawImage(img,-size*anchorX,-h*anchorY,size,h);ctx.restore();
 }
 function fireCannon(t,a,b,k){
  const u=unit((t-.32)/.32),age=unit((t-.32)/.68),after=unit((t-.64)/.36),dx=b.to.x-a.from.x,dy=b.to.y-a.from.y;
  const direction=Math.atan2(dy,dx)-Math.PI;
  if(t<.32)return;
  artillery('smoke',{x:a.from.x-6*k*age,y:a.from.y-18*k*age},(38+52*age)*k,(1-age)*.72,.949,.569,direction);
  const flash=1-smooth(age/.23);artillery('muzzle',a.from,(68+17*(1-flash))*k,flash,.952,.582,direction);
  if(u<1){const arc=18*k,pos=point(a.from,b.to,u,-4*arc*u*(1-u));artillery('shell',pos,16*k,1,.5,.5,Math.atan2(dy-4*arc*(1-2*u),dx)-Math.PI)}
  if(t>=.64){artillery('impact',b.to,(59+31*after)*k,1-smooth(after),.489,.858);light(b.to,18*k,'#ffbd74',(1-after)**3*.42)}
 }
 function fireBreath(t,a,b,k,large){
  const img=loadWorldBossFlame(),u=smooth((t-.32)/.32),fade=1-smooth((t-.69)/.31);
  if(!img?.naturalWidth||u<=0||fade<=0)return;
  const dx=b.to.x-a.from.x,dy=b.to.y-a.from.y,dist=Math.hypot(dx,dy),w=dist*u/.80,h=w*(large?.49:.33);
  const n=Math.floor(Math.max(0,t-.32)*32)%16,sw=img.naturalWidth/4,sh=img.naturalHeight/4;
  ctx.save();ctx.translate(a.from.x,a.from.y);ctx.rotate(Math.atan2(dy,dx));if(dx<0&&ctx.scale)ctx.scale(1,-1);
  ctx.globalAlpha=fade;ctx.drawImage(img,(n%4)*sw,Math.floor(n/4)*sh,sw,sh,-w*.05,-h*.59,w,h);ctx.restore();
  if(t>=.64)light(b.to,18*k,'#ff8a42',fade*.45);
 }
 function cast(c,t,a,b){
  const {type,color}=c.style,k=b.scale,travel=unit((t-.32)/.32),after=unit((t-.64)/.36);
  const glow=smooth(t/.28)*(1-smooth((t-.30)/.09));
  light(b.from,k*(5+11*glow),color,glow*.63);
  if(t<.28)return;
  if(c.style.shot==='shell'){fireCannon(t,a,b,k);return}
  if(c.style.shot==='flame'||c.style.shot==='breath'){fireBreath(t,a,b,k,c.style.shot==='breath');return}
  if(c.style.shot){
   const bolt=c.style.shot==='bolt',u=travel;
   const source=a.from,end=b.to,arc=(bolt?4:20)*k;
   if(u>0&&u<1){
    const pos=point(source,end,u,-4*arc*u*(1-u));
    const angle=Math.atan2(end.y-source.y-4*arc*(1-2*u),end.x-source.x);
    light(pos,(bolt?5:10)*k,color,.65);
    stamp(bolt?'lances':'embers',pos,(bolt?28:22)*k,1,.5,bolt?angle-Math.PI/2:3*u);
   }
   if(after>0){const fade=1-smooth(after);stamp(bolt?'blade':'magma',end,(bolt?40:56)*k*(.75+.4*after),fade,.62);light(end,14*k,color,fade*.55)}
   return;
  }
  if(terrain[type]){ground(c,t,a,b);return}
  if(type==='venom'||type==='souls'||type==='lances'){
   for(let i=0;i<3;i++){
    const delay=i*.036,u=unit((travel-delay)/(1-delay));
    if(u<=0||u>=1)continue;
    const end={x:b.to.x+(i-1)*5*k,y:b.to.y+(i-1)*3*k};
    if(type==='lances'){
     const start={x:end.x+(i-1)*21*k,y:end.y-(83+Math.abs(i-1)*18)*k};
     const pos=point(start,end,u*u);stamp(type,pos,64*k,Math.min(u*8,1),.91,(i-1)*.15);
    }else{
     const start=type==='venom'?(c.style.singleSource?a.from:a.heads[i]):{x:a.from.x,y:a.from.y+(i-1)*11*k};
     const rise=(type==='venom'?-Math.sin(Math.PI*u)*(20+i*6):Math.sin(Math.PI*u)*Math.sin(5*u+i)*(12+i*5))*k;
     const pos=point(start,end,u,rise);
     stamp(type,pos,(type==='venom'?19:33)*k*(1+.17*u),Math.min(1,u*12),.49,type==='venom'?.7*u:.13*Math.sin(u*5+i));
    }
   }
  }else if(type==='rift'){
   const open=smooth((t-.28)/.27),collapse=1-smooth((t-.56)/.12);
   stamp(type,b.to,(14+60*open)*k*collapse,open*collapse,.5,-.62+1.4*travel);
  }
  if(t<.60)return;
  const burst=smooth((t-.60)/.052),fade=1-smooth(after);
  const strength=type==='blade'?1-smooth(after/.75):fade;
  const size={antler:79,blade:77,venom:66,souls:65,lances:58,rift:90}[type]*k;
  light(b.to,size*.33,color,burst*strength*.46);
  stamp(type,b.to,size*(.42+.58*burst+.20*after),burst*strength,type==='lances'?.88:.58,
    type==='rift'?1.1+after*.85:type==='blade'?-.23:0);
 }
 function render(now){
  if(!current)return;
  const c=current;
  if(!valid(c)||(now-c.impact)*c.speed>fall){clear();return}
  const t=timing(c,now);
  if(t===null||!surface())return;
  ctx.clearRect(0,0,width,height);dirty=true;
  if(!width||!height)return;
  const b=box(c);
  if(t>=.32&&!c.release)c.release=b;
  if(t>=.64&&!c.contact)c.contact=b;
  ctx.save();cast(c,t,c.release||b,c.contact||b);ctx.restore();
  const surfacePoint=terrain[c.style.type]&&!c.style.shot?b.foot:b.to;
  if(t>=.61){
   const u=unit((t-.61)/.39),p=c.contact?(terrain[c.style.type]&&!c.style.shot?c.contact.foot:c.contact.to):surfacePoint;
   const name=c.style.shot==='shell'||c.style.shot==='flame'||c.style.shot==='breath'?'fire':aftermath[c.style.type];
   const grounded=terrain[c.style.type],size=(grounded?97:78)*b.scale;
   combatEffects.registered(ctx,name,u,p.x,p.y,size,name==='slash'?.35-u*.48:0,.85);
  }
  if(t>=.64&&!c.landed){
   c.landed=true;
   const type=c.style.type,p=terrain[type]&&!c.style.shot?b.foot:b.to;
   const material={antler:'frost',roots:'venom',fault:'earth',venom:'venom',magma:'ember',frost:'frost',souls:'shade',blade:'iron',lances:'holy',rift:'storm'}[type];
   adventureFx.impact({x:p.x,y:p.y,floorY:b.foot.y,job:'enemy',effect:material,surface:type==='roots'?'wood':terrain[type]?'hard':'steel',heavy:true,scale:b.scale*.74,from:b.from});
  }
 }
 return {start,pose,render,clear,styles,preload};
})();
