'use strict';
// Spatial registration and compositing shared by the game and the offline skill viewer.
const impactDepth=(()=>{
 const order=[
  'cut','cut','fault','cut', 'pierce','cut','aura','cut', 'cut','ward','aura','fall',
  'hit','rise','bolt','fall', 'pierce','pierce','pierce','fall',
  'cut','floor','cut','fault', 'pierce','aura','pierce','aura', 'floor','cut','ward','bolt',
  'bed','rise','aura','shell', 'rise','pierce','floor','pierce',
  'cut','rise','cut','fall', 'pierce','aura','cut','cut', 'pierce','floor','fall','pierce',
  'pierce','floor','bolt','fall', 'pierce','fall','floor','pierce'
 ];
 const placements={
  fault:[1,.79],floor:[.45,.57],bed:[.63,.73],rise:[.87,.78],fall:[.94,.81],
  aura:[1,.57],ward:[1,.58],shell:[1,.90],cut:[1,.57],pierce:[1,.55],bolt:[1,.84],hit:[1,.57]
 };
 const groundTypes=new Set(['fault','floor','bed','rise','fall','bolt']);
 const floorWindups=new Set([13,28,32,33,38,41,49,53,58]);
 const kind=id=>order[id]||'hit';
 const onGround=id=>groundTypes.has(kind(id));
 const atCaster=id=>id===35; // The barrier belongs to the caster. The projectile still hits its foe.
 const launchOnGround=id=>floorWindups.has(id);
 const placement=type=>placements[type];
 // Contact of the painted flash with the floor, in the original twelve cels.
 // For forked lightning the near channel has a moving root; the other hits beside it.
 const roots={
  14:[[.515,.89],[.515,.89],[.51,.89],[.51,.89],[.50,.895],[.505,.895],[.52,.895],[.52,.89],[.515,.89],[.51,.89],[.505,.89],[.515,.89]],
  31:Array(12).fill([.51,.895]),
  54:[[.38,.77],[.34,.77],[.305,.77],[.294,.77],[.277,.77],[.268,.77],[.253,.775],[.238,.78],[.229,.79],[.228,.79],[.231,.79],[.244,.79]]
 };
 const root=(id,frame)=>roots[id]?.[frame];
 // Strength classes were checked on each skill's peak and adjacent cels.
 // Levels are indexed by skill rather than by costume or the menu icon.
 const levels=[
  2,2,0,1, 3,2,3,4, 1,1,2,2, 2,1,4,2, 2,2,2,4,
  2,3,4,0, 3,4,2,4, 2,2,1,2, 2,1,2,2, 3,2,2,2,
  2,1,1,2, 2,4,4,2, 2,2,1,2, 2,3,4,2, 1,3,2,2
 ];
 const grades=[[1,0,0],[1.09,.30,0],[1.17,.56,0],[1.24,.83,.24],[1.31,1,.57]];
 const shellBounds=[[41,110,227,202],[36,96,231,203],[27,82,236,203],[22,72,240,203],
  [18,55,243,203],[17,56,240,202],[17,53,236,201],[15,54,240,201],
  [14,54,240,203],[19,77,237,202],[32,90,233,200],[38,112,226,198]];
 function shellBox(x,foot,width,height){
  return {x,y:foot+height*.026,width:Math.max(width*1.45,height*1.23)/.82,height:height*1.20/.80};
 }
 function shellCel(ctx,image,srcX,srcY,unit,frame,x,y,size){
  const [l,t,r,b]=shellBounds[frame],w=size*.82*256/(r-l),h=size*.80*256/(b-t);
  ctx.save();ctx.beginPath();ctx.rect(x,y,size,size);ctx.clip();
  ctx.drawImage(image,srcX,srcY,unit,unit,x+size*.09-w*l/256,y+size*.10-h*t/256,w,h);ctx.restore();
 }
 const displays=new Map();
 function display(im,id){
  const level=levels[id]||0;
  if(!level||!im?.naturalWidth||typeof HTMLCanvasElement==='undefined')return im;
  if(displays.has(im))return displays.get(im);
  const sheet=document.createElement('canvas');sheet.width=im.naturalWidth;sheet.height=im.naturalHeight;
  const ctx=sheet.getContext('2d');if(!ctx)return im;
  const [light,second,third]=grades[level];
  ctx.filter='brightness('+light+') saturate('+(1+level*.034)+')';
  const paint=()=>{
   if(id!==35){ctx.drawImage(im,0,0);return}
   const unit=im.naturalWidth/4;
   for(let f=0;f<12;f++){
    const x=f%4*unit,y=Math.floor(f/4)*unit;shellCel(ctx,im,x,y,unit,f,x,y,unit);
   }
  };
  paint();ctx.globalAlpha=second;paint();
  if(third){ctx.globalAlpha=third;paint()}
  sheet.dataset.source=im.currentSrc||im.src;
  if(displays.size>=12)displays.delete(displays.keys().next().value);
  // as many as combatEffects keeps films, so a party raid's dozen skills do not rebuild sheets every cast
  displays.set(im,sheet);return sheet;
 }
 const masks=new WeakMap();
 function faceMask(ctx,size,type){
  let saved=masks.get(ctx);
  if(saved?.size===size&&saved.type===type)return saved.gradient;
  const ground=groundTypes.has(type),vertical=ground||type==='aura'||type==='ward'||type==='shell';
  const grad=ctx.createLinearGradient(0,0,vertical?0:size,vertical?size:0);
  // Only the near lip of ice, flame or an aura is allowed in front of the toes.
  const stops=type==='shell'?[[0,.80],[.18,.90],[.44,.42],[.64,.32],[.82,.68],[1,.91]]:
   type==='bolt'?[[0,.68],[.48,.77],[.72,.90],[.9,1],[1,.84]]:
   ground?[[0,.07],[.55,.13],[.77,.32],[.90,.75],[1,.78]]:
   type==='aura'||type==='ward'?[[0,.27],[.43,.30],[.56,.49],[.81,.76],[1,.78]]:
   type==='pierce'?[[0,.38],[.32,.77],[.49,1],[.64,.72],[.80,.32],[1,.12]]:
   [[0,.34],[.31,.86],[.48,1],[.60,.94],[.77,.56],[1,.20]];
  for(const [p,a] of stops)grad.addColorStop(p,'rgba(0,0,0,'+a+')');
  masks.set(ctx,{size,type,gradient:grad});return grad;
 }
 function applyMask(ctx,size,type,blend){
  ctx.save();ctx.globalAlpha=blend==='destination-out'?.55:1;ctx.globalCompositeOperation=blend;ctx.fillStyle=faceMask(ctx,size,type);
  ctx.fillRect(0,0,size,size);ctx.restore();
 }
 function split(front,back,size,type){
  // Copy image pixels once. The rear surface sits beneath the actual actor artwork.
  back.save();back.globalAlpha=1;
  if(type==='fault'||type==='floor'){
   // Project the painting onto the ground: farther strata subtend a smaller
   // screen width. The contact centre remains pinned as the crack opens.
   back.clearRect(0,0,size,size);
   const bands=16,volume=type==='fault',anchor=volume?.64:placements[type][1];
   const floorHeight=volume?.49:1,groundTop=volume?placements.fault[1]-anchor*floorHeight:0;
   for(let i=0;i<bands;i++){
    const top=Math.round(i*size/bands),bottom=Math.round((i+1)*size/bands);
    const w=size*(1+.27*((i+.5)/bands-anchor));
    const y=Math.round(size*groundTop+top*floorHeight),end=Math.round(size*groundTop+bottom*floorHeight);
    if(end>y)back.drawImage(front.canvas,0,top,size,bottom-top,(size-w)/2,y,w,end-y);
   }
   back.restore();
   front.clearRect(0,0,size,size);return;
  }
  back.globalCompositeOperation='copy';back.drawImage(front.canvas,0,0);back.restore();
  applyMask(front,size,type,'destination-in');
  applyMask(back,size,type,'destination-out');
 }
 // The view is side-on above the fault. Dust and stones keep their height while
 // the geological painting alone is projected into the horizontal ground plane.
 function dustLobe(ctx,sheet,t,size,x,y,width,height,opacity,flip){
  if(t<0||t>=1||!sheet?.naturalWidth)return;
  const unit=sheet.naturalWidth/4,phase=t*11,cel=Math.floor(phase),mix=phase-cel;
  ctx.save();ctx.translate(x*size,y*size);ctx.scale(flip?-1:1,1);
  for(let i=0;i<(mix>0?2:1);i++){
   const frame=cel+i;ctx.globalAlpha=opacity*(i?mix:1-mix);
   ctx.drawImage(sheet,frame%4*unit,Math.floor(frame/4)*unit,unit,unit,
    -width*size*.5,-height*size*.84,width*size,height*size);
  }
  ctx.restore();
 }
 function ejecta(front,back,sheet,material,id,t,size,variant=0,facing=0){
  if(kind(id)!=='fault'||!front||!back)return;
  const flip=facing?facing>0:(variant&1)!==0,side=facing||(flip?-1:1),wave=id===23;
  // Two different depths and launch times let the body interrupt the back
  // plume while only the smaller near jet crosses the outside of its feet.
  const backX=facing?.5+side*(wave?.13:.065):.5-side*(wave?.18:.105);
  dustLobe(back,sheet,(t-.035)/.965,size,backX,.775,
   wave?.80:.94,wave?.76:.94,1,flip);
  dustLobe(front,sheet,(t-(wave?.21:.12))/(wave?.79:.88),size,.5+side*.245,.824,
   wave?.42:.51,wave?.36:.46,.94,!flip);
  if(!material?.naturalWidth)return;
  const unit=material.naturalWidth/3;
  for(const [start,span,near,sideways,reach,apex,diameter,spin] of [
   [.10,.67,false,-1,.35,.49,.089,-3.2],[.15,.68,true,1,.365,.38,.087,3.7],
   [.20,.66,true,-1,.30,.27,.067,-4.1],[.26,.63,false,1,.23,.51,.053,4.6]]){
   const u=(t-start)/span;if(u<=0||u>=1)continue;
   const x=size*(.5+side*sideways*(.045+reach*u)),landing=size*((near?.81:.77)+(near?.10:-.035)*u);
   const h=size*apex*4*u*(1-u)*(wave?.83:1),d=size*diameter*(1-.12*u);
   const opacity=Math.min(1,u*12,(1-u)*9);
   back.save();back.globalAlpha=.27*opacity*(1-.65*Math.sin(Math.PI*u));
   back.drawImage(material,unit,0,unit,unit,x-d*.53,landing-d*.11,d*1.06,d*.22);back.restore();
   const face=near?front:back;
   face.save();face.translate(x,landing-h);face.rotate(side*spin*u);face.globalAlpha=opacity;
   face.drawImage(material,unit,0,unit,unit,-d/2,-d/2,d,d);face.restore();
  }
 }
 // The protected edge is measured from the moving caster in battlefield space.
 // Feather toward the victim so a lunge never reveals a rectangular sprite cut.
 function excludeCaster(front,back,size,edge,facing){
  const feather=.12;
  if(facing>0?edge<=-feather:edge>=1+feather)return;
  for(const ctx of [front,back]){
   if(!ctx)continue;
   if(facing>0?edge>=1:edge<=0){ctx.clearRect(0,0,size,size);continue}
   const gradient=ctx.createLinearGradient(edge*size,0,(edge+facing*feather)*size,0);
   gradient.addColorStop(0,'transparent');gradient.addColorStop(1,'#000');
   ctx.save();ctx.globalAlpha=1;ctx.globalCompositeOperation='destination-in';ctx.fillStyle=gradient;
   ctx.fillRect(0,0,size,size);ctx.restore();
  }
 }
 const loose={2:1,23:1,41:1,43:1,50:1,13:2,33:2,52:2,55:2,58:2,15:3,32:3,53:3,36:4,38:7};
 function chips(ctx,im,id,t,x,y,w,echo=false){
  if(!im?.naturalWidth||!Object.hasOwn(loose,id)||echo)return;
  const index=loose[id],unit=im.naturalWidth/3,materialX=index%3*unit,materialY=Math.floor(index/3)*unit;
  for(let i=0;i<2;i++){
   const u=(t-(i?.27:.15))/(i?.73:.85);
   if(u<=0||u>=1)continue;
   const side=i?1:-1,near=w*(.018+.067*u),along=side*w*(.08+.21*u);
   const altitude=w*(i?.072:.104)*4*u*(1-u),sz=w*(i?.040:.054)*(1-.22*u);
   ctx.save();ctx.translate(x+along,y+near-altitude);ctx.rotate(side*(.21+2.3*u+id*.13));
   ctx.globalAlpha*=Math.min(1,u*10,(1-u)*5)*.84;
   ctx.drawImage(im,materialX,materialY,unit,unit,-sz*.5,-sz*.5,sz,sz);ctx.restore();
  }
 }
 return {kind,onGround,atCaster,launchOnGround,placement,root,display,shellBox,shellCel,split,chips,ejecta,excludeCaster};
})();

