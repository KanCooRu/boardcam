'use strict';
// Presentation consumes the combat schedule. Only the original combat callbacks can deal damage.
const rangedCombat=(()=>{
 const profiles={
  arrow:   {shape:'arrow',color:'#bdad92',core:'#ffffdf',arc:.025},
  pierce:  {shape:'arrow',color:'#78ceff',core:'#efffff',arc:.008},
  rain:    {shape:'arrow',color:'#ead39a',core:'#fff6db',arc:.32},
  ember:   {shape:'fire',color:'#ff803d',core:'#ffe9a1',arc:.075},
  ice:     {shape:'shard',color:'#6dc9fa',core:'#e7ffff',arc:.06},
  storm:   {shape:'bolt',color:'#9ea3ff',core:'#f4edff',arc:.035},
  comet:   {shape:'fire',color:'#87adff',core:'#f2ecff',arc:.36},
  venom:   {shape:'drop',color:'#9ad766',core:'#eff3ab',arc:.21},
  spore:   {shape:'seed',color:'#e0b66f',core:'#fff1b4',arc:.24},
  seed:    {shape:'seed',color:'#83cd76',core:'#d7ffae',arc:.18},
  spectral:{shape:'wisp',color:'#ad85ef',core:'#f3d8ff',arc:.12},
  lunar:   {shape:'crescent',color:'#72cde9',core:'#e8faff',arc:.115},
  light:   {shape:'lance',color:'#ffd485',core:'#fff9d9',arc:.025},
  feather: {shape:'feather',color:'#d9a773',core:'#fff1c2',arc:.13},
  cinder:  {shape:'feather',color:'#ff9d40',core:'#fff3b9',arc:.16},
  dagger:  {shape:'blade',color:'#a791da',core:'#e8edff',arc:.055},
  stone:   {shape:'shard',color:'#d39b69',core:'#f8d5a7',arc:.24}
 };
 // Emission points belong to the existing painted species, normalised to their sprite cell.
 const enemyStyles={
  cap:['spore',.155,.40],sapling:['seed',.23,.54],toad:['venom',.26,.535],hydra:['venom',.105,.43],
  imp:['ember',.30,.49],wraith:['spectral',.32,.48],orb:['storm',.46,.44],seraph:['light',.37,.43],
  pyromancer:['ember',.088,.355],oracle:['spectral',.138,.284],
  nautilus:['spectral',.36,.52],leviathan:['spectral',.32,.43]
 };
 const clamp=t=>Math.max(0,Math.min(1,t));
 const shots=[],hostiles=new Map(),brushes=new Map();
 const limit=24,linger=105;
 let canvas=null,ctx=null,groundCanvas=null,groundCtx=null,groundDirty=false,battle=null,dirty=false,pixelRatio=1,seq=0,width=0,height=0;
 let swing=null;
 let counters={volleys:0,assists:0,casts:0,arrivals:0};
 const drawArrow=archerFlight.draw,arrowPose=archerFlight.pose,arrowLength=archerFlight.length;
 const drawNockedArrow=archerFlight.nocked;
 const releaseTime=skillMotion.releaseTime;
 function heroStyle(job,k){
  if(k>=0&&skillMeta(k).target==='self')return null;
  if(job==='archer')return k===18||k===56||k===59?'pierce':archerFlight.spec(k).rain?'rain':'arrow';
  const authored=spellTrails.style(job,k);
  if(authored!==undefined)return authored;
  if(job==='mage')return 'ember';
  return null;
 }
 const petStyle=companionMotion.style;
 function resize(){
  if(!ctx)return;
  width=battle.clientWidth;height=battle.clientHeight;pixelRatio=Math.min(2,window.devicePixelRatio||1);
  // A canvas given its own size again is still emptied and reallocated; only a real change resizes the two layers.
  const w=Math.max(1,Math.ceil(width*pixelRatio)),h=Math.max(1,Math.ceil(height*pixelRatio));
  if(canvas.width===w&&canvas.height===h)return;
  canvas.width=w;canvas.height=h;
  ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
  if(groundCtx){groundCanvas.width=canvas.width;groundCanvas.height=canvas.height;groundCtx.setTransform(pixelRatio,0,0,pixelRatio,0,0)}
 }
 function surface(){
  if(!warriorMotion.visible()||typeof HTMLCanvasElement==='undefined')return false;
  if(ctx)return true;
  const c=document.createElement('canvas'),context=c.getContext('2d');
  if(typeof context?.createRadialGradient!=='function')return false;
  battle=$('battle');canvas=c;ctx=context;c.className='ranged-combat-layer';c.setAttribute('aria-hidden','true');battle.appendChild(c);
  const floor=$('fieldGroundFx');
  if(floor?.classList?.contains('impact-rear')){
   groundCanvas=document.createElement('canvas');groundCanvas.className='ground-windups';
   groundCtx=groundCanvas.getContext('2d');floor.appendChild(groundCanvas);
  }
  resize();new ResizeObserver(resize).observe(battle);return true;
 }
 function remove(i){if(hostiles.get(shots[i].caster)===shots[i])hostiles.delete(shots[i].caster);shots.splice(i,1)}
 function queue(data){
  if(shots.length>=limit){const oldest=shots.findIndex(s=>s.hitAt!==undefined);remove(oldest<0?0:oldest)}
  const shot={...data,serial:++seq,stage:s.stage,save:s,run:dungeonRun,boss:dungeonRun?.bosses,attempt:s.stageBossAttempt,pet:s.activePet};
  shots.push(shot);return shot;
 }
 function valid(shot,wall){
  if(shot.save!==s||shot.stage!==s.stage||shot.run!==dungeonRun||shot.boss!==dungeonRun?.bosses||shot.pair&&shot.pair!==s.tactics.encounter)return false;
  if(!shot.pair&&!shot.run&&shot.attempt!==s.stageBossAttempt)return false;
  if(shot.hitAt!==undefined)return true;
  if(heroCurrentHp<=0)return false;
  if(shot.caster)return shot.caster.hp!==0&&!statusOn(shot.caster.status,'stun',wall)&&!shot.from.hidden&&!shot.from.dataset.dying;
  return shot.token===combatSerial&&(shot.actor!=='pet'||shot.pet===s.activePet);
 }
 function heroCast(k,factor,token,pair,hits=SKILL_RULES[k]?.hits||1){
  if(skillMeta(k).target==='self')return false;
  const style=heroStyle(s.classId,k),pet=petStyle();
  if((!style&&!pet)||!surface())return false;
  const start=performance.now(),ranged=!!style,clock=skillMotion.clock(s.classId,k,factor);
  const area=skillMeta(k).target==='all';
  const indices=area&&pair?pair.foes.map((_,i)=>i).filter(i=>pair.foes[i].hp>0):[-1];
  if(ranged){
   const rank=eventSkinEquipped()?6:s.wear%OUTFIT_STRIDE;
   const focus=[[.705,.133],[.75,.255],[.78,.265],[.70,.15],[.785,.18],[.71,.16],[.755,.23]];
   const hand=s.classId==='archer'?[rank===6?.81:.74,.35]:
    s.classId==='mage'?focus[rank]||focus[0]:s.classId==='paladin'?[.85,.30]:[.80,.41];
   const release=releaseTime(s.classId,k);
   // A piercing shot has one physical shaft. Area damage is resolved for every victim by the combat clock.
   const lead=pair&&indices.includes(pair.target)?pair.target:indices[0];
   const lanes=k===18||k===36?[lead]:indices;
   for(let j=0;j<hits;j++)for(const index of lanes){
    queue({actor:'hero',skillId:k,kind:style,from:$('heroActor'),hand,index,token,pair,hit:j,
     lead:index===lead,
     cue:start+clock.elapsed(j?release+70*j-48:0),release:start+clock.elapsed(release+70*j),end:start+clock.elapsed(270+70*j)});
   }
   counters.volleys++;
  }
  if(pet){
   queue({actor:'pet',kind:pet[0],from:$('battlePet'),hand:pet.slice(1),index:-1,token,pair,hit:0,
    cue:start,release:start+clock.elapsed(companionMotion.releaseMs),end:start+clock.elapsed(companionMotion.contactMs),clock});
   counters.assists++;
  }
  return ranged;
 }
 // The survival loop runs every 250 ms. Predict the actual due tick, including at 2x.
 // Do not advance the simulation, or grant a shot to a stunned, dead or departing actor.
 function planEnemy(node,body,foe,pair,now,speed){
  const style=enemyStyles[body],remaining=foe.nextAttack-now;
  if(!style||remaining<=0||remaining*speed>900||!surface())return;
  const prev=hostiles.get(foe);if(prev?.deadline===foe.nextAttack)return;
  if(prev){const i=shots.indexOf(prev);if(i>=0)remove(i)}
  const wait=Math.ceil(remaining/250)*250,end=performance.now()+wait;
  const shot=queue({actor:'enemy',kind:style[0],from:node,hand:style.slice(1),index:-1,caster:foe,pair,
   deadline:foe.nextAttack,cue:end-700/speed,release:end-310/speed,end});
  hostiles.set(foe,shot);counters.casts++;
 }
 function enemyPose(foe,now){const shot=hostiles.get(foe);if(!shot||shot.hitAt!==undefined)return null;
  return {draw:clamp((now-shot.cue)/(shot.release-shot.cue)),flight:clamp((now-shot.release)/(shot.end-shot.release))};
 }
 function target(shot){
  if(shot.caster)return $('heroActor');
  const index=shot.index<0?(shot.pair?.target??0):shot.index;
  return foeNode(index);
 }
 const boxes=new Map(),frameMarks=new Map();
 function flightMark(node,feet){
  let marks=frameMarks.get(node);if(!marks){marks={};frameMarks.set(node,marks)}
  return marks[feet]||=hitPoint(node,feet);
 }
 function point(node,xy){
  const sprite=node.querySelector?.('.actor-cel:not([hidden])')||node;
  if(!boxes.has(sprite))boxes.set(sprite,sprite.getBoundingClientRect());
  if(!boxes.has(battle))boxes.set(battle,battle.getBoundingClientRect());
  const r=boxes.get(sprite),b=boxes.get(battle);
  const margin=sprite.actorPadding||0,span=1+2*margin;
  const x=(xy[0]+margin)/span,y=(xy[1]+margin)/span;
  const k=(battle.clientWidth/b.width)||1;
  return {x:(r.left-b.left+r.width*x)*k,y:(r.top-b.top+r.height*y)*k};
 }
 // CSS rotations on the actor and the padded canvas are rigid. Map the painted grip
 // and edge through those same rotations, instead of treating their rotated bounds as an axis-aligned sprite.
 // Each reading forces the browser to lay the page out again, and a frame asks for the same actor several times
 // (arrow, contact, damage number), so one measurement serves an actor for the rest of its frame.
 const measured=new WeakMap();
 function measurePainted(node){
  const cel=node.querySelector?.('.actor-cel:not([hidden])');
  const host=battle||$('battle');
  if(!cel?.offsetWidth||!host?.clientWidth){
   const r=node.getBoundingClientRect(),b=host.getBoundingClientRect();
   const k=host.clientWidth/b.width||1;
   return ([x,y])=>({x:(r.left-b.left+r.width*x/512)*k,y:(r.top-b.top+r.height*y/512)*k});
  }
  const r=cel.getBoundingClientRect(),b=host.getBoundingClientRect();
  const scale=host.clientWidth/b.width,centerX=(r.left+r.width*.5-b.left)*scale,centerY=(r.top+r.height*.5-b.top)*scale;
  let angle=0;
  for(const el of [node,cel]){
   const matrix=getComputedStyle(el).transform;
   if(matrix&&matrix!=='none'){const m=new DOMMatrixReadOnly(matrix);angle+=Math.atan2(m.b,m.a);}
  }
  const cos=Math.cos(angle),sin=Math.sin(angle),extent=512*(1+2*(cel.actorPadding||0)),w=cel.offsetWidth,h=cel.offsetHeight;
  return ([x,y])=>{
   const dx=(x-256)*w/extent,dy=(y-256)*h/extent;
   return {x:centerX+cos*dx-sin*dy,y:centerY+sin*dx+cos*dy};
  };
 }
 function paintedPoints(node,coords){
  const now=performance.now();let seen=measured.get(node);
  if(!seen||now-seen.at>12){seen={at:now,map:measurePainted(node)};measured.set(node,seen)}
  return coords.map(seen.map);
 }
 // The arrowhead, contact painting and damage number all sample the same landmark.
 function hitPoint(node,feet=false,bounds=null){
  const mark=actorMotion.targetMark(node,feet),cel=actorMotion.canvas(node);
  if(cel)return paintedPoints(node,[mark.map(n=>n*512)])[0];
  const host=battle||$('battle'),b=bounds?.battle||host.getBoundingClientRect(),r=bounds?.actor||node.getBoundingClientRect();
  const k=host.clientWidth/b.width||1;
  const padded=node.dataset?.restArt&&node.dataset.restArt!=='creature_0_0';
  const xy=padded?mark.map(n=>(n-.5)*1.25+.5):mark;
  return {x:(r.left-b.left+r.width*xy[0])*k,y:(r.top-b.top+r.height*xy[1])*k};
 }
 function swingTrail(job,id,token,factor,hits){
  if(!surface())return;
  swing={job,id,token,clock:skillMotion.clock(job,id,factor),hits,start:performance.now(),points:[]};
 }
 function paintSwing(now){
  if(!swing)return;
  const {job,id,token,clock,hits,start,points}=swing,t=clock.pose(now-start);
  if(token!==combatSerial||t>345+(hits-1)*70){swing=null;return}
  if(t<178)return;
  const tip=actorMotion.emitter();
  if(!tip){points.length=0;return}
  const hand=skinMotion.strikingPart(job,id,t),last=points.at(-1);
  // A change of hand or a new painted arm pose starts a fresh arc. Connecting
  // separate poses draws a straight luminous cord through the character.
  if(last&&(last.hand!==hand||t-last.time>48||Math.hypot(tip[0]-last.tip[0],tip[1]-last.tip[1])>.23))points.length=0;
  const pos=paintedPoints($('heroActor'),[tip.map(n=>n*512)])[0];
  while(points.length&&points[0].time<t-64)points.shift();
  points.push({...pos,time:t,tip,hand});
  const tone=job==='paladin'?'#e4bf77':job==='shadow'?'#c0a5cd':'#d4d5cb';
  const weight=(job==='shadow'?1.3:job==='warrior'?2.7:2.2)*(id>=0?1.65:1);
  for(let i=1;i<points.length;i++){
   const alpha=i/points.length*(id<0?.34:.58);
   if(id>=0){
    const prev=points[i-1],next=points[i],length=Math.hypot(next.x-prev.x,next.y-prev.y);
    if(length>2)combatEffects.cell(ctx,job==='shadow'?'cross':job==='paladin'?'lance':'wind',
     .30+.20*i/points.length,(prev.x+next.x)/2,(prev.y+next.y)/2,length+8,weight*6,
     Math.atan2(next.y-prev.y,next.x-prev.x),alpha);
   }
   if(id<0)line([points[i-1],points[i]],tone,weight*(.5+i/points.length),alpha);
  }
 }
 function origin(shot){
  if(shot.actor==='pet'){
   const phase=Math.max(0,Math.min(companionMotion.releaseMs,shot.clock.pose(performance.now()-shot.cue)));
   const hand=companionMotion.socket(shot.pet,companionMotion.frame(shot.pet,phase));
   return paintedPoints(shot.from,[hand.map(n=>n*512)])[0];
  }
  const anchor=shot.actor==='hero'?actorMotion.emitter():null;
  if(shot.caster){
   const muzzle=actorMotion.monsterMuzzle(shot.from);
   if(muzzle)return paintedPoints(shot.from,[muzzle.map(n=>n*512)])[0];
  }
  return anchor?paintedPoints(shot.from,[anchor.map(n=>n*512)])[0]:point(shot.from,shot.hand);
 }
 function launchPoint(shot){
  if(shot.actor==='hero'&&shot.skillId===57){
   const tip=twilightRain.releaseTip('archer-'+outfitRigRank());
   if(tip)return paintedPoints(shot.from,[tip])[0];
  }
  return shot.drawnFrom||origin(shot);
 }
 function finish(shot,node,now){
  boxes.clear();shot.to=hitPoint(node,!shot.caster&&combatEffects.ground(shot.skillId));
  if(!shot.origin)shot.origin=launchPoint(shot);
  shot.hitAt=now;shot.end=now;counters.arrivals++;
 }
 function heroHit(token,ordinal,node){
  if(!ctx)return;
  const now=performance.now();
  for(const shot of shots)if(shot.token===token&&shot.hit===ordinal&&shot.hitAt===undefined&&target(shot)===node)finish(shot,node,now);
 }
 function piercingHeading(token,ordinal){
  const shaft=shots.find(shot=>shot.token===token&&shot.skillId===18&&shot.hit===ordinal);
  if(!shaft)return null;
  const a=shaft.origin||shaft.drawnFrom||origin(shaft),b=shaft.to||hitPoint(target(shaft),false);
  return Math.atan2(b.y-a.y,b.x-a.x);
 }
 function enemyHit(node,body,foe,pair){
  if(!enemyStyles[body]||!surface())return;
  let shot=hostiles.get(foe);
  if(!shot){ // Returning to a fight already in progress can expose only the contact frame.
   const style=enemyStyles[body];shot=queue({actor:'enemy',kind:style[0],from:node,hand:style.slice(1),caster:foe,pair,release:performance.now(),end:performance.now()});
  }
  finish(shot,$('heroActor'),performance.now());
 }
 function clear(){
  swing=null;shots.length=0;hostiles.clear();boxes.clear();if(ctx&&dirty)ctx.clearRect(0,0,width,height);if(groundDirty){groundCtx.clearRect(0,0,width,height);groundDirty=false}dirty=false;
 }
 function brush(color){
  if(brushes.has(color))return brushes.get(color);
  const c=document.createElement('canvas');c.width=c.height=48;const g=c.getContext('2d');
  const glow=g.createRadialGradient(24,24,0,24,24,24);glow.addColorStop(0,'#ffffee');glow.addColorStop(.19,color);glow.addColorStop(1,color+'00');
  g.fillStyle=glow;g.fillRect(0,0,48,48);brushes.set(color,c);return c;
 }
 function glow(x,y,size,color,alpha){
  if(size<.1||alpha<=0)return;ctx.globalAlpha=clamp(alpha);ctx.drawImage(brush(color),x-size,y-size,size*2,size*2);
 }
 function line(points,color,w,alpha){
  ctx.globalAlpha=clamp(alpha);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();
  ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);ctx.stroke();
 }
 function poly(coords,color){
  ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(coords[0],coords[1]);
  for(let i=2;i<coords.length;i+=2)ctx.lineTo(coords[i],coords[i+1]);ctx.closePath();ctx.fill();
 }
 function curve(a,b,t,p,seed){
  const dx=b.x-a.x,dy=b.y-a.y,dist=Math.hypot(dx,dy);
  const arc=Math.min(dist,width*.75)*p.arc;
  const wave=p.shape==='wisp'?Math.sin(Math.PI*t)*Math.sin(2*Math.PI*t+seed)*5:0;
  return {x:a.x+dx*t,y:a.y+dy*t-4*arc*t*(1-t)+wave};
 }
 function tip(p,pos,angle,size,phase){
  ctx.save();ctx.translate(pos.x,pos.y);ctx.rotate(angle);ctx.scale(size,size);ctx.globalAlpha=1;
  switch(p.shape){
   case 'arrow':
    poly([-17,-.8,4,-.8,4,.8,-17,.8],'#caa776');
    poly([9,0,1,-3.1,2,0,1,3.1],p.core);
    poly([-15,0,-22,-4,-18,-4,-12,-.6,-12,.6,-18,4,-22,4],p.color);break;
   case 'blade':case 'lance':case 'shard':
    poly([9,0,-3,-4,-8,-1,-6,3,-2,4],p.color);poly([9,0,-3,-4,-1,-.4],p.core);break;
   case 'feather':
    ctx.fillStyle=p.color;ctx.beginPath();ctx.moveTo(8,0);ctx.quadraticCurveTo(-2,-7,-13,-2);ctx.quadraticCurveTo(-9,5,8,0);ctx.fill();
    line([{x:-13,y:2},{x:7,y:-.2}],p.core,.85,1);break;
   case 'crescent':
    ctx.fillStyle=p.core;ctx.beginPath();ctx.moveTo(-4,-7);ctx.quadraticCurveTo(13,0,-5,7);ctx.quadraticCurveTo(4,0,-4,-7);ctx.fill();break;
   case 'seed':case 'drop':
    ctx.fillStyle=p.color;ctx.beginPath();ctx.ellipse(0,0,5,3.4,Math.sin(phase)*.35,0,2*Math.PI);ctx.fill();
    ctx.fillStyle=p.core;ctx.beginPath();ctx.arc(1,-1,1.5,0,2*Math.PI);ctx.fill();break;
   default:
    glow(0,0,9,p.color,.94);
    poly([5,0,-6,-2.4,-11,0,-5,1.8],p.core);
  }
  ctx.restore();
 }
 function paint(shot,now){
  if(now<shot.cue)return;
  const p=profiles[shot.kind],scale=Math.max(.85,Math.min(1.7,width/390))*(shot.actor==='pet'?.80:shot.actor==='hero'&&s.classId==='mage'&&shot.skillId<0?.67:1);
  const hit=shot.hitAt!==undefined;
  if(!hit&&now<shot.release){
   const a=origin(shot),t=clamp((now-shot.cue)/(shot.release-shot.cue));
   if(shot.actor==='hero'&&s.classId==='archer'){shot.drawnFrom=a;return}
   glow(a.x,a.y,(2+6*t)*scale,p.color,t*.82);
   if(p.shape!=='arrow')for(let i=0;i<3;i++){const r=(1-t)*8*scale,angle=i*2.094+t*2;glow(a.x+r*Math.cos(angle),a.y+r*Math.sin(angle),1.75*scale,p.core,.62*t)}
   return;
  }
  if(!shot.origin)shot.origin=launchPoint(shot);
  const a=shot.origin,b=hit?shot.to:flightMark(target(shot),!shot.caster&&combatEffects.ground(shot.skillId));
  const t=hit?1:Math.min(.98,clamp((now-shot.release)/Math.max(1,shot.end-shot.release)));
  const after=hit?clamp((now-shot.hitAt)/linger):0,fade=1-after;
  if(shot.actor==='pet'){
   companionMotion.flight(ctx,shot.pet,a,b,t,fade,width);return;
  }
  if(shot.actor==='hero'&&s.classId==='archer'){
   const tail=archerFlight.tailMs(shot.skillId);
   if(hit&&!tail&&shot.skillId>=0){
    // At 2x the browser can skip every transit frame during a texture decode.
    // Retain the shaft at the actual contact for two or three display frames.
    const age=now-shot.hitAt;
    if(shot.inFlight||age>68)return;
    drawArrow(ctx,a,b,1,shot.kind,width,1-age/68,shot.skillId,shot.hit,shot.lead);return;
   }
   if(!hit)shot.inFlight=true;
   const u=hit&&tail?clamp((now-shot.hitAt)/tail):0;
   drawArrow(ctx,a,b,t+u*.69,shot.kind,width,hit&&tail?1-u*u:fade,shot.skillId,shot.hit,shot.lead);
   return;
  }
  if(shot.actor==='hero'){
   const floor=impactDepth.launchOnGround(shot.skillId);
   if(hit&&combatEffects.ground(shot.skillId))return;
   if(floor&&groundCtx)groundDirty=true;
   if(spellTrails.draw(floor?(groundCtx||ctx):ctx,a,b,t,shot.kind,width,fade,shot.skillId,shot.hit))return;
  }
  const head=curve(a,b,t,p,shot.serial);
  if(adventureFx.ready()&&adventureFx.projectile({id:shot.serial,from:a,to:b,head,progress:t,fade,job:shot.actor==='hero'?s.classId:shot.actor,skillId:shot.skillId??-1,style:shot.kind,enemy:shot.actor==='enemy',scale}))return;
  const vapor=['drop','fire','wisp','seed','crescent'].includes(p.shape);
  const tail=Math.max(0,t-(p.shape==='bolt'?.88:vapor?.44:.34)*fade),path=[];
  for(let j=0;j<=6;j++){
   const u=tail+(t-tail)*j/6,pt=curve(a,b,u,p,shot.serial);
   if(p.shape==='bolt'&&j>0&&j<6)pt.y+=Math.sin(j*3.5+shot.serial)*4*scale*fade;
   path.push(pt);
  }
  if(fade>.01){
   for(let j=1;j<path.length;j++)line([path[j-1],path[j]],p.color,(.5+(vapor?4.8:3.2)*j/6)*scale,fade*(.12+.50*j/6));
   line(path.slice(-3),p.core,1.25*scale,fade*.96);
   if(vapor&&!hit){
    glow(head.x,head.y,10*scale,p.color,.48);
    // Two fading motes peel off behind the physical head, along its flight direction.
    for(let j=1;j<3;j++){
     const u=Math.max(0,t-.11*j),w=curve(a,b,u,p,shot.serial);
     const separation=Math.sin(Math.PI*t)*(2+j)*scale;
     const phase=t*7+shot.serial+j*2.8;
     glow(w.x+Math.cos(phase)*separation,w.y+Math.sin(phase)*separation,(3.8-j*.65)*scale,p.color,.78-j*.13);
    }
   }
   if(!hit){const pre=path[5];tip(p,head,Math.atan2(head.y-pre.y,head.x-pre.x)||Math.atan2(b.y-a.y,b.x-a.x),scale,now*.012)}
   else{glow(head.x,head.y,(3+6*fade)*scale,p.color,fade*.78);
    for(let j=0;j<3;j++){const angle=j*2.094+shot.serial*.8,r=(3+after*8)*scale;
     const dx=Math.cos(angle),dy=Math.sin(angle);line([{x:b.x+r*dx,y:b.y+r*dy},{x:b.x+(r+3*fade)*dx,y:b.y+(r+3*fade)*dy}],p.core,1.15*scale,fade)}
   }
  }
 }
 function render(now,wall){
  if(!ctx||!shots.length&&!swing&&!dirty)return;
  boxes.clear();frameMarks.clear();ctx.clearRect(0,0,width,height);
  // The ground layer only holds floor trails; it is cleared only after something was painted on it.
  if(groundDirty){groundCtx.clearRect(0,0,width,height);groundDirty=false}dirty=!!swing;paintSwing(now);
  for(let i=shots.length-1;i>=0;i--){const shot=shots[i];
   if(!valid(shot,wall)||(shot.hitAt!==undefined?now>shot.hitAt+Math.max(linger,archerFlight.tailMs(shot.skillId)):now>shot.end+320)){remove(i);continue}
   if(shot.index>=0&&shot.hitAt===undefined&&shot.pair?.foes[shot.index]?.hp<=0){remove(i);continue}
   dirty=true;paint(shot,now);
  }
  ctx.globalAlpha=1;
 }
 return {spellFlight:spellTrails.draw,piercingHeading,paintedPoints,hitPoint,swingTrail,heroStyle,arrowPose,arrowLength,arrowURL:archerFlight.texture(-1).src,drawArrow,drawNockedArrow,releaseTime,petStyle,enemyStyle:body=>enemyStyles[body],heroCast,planEnemy,enemyHit,heroHit,enemyPose,render,clear,
  stats:()=>({...counters,active:shots.length})};
})();
