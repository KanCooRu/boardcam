'use strict';
// Pose art uses a 512-unit painting. Attachments are registered in that space, before the
// actor transform. Both the Unity sprite camera and its Canvas fallback consume these draws.
const secondaryMotion=(()=>{
 const step=1/120, actors=new WeakMap(), pictures=new Map(), shapes=new Map();
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 let revision=0,shapePixels=0;
 function picture(file){
  if(!pictures.has(file)){
   const image=new Image();image.decoding='async';
   const ready=new Promise(resolve=>{
    image.onload=()=>{revision++;resolve(true)};
    image.onerror=()=>resolve(false);
   });
   pictures.set(file,{image,ready});image.src='./assets/secondary-motion/'+file;
  }
  return pictures.get(file);
 }
 function ready(key){
  const files=new Set();
  for(const layers of SECONDARY_ART[key]||[])for(const piece of layers||[])files.add(piece.file);
  const loads=Array.from(files,f=>picture(f).ready);
  if(typeof hairVolume!=='undefined')loads.push(hairVolume.ready(key));
  return Promise.all(loads);
 }
 // Two coupled angular masses. The second joint follows the first with its own
 // inertia. The installed player can run this same integrator through its Web bridge.
 function integrate(s,steps){
  const dt=step;
  for(let i=0;i<steps;i++){
   const rootForce=s[6]*s[6]*(s[4]*s[5]-s[0])-s[7]*s[1];
   s[1]+=rootForce*dt;s[0]+=s[1]*dt;
   const endTarget=s[4]*(1-s[5])+s[0]*.35-s[1]*.028;
   s[3]+=(s[8]*s[8]*(endTarget-s[2])-s[9]*s[3])*dt;s[2]+=s[3]*dt;
  }
 }
 function chain(kind,job){
  const s=new Float32Array(10);
  const config=kind==='cloth'?(job==='paladin'||job==='warrior'?[.21,14,13,9,7.8]:[.23,17,15,11,9.2]):
   job==='paladin'?[.40,30,26,24,21]:job==='archer'?[.34,22,19,15,12]:[.36,25,20,17,13];
  s.set(config,5);return s;
 }
 function tick(owner,key,pose,action,input){
  const art=SECONDARY_ART[key],parts=art?.[pose];
  if(!art)return null;
  if(!owner||!input||!input.animate){if(owner)actors.delete(owner);return {parts,cloth:null,hair:null}}
  const {now}=input,job=key.split('-')[0];
  const lean=(input.lean||0)+(action?.lean||0)+(action?.twilight?.frame.secondary.find(p=>p.kind==='hair')?.angle||0);
  const x=input.x+(action?.x||0)+lean*2.45,y=input.y+(action?.y||0);
  let a=actors.get(owner);
  if(!a||a.key!==key||now-a.at>180||now<a.at){
   a={key,at:now,x,y,vx:0,vy:0,credit:0,hair:chain('hair',job),cloth:chain('cloth',job)};
   actors.set(owner,a);
  }
  const elapsed=(now-a.at)/1000;
  if(elapsed>=.002){
   const vx=clamp((x-a.x)/elapsed+(input.air||0),-1550,1550);
   const vy=clamp((y-a.y)/elapsed,-900,900);
   const filter=1-Math.exp(-elapsed*22);
   a.vx+=(vx-a.vx)*filter;a.vy+=(vy-a.vy)*filter;
   const force=clamp(a.vx/800-.18*a.vy/700,-1,1);
   a.credit+=Math.min(elapsed,.1);
   const steps=Math.min(12,Math.floor(a.credit/step));a.credit-=steps*step;
   const solver=window.NebulaFabricStep||integrate;
   a.hair[4]=force*(job==='paladin'?.38:.89);
   a.cloth[4]=force*(job==='paladin'||job==='warrior'?.50:.66);
   if(steps){solver(a.hair,steps);solver(a.cloth,steps)}
   a.at=now;a.x=x;a.y=y;
  }
  if(Math.abs(a.vx)>18||Math.abs(a.vy)>25)a.activeUntil=now+1050;
  return {parts,hair:a.hair,cloth:a.cloth};
 }
 // Bake a small fan of continuous bends from the painted material. Each scanline
 // retains its cross-section as the centre line curves. The root stays pinned;
 // folds, trim and silhouette bend together. Unity caches the fan as one texture.
 const bends=13,mid=6,bendMax=.74;
 const pending=new Map();
 let scheduled=false;
 function queueBake(){
  if(scheduled||!pending.size)return;
  scheduled=true;
  const slice=()=>{
   scheduled=false;
   const end=performance.now()+2;
   // Bound all skin preparation together, including the five fighters in a raid.
   while(pending.size&&performance.now()<end){
    const [key,job]=pending.entries().next().value;
    if(performance.now()-job.used>700){pending.delete(key);continue}
    if(job.drawNext()){
     pending.delete(key);const f=job.result;
     shapes.set(key,f);shapePixels+=f.pixels;revision++;
     while(shapePixels>4500000&&shapes.size>1){
      const oldest=shapes.keys().next().value;shapePixels-=shapes.get(oldest).pixels;shapes.delete(oldest);
     }
    }
   }
   queueBake();
  };
  if(typeof requestIdleCallback==='function')requestIdleCallback(slice,{timeout:80});
  else setTimeout(slice,16);
 }
 function fan(piece,image){
  const cacheKey=piece.kind==='hair'?piece.file:piece;
  if(shapes.has(cacheKey)){
   const cached=shapes.get(cacheKey);shapes.delete(cacheKey);shapes.set(cacheKey,cached);return cached;
  }
  const queued=pending.get(cacheKey);
  if(queued){queued.used=performance.now();return null}
  const [sx,sy,sw,sh]=piece.src||[0,0,image.naturalWidth,image.naturalHeight];
  const scale=Math.min(1,160/Math.max(sw,sh)),w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale));
  const [px,py]=piece.pivot;
  const horizontal=piece.tip?Math.abs((piece.tip[0]-px)*w)>Math.abs((piece.tip[1]-py)*h):w*Math.max(px,1-px)>h*Math.max(py,1-py);
  const length=horizontal?w:h,origin=horizontal?px*w:py*h;
  const sign=piece.tip?Math.sign(horizontal?piece.tip[0]-px:piece.tip[1]-py)||1:(origin>length*.5?-1:1);
  const reach=Math.max(1,sign===1?length-origin:origin);
  const pad=Math.ceil(reach*.40)+3,cw=w+2*pad,ch=h+2*pad;
  const canvas=document.createElement('canvas');canvas.width=cw*4;canvas.height=ch*4;
  // The existing Unity texture bridge accepts either DOM image source; it reads these dimensions.
  canvas.naturalWidth=canvas.width;canvas.naturalHeight=canvas.height;
  const brush=canvas.getContext('2d');if(!brush)return null;
  const result={canvas,pad,cw,ch,w,h,pixels:canvas.width*canvas.height};
  let frame=0,line=0;
  function drawNext(){
   const angle=(frame-mid)*bendMax/mid,ox=(frame%4)*cw+pad,oy=Math.floor(frame/4)*ch+pad;
   if(frame===mid){brush.drawImage(image,sx,sy,sw,sh,ox,oy,w,h);frame++;return false}
   const until=Math.min(length,line+12);
   for(let j=line;j<until;j++){
    const u=clamp(sign*(j+.5-origin)/reach,0,1);
    const across=sign*reach*(1-Math.cos(angle*u))/angle;
    const along=sign*reach*(Math.sin(angle*u)/angle-u);
    const nextU=clamp(sign*(j+1.5-origin)/reach,0,1);
    const segment=1+sign*reach*((Math.sin(angle*nextU)-Math.sin(angle*u))/angle-(nextU-u));
    if(horizontal)brush.drawImage(image,sx+j*sw/w,sy,sw/w,sh,ox+j+along,oy+across,Math.max(.4,segment)+.22,h);
    else brush.drawImage(image,sx,sy+j*sh/h,sw,sh/h,ox-across,oy+j+along,w,Math.max(.4,segment)+.22);
   }
   line=until;
   if(line===length){line=0;frame++}
   return frame===bends;
  }
  pending.set(cacheKey,{result,drawNext,used:performance.now()});queueBake();return null;
 }
 function paint(ctx,state,front,anchors=null){
  for(const p of state?.parts||[]){
   if(Boolean(p.front)!==front)continue;
   const im=picture(p.file).image;if(!im.complete||!im.naturalWidth)continue;
   const dynamics=state[p.kind],root=dynamics?clamp(dynamics[0],-.38,.38):0,tip=dynamics?clamp(dynamics[2],-bendMax,bendMax):0;
   const [x,y,w,h]=p.rect,[u,v]=p.pivot;
   const frame=mid+Math.round(tip*mid/bendMax);
   const attached=anchors?.find(a=>a.kind===p.kind);
   const pin=attached?.anchor||[x+w*u,y+h*v];
   ctx.save();ctx.translate(...pin);ctx.rotate(root+(attached?.angle||0)*Math.PI/180);
   if(frame!==mid){
    const f=fan(p,im);
    if(f){
     const dx=w/f.w,dy=h/f.h;
     ctx.drawImage(f.canvas,frame%4*f.cw,Math.floor(frame/4)*f.ch,f.cw,f.ch,-w*u-f.pad*dx,-h*v-f.pad*dy,f.cw*dx,f.ch*dy);
     ctx.restore();continue;
    }
   }
   const src=p.src||[0,0,im.naturalWidth,im.naturalHeight];
   ctx.drawImage(im,...src,-w*u,-h*v,w,h);ctx.restore();
  }
 }
 function stamp(key,owner,now,moving,animate){
  if(!SECONDARY_ART[key])return '';
  const active=moving||now<(actors.get(owner)?.activeUntil||0);
  return revision+'|'+(typeof hairVolume==='undefined'?0:hairVolume.version())+'|'+(animate&&active?now:0);
 }
 return {tick,paint,stamp,ready};
})();
