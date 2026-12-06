'use strict';
// Player skills use 12 registered contact cels. Generic 16-cel paintings can
// still pass through the optional Unity sprite camera.
const combatEffects=(()=>{
 const basic={warrior:'steel',shadow:'knife',paladin:'hammer',mage:'emberHit',archer:'contact'};
 // Registration of the painted contact in a 160px cel, in texture coordinates.
 const pivots={snare:[.50,.69],fire:[.46,.80],ice:[.45,.77],earth:[.49,.71],poison:[.48,.79],
  bolt:[.43,.83],heal:[.50,.85],ward:[.50,.79],mist:[.59,.77],vortex:[.51,.50],cross:[.54,.61],
  slash:[.94,.39],wind:[.92,.52],lance:[.83,.84],phoenix:[.06,.74]};
 const ground=impactDepth.onGround;
 const images=new Map(),active=new Map(),pools=new WeakMap();
 let timer=0,guard=0;
 const clamp=t=>Math.max(0,Math.min(1,t));
 function image(name){
  if(!images.has(name)){
   const im=new Image();im.decoding='async';im.src='./assets/skill-motion/'+name+'.webp';images.set(name,im);
  }
  return images.get(name);
 }
 // Skill contacts use a 4 by 3 atlas. Skin accents share one 12 by 8 atlas per profession.
 const films=new Map(),skinSheets=new Map();
 const fragments=new Image();fragments.src='./assets/skill-impacts/materials.webp?paint=2';
 const poster=new Image();poster.src='./assets/skill-impacts/contacts.webp?paint=2';
 let ripple=null,ripplePoster=null;
 function filmImage(name){
  const im=new Image();im.decoding='async';im.celCount=12;
  im.src='./assets/skill-impacts/'+name+'.webp?paint=2';
  return im;
 }
 const earthEjecta=filmImage('earth-ejecta');
 function skinImage(job){
  if(!skinSheets.has(job))skinSheets.set(job,filmImage('skin-'+job));
  return skinSheets.get(job);
 }
 function skinRow(outfit){
  if(outfit==='event')return 6;
  if(outfit==='season2')return 7;
  return Math.max(0,Math.min(5,Number(outfit)||0));
 }
 function loadRipple(){
  if(!ripple){
   ripple=filmImage(PIERCE_RIPPLE_FILM[0]);
   ripplePoster=new Image();ripplePoster.src='./assets/skill-impacts/pierce-pressure-poster.webp?paint=2';
  }
  return ripple;
 }
 function load(id){
  const spec=SKILL_IMPACTS[id];if(!spec)return;
  if(id===18)loadRipple();
  const owner=skillOwnerIndex(id);
  if(owner===4)archerFlight.texture(id);else spellTrails.preload(id);
  skinImage(CLASSES[owner].id);
  const im=films.get(id)||filmImage(spec[0]);
  films.delete(id);films.set(id,im);
  if(films.size>12)films.delete(films.keys().next().value);
  return im;
 }
 function enabled(){return !!s?.effects&&!s.powerSaving&&!document.hidden}
 // fix13p: each painting is drawn for a normal monster about 27% of the field wide. A bigger or smaller target (a region
 // or dungeon boss, a monster shrunk on a short phone, the knight for self-cast skills) scales the painting by its own width.
 function fitTarget(size,targetWidth,fieldWidth,ref=.27){
  if(!(targetWidth>0)||!(fieldWidth>0)||!(size>0))return size;
  const r=Math.max(.55,Math.min(2.1,targetWidth/(fieldWidth*ref)));
  return Math.min(fieldWidth*.92,size*r);
 }
 function extent(id,width,secondary=false){return secondary?Math.min(115,Math.max(59,width*PIERCE_RIPPLE_FILM[1])):Math.min(315,Math.max(75,width*SKILL_IMPACTS[id][1]))}
 function duration(id,job,echo=false,factor=1){
  if(id<0)return (job==='archer'?145:195)*factor;
  const scaled=SKILL_IMPACTS[id][2]*Math.max(.75,Math.min(1,factor));
  return echo?Math.max(215,scaled*.77):Math.max(290,scaled);
 }
 function drawCel(ctx,im,frame,x,y,w,h,id){
  const grid=4,unit=im.naturalWidth/grid;
  // The Unity sprite camera knows only the 4x4 sheets.
  const source=id!==undefined?impactDepth.display(im,id):im.celCount!==12&&window.NebulaEnemyUnity?.heroReady()&&window.NebulaHeroUnity?.scheduleCel(im,frame)||im;
  ctx.drawImage(source,frame%grid*unit,Math.floor(frame/grid)*unit,unit,unit,x,y,w,h);
 }
 // The wind-up samples the same painting as contact, without a second decoded texture.
 function approach(ctx,id,cel,x,y,w,h,px,py,angle,alpha){
  const im=films.get(id)||load(id);
  if(!im?.naturalWidth&&!poster.naturalWidth)return;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=alpha;
  if(im?.naturalWidth){
   const frame=Math.max(0,Math.min(11,Math.floor(cel))),tip=impactDepth.root(id,frame);
   drawCel(ctx,im,frame,-(tip?.[0]??px)*w,-(tip?.[1]??py)*h,w,h,id);
  }else{
   const u=poster.naturalWidth/8;
   ctx.drawImage(poster,(id%8)*u,Math.floor(id/8)*u,u,u,-px*w,-py*h,w,h);
  }
  ctx.restore();
 }
 function cell(ctx,name,t,x,y,w,h=w,angle=0,opacity=1){
  if(t<0||t>=1||opacity<=0)return false;
  const im=image(name);if(!im.naturalWidth)return false;
  const frame=Math.min(15,Math.floor(t*16));
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=opacity;
  drawCel(ctx,im,frame,-w/2,-h/2,w,h);ctx.restore();return true;
 }
 function flecks(ctx,t,x,y,size,angle,hard){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.lineCap='round';
  const spread=1-(1-t)**2;
  for(let i=0;i<3;i++){
   const rad=[-1.02,-.35,.72][i],dist=size*(.05+spread*(i===1?.29:.39)),end=dist+size*(1-t)*(.16-.025*i);
   ctx.strokeStyle=hard&&i===0?'#eadbc0':i===1?'#bda88a':'#8b7561';ctx.lineWidth=Math.max(.65,size*.045*(1-.6*t));ctx.globalAlpha=(1-t)*.9;
   ctx.beginPath();ctx.moveTo(Math.cos(rad)*dist,Math.sin(rad)*dist+size*.10*t*t);
   ctx.lineTo(Math.cos(rad)*end,Math.sin(rad)*end+size*.10*t*t);ctx.stroke();
  }
  ctx.restore();
 }
 const colors={steel:['#e3e0d6','#928f89'],knife:['#d5cedf','#8e819d'],hammer:['#f3d191','#a48764'],
  emberHit:['#ffda9f','#c76535']};
 function smallHit(ctx,type,t,x,y,size,heading){
  if(type==='contact'){flecks(ctx,t,x,y,size,heading,false);return}
  const [light,shade]=colors[type],u=1-(1-t)**2;
  const n=type==='knife'?3:type==='hammer'?6:4;
  ctx.save();ctx.translate(x,y);ctx.rotate(heading);ctx.lineCap='round';
  for(let i=0;i<n;i++){
   const dir=-1.53+2.75*i/(n-1),r=size*u*(.22+.06*(i%3)),end=r+size*(1-t)*(type==='knife'?.20:.11);
   const drop=size*t*t*(type==='hammer'?.22:type==='emberHit'?-.15:.07);
   ctx.strokeStyle=i%2?shade:light;ctx.globalAlpha=(1-t)**1.35;ctx.lineWidth=Math.max(.7,size*(type==='hammer'?.052:.032)*(1-t*.6));
   ctx.beginPath();ctx.moveTo(r*Math.cos(dir),r*Math.sin(dir)+drop);ctx.lineTo(end*Math.cos(dir),end*Math.sin(dir)+drop);ctx.stroke();
  }
  ctx.restore();
 }
 function registered(ctx,name,t,x,y,extent,angle,alpha){
  if(t<0||t>=1)return;
  const [px,py]=pivots[name]||[.5,.5],dx=(.5-px)*extent,dy=(.5-py)*extent;
  const c=Math.cos(angle),s=Math.sin(angle);
  cell(ctx,name,t,x+dx*c-dy*s,y+dx*s+dy*c,extent,extent,angle,alpha);
 }
 function paint(ctx,o,t,size){
  const main=o.main,x=size*o.pivot[0],y=size*o.pivot[1];
  if(main==='tusk'){
   approach(ctx,20,t*11,x,y,size*.72,size*.55,.50,.57,-.17,1);return;
  }
  if(colors[main]||main==='contact'){smallHit(ctx,main,t,x,y,size*.78,o.heading||0);return}
  const angle=o.angle||0,unit=size*.78,scale=.88+.12*(1-(1-t)**2);
  registered(ctx,main,t,x,y,unit*scale,angle,1);
  if(o.accent)registered(ctx,o.accent,(t-.20)/.80,x,y,unit*.43,angle,.60);
 }
 function finish(n){
  const item=active.get(n);if(!item)return;
  active.delete(n);item.canvas.hidden=true;if(item.back)item.back.hidden=true;n.style.backgroundImage='';n.style.backgroundColor='';
  if(item.own)n.hidden=true;
 }
 // Echoes share the same target canvas. The first stroke always gets to finish;
 // the newest follow-through is composited over it at its own contact time.
 function filmStroke(o,t,strength,echo){
  const {ctx,size,pivot,still}=o;
  const phase=still?(o.secondary?4:SKILL_IMPACTS[o.id][8]):Math.min(11,t*11),frame=Math.floor(phase);
  const x=size*pivot[0],y=size*pivot[1];
  ctx.save();ctx.translate(x,y);
  if(echo&&!still){if(!ground(o.id))ctx.rotate(echo%2?-.09:.09);ctx.scale(.88,.88)}
  ctx.globalAlpha=strength;
  if(o.film.complete&&o.film.naturalWidth){
   const mix=phase-frame;
   ctx.globalAlpha=strength*(1-mix);
   const draw=f=>{
    const root=!o.secondary&&impactDepth.root(o.id,f);
    drawCel(ctx,o.film,f,root?-size*root[0]:-x,root?-size*root[1]:-y,size,size,o.id);
   };
   draw(frame);
   if(mix>0){
    // Add premultiplied samples so the silhouette keeps its brightness between cels.
    ctx.globalCompositeOperation='lighter';ctx.globalAlpha=strength*mix;
    draw(frame+1);
   }
  }else if(o.secondary&&ripplePoster?.naturalWidth){
   ctx.drawImage(ripplePoster,-x,-y,size,size);
  }else if(!o.secondary&&poster.naturalWidth){
   const scale=still?1:.86+.17*Math.sin(Math.min(1,t*1.5)*Math.PI*.5);
   ctx.scale(scale,scale);ctx.globalAlpha=strength*(still?1:Math.min(1,(1-t)*3));
   const cell=poster.naturalWidth/8;
   if(o.id===35)impactDepth.shellCel(ctx,poster,(o.id%8)*cell,Math.floor(o.id/8)*cell,cell,SKILL_IMPACTS[35][8],-x,-y,size);
   else ctx.drawImage(poster,(o.id%8)*cell,Math.floor(o.id/8)*cell,cell,cell,-x,-y,size,size);
  }
  ctx.restore();
 }
 function foreground(o,t,strength){
  const {ctx,size,pivot,still}=o,x=size*pivot[0],y=size*pivot[1];
  const phase=still?(o.secondary?4:SKILL_IMPACTS[o.id][8]):Math.min(11,t*11),frame=Math.floor(phase),mix=phase-frame;
  ctx.save();ctx.translate(x,y);
   if(o.skin?.naturalWidth){
    // Both planes sample the same fractional contact clock, even after a skipped RAF.
    const unit=o.skin.naturalWidth/12,w=size*.5;
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=strength*.82*(1-mix);
    ctx.drawImage(o.skin,frame*unit,o.skinRow*unit,unit,unit,-w/2,-w*49/96,w,w);
    if(mix>0){
     ctx.globalCompositeOperation='lighter';ctx.globalAlpha=strength*.82*mix;
     ctx.drawImage(o.skin,(frame+1)*unit,o.skinRow*unit,unit,unit,-w/2,-w*49/96,w,w);
    }
   }
  ctx.restore();
  if(o.back&&o.feet&&o.depth!=='fault')impactDepth.chips(ctx,fragments,o.id,phase/11,x,y,size);
 }
 function mountRear(n,host,size,ctx,style){
  if(!host||!style)return null;
  let back=n._rearSurface;
  if(!back){back=document.createElement('canvas');back.className='impact-rear-cel';n._rearSurface=back}
  if(back.parentNode!==host)host.appendChild(back);
  if(back.width!==size||back.height!==size)back.width=back.height=size;
  back.hidden=false;back.style.zIndex=String(Math.max(0,Math.round(parseFloat(n.style.top)||0)));
  for(const name of ['left','top','width','height','transform','transformOrigin'])back.style[name]=n.style[name];
  back.dataset.skill=n.dataset.skill;
  if(!ctx){
   for(const name of ['backgroundImage','backgroundSize','backgroundPosition'])back.style[name]=n.style[name];
   n.style.backgroundImage='';
  }
  return back;
 }
 function casterPoint(actor){
  const b=$('battle').getBoundingClientRect(),r=actor.getBoundingClientRect(),scale=$('battle').clientWidth/b.width||1;
  return {x:(r.left-b.left+r.width*.5)*scale,y:(r.top-b.top+r.height*.76)*scale};
 }
 function fieldShell(actor){
  const body=SKIN_RIGS[s.classId+'-'+outfitRigRank()]?.body?.[0]||[0,0,258,430,127,45];
  const [, ,w,h,l,t]=body;
  const corners=rangedCombat.paintedPoints(actor,[[l,t],[l+w,t],[l,t+h],[l+w,t+h]]);
  const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y),top=Math.min(...ys),bottom=Math.max(...ys);
  return impactDepth.shellBox((Math.min(...xs)+Math.max(...xs))/2,bottom,Math.max(...xs)-Math.min(...xs),bottom-top);
 }
 function faultEdge(item,host,positions){
  const owner=item.faultCaster;if(!owner)return null;
  let footprint=positions.get(owner)?.footprint;
  if(!footprint){
   if(typeof owner==='function')footprint=owner();
   else{
    const h=host.getBoundingClientRect(),r=owner.getBoundingClientRect(),k=host.clientWidth/h.width||1;
    footprint={x:(r.left+r.width*.5-h.left)*k,radius:(owner.offsetWidth||r.width*k)*.20+3};
   }
   const marks=positions.get(owner)||{};marks.footprint=footprint;positions.set(owner,marks);
  }
  item.facing||=item.x>=footprint.x?1:-1;
  const edge=footprint.x+item.facing*footprint.radius;
  return item.pivot[0]+(edge-item.x)/item.cssSize;
 }
 function drawItem(n,item,now,positions){
  if(n.hidden||n.isConnected===false||item.back?.isConnected===false||!enabled()||(!item.film&&!motionAllowed())||
   (item.encounter&&(activeScreen!=='home'||view||!sameEncounter(item.encounter)))){finish(n);return}
  if(now<item.start)return;
  const elapsed=now-item.start,echoes=item.beats||[];
  if(elapsed>=item.duration&&echoes.every(b=>now>=b.start+b.duration)){finish(n);return}
  const actor=item.follow;
  if(item.shellAt){
   const shell=item.shellAt();
   for(const layer of [n,item.back]){
    if(!layer)continue;
    layer.style.left=shell.x+'px';layer.style.top=shell.y+'px';
    layer.style.width=shell.width+'px';layer.style.height=shell.height+'px';
   }
  }else if(actor&&(!item.feet||item.depth==='bolt')){
   if(actor.dataset.wave!==item.wave||actor.dataset.art!==item.art||actor.hidden||actor.dataset.dying){
    item.follow=null; // Finish a killing blow at its last world position.
   }else{
    let marks=positions.get(actor);if(!marks){marks={};positions.set(actor,marks)}
    const pos=marks[item.feet]||=(item.self?casterPoint(actor):rangedCombat.hitPoint(actor,item.feet));
    n.style.left=pos.x+'px';n.style.top=pos.y+'px';
    if(item.back){item.back.style.left=n.style.left;item.back.style.top=n.style.top}
   }
  }
  const edge=item.depth==='fault'?faultEdge(item,n.parentNode,positions):null;
  if(!item.ctx){
   if(edge!==null){
    const inset=Math.max(0,Math.min(100,100*(item.facing>0?edge:1-edge)));
    (item.back||n).style.clipPath=item.facing>0?'inset(0 0 0 '+inset+'%)':'inset(0 '+inset+'% 0 0)';
   }
   return;
  }
  const {ctx,size}=item;ctx.clearRect(0,0,size,size);
  if(!item.film){paint(ctx,item,elapsed/item.duration,size);return}
  const beat=echoes.filter(b=>now>=b.start&&now<b.start+b.duration).at(-1);
  if(elapsed<item.duration)filmStroke(item,elapsed/item.duration,beat ? .70 : 1,0);
  if(beat)filmStroke(item,(now-beat.start)/beat.duration,.80,beat.ordinal);
  if(item.backCtx)impactDepth.split(ctx,item.backCtx,size,item.depth);
  if(item.backCtx&&item.depth==='fault'){
   const phase=item.still?SKILL_IMPACTS[item.id][8]/11:beat?(now-beat.start)/beat.duration:elapsed/item.duration;
   impactDepth.ejecta(ctx,item.backCtx,earthEjecta,fragments,item.id,phase,size,item.variant,item.facing);
  }
  if(elapsed<item.duration)foreground(item,elapsed/item.duration,1);
  if(edge!==null)impactDepth.excludeCaster(ctx,item.backCtx,size,edge,item.facing);
 }
 function wake(){
  if(timer||!active.size)return;
  timer=enemyUnity.requestFrame(frame);
  // A WebGL warm-up or a suspended compositor can skip the queued callback.
  // Keep advancing the same contact clock until native/browser frames resume.
  guard=setTimeout(()=>{if(timer)enemyUnity.cancelFrame(timer);frame(performance.now())},52);
 }
 function frame(now){
  clearTimeout(guard);guard=0;timer=0;const positions=new Map();
  for(const [n,item] of active)drawItem(n,item,now,positions);
  wake();
 }
 function attach(n,o,own=false){
  finish(n);
  const film=o.secondary?loadRipple():o.id>=0&&!o.type?load(o.id):null;
  const spec=o.secondary?PIERCE_RIPPLE_FILM:SKILL_IMPACTS[o.id];
  n.className='motion-contact'+(film?' skill-contact':'');
  const main=o.type||(film?spec[0]:basic[o.job]||'contact');
  const [px,py]=pivots[main]||[.5,.5];
  const a=o.angle||0,c=Math.cos(a),sin=Math.sin(a);
  const layered=film&&o.rearHost?.classList?.contains('impact-rear');
  const depth=o.secondary?'pierce':impactDepth.kind(o.id);
  const [heightRatio,depthPivot]=layered?impactDepth.placement(depth):[1,spec?.[4]];
  const pivot=film?(!o.secondary&&impactDepth.root(o.id,spec[8])||[spec[3],depthPivot]):[.5+.78*((px-.5)*c-(py-.5)*sin),.5+.78*((px-.5)*sin+(py-.5)*c)];
  n.style.transformOrigin=(pivot[0]*100)+'% '+(pivot[1]*100)+'%';
  n.style.transform='translate('+(-100*pivot[0])+'%,'+(-100*pivot[1])+'%)'+(o.id===18?' rotate('+(o.heading||0)+'rad)':'');
  if(n.dataset){n.dataset.skill=String(o.id);n.dataset.effect=main}
  n.style.width=o.size+'px';n.style.height=(o.size*heightRatio)+'px';n.style.left=o.x+'px';n.style.top=o.y+'px';n.hidden=false;
  let canvas=n._contactCanvas;
  if(!canvas){canvas=document.createElement('canvas');n._contactCanvas=canvas;n.appendChild(canvas)}
  const context=canvas.getContext?.('2d'),ctx=context?.drawImage?context:null;
  const size=Math.max(24,Math.min(film?640:192,Math.round(o.size*Math.min(film?2.5:1.5,window.devicePixelRatio||1))));
  if(canvas.width!==size||canvas.height!==size)canvas.width=canvas.height=size;
  canvas.hidden=!ctx;
  if(!ctx){
   if(film){
    n.style.backgroundImage='url('+(o.secondary?ripplePoster:poster).src+')';n.style.backgroundSize=o.secondary?'contain':'800% 800%';
    n.style.backgroundPosition=o.secondary?'center':(o.id%8*100/7)+'% '+(Math.floor(o.id/8)*100/7)+'%';
   }else n.style.backgroundImage='radial-gradient(ellipse,#ffdfaf,transparent 55%)';
  }
  const back=mountRear(n,o.rearHost,size,ctx,layered);
  n.style.clipPath='';if(back)back.style.clipPath='';
  if(o.type==='tusk')load(20);
  else if(o.type){image(o.type);if(o.accent)image(o.accent)}
  const now=performance.now(),still=!!film&&!motionAllowed();
  const encounter=n.parentNode===$('classFx')?combatEncounter():null;
  const outfit=o.outfit??(film&&o.job===s?.classId?outfitRigRank():0);
  const skin=film&&!o.secondary?skinImage(o.job):null;
  const item={...o,main,pivot,film,depth,back,cssSize:o.size,facing:0,variant:Math.round(o.x/37),backCtx:ctx&&back?.getContext('2d'),skin,skinRow:skinRow(outfit),still,beats:[],encounter,wave:o.follow?.dataset.wave,art:o.follow?.dataset.art,own,ctx,size,canvas,
   duration:still?265:o.duration,start:now+(o.delay||0)};
  active.set(n,item);drawItem(n,item,now,new Map());
  wake();
 }
 function emit(host,o){
  if(!host||!enabled()||o.id<0&&!motionAllowed())return;
  if(impactDepth.kind(o.id)==='fault'&&(o.self||o.follow?.id==='heroActor'))return;
  let pool=pools.get(host);if(!pool){pool=[];pools.set(host,pool)}
  if(o.echo&&o.id>=0){
   for(const n of pool){
    const item=active.get(n);
    if(item?.encounter&&!sameEncounter(item.encounter)){finish(n);continue}
    if(item&&item.id===o.id&&item.group===o.group&&item.anchor===o.anchor){
     if(!item.still)item.beats.push({start:performance.now()+(o.delay||0),duration:o.duration,ordinal:o.ordinal||1});
     return;
    }
   }
  }
  let n=pool.find(n=>!active.has(n));
  if(!n&&pool.length<(o.follow?8:12)){n=document.createElement('div');n.setAttribute('aria-hidden','true');host.appendChild(n);pool.push(n)}
  if(!n){
   const priority=v=>v.player===false?0:v.id<0?1:2;
   n=pool.reduce((a,b)=>{const x=active.get(a),y=active.get(b);return priority(x)!==priority(y)?(priority(x)<priority(y)?a:b):(x.start<=y.start?a:b)});
   if(priority(o)<priority(active.get(n)))return;
  }
  if(n.parentNode!==host)host.appendChild(n);
  attach(n,o,true);
 }
 function counts(host){const pool=pools.get(host)||[];return {total:pool.length,playing:pool.filter(n=>active.has(n)).length}}
 function clear(host){for(const [n] of active)if(n.parentNode===host)finish(n)}
 return {counts,casterPoint,fieldShell,emit,clear,cell,registered,load,approach,duration,extent,fitTarget,enabled,ground};
})();
