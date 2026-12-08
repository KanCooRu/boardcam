'use strict';

function raidContactGlint(field,x,y,strong){
 if(!field||document.hidden||!motionAllowed())return;
 const glint=document.createElement('i');
 glint.className='raid-contact-glint'+(strong?' strong':'');
 glint.setAttribute('aria-hidden','true');glint.style.left=x;glint.style.top=y;
 field.appendChild(glint);
 setTimeout(()=>glint.remove(),strong?200:110);
 if(strong)shakeImpactStage(field);
}

let worldBossFlameImage;
function loadWorldBossFlame(){
 if(!worldBossFlameImage || (worldBossFlameImage.complete&&!worldBossFlameImage.naturalWidth)){
  worldBossFlameImage=new Image();
  worldBossFlameImage.decoding='async';
  worldBossFlameImage.src='./assets/world-boss-breath.webp';
 }
 return worldBossFlameImage;
}

// Stage coordinates include the two ground planes. Only the encounter clock resolves combat.
function createWorldBossMotion(stage,onImpact,petId) {
 const hero=stage.querySelector('.wb-player'), boss=stage.querySelector('.wb-dragon');
 const cel=stage.querySelector('.wb-rig'), layer=stage.querySelector('.wb-trails');
 const floorLayer=stage.querySelector('.wb-ground-trails');
 const groundCtx=floorLayer?.getContext?.('2d');
 const ctx=layer.getContext('2d'), brush=cel.getContext('2d');
 if(!ctx?.createRadialGradient||!brush?.drawImage)return null;
 const dragon=boss.querySelector('img'),petNode=stage.querySelector('.wb-pet');
 let companionBox=null;
 const body=document.createElement('canvas'),bodyBrush=body.getContext('2d'),poses=new Image();
 const lips=[[.064,.542],[.092,.326],[.084,.456],[.066,.552],[.051,.453],[.066,.511]];
 const mouths=lips.map((lip,i)=>enemyMotion.landmark('world-guardian',lip,i));
 let lastBody=-1,lastRevision=-1;
 body.className='wb-guardian-pose';body.width=512;body.height=384;body.hidden=true;body.setAttribute('aria-hidden','true');boss.appendChild(body);
 poses.decoding='async';if(motionAllowed())poses.src='./assets/enemy-motion/world-guardian.webp';
 const job=s.classId, outfit=job+'-'+outfitRigRank();
 const pad=weaponFramePadding(job);
 cel.width=cel.height=512+2*pad;
 cel.classList.toggle('greatsword-cel',job==='warrior');
 const rig=SKIN_RIGS[outfit], image=new Image();
 let ready=false, disposed=false, raf=0, move=null, dx=0,dy=0, breathAt=Infinity, lastFire=-Infinity, struckAt=-Infinity, strikeWeight=0;
 let piercingHeading=0,muzzle=null,poseTime,poseIndex,poseWeapon,poseSkin,poseDepth,heroRevision,materialFrame, pending=[],width,height,unit;
 let h,b,heroRotation=0;
 const clamp=t=>Math.max(0,Math.min(1,t));
 const fade=t=>{t=clamp(t);return t*t*(3-2*t)};
 const clock=()=>performance.now(),posesClock=createActorMotionClock();
 let breathPoseAt=Infinity,lastFirePose=-Infinity;
 function size(){
  width=stage.clientWidth;height=stage.clientHeight;
  if(!width||!height)return;
  const ratio=Math.min(2,window.devicePixelRatio||1);
  layer.width=Math.round(width*ratio);layer.height=Math.round(height*ratio);ctx.imageSmoothingQuality='high';
  ctx.setTransform(ratio,0,0,ratio,0,0);unit=width/390;
  if(groundCtx){floorLayer.width=layer.width;floorLayer.height=layer.height;groundCtx.setTransform(ratio,0,0,ratio,0,0)}
  const box=n=>({x:n.offsetLeft,y:n.offsetTop,w:n.offsetWidth,h:n.offsetHeight});
  h=box(hero);b=box(boss);companionBox=petNode?box(petNode):null;
 }
 const observer=new ResizeObserver(size);observer.observe(stage);size();
 if(rig){
  image.decoding='async';
  image.onload=()=>{if(disposed)return;ready=true;paintPose(null,false);wake()};
  selectedWeaponAppearance(job)?.loaded.then(()=>{if(!disposed&&!motionAllowed())paintPose(null,false)});
  if(typeof weaponDepth!=='undefined')weaponDepth.readyFor(outfit,selectedWeaponAppearance(job)).then(()=>{if(!disposed&&!motionAllowed())paintPose(null,false)});
  Promise.all([secondaryMotion.ready(outfit),twilightRain.ready(outfit),paladinMotion.ready(outfit)]).then(()=>{if(!disposed&&ready&&!motionAllowed())paintPose(null,false)});
  image.src=heroRigURL(outfit);
 }
 function paintPose(time,ranged,movement=null){
  if(!ready)return;
  const body=ranged&&job!=='mage'&&job!=='archer'?'mage':job;
  const index=time===null?0:skinMotion.poseIndex(skinMotion.heroFrame(body,time,move?.hits||1));
  const replacement=selectedWeaponAppearance(job),weapon=replacement?.ready?replacement.image:null;
  const depth=typeof weaponDepth!=='undefined'?weaponDepth.version():0;
  const moving=!!move||!!movement?.hurt;
  const now=movement?.now||0,idleFrame=movement?.animate&&!moving?Math.floor(now*30/1000):'';
  const stamp=secondaryMotion.stamp(outfit,hero,now,moving,movement?.animate)+'|'+idleFrame;
  if(materialFrame===stamp&&heroRevision===enemyUnity.revision(5)&&poseTime===time&&poseIndex===index&&poseWeapon===weapon&&poseSkin===replacement?.skin&&poseDepth===depth)return;
  materialFrame=stamp;poseWeapon=weapon;poseSkin=replacement?.skin;poseDepth=depth;heroRevision=enemyUnity.revision(5);
  brush.clearRect(0,0,cel.width,cel.height);
  brush.save();brush.translate(pad,pad);
  muzzle=skinMotion.paintActor(brush,image,rig,outfit,index,time,move?.hits||1,ranged,replacement,0,move?.skillId??-1,null,movement);
  brush.restore();poseTime=time;poseIndex=index;hero.classList.add('wb-rig-ready');
 }
 function target(){return {x:b.x+b.w*.28,y:b.y+b.h*.67}}
 function actorMotion(now){
  const m=move;
  let t=m?(now-m.start)/m.factor:650,rotation=0;
  dx=dy=0;
  if(m&&t<650){
   const p=m.path;while(m.index+2<p.length&&p[m.index+1][0]<=t)m.index++;
   const a=p[m.index],z=p[m.index+1],f=clamp((t-a[0])/(z[0]-a[0]));
   const mix=k=>a[k]+(z[k]-a[k])*f, carry=1-fade(t/200);
   dx=mix(1)+m.originX*carry;rotation=mix(2);
   dy=mix(3)+m.originY*carry+(m.reach?Math.max(0,mix(1)/m.reach)*m.rise:0);
  }else{
   move=null;
   const cycle=now/570;
   rotation=.82*Math.sin(cycle)+.34*Math.sin(cycle*.43);
   dx=h.w*.0035*Math.sin(cycle*.64);
  }
  // The fire impact bends the player's stance without interrupting their current swing.
  const hurt=clamp((now-lastFirePose)/390),brace=Math.sin(hurt*Math.PI)*(1-hurt);
  dx-=h.w*.09*brace;dy-=h.w*.025*brace;rotation-=5*brace;
  heroRotation=rotation*Math.PI/180;
  paintPose(move?t:null,!!move?.ranged,{owner:hero,now,animate:true,x:512*dx/h.w,y:512*dy/h.w,lean:rotation,hurt:brace>.001});
  hero.style.transform='translate3d('+dx.toFixed(2)+'px,'+dy.toFixed(2)+'px,0) rotate('+rotation.toFixed(2)+'deg)';
 }
 let atlas=motionAllowed()?loadWorldBossFlame():null;
 const plume=document.createElement('canvas');plume.width=512;plume.height=192;
 const ink=plume.getContext('2d');
 // A small radial light illuminates the existing scene under the painted fire.
 const light=document.createElement('canvas');light.width=light.height=64;
 const lamp=light.getContext('2d'),halo=lamp.createRadialGradient(32,32,0,32,32,32);
 halo.addColorStop(0,'#ffd386');halo.addColorStop(.22,'rgba(255,139,46,.7)');
 halo.addColorStop(.6,'rgba(235,68,19,.26)');halo.addColorStop(1,'rgba(210,51,12,0)');
 lamp.fillStyle=halo;lamp.fillRect(0,0,64,64);
 function illuminate(x,y,rx,ry,opacity){
  ctx.globalAlpha=clamp(opacity);
  ctx.drawImage(light,x-rx,y-ry,2*rx,2*ry);
 }
 function paintFlame(elapsed,x,y,vx,vy,front,tail,strength){
  if(!atlas?.naturalWidth||front<=0||tail>=1)return;
  // Sixteen premultiplied-alpha cels, packed four across. The emission point is
  // at 5% of each cel; keep it fixed while the expanding head travels forward.
  const frame=Math.floor(elapsed*32/1000)%16;
  const sw=atlas.naturalWidth/4,sh=atlas.naturalHeight/4,sx=frame%4*sw,sy=Math.floor(frame/4)*sh;
  const length=Math.hypot(vx,vy)*front/.80;
  const girth=length*.47*(1+.06*Math.sin(elapsed*.021));
  let texture=atlas,ox=sx,oy=sy;
  if(tail>0){
   ink.clearRect(0,0,sw,sh);ink.drawImage(atlas,sx,sy,sw,sh,0,0,sw,sh);
   const fadeEnd=tail*1.14;
   const mask=ink.createLinearGradient((fadeEnd-.18)*sw,0,fadeEnd*sw,0);
   mask.addColorStop(0,'transparent');mask.addColorStop(1,'#fff');
   ink.globalCompositeOperation='destination-in';ink.fillStyle=mask;ink.fillRect(0,0,sw,sh);
   ink.globalCompositeOperation='source-over';texture=plume;ox=oy=0;
  }
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(vy,vx));
  // Keep the buoyant edge above the jet even when the boss fires to the left.
  if(vx<0)ctx.scale(1,-1);
  ctx.globalAlpha=strength;ctx.drawImage(texture,ox,oy,sw,sh,-length*.05,-girth*.59,length,girth);ctx.restore();
 }
 function fire(now){
  const until=breathAt-now,since=now-lastFire,lasting=since>=0&&since<1060;
  const poseNow=posesClock.now(now),untilPose=breathPoseAt-poseNow,sincePose=poseNow-lastFirePose;
  const wind=untilPose>=220?fade((940-untilPose)/720):1-fade((220-untilPose)/120);
  const breathing=sincePose>=0&&sincePose<1060,idle=Math.sin(poseNow/670);
  // Pivot the intact portrait at its feet. Use the same rigid transform for the mouth.
  const pos=breathing?3.55+2.45*fade(sincePose/1060):untilPose>=940?0:untilPose>=220?3*fade((940-untilPose)/720):3+.55*fade((220-untilPose)/220);
  const pose=enemyMotion.sample('world-guardian',pos);
  const painted=bodyBrush&&poses.complete&&poses.naturalWidth>0;
  if(painted&&(pos!==lastBody||lastRevision!==enemyUnity.revision(3))){
   bodyBrush.clearRect(0,0,512,384);enemyMotion.paint(bodyBrush,poses,'world-guardian',3,pose,0,0,512,384);
   lastBody=pos;lastRevision=enemyUnity.revision(3);body.hidden=false;dragon.style.visibility='hidden';
  }
  const loading=breathing?0:wind;
  const thrust=breathing?1-fade(sincePose/850):untilPose<220?fade((220-untilPose)/220):0;
  const step=breathing?Math.sin(Math.PI*fade((sincePose-160)/820)):0;
  const breath=.5+.5*idle;
  const recovery=clamp((poseNow-struckAt)/240),recoil=strikeWeight*Math.sin(recovery*Math.PI)*(1-recovery);
  const tx=b.w*(.025*recoil+.004*Math.sin(poseNow/1170)+.021*loading-.052*thrust+.017*step),ty=b.h*(-.025*loading+.013*thrust-.009*step-.004*breath);

  const angle=1.18*idle+2.8*recoil+2.35*loading-3.25*thrust+1.4*step,rot=angle*Math.PI/180;
  (painted?body:dragon).style.transform='translate('+tx.toFixed(2)+'px,'+ty.toFixed(2)+'px) rotate('+angle.toFixed(3)+'deg)';
  if(!lasting&&until>940)return;
  const mouth=painted?enemyMotion.place(mouths[pose.frame],pose,512/384):mouths[0],mx=(mouth[0]-.62)*b.w,my=(mouth[1]-.95)*b.h;
  const x=b.x+tx+.62*b.w+mx*Math.cos(rot)-my*Math.sin(rot);
  const y=b.y+ty+.95*b.h+mx*Math.sin(rot)+my*Math.cos(rot);
  const charge=!lasting&&until>220;
  const elapsed=lasting?220+since:Math.max(0,220-until);
  const front=charge?0:fade(elapsed/220);
  const tail=lasting?fade((since-565)/495):0;
  // Aim down the player's lane. A melee lunge into the cone does not shorten it.
  const vx=h.x+h.w*.43-x,vy=h.y+h.h*.51-y;
  const intensity=charge?wind:(1-tail);
  ctx.save();ctx.globalCompositeOperation='lighter';
  illuminate(x,y,(6+19*intensity)*unit,(5+14*intensity)*unit,intensity*.84);
  if(charge){
   for(let i=0;i<9;i++){
    const t=(now/530+i/9)%1,theta=i*2.40+t*.52,dist=(1-t)*28*unit;
    illuminate(x+Math.cos(theta)*dist,y+Math.sin(theta)*dist,1.8*unit,1.1*unit,wind*t);
   }
  }else{
   const arrival=lasting?fade(since/100):0;
   illuminate(x+vx,y+vy+14*unit,48*unit,17*unit,arrival*(1-tail)*.66);
  }
  ctx.restore();
  if(charge)return;
  paintFlame(elapsed,x,y,vx,vy,front,tail,1-.37*tail);
  if(!lasting)return;
  const scorch=(since-35)/640;
  combatEffects.cell(ctx,'fire',scorch,x+vx*(1+.025*clamp(scorch)),y+vy-9*unit,86*unit,70*unit,0,.90);
  combatEffects.cell(ctx,'earth',(since-180)/660,x+vx+8*unit,y+vy+8*unit,100*unit,49*unit,0,.76);
  // Ejected sparks rise independently after the jet cuts out.
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(let i=0;i<15;i++){
   const age=(since-17*i)/(440+i*19);if(age<=0||age>=1)continue;
   const scatter=Math.sin(i*2.4),distance=1+.25*age*scatter;
   const px=x+vx*distance+Math.sin(i*1.8)*13*unit*age;
   const py=y+vy*distance+(Math.cos(i*2.1)*9-35*age)*unit;
   illuminate(px,py,(3-age)*unit,(1.9-age)*unit,Math.sin(Math.PI*age)*.87);
  }
  ctx.restore();
 }
 function projectile(m,now){
  if(!m?.ranged||m.self)return;
  const t=(now-m.realStart)/m.factor, release=rangedCombat.releaseTime(job,m.skillId);
  const bowPoint=(tip=muzzle)=>{
   const x=h.w*((tip?tip[0]/512:.76)-.52),y=h.h*((tip?tip[1]/512:.38)-.90);
   return {x:h.x+dx+h.w*.52+x*Math.cos(heroRotation)-y*Math.sin(heroRotation),
    y:h.y+dy+h.h*.90+x*Math.sin(heroRotation)+y*Math.cos(heroRotation)};
  };
  if(t<release){if(job==='archer')m.nock=bowPoint();return}
  const z=combatEffects.ground(m.skillId)?{x:b.x+b.w*.48,y:b.y+b.h*.965}:target();
  if(job==='archer'||m.skillId>=0){
   m.origins??=[];
   for(let i=0;i<m.hits;i++){
    const age=t-i*70;
    const tail=job==='archer'?archerFlight.tailMs(m.skillId):0,linger=tail||65;
    if(age<release||age>270+linger)continue;
    m.origins[i]??=m.skillId===57?bowPoint(twilightRain.releaseTip(outfit)||muzzle):(i===0&&m.nock)||bowPoint();
    if(m.skillId===18)piercingHeading=Math.atan2(z.y-m.origins[i].y,z.x-m.origins[i].x);
    const progress=clamp((age-release)/(270-release)),after=clamp((age-270)/linger),opacity=1-after;
    if(job==='archer')rangedCombat.drawArrow(ctx,m.origins[i],z,progress+(tail?.69*after:0),m.ranged,width,opacity,m.skillId,i);
    else if(progress<1||!combatEffects.ground(m.skillId))rangedCombat.spellFlight(impactDepth.launchOnGround(m.skillId)?(groundCtx||ctx):ctx,m.origins[i],z,progress,m.ranged,width,opacity,m.skillId,i);
   }
   return;
  }
  if(t>=270)return;
  m.from??=bowPoint();
  const a=m.from,p=clamp((t-release)/(270-release));
  const x=a.x+(z.x-a.x)*p,y=a.y+(z.y-a.y)*p;
  const arrow=['arrow','pierce','rain','dagger'].includes(m.ranged);
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(z.y-a.y,z.x-a.x));ctx.scale(unit,unit);
  const color=arrow?'#efdbac':m.ranged==='ember'?'#ff923d':'#96caff';
  const gradient=ctx.createLinearGradient(-29,0,0,0);gradient.addColorStop(0,'transparent');gradient.addColorStop(1,color);
  ctx.fillStyle=gradient;ctx.fillRect(-29,-1.4,29,2.8);ctx.fillStyle=arrow?'#fff1c7':'#fff4e1';
  if(arrow){ctx.beginPath();ctx.moveTo(4,0);ctx.lineTo(-4,-2.4);ctx.lineTo(-4,2.4);ctx.fill()}
  else{ctx.shadowColor=color;ctx.shadowBlur=9;ctx.beginPath();ctx.ellipse(0,0,5,2.8,0,0,Math.PI*2);ctx.fill()}
  ctx.restore();
 }
 function frame(now){
  raf=0;if(disposed||document.hidden||!motionAllowed())return;
  if(!width||!height){wake();return}
  ctx.clearRect(0,0,width,height);groundCtx?.clearRect(0,0,width,height);actorMotion(posesClock.now(now));projectile(move,now);
  const pet=companionMotion.active(petId);
  if(companionBox&&pet>=0&&companionMotion.sheet(pet).naturalWidth){
   petNode.style.visibility='hidden';
   const cast=move&&!move.self?move:null;
   companionMotion.assist(ctx,pet,cast?(now-cast.realStart)/cast.factor:null,companionBox,target(),270,cast,width);
  }
  fire(now);
  for(let i=0;i<pending.length;){
   if(pending[i].at>now){i++;continue}
   const {hit}=pending.splice(i,1)[0];
   if(!hit.periodic){
    const at=posesClock.now(now);
    strikeWeight=Math.max(struckAt===at?strikeWeight:0,hit.skill>=0||hit.crit?1:.55);
    struckAt=at;
   }
   onImpact(hit);
  }
  wake();
 }
 function wake(){if(!disposed&&!raf&&!document.hidden&&motionAllowed())raf=enemyUnity.requestFrame(frame)}
 function swing(hit,self=false){
  if(!width||!height||document.hidden||!motionAllowed())return false;
  const now=clock(),poseNow=posesClock.now(now),ranged=self||rangedCombat.heroStyle(job,hit.skill);
  const factor=Math.min(1,Math.max(.48,1.4/attackSpeed()));
  if(!hit.periodic&&(!move||poseNow-move.start>=455*move.factor)){
   if(hit.skill>=0)combatEffects.load(hit.skill);
   const reach=ranged?h.w*.045:Math.max(h.w*.12,target().x-(h.x+h.w*.85));
   const rise=ranged?0:Math.min(0,Math.max(-h.w*.7,target().y-(h.y+h.h*.48)));
   move={start:poseNow,realStart:now,factor,ranged,self,reach,rise,skillId:hit.skill,hits:SKILL_RULES[hit.skill]?.hits||1,originX:dx,originY:dy,index:0,path:warriorMotion.attackStride(job,h.w,reach,!ranged,SKILL_RULES[hit.skill]?.hits||1,SKILL_RULES[hit.skill]?.effect,hit.skill)};
  }
  if(!self)pending.push({hit,at:now+(hit.periodic?10:270*factor)});
  wake();return true;
 }
 function reset(){
  enemyUnity.cancelFrame(raf);raf=0;pending=[];move=null;dx=dy=0;posesClock.reset();breathAt=breathPoseAt=Infinity;lastFire=lastFirePose=struckAt=-Infinity;strikeWeight=0;
  if(petNode)petNode.style.visibility='';
  hero.style.transform='';dragon.style.transform='';dragon.style.visibility='';body.hidden=true;lastBody=-1;ctx.clearRect(0,0,width,height);groundCtx?.clearRect(0,0,width,height);paintPose(null,false);
 }
 function visibility(){
  if(document.hidden||!motionAllowed()){reset();return}
  if(!atlas)atlas=loadWorldBossFlame();
  if(!poses.src)poses.src='./assets/enemy-motion/world-guardian.webp';
  wake();
 }
 document.addEventListener('visibilitychange',visibility);
 const media=window.matchMedia?.('(prefers-reduced-motion: reduce)');media?.addEventListener?.('change',visibility);wake();
 return {swing,piercingHeading:()=>piercingHeading,hitStop(ms){if(!disposed&&motionAllowed())posesClock.hold(ms,clock())},
  clock(ms){const now=clock(),next=now+ms;if(Math.abs(next-breathAt)>25)breathPoseAt=posesClock.now(now)+ms;breathAt=next;wake()},
  breath(){lastFire=clock();lastFirePose=posesClock.now(lastFire)},pending:()=>pending.length>0,pendingDamage:()=>pending.reduce((sum,p)=>sum+p.hit.hit,0),
  dispose(){disposed=true;reset();image.onload=null;observer.disconnect();document.removeEventListener('visibilitychange',visibility);media?.removeEventListener?.('change',visibility)}};
}
