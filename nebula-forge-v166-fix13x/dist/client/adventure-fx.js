'use strict';

// All coordinates are CSS pixels in the battle viewport. Hits only originate from combat.
const adventureFx = (() => {
 const materials = {
  iron:   {hot:'#fff2c5',rim:'#eaa15c',rgb:[1,.54,.20]},
  blade:  {hot:'#effaff',rim:'#a6c2c8',rgb:[.62,.78,.85]},
  shade:  {hot:'#efe4ff',rim:'#ac78d2',rgb:[.59,.31,.91]},
  holy:   {hot:'#fffae1',rim:'#e3b25a',rgb:[1,.75,.32]},
  ember:  {hot:'#fff3b4',rim:'#f78235',rgb:[1,.33,.062]},
  frost:  {hot:'#efffff',rim:'#86dcf2',rgb:[.23,.71,1]},
  storm:  {hot:'#f6f4ff',rim:'#a5a1f5',rgb:[.49,.44,1]},
  venom:  {hot:'#ecf3bd',rim:'#a5c65d',rgb:[.51,.72,.20]},
  earth:  {hot:'#f5dbb9',rim:'#9f8669',rgb:[.71,.54,.33]}
 };
 const spells = {arrow:'blade',pierce:'frost',rain:'blade',feather:'blade',lunar:'frost',
  ember:'ember',fire:'ember',cinder:'ember',comet:'frost',ice:'frost',light:'holy',lightning:'storm',
  storm:'storm',spectral:'shade',dagger:'shade',venom:'venom',spore:'earth',seed:'venom',stone:'earth'};
 const arcs = {arrow:.025,pierce:.008,rain:.32,ember:.075,fire:.075,ice:.06,storm:.035,lightning:.035,
  comet:.36,venom:.21,spore:.24,seed:.18,spectral:.12,lunar:.115,light:.025,feather:.13,cinder:.16,dagger:.055,stone:.24};
 const textures = {}, brushes = new Map(), shots = new Map();
 const heroFlash = {normal:{life:110,heft:.60},strong:{life:200,heft:1.65}};
 const contactTextures = {iron:'gold',holy:'gold',blade:'frost',frost:'frost',ember:'fire',storm:'plasma',shade:'plasma',venom:'mist',earth:'dust'};
 const particles = [], flashes = [], lightsView = [], dissolves = [];
 let dissolveCanvas;
 const TAU = Math.PI*2, bound = (n,lo,hi)=>Math.min(hi,Math.max(lo,n));
 const unit = n=>bound(n,0,1), rand = (lo,hi)=>lo+Math.random()*(hi-lo);
 const valid = p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
 const cssScale = n=>bound(Number.isFinite(n)?n:1,.35,2.5);
 const clock = ()=>performance.now();
 let surface = null,canvas = null,ctx = null,observer = null,width = 0,height = 0,dpr = 1;
 let raf = 0,lastPainted = false,available = false;
 let serial = 0;
 const docVisible = ()=>typeof document!=='undefined'&&!document.hidden;
 function visible(){
  return available&&docVisible()&&(typeof motionAllowed!=='function'||motionAllowed())&&
   (typeof activeScreen==='undefined'||activeScreen==='home')&&(typeof view==='undefined'||!view);
 }
 function resize(){
  const w=surface.clientWidth,h=surface.clientHeight;
  const density=Math.max(1,Math.min(1.65,window.devicePixelRatio||1));
  if(w===width&&h===height&&dpr===density)return;
  width=w;height=h;dpr=density;
  canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));
  ctx.setTransform(dpr,0,0,dpr,0,0);
 }
 function init(host){
  if(host===surface&&available)return true;
  if(!host||typeof document==='undefined'||typeof HTMLCanvasElement==='undefined')return false;
  const target=document.createElement('canvas'),context=target.getContext('2d',{alpha:true});
  if(!context||!['createRadialGradient','createLinearGradient','drawImage','setTransform','quadraticCurveTo','save'].every(k=>typeof context[k]==='function'))return false;
  clear();observer?.disconnect();canvas?.remove();
  surface=host;canvas=target;ctx=context;available=true;width=height=0;
  canvas.setAttribute('aria-hidden','true');canvas.className='adventure-fx-layer';
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:16;pointer-events:none;contain:strict';
  host.appendChild(canvas);resize();
  if(typeof ResizeObserver==='function'){observer=new ResizeObserver(resize);observer.observe(host)}
  for(const name of ['dust','fire','frost','plasma','gold','mist','arrow','dagger','pod','shard','defeat-mask']){
   if(textures[name])continue;
   const image=new Image();image.decoding='async';image.src='./assets/adventure-fx/'+name+'.webp';textures[name]=image;
  }
  for(const name of ['dust','embers']){
   const img=new Image();img.decoding='async';img.src='./assets/boss-fx/'+name+'.webp';textures['defeat-'+name]=img;
  }
  return true;
 }
 function clear(){
  if(raf)cancelAnimationFrame(raf);raf=0;
  particles.length=flashes.length=lightsView.length=dissolves.length=0;shots.clear();
  if(lastPainted&&ctx)ctx.clearRect(0,0,width,height);
  lastPainted=false;
 }
 function wake(){if(!raf)raf=requestAnimationFrame(loop)}
 function loop(now){raf=0;tick(now);if(particles.length||flashes.length||shots.size||dissolves.length)wake()}
 function lightBrush(key){
  if(brushes.has(key))return brushes.get(key);
  const c=document.createElement('canvas');c.width=c.height=80;const g=c.getContext('2d');
  const p=materials[key],grad=g.createRadialGradient(40,40,0,40,40,40);
  grad.addColorStop(0,p.hot);grad.addColorStop(.10,p.rim+'f0');grad.addColorStop(.32,p.rim+'6b');
  grad.addColorStop(.68,p.rim+'16');grad.addColorStop(1,p.rim+'00');
  g.fillStyle=grad;g.fillRect(0,0,80,80);brushes.set(key,c);return c;
 }
 function glow(key,x,y,rx,ry,alpha){
  if(rx<.1||ry<.1||alpha<=0)return;
  ctx.globalAlpha=unit(alpha);ctx.drawImage(lightBrush(key),x-rx,y-ry,rx*2,ry*2);
 }
 function stamp(name,x,y,angle,w,h,alpha){
  const img=textures[name];if(!img?.complete||!img.naturalWidth||alpha<=0)return;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=unit(alpha);
  ctx.drawImage(img,-w/2,-h/2,w,h);ctx.restore();
 }
 function ink(points,paint,lineWidth,alpha){
  ctx.strokeStyle=paint;ctx.lineWidth=lineWidth;ctx.globalAlpha=unit(alpha);ctx.beginPath();
  ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);ctx.stroke();
 }
 function palette(job,effect,k){
  if(job==='enemy'&&Object.hasOwn(materials,effect))return effect;
  if(typeof SKILL_IMPACTS!=='undefined'&&SKILL_IMPACTS[k])return SKILL_IMPACTS[k][6];
  return {mage:'ember',paladin:'holy',shadow:'shade'}[job]||(effect==='quake'?'earth':'blade');
 }
 function addParticle(p){if(particles.length>=128)particles.shift();p.born=clock();particles.push(p)}
 // Capture CSS coordinates while the defeated actor is still in its lane.
 function deathAnchor(node){
  if(!visible()||!node||!surface)return null;
  const base=surface.getBoundingClientRect(),r=node.getBoundingClientRect();
  if(!r.width||!r.height||!base.width)return null;
  const unit=surface.clientWidth/base.width;
  const box={node,wave:node.dataset?.wave,left:(r.left-base.left)*unit,top:(r.top-base.top)*unit,width:r.width*unit,height:r.height*unit};
  const painted=node.querySelector('canvas.actor-cel:not([hidden])');
  if(painted?.width&&textures['defeat-mask']?.naturalWidth){
   const still=document.createElement('canvas');still.width=still.height=192;
   still.getContext('2d').drawImage(painted,0,0,192,192);
   box.still=still;
   box.padded=painted.classList.contains('boss-technique-cel')?1.25:1;
  }
  return box;
 }
 function actorReplaced(box){return box?.node&&box.node.dataset?.wave!==box.wave}
 function defeat(box,region,material,boss=false){
  if(!box||actorReplaced(box)||!visible())return;
  if(box.still){
   if(dissolves.length>=4)dissolves.shift();
   dissolves.push({box,born:clock(),duration:boss?650:465});
  }
  const size=bound(box.width,65,205),x=box.left+box.width*.50,floor=box.top+box.height*.88;
  const y=floor-size*.31;
  const color=['blade','venom','earth','venom','ember','frost','shade','iron','holy','storm'][region]||'blade';
  const solid=material==='hard'||material==='wood'||material==='steel',n=boss?11:6;
  for(let i=0;i<n;i++){
   const side=i%2?1:-1,delta=side*rand(.04,.19)*size;
   const chip=solid&&i%3!==0;
   addParticle({departure:box,kind:chip?'chip':'mote',key:color,x:x+delta,y:y+rand(-.13,.15)*size,
    vx:side*rand(.18,.55)*size,vy:-rand(.16,.46)*size,grav:(chip?2.7:-.19)*size,
    drag:chip?1.55:1.85,age:0,life:rand(.41,.70),floor,angle:rand(-2,2),spin:rand(-4,4),
    bounce:0,sz:rand(.012,.027)*size,wood:material==='wood',sc:1});
  }
  // Two low, asymmetric dust plumes settle as the last motes rise past the silhouette.
  for(const side of [-1,1]){
   addParticle({departure:box,kind:'dust',texture:'defeat-dust',x:x+side*.075*size,y:floor-size*.10,
    vx:side*size*rand(.12,.24),vy:-size*.037,grav:-size*.035,drag:1.7,age:0,
    life:boss?.72:.52,floor,sz:size*(boss?.58:.50),angle:side*.13,spin:side*.12,opacity:solid?.77:.57,sc:1});
  }
  if(region===4||region===7){
   addParticle({departure:box,kind:'dust',texture:'defeat-embers',x,y:y+size*.08,vx:0,vy:-size*.16,grav:0,drag:1.2,age:0,
    life:.58,floor,sz:size*.53,angle:0,spin:.18,opacity:.76,sc:1});
  }
  wake();
 }
 function drawDissolve(d,now){
  const dt=unit((now-d.born)/d.duration),{box}=d,cell=96;
  const settle=unit((dt-.12)/.88),frame=Math.round(settle*23),sx=cell*(frame%6),sy=cell*Math.floor(frame/6);
  if(!dissolveCanvas){dissolveCanvas=document.createElement('canvas');dissolveCanvas.width=dissolveCanvas.height=192}
  const g=dissolveCanvas.getContext('2d'),mask=textures['defeat-mask'];
  g.clearRect(0,0,192,192);g.drawImage(box.still,0,0);
  g.globalCompositeOperation='source-atop';
  g.drawImage(mask,sx,sy+4*cell,cell,cell,0,0,192,192);
  g.globalCompositeOperation='destination-in';g.drawImage(mask,sx,sy,cell,cell,0,0,192,192);
  g.globalCompositeOperation='source-over';
  const size=box.width*box.padded;
  ctx.save();ctx.globalAlpha=1-dt*.16;ctx.globalCompositeOperation='source-over';
  ctx.translate(box.left+box.width*.5,box.top+box.height*.86+dt*dt*box.height*.04);
  ctx.rotate(.15*settle*(2-settle));ctx.drawImage(dissolveCanvas,-size*.5,-size*.5-box.height*.36,size,size);ctx.restore();
 }
 function impact({x,y,floorY,job='warrior',skillId=-1,effect,surface:hitSurface='body',critical=false,heavy=false,echo=false,scale=1,from,flashOnly=false}){
  if(!visible()||!Number.isFinite(x)||!Number.isFinite(y))return false;
  const sc=cssScale(scale),key=palette(job,effect??(typeof SKILL_RULES!=='undefined'?SKILL_RULES[skillId]?.effect:''),skillId);
  const steel=hitSurface==='steel',stone=hitSurface==='hard',wood=hitSurface==='wood';
  const floor=Math.max(y+2*sc,Number.isFinite(floorY)?floorY:y+35*sc);
  const heading=valid(from)?Math.atan2(y-from.y,x-from.x):-.18;
  const heft=(critical?1.24:1)*(heavy?1.2:1)*(echo?.63:1);
  const color=steel&&key==='blade'?'iron':key;
  const flash=job==='enemy'?{heft,life:echo?108:critical?204:154}:heroFlash[critical||heavy?'strong':'normal'];
  flashes.push({x,y,floor,key:color,sc,heft:flash.heft,t:clock(),life:flash.life,heading,flashOnly,paintedSkill:job!=='enemy'&&skillId>=0&&flashOnly});
  if(flashes.length>8)flashes.shift();
  // The skill's own contact film already supplies its sparks, splinters and elemental plume.
  if(flashOnly){wake();return true}
  const sparkCount=Math.round((steel?11:stone?7:wood?4:3)*heft);
  for(let i=0;i<sparkCount;i++){
   const fan=heading+(i%4===0?Math.PI:0)+rand(-.98,.92),speed=sc*rand(55,steel?235:158)*heft;
   const chip=stone||wood||key==='frost';
   addParticle({kind:chip?'chip':'spark',key:color,x,y,px:x,py:y,vx:speed*Math.cos(fan),vy:speed*Math.sin(fan)-rand(12,68)*sc,
    grav:(chip?365:240)*sc,drag:chip?1.55:2.5,age:0,life:rand(.23,.57),floor,
    sz:sc*rand(chip?1.25:.65,chip?3.6:1.36),angle:rand(0,TAU),spin:rand(-12,12),bounce:0,sc,wood});
  }
  const dustCount=(key==='earth'?5:stone||wood?3:1)+(heavy?1:0);
  for(let i=0;i<dustCount;i++){
   const atFloor=key==='earth',dir=(i%2?1:-1);
   addParticle({kind:'dust',x:x+rand(-3,3)*sc,y:atFloor?floor-2*sc:y,px:x,py:y,vx:atFloor?dir*rand(28,64)*sc:Math.cos(heading)*rand(18,44)*sc,
    vy:-rand(9,27)*sc,grav:-9*sc,drag:2.8,age:0,life:rand(.38,.70),floor,
    sz:sc*rand(13,22)*(atFloor?1.15:1),angle:rand(-1,1),spin:rand(-.85,.85),opacity:stone||wood||atFloor?.53:.27,sc});
  }
  if(key==='ember'||key==='holy'||key==='shade'||key==='storm'||key==='frost'||key==='venom'){
   const n=echo?1:heavy?4:2;
   for(let i=0;i<n;i++){
    const a=heading+rand(-1.25,1.25),v=rand(16,70)*sc;
    addParticle({kind:'plume',key:color,x,y,px:x,py:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-14*sc,grav:-12*sc,drag:3.4,
     age:0,life:rand(.17,.39),floor,sz:rand(13,24)*sc*heft,angle:a+rand(-.64,.64),spin:rand(-2.2,2.2),sc});
   }
  }
  wake();return true;
 }
 function pathAt(shot,t){
  const {from:a,to:b,arc}=shot,dx=b.x-a.x,dy=b.y-a.y;
  return {x:a.x+dx*t,y:a.y+dy*t-4*arc*t*(1-t)};
 }
 function projectile({id,from,to,head,progress,job='archer',skillId=-1,style,scale=1,enemy=false,fade=1}){
  if(!visible()||id==null||!valid(from)||!valid(to)||!Number.isFinite(progress))return false;
  const sc=cssScale(scale),kind=style||({mage:'ember',archer:'arrow',paladin:'light',shadow:'dagger'}[job]||'stone');
  const t=unit(progress),now=clock(),arc=Math.min(Math.hypot(to.x-from.x,to.y-from.y),width*.75)*(arcs[kind]??.05);
  if(!shots.has(id)&&shots.size>=24)shots.delete(shots.keys().next().value);
  const shot=shots.get(id)||{seed:++serial,lastShed:0};
  Object.assign(shot,{from,to,t,sc:sc*(enemy?.93:1),kind,key:!enemy&&skillId>=0?palette(job,'',skillId):spells[kind]||palette(job,'',skillId),arc,time:now,fade:unit(fade)});
  shot.head=valid(head)?{x:head.x,y:head.y}:pathAt(shot,t);shots.set(id,shot);
  if((kind==='ember'||kind==='comet'||kind==='fire')&&now-shot.lastShed>22&&t>0&&t<1){
   shot.lastShed=now;
   addParticle({kind:'plume',key:shot.key,x:shot.head.x,y:shot.head.y,px:shot.head.x,py:shot.head.y,vx:rand(-6,6)*sc,vy:-12*sc,
    grav:-5*sc,drag:2,age:0,life:.19,sz:12*sc,angle:rand(0,TAU),spin:rand(-1,1),floor:height,sc});
  }
  wake();return true;
 }
 function triangle(coords,fill,alpha){
  ctx.globalAlpha=unit(alpha);ctx.fillStyle=fill;
  ctx.beginPath();ctx.moveTo(coords[0],coords[1]);for(let i=2;i<coords.length;i+=2)ctx.lineTo(coords[i],coords[i+1]);ctx.closePath();ctx.fill();
 }
 function paintShot(s,now){
  const t=s.t,k=s.kind,sc=s.sc,mat=materials[s.key],alpha=s.fade*unit(1-Math.max(0,now-s.time-40)/53);
  const head=s.head,back=pathAt(s,Math.max(0,t-.015));
  const a=Math.atan2(head.y-back.y,head.x-back.x)||Math.atan2(s.to.y-s.from.y,s.to.x-s.from.x);
  const isArrow=['arrow','pierce','rain','feather','dagger','light','lunar','cinder'].includes(k);
  const tail=k==='storm'||k==='lightning'?.65:isArrow?.23:.40;
  const line=[];
  for(let i=0;i<=8;i++){
   const u=Math.max(0,t-tail*(1-i/8)),q=pathAt(s,u);
   if((k==='storm'||k==='lightning')&&i>0&&i<8)q.y+=Math.sin(s.seed*4.3+i*11.8)*3.8*sc;
   line.push(i===8?head:q);
  }
  ctx.globalCompositeOperation='lighter';
  for(let i=1;i<line.length;i++)ink([line[i-1],line[i]],mat.rim,(isArrow?1.25:3.4)*sc*(.25+i/10),alpha*(i*i/68)*(isArrow?.45:.72));
  if(!isArrow)ink(line.slice(-3),mat.hot,1.15*sc,alpha*.89);
  if(isArrow){
   const sprite=k==='dagger'?'dagger':k==='light'||k==='lunar'?'shard':'arrow';
   const length=(k==='dagger'?17:k==='light'?27:26)*sc;
   if(textures[sprite]?.naturalWidth){
    const tip={x:head.x-Math.cos(a)*length*.5,y:head.y-Math.sin(a)*length*.5};
    ctx.globalCompositeOperation='source-over';
    stamp(sprite,tip.x,tip.y,a,length,length*textures[sprite].naturalHeight/textures[sprite].naturalWidth,alpha);
    return;
   }
   ctx.save();ctx.translate(head.x,head.y);ctx.rotate(a);ctx.scale(sc,sc);
   const arrowLength=k==='light'?19:k==='dagger'?11:15;
   const fork=k==='dagger'||k==='lunar'?3.4:1.75;
   ctx.globalCompositeOperation='source-over';
   ink([{x:-arrowLength,y:0},{x:0,y:0}],k==='dagger'?'#483750':'#79624a',1.65,alpha);
   ink([{x:-arrowLength,y:-.38},{x:-1,y:-.38}],mat.hot,.52,alpha*.96);
   triangle([1.4,0,-4.8,-fork,-3.3,0,-4.8,fork],mat.rim,alpha);
   triangle([1.4,0,-4.8,-fork,-3.3,0],mat.hot,alpha);
   triangle([-arrowLength+3,0,-arrowLength-2,-2.6,-arrowLength+1,-2.45,-arrowLength+5,-.5],mat.rim,alpha*.9);
   ctx.restore();
  }else{
   const solid=k==='ice'||k==='stone'?'shard':['seed','spore','venom'].includes(k)?'pod':null;
   const name=solid||((k==='ember'||k==='fire')?'fire':'plasma');
   if(solid)ctx.globalCompositeOperation='source-over';
   stamp(name,head.x,head.y,a,sc*(solid?15:20),sc*(solid?8:12),alpha*.96);
   ctx.globalCompositeOperation='lighter';glow(s.key,head.x,head.y,6.2*sc,4.3*sc,alpha*.78);
  }
 }
 function travelParticle(p,dt){
  const decay=Math.exp(-p.drag*dt),flight=-Math.expm1(-p.drag*dt)/p.drag;
  p.x+=p.vx*flight;p.y+=p.vy*flight+p.grav/p.drag*(dt-flight);
  p.vx*=decay;p.vy=p.vy*decay+p.grav*flight;p.angle+=p.spin*dt;
 }
 function updateParticle(p,dt){
  p.px=p.x;p.py=p.y;p.age+=dt;
  if(p.age>=p.life||dt<=0)return;
  if(p.settled)return;
  if(p.kind!=='chip'&&p.kind!=='spark'){travelParticle(p,dt);return;}
  // Find the instant of ground contact. Carry the unused part of this frame past
  // the bounce so gravity, friction and landing time agree at 30, 60 and 120 Hz.
  let remaining=dt;
  while(remaining>0){
   const start=p.y,vy=p.vy,drag=p.drag,g=p.grav;
   const at=t=>{const f=-Math.expm1(-drag*t)/drag;return start+vy*f+g/drag*(t-f);};
   if(at(remaining)<p.floor){travelParticle(p,remaining);break;}
   let low=0,high=remaining;
   for(let i=0;i<12;i++){const mid=(low+high)*.5;if(at(mid)<p.floor)low=mid;else high=mid;}
   travelParticle(p,high);remaining-=high;p.y=p.floor;
   p.vy=-Math.abs(p.vy)*(p.kind==='spark'?.29:.18);p.vx*=p.wood?.47:.64;p.spin*=.62;
   if(++p.bounce>=2||Math.abs(p.vy)<4){
    p.settled=true;p.vx=p.vy=p.spin=0;p.life=Math.min(p.life,p.age-remaining+.075);break;
   }
  }
 }
 function paintParticle(p){
  const u=unit(p.age/p.life),fade=1-u;
  if(p.kind==='dust'){
   ctx.globalCompositeOperation='source-over';const w=p.sz*(.68+1.45*u);
   stamp(p.texture||'dust',p.x,p.y,p.angle,w,w*(p.texture==='defeat-dust'?.59:.81),Math.sin(Math.min(1,u/.12)*Math.PI/2)*fade*fade*p.opacity);return;
  }
  const mat=materials[p.key];ctx.globalCompositeOperation='lighter';
  if(p.kind==='mote'){
   const w=p.sz*(1+.34*Math.sin(u*Math.PI));
   glow(p.key,p.x,p.y,w*2.6,w*2.6,fade*fade*.52);
   stamp('frost',p.x,p.y,p.angle,w*1.8,w*2.5,fade*.85);
  }else if(p.kind==='plume'){
   const name=({ember:'fire',frost:'frost',holy:'gold',venom:'mist'})[p.key]||'plasma',size=p.sz*(.62+u*.77);
   stamp(name,p.x,p.y,p.angle,size,size*.83,fade*fade*.81);
   if(!textures[name]?.naturalWidth)glow(p.key,p.x,p.y,size*.37,size*.19,fade*.33);
  }else if(p.kind==='spark'){
   const travel=.026*fade;
   const tail={x:p.x-p.vx*travel,y:p.y-p.vy*travel};
   ink([tail,p],mat.rim,p.sz*2.2,fade*.49);
   ink([tail,p],u<.3?mat.hot:mat.rim,p.sz*.86,fade);
  }else{
   if(!['frost','holy','ember'].includes(p.key))ctx.globalCompositeOperation='source-over';
   ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);
   const size=p.sz*(.82+.18*Math.cos(p.angle));
   const w=p.wood?size*.46:size*.75,h=size*(p.key==='frost'?1.75:1.1);
   triangle([-w,-h*.70,w*.64,-h,w,h*.30,-w*.28,h],p.wood?'#a98250':p.key==='frost'?mat.rim:'#aa9890',fade);
   triangle([-w,-h*.70,w*.64,-h,-w*.28,h],p.wood?'#d1ad7d':mat.hot,fade*.89);ctx.restore();
  }
 }
 function paintFlash(f,now){
  const u=unit((now-f.t)/f.life),fade=1-u,sc=f.sc,rad=(8+13*f.heft)*sc;
  ctx.globalCompositeOperation='lighter';
  if(f.y<f.floor)glow(f.key,f.x+Math.cos(f.heading)*2*sc,f.floor,rad*1.22,4*sc,fade*fade*.24);
  if(f.paintedSkill)return; // Contact detail comes from the skill drawing; its reflected light stays on the floor.
  glow(f.key,f.x,f.y,rad,rad*.85,fade*fade*.72);
  if(u<.42){
   if(f.flashOnly)stamp(contactTextures[f.key],f.x,f.y,f.heading,rad*.92,rad*.50,(1-u/.42)*.56);
   ctx.save();ctx.translate(f.x,f.y);ctx.rotate(f.heading-.77);const core=(1-u/.42)*sc;
   glow(f.key,0,0,(7+6*f.heft)*core,1.45*sc,fade*.95);ctx.restore();
  }
 }
 function lights(){
  lightsView.length=0;if(!flashes.length||!visible())return lightsView;
  const now=clock();
  for(let i=flashes.length-1;i>=0&&lightsView.length<4;i--){
   const f=flashes[i],fade=unit(1-(now-f.t)/f.life);if(fade<=0)continue;
   lightsView.push({x:f.x,y:f.y,radius:(41+15*f.heft)*f.sc,intensity:.95*fade*fade*f.heft,rgb:materials[f.key].rgb});
  }
  return lightsView;
 }
 function tick(now=clock()){
  if(!visible()){clear();return}
  if(!Number.isFinite(now))return;
  if(!width||!height)resize();
  // A frame with nothing to paint over an already empty layer leaves the full-field canvas alone.
  if(!lastPainted&&!particles.length&&!shots.size&&!flashes.length&&!dissolves.length)return;
  ctx.clearRect(0,0,width,height);
  for(let i=particles.length-1;i>=0;i--){
   const p=particles[i];
   if(actorReplaced(p.departure)){particles.splice(i,1);continue}
   updateParticle(p,Math.max(0,(now-p.born)/1000-p.age));
   if(p.age>=p.life)particles.splice(i,1);
  }
  for(let i=dissolves.length-1;i>=0;i--){
   const d=dissolves[i];
   if(actorReplaced(d.box)||now-d.born>=d.duration)dissolves.splice(i,1);
   else drawDissolve(d,now);
  }
  for(const p of particles)if(p.kind==='dust')paintParticle(p);
  ctx.globalCompositeOperation='lighter';ctx.lineCap='round';ctx.lineJoin='round';
  for(const [id,shot] of shots){if(now-shot.time>93||shot.fade<=0)shots.delete(id);else paintShot(shot,now)}
  for(let i=flashes.length-1;i>=0;i--){if(now-flashes[i].t>=flashes[i].life)flashes.splice(i,1);else paintFlash(flashes[i],now)}
  for(const p of particles)if(p.kind!=='dust')paintParticle(p);
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  lastPainted=Boolean(particles.length||shots.size||flashes.length||dissolves.length);
 }
 return {init,ready:()=>available,clear,deathAnchor,defeat,impact,projectile,tick,lights,
  stats:()=>({particles:particles.length,lights:flashes.length,projectiles:shots.size,active:!!raf})};
})();
