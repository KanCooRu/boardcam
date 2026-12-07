'use strict';
// Commands use the same 512-pixel painting coordinates as the grip and muzzle.
// Unity renders the ordered body, equipment, bowstring, arrow and palm as separate sprites.
const unityHeroes=(()=>{
 const stride=12,max=24,images=[null],ids=new WeakMap(),requests=Array.from({length:5},()=>({serial:0,at:-Infinity}));
 // The fifth fighter keeps tile 9. Two unused full camera tiles (10 and 11) render effects.
 // Protocol 2 already accepts arbitrary SpriteRenderer crops, including impact artwork.
 const fifth={serial:0,at:-Infinity}, sheets=new Map(), waiting=new Map();
 let bundle=null,previousSignature='',packed=false;
 function imageId(image){
  let id=ids.get(image);
  if(!id){id=images.length;images.push(typeof WeakRef==='function'?new WeakRef(image):image);ids.set(image,id)}
  return id;
 }
 function recorder(){
  let x=0,y=0,a=0,points=[];
  const stack=[],rows=[],ink=[];
  function position(px,py){const c=Math.cos(a),s=Math.sin(a);return [x+px*c-py*s,y+px*s+py*c]}
  return {
   rows,ink,nativeCommands:true,
   poseBounds(l,t,w,h){ink[rows.length/stride]=[...position(l+w/2,t+h/2),w,h]},strokeStyle:'',lineWidth:1,globalAlpha:1,
   save(){stack.push([x,y,a,this.strokeStyle,this.lineWidth,this.globalAlpha])},
   restore(){[x,y,a,this.strokeStyle,this.lineWidth,this.globalAlpha]=stack.pop()},
   translate(dx,dy){[x,y]=position(dx,dy)},rotate(angle){a+=angle},
   beginPath(){points=[]},moveTo(px,py){points=[position(px,py)]},lineTo(px,py){points.push(position(px,py))},
   stroke(){
    const rgb=this.strokeStyle==='#c4bc9d'?0xc4bc9d:this.strokeStyle==='#e4daaf'?0xe4daaf:0xe6d6b3;
    for(let i=1;i<points.length;i++){const [u,v]=points[i-1],[w,h]=points[i];
     rows.push(-1,0,0,1,1,(u+w)/2,(v+h)/2,Math.atan2(h-v,w-u),Math.hypot(w-u,h-v),this.lineWidth,rgb,this.strokeStyle.startsWith('rgba')?.88:1);
    }
   },
   drawImage(img,...p){
    let sx=0,sy=0,sw=img.naturalWidth,sh=img.naturalHeight;
    if(p.length===8)[sx,sy,sw,sh]=p.splice(0,4);
    const [dx,dy,dw=sw,dh=sh]=p,[cx,cy]=position(dx+dw/2,dy+dh/2);
    rows.push(imageId(img),sx,sy,sw,sh,cx,cy,a,dw,dh,0xffffff,this.globalAlpha);
   }
  };
 }
 // Frame the submitted artwork in actor space. Copying back at the same origin
 // preserves contact points even as a polearm travels outside the body square.
 function cameraFrame(rows,pad,hasRig,ink=[]){
  if(!hasRig||!rows.length)return [-pad,-pad,512+2*pad];
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(let k=0;k<rows.length;k+=stride){
   const c=Math.abs(Math.cos(rows[k+7])),s=Math.abs(Math.sin(rows[k+7]));
   const [x,y,w,h]=ink[k/stride]||[rows[k+5],rows[k+6],rows[k+8],rows[k+9]];
   const rx=(c*w+s*h)*.5,ry=(s*w+c*h)*.5;
   left=Math.min(left,x-rx);right=Math.max(right,x+rx);
   top=Math.min(top,y-ry);bottom=Math.max(bottom,y+ry);
  }
  const size=Math.max(64,Math.ceil((Math.max(right-left,bottom-top)+12)/16)*16);
  const x=Math.floor((left+right-size)*.5),y=Math.floor((top+bottom-size)*.5);
  for(let k=0;k<rows.length;k+=stride){
   rows[k+5]+=256-x-size*.5;rows[k+6]+=256-y-size*.5;
  }
  return [x,y,size];
 }
 function draw(slot,ctx,img,rig,key,pose,time,hits,ranged,weapon,paint,action=null,secondary=null){
  if(!window.NebulaEnemyUnity?.heroReady())return paint(ctx,img,rig,key,pose,time,hits,ranged,weapon,action,secondary);
  const r=slot===4&&packed?fifth:requests[slot],t=performance.now(),commands=recorder(),muzzle=paint(commands,img,rig,key,pose,time,hits,ranged,weapon,action,secondary);
  if(commands.rows.length>max*stride)return paint(ctx,img,rig,key,pose,time,hits,ranged,weapon,action,secondary);
  const pad=weaponFramePadding(key.split('-')[0]),rect=cameraFrame(commands.rows,pad,rig.body,commands.ink),span=rect[2];
  const track=[key,weapon?.skin??'',action?.id??-1,action?.walk?'walk':time===null?'idle':'attack'].join('|');
  // Seeking backwards, restarting the same attack, or equipping another look starts a new sequence.
  if(r.track!==track||(Number.isFinite(time)&&Number.isFinite(r.time)&&time<r.time)){
   r.generation=(r.generation||0)+1;r.track=track;
  }
  r.time=time;
  const changed=(r.rect&&(r.rect[0]!==rect[0]||r.rect[1]!==rect[1]||r.rect[2]!==span))||r.generation!==r.submittedGeneration||!r.rows||r.rows.length!==commands.rows.length||commands.rows.some((v,i)=>v!==r.rows[i]);
  if(changed){r.rows=commands.rows;r.serial++;r.submittedGeneration=r.generation;r.span=span;r.rect=rect;r.muzzle=muzzle}
  r.at=t;
  // Hold a consistent one-render pipeline through cel boundaries. Its registered
  // muzzle, body and palm all belong to the same acknowledged camera exposure.
  const available=r.shown===r.generation&&(r.painted===r.serial||
   (r.painted===r.serial-1&&r.painted>=(r.displayed||0)&&t-r.paintedAt<36));
  if(available){
   r.displayed=r.painted;
   window.NebulaEnemyUnity.blitHero(slot,ctx,...r.shownRect);
   return r.shownMuzzle;
  }
  r.displayed=r.serial;
  return paint(ctx,img,rig,key,pose,time,hits,ranged,weapon,action,secondary);
 }
 // A flat projectile uses the same SpriteRenderer camera windows as a flipbook.
 // Preserve its rectangular crop and ink aspect, including long, narrow arrow tips.
 function scheduleCel(image,frame,whole=false){
  if(!packed){
   Object.assign(fifth,requests[4],{shown:null,painted:0,paintedAt:-Infinity});packed=true;
  }
  const key=imageId(image),cell=whole?Math.max(image.naturalWidth,image.naturalHeight):image.naturalWidth/4;
  let sheet=sheets.get(key);
  if(!sheet){
   if(sheets.size>=8){
    const oldest=sheets.keys().next().value;
    // During a busy raid the source texture remains available; avoid reallocating
    // large canvases every frame while all eight native caches are being used.
    if(performance.now()-sheets.get(oldest).at<350)return null;
    for(const [tag,job] of waiting)if(job.key===oldest)waiting.delete(tag);
    sheets.delete(oldest);
   }
   const canvas=document.createElement('canvas');canvas.width=whole?image.naturalWidth:cell*4;canvas.height=whole?image.naturalHeight:cell*4;
   sheet={image,canvas,brush:canvas.getContext('2d'),frames:new Set(),at:0};
   if(!sheet.brush)return null;
  }else sheets.delete(key);
  sheets.set(key,sheet);
  sheet.at=performance.now();
  for(let j=frame;j<=(whole?0:Math.min(15,frame+1));j++){
   const tag=key+':'+j;
   if(!sheet.frames.has(j)&&!waiting.has(tag))waiting.set(tag,{tag,key,frame:j,cell,sheet,whole});
  }
  return sheet.frames.has(frame)?sheet.canvas:null;
 }
 function prepare(){
  const native=window.NebulaEnemyUnity;
  if(!packed||!native?.heroReady())return;
  const now=performance.now(),hero=fifth.rows&&now-fifth.at<1500?fifth:null;
  for(const [tag,j] of waiting)if(now-j.sheet.at>500)waiting.delete(tag);
  for(const [key,sheet] of sheets)if(now-sheet.at>15000)sheets.delete(key);
  const jobs=Array.from(waiting.values()).slice(0,2);
  const signature=(hero?.serial||0)+'|'+jobs.map(j=>j.tag).join(',');
  if(signature===previousSignature){if(hero||jobs.length)requests[4].at=now;return}
  previousSignature=signature;
  const rows=[],span=512;
  if(hero){
   const scale=512/hero.span;
   for(let i=0;i<hero.rows.length;i+=stride){
    const r=hero.rows.slice(i,i+stride);
    r[5]=256+(r[5]-256)*scale;r[6]=256+(r[6]-256)*scale;
    r[8]*=scale;r[9]*=scale;rows.push(...r);
   }
  }
  // A fighter uses at most 21 layers. Defer extra windows if an outfit fills the tile.
  const batch=jobs.slice(0,Math.max(0,max-rows.length/stride));
  batch.forEach(({key,frame,cell,whole,sheet},i)=>{
   const w=whole?sheet.canvas.width:cell,h=whole?sheet.canvas.height:cell;
   rows.push(key,whole?0:frame%4*cell,whole?0:Math.floor(frame/4)*cell,w,h,768+512*i,256,0,512*w/cell,512*h/cell,0xffffff,1);
  });
  const r=requests[4];bundle={jobs:batch,heroId:hero?.generation,heroSerial:hero?.serial,heroMuzzle:hero?.muzzle,heroRect:hero?.rect};
  r.rows=rows.length?rows:null;r.serial++;r.at=now;r.span=span;
 }
 function complete(i,serial){
  const r=requests[i];if(r.serial!==serial||r.painted===serial)return;
  const native=window.NebulaEnemyUnity;
  native.copyHero(i);r.shown=r.generation;r.shownMuzzle=r.muzzle;r.shownRect=r.rect;r.painted=serial;r.paintedAt=performance.now();
  if(i===4&&packed&&bundle){
   if(bundle.heroSerial){fifth.shown=bundle.heroId;fifth.shownMuzzle=bundle.heroMuzzle;fifth.shownRect=bundle.heroRect;fifth.painted=bundle.heroSerial;fifth.paintedAt=r.paintedAt}
   bundle.jobs.forEach(({tag,frame,cell,sheet,whole},j)=>{
    const x=whole?(sheet.canvas.width-cell)/2:frame%4*cell,y=whole?(sheet.canvas.height-cell)/2:Math.floor(frame/4)*cell;
    native.blitEffect(j,sheet.brush,x,y,cell);
    sheet.frames.add(frame);waiting.delete(tag);
   });
  }
 }
 return {draw,cameraFrame,image:id=>images[id]?.deref?images[id].deref():images[id],requests,stride,max,complete,prepare,scheduleCel,scheduleSprite:image=>scheduleCel(image,0,true)};
})();
window.NebulaHeroUnity=unityHeroes;
