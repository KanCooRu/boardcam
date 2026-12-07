'use strict';
function heroRigURL(key){return './assets/hero-rigs/'+key+'.webp?v='+(['paladin-1','paladin-2','paladin-3'].includes(key)?137:135)}

// All positions are in the 512-unit painted pose. Only translation and rotation move equipment.
const skinMotion=(()=>{
 const DEG=Math.PI/180;
 const timing={
  warrior:[145,270],shadow:[95,270],paladin:[163,270],mage:[112,151],archer:[102,137]
 };
 const flourish={sword:[-7,5],dagger:[-26,18],offhand:[18,-19],mace:[-14,12],shield:[-13,7],staff:[-13,15],book:[-8,9],bow:[-6,5]};
 const swingTracks=new WeakMap();
 const unit=t=>Math.max(0,Math.min(1,t));
 const ease=t=>{t=unit(t);return t*t*(3-2*t)};
 const clamp=unit;
 const sample=(first,last,t)=>Math.round(first+(last-first)*unit(t));
 const arc=(a,b)=>(b-a+540)%360-180;
 // Time-weighted, monotone cubic interpolation. Interior keys keep their angular velocity.
 // A direction reversal stops at its key, even when the neighbouring spans differ in length.
 function tangent(a,b){
  return a*b>0?2*a*b/(a+b):0;
 }
 function track(keys,time){
  let i=0;while(i<keys.length-2&&time>keys[i+1][0])i++;
  const [start,a]=keys[i],[end,b]=keys[i+1],dt=end-start,t=unit((time-start)/dt);
  const slope=(b-a)/dt,prev=keys[i-1],next=keys[i+2];
  const m0=prev?tangent((a-prev[1])/(start-prev[0]),slope):0;
  const m1=next?tangent(slope,(next[1]-b)/(next[0]-end)):0;
  return a+(b-a)*t*t*(3-2*t)+dt*t*(1-t)*((1-t)*m0-t*m1);
 }
 // Closed-form response to one impulse. Units are seconds; frame cadence never changes the trajectory.
 function spring(state,now){
  const t=Math.max(0,(now-state.at)/1000)*state.speed;
  if(t>.75)return {x:0,v:0};
  const {frequency:w,damping:d}=state,decay=Math.exp(-d*t);
  const a=state.x,b=(state.v+d*a)/w,c=Math.cos(w*t),n=Math.sin(w*t);
  const x=decay*(a*c+b*n);
  return {x,v:decay*w*(b*c-a*n)-d*x};
 }
 function impulse(previous,now,strength,mass,speed){
  const prior=previous?spring(previous,now):{x:0,v:0};
  return {at:now,x:prior.x,v:Math.max(-260,Math.min(260,prior.v*(previous?.speed||speed)/speed+strength/mass)),
   damping:17/Math.sqrt(mass),frequency:20/Math.sqrt(mass),speed};
 }
 // Hermite tangents join the whole stride. A planted foot can hold while its hips keep travelling.
 function stridePath(points){
  const count=points.length,slopes=points.map((point,i)=>[1,2,3].map(k=>{
   if(!i||i===count-1)return 0;
   const prev=points[i-1],next=points[i+1];
   const a=((point[k]||0)-(prev[k]||0))/(point[0]-prev[0]);
   const b=((next[k]||0)-(point[k]||0))/(next[0]-point[0]);
   return a*b<=0?0:2*a*b/(a+b);
  }));
  const output=[];
  for(let i=0;i<count-1;i++){
   const a=points[i],b=points[i+1],dt=b[0]-a[0],steps=Math.max(1,Math.ceil(dt/16));
   for(let j=0;j<steps;j++){
    const t=j/steps,t2=t*t,t3=t2*t;
    const pose=[a[0]+dt*t];
    for(let k=1;k<=3;k++)pose.push((2*t3-3*t2+1)*(a[k]||0)+(t3-2*t2+t)*dt*slopes[i][k-1]+(-2*t3+3*t2)*(b[k]||0)+(t3-t2)*dt*slopes[i+1][k-1]);
    output.push(pose);
   }
  }
  output.push(points[count-1]);return output;
 }
 // Shared by adventure and the world-boss camera; distances are in scene pixels.
 function attackStride(job,heroSize,d,melee,hits,effect='',skillId=-1){
  if(job==='archer'&&skillId===57)return [[0,0,0,0],[650,0,0,0]];
  const heavy=effect==='quake'||effect==='holy';
  const rush=effect==='dash'||job==='shadow',brace=effect==='shield';
  const lean=brace?1.8:heavy?3.8:rush?4:2.8;
  const lift=heroSize*(melee?(heavy?.052:rush?.038:brace?.008:.022):.010);
  const plant=heavy?181:rush?125:brace?154:160,contactReach=brace?d*.67:d;
  const pull=heroSize*(heavy?.062:rush?.024:.038);
  const path=[[0,0,0,0],[72,-pull*.48,-lean*.5,.6],[plant,-pull,-lean,heavy?-lift*.9:1.8],
   [218,contactReach*(rush?.70:.51),.5,-lift],[254,contactReach*.97,lean*.65,-lift*.26],
   [270,contactReach,lean*.72,0],[288,contactReach*.99,lean*.68,heavy?1.1:0]];
  for(let j=1;j<hits;j++){const t=270+j*70;path.push([t-20,contactReach*.91,-.5],[t,contactReach,1.5],[t+18,contactReach*.97,.5]);}
  const release=270+(hits-1)*70;
  path.push([release+42,contactReach*(heavy?.94:.86),.5,0],[Math.min(624,release+(heavy?160:125)),contactReach*.35,-.6,-lift*.40],[650,0,0,0]);
  return stridePath(path);
 }
 function strideAt(stride,t){
  let lo=0,hi=stride.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(stride[mid][0]<=t)lo=mid;else hi=mid}
  const a=stride[lo],b=stride[hi];
  const u=unit((t-a[0])/(b[0]-a[0]));
  return [1,2,3].map(k=>(a[k]||0)+((b[k]||0)-(a[k]||0))*u);
 }
 function swing(part,job,time,hits=1,ranged=false){
  const a=part.angles;
  if(time===null||time<=0||time>=650)return a[0];
  const [wind,impact]=ranged&&job!=='mage'&&job!=='archer'?[108,145]:timing[job];
  const sword=job==='warrior'&&part.kind==='sword'&&!ranged;
  const [pull,push]=sword?[0,0]:(flourish[part.kind]||flourish.sword);
  let tracks=swingTracks.get(part);
  if(!tracks){tracks=new Map();swingTracks.set(part,tracks);}
  const id=hits*2+Number(ranged);
  if(!tracks.has(id)){
   let d=arc(a[0],a[1]);
   if(job==='warrior'&&part.kind==='sword'&&d>120)d-=360;
   const ready=a[0]+d+pull;
   let strike=ready+arc(ready,a[2])+push;
   if(job==='warrior'&&part.kind==='sword'&&strike-ready< -110)strike+=360;
   const last=impact+(hits-1)*70,follow=strike+arc(strike,a[3]);
   const snap=sword?wind:Math.max(wind,impact-(job==='archer'?30:job==='mage'?42:78));
   const keys=[[0,a[0]],[wind,ready]];
   if(snap>wind)keys.push([snap,ready+.08*push]);
   // Accelerate through contact, then let the weapon's weight carry the follow-through.
   keys.push([impact-14,strike-Math.sign(strike-ready)*Math.min(18,Math.abs(strike-ready)*.09)],[impact,strike]);
   for(let j=1;j<hits;j++)keys.push([impact+(j-.52)*70,strike-(sword?15:1.1*push)],[impact+j*70,strike]);
   keys.push([last+Math.min(108,(650-last)*.40),follow],[650,follow+arc(follow,a[0])]);
   tracks.set(id,keys);
  }
  return track(tracks.get(id),time);
 }
 function rotated(part,pose,angle,point){
  const x=point[0]-part.pivot[0],y=point[1]-part.pivot[1],r=angle*DEG,h=part.hands[pose];
  return [h[0]+Math.cos(r)*x-Math.sin(r)*y,h[1]+Math.sin(r)*x+Math.cos(r)*y];
 }
 function tension(time,hits){
  if(time===null||time<0)return 0;
  if(time<137)return ease(time/115);
  const elapsed=time-137,beat=Math.floor(elapsed/70);
  if(beat<hits-1){const t=elapsed%70;return t<18?1-ease(t/18):ease((t-18)/52)}
  return 1-ease((elapsed-(hits-1)*70)/22);
 }
 function bowLine(part,pose,angle,time,hits){
  const [a,b]=part.stringTips.map(end=>rotated(part,pose,angle,end));
  const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  const wrist=part.drawHands?.[1];
  const pull=tension(time,hits);
  const dx=wrist?wrist[0]-mid[0]:-88;
  const dy=wrist?wrist[1]-mid[1]:0;
  return [a,[mid[0]+dx*pull,mid[1]+dy*pull],b];
 }
 function paintPose(ctx,img,region){
  if(!region)return;
  const [sx,sy,w,h,x,y]=region;
  ctx.drawImage(img,sx,sy,w,h,x,y,w,h);
 }
 function paintPart(ctx,img,part,pose,angle,time,hits){
  if(part.stringTips){
   const [a,nock,b]=bowLine(part,pose,angle,time,hits);
   ctx.save();ctx.beginPath();ctx.strokeStyle='rgba(230,214,179,.88)';ctx.lineWidth=1.45;
   ctx.moveTo(...a);ctx.lineTo(...nock);ctx.lineTo(...b);ctx.stroke();ctx.restore();
  }
  const [sx,sy,w,h]=part.rect;
  ctx.save();ctx.translate(...part.hands[pose]);ctx.rotate(angle*DEG);
  ctx.drawImage(img,sx,sy,w,h,-part.pivot[0],-part.pivot[1],w,h);
  ctx.restore();
 }
 const swordKeys=[[0,33],[80,-92],[132,-159],[167,-149],[208,-95],[247,-26],[270,3],[325,24],[395,32],[650,33]];
 function swordAngle(time,hits){
  const last=(hits-1)*70;
  if(time>270&&time<=270+last)return 3-17*Math.sin(Math.PI*((time-270)%70)/70);
  if(time>270)time=270+(time-270-last)*380/(380-last);
  return track(swordKeys,time);
 }
 // The combat clock selects a painted pose. A blade never interpolates through body pixels.
 function heroFrame(body,time,hits){
  const rangedClass=body==='mage'||body==='archer';
  const ready=body==='shadow'?95:body==='paladin'?163:body==='archer'?120:145;
  const release=body==='archer'?99:body==='mage'?115:225;
  if(rangedClass){const peak=body==='archer'?137:151;
   if(time<release)return sample(12,16,ease(time/release));
   if(time<peak)return sample(16,20,ease((time-release)/(peak-release)));
   if(time<270)return 20;
  }
  if(time<ready)return sample(12,16,ease(time/ready));
  if(time<release)return 16;
  if(time<270)return sample(16,20,ease((time-release)/(270-release)));
  const end=270+70*(hits-1);
  if(time<end){const beat=(time-270)%70;return beat<28?sample(20,22,beat/28):sample(22,20,(beat-28)/42)}
  if(time<end+35)return 20;
  if(time<end+90)return sample(20,24,ease((time-end-35)/55));
  const home=clamp((time-end-90)/Math.max(20,650-end-90));
  if(!rangedClass&&hits<=3&&home>.54)return sample(34,45,ease((home-.54)/.46));
  return sample(24,28,ease(home/(rangedClass||hits>3?1:.54)))%28;
 }
 const poseIndex=frame=>frame>=12&&frame<28?Math.round((frame-12)/4)%4:0;
 // Full-figure paintings and their blade bearings share one clock. The last
 // strike always has enough time to lower the sword and recover to guard.
 const eclipseStrokes=[[0,0],[45,4],[90,5],[134,1],[177,6],[216,7],[270,2],
  [309,8],[351,9],[400,10],[446,3],[536,11],[650,0]];
 const swordTransitions={'0-1':[0,4,5,1],'1-2':[1,6,7,2],'2-3':[2,8,9,10,3],'3-0':[3,11,0]};
 const forwardForms=new Set(['cleave','flurry','breaker','plant']);
 function eclipseTime(time,hits){
  const last=270+70*(hits-1);
  if(time<=270)return time;
  if(time<last)return 270+39*Math.sin(Math.PI*((time-270)%70)/70)**2;
  return 270+380*(time-last)/(650-last);
 }
 function attackPose(key,time,hits,defaultPose,action,ranged){
  const pose=action?.pose??defaultPose;
  if(time===null||time<=0||time>=650||action?.walk)return pose;
  if(key.startsWith('mage-')&&action?.form==='cast'&&pose===3)return 1;
  if(key.startsWith('shadow-')&&action?.strokes>1&&!ranged){
   const release=270,end=release+(action.strokes-1)*70;
   if(time>=release&&time<end){
    return skillMotion.sample('shadow',action.id,release,hits,false).pose;
   }
   if(time>=end&&action.form==='flurry'&&pose===3)return 1;
  }
  if(key==='warrior-season2'&&!ranged&&action&&forwardForms.has(action.form)){
   const {from,to,mix}=action;
   const path=swordTransitions[from+'-'+to]||swordTransitions[to+'-'+from];
   if(!path)return pose;
   return path[Math.round((path[0]===from?mix:1-mix)*(path.length-1))];
  }
  if(key.startsWith('warrior-')&&!ranged&&!action){
   const clock=eclipseTime(time,hits);
   if(key!=='warrior-season2')return clock<67?0:clock<202?1:clock<358?2:clock<548?3:0;
   for(let i=1;i<eclipseStrokes.length;i++){
    if(clock<(eclipseStrokes[i-1][0]+eclipseStrokes[i][0])/2)return eclipseStrokes[i-1][1];
   }
   return 0;
  }
  if(!action&&(key.startsWith('archer-')||key.startsWith('mage-'))){
   const release=key.startsWith('archer-')?137:151;
   if(time<release)return time<release*.39?0:1;
   const elapsed=time-release;
   if(elapsed<(hits-1)*70)return elapsed%70<33?2:1;
   const sinceLast=elapsed-(hits-1)*70;
   return sinceLast<78?2:sinceLast<245?3:0;
  }
  return pose;
 }
 // Authored in actor space (right = 0°, down = 90°). Costumes supply their own
 // painted wrist and weapon mesh, but never their own timing or swing direction.
 const castSword=[[0,33],[82,-119],[145,-8],[207,22],[340,36],[650,33]];
 const hammer=[[0,109],[75,150],[151,248],[185,260],[221,300],[270,369],[341,383],[480,428],[650,469]];
 const castHammer=[[0,109],[75,176],[106,238],[145,358],[205,381],[390,413],[650,469]];
 const bladeCast=[[0,128],[42,92],[77,39],[145,-9],[220,7],[305,41],[650,128]];
 const dagger=[[0,128],[78,90],[136,103],[189,73],[244,9],[270,-11],[335,9],[433,56],[650,128]];
 const secondBlade=[[0,55],[84,39],[157,32],[214,20],[270,2],[331,-17],[420,27],[650,55]];
 const staff=[[0,-76],[86,-110],[113,-103],[151,-6],[225,4],[350,-36],[650,-76]];
 function flatTip(key,part){
  if(part.tip)return part.tip;
  const [,,w,h]=part.rect,[px,py]=part.pivot;
  switch(part.kind){
   case 'sword':return [w-2,py];
   case 'shield':case 'book':{
    const direction=WEAPON_VIEWS[key]?.[part.kind]?.[0]?.[2];
    return direction?[px+direction[0],py+direction[1]]:[px,0];
   }
   case 'dagger':case 'offhand':return [px>w/2?0:w-1,h*.8];
   default:return [px<w/2?w-2:2,h*.5];
  }
 }
 const bearings=new WeakMap();
 function flatBearing(key,part){
  if(!bearings.has(part)){
   const tip=flatTip(key,part);
   bearings.set(part,Math.atan2(tip[1]-part.pivot[1],tip[0]-part.pivot[0])/DEG);
  }
  return bearings.get(part);
 }
 function repeatStroke(keys,t,hits,hit,recoil){
  if(t<=hit||hits<=1)return track(keys,t);
  const end=hit+(hits-1)*70;
  if(t<end)return track(keys,hit)-recoil*Math.sin(Math.PI*((t-hit)%70)/70)**2;
  return track(keys,hit+(t-end)*(650-hit)/(650-end));
 }
 function classBearing(job,kind,time,hits,ranged){
  const t=time??0,master=SKIN_RIGS[job+'-0'].parts.find(p=>p.kind===kind);
  switch(kind){
   case 'sword':return ranged?repeatStroke(castSword,t,hits,145,12):swordAngle(t,hits);
   case 'mace':return repeatStroke(ranged?castHammer:hammer,t,hits,ranged?145:270,16);
   case 'dagger':return repeatStroke(ranged?bladeCast:dagger,t,hits,ranged?145:270,21);
   case 'offhand':return repeatStroke(secondBlade,t,hits,270,-17);
   case 'staff':return repeatStroke(staff,t,hits,151,13);
   default:return swing(master,job,t,hits,ranged)+flatBearing(job+'-0',master);
  }
 }
 function weaponAngle(key,part,time,hits=1,ranged=false){
  const job=key.split('-')[0];
  if(part.kind==='bow'){
   const master=SKIN_RIGS['archer-0'].parts[0],t=time??0;
   const rest=1-ease(Math.min(t/65,(650-t)/160));
   return swing(master,job,t,hits,ranged)+rest*(part.angles[0]-master.angles[0]);
  }
  return classBearing(job,part.kind,time,hits,ranged)-flatBearing(key,part);
 }
 function weaponPose(key,part,pose,time,hits,ranged,replacement,action){
  const job=key.split('-')[0],kind=part.kind;
  if(kind==='bow'){
   const angle=weaponAngle(key,part,time,hits,ranged)+(action?.pitch||0);
   return {key,part,angle,projected:weaponDepth.view(key,part,pose,angle,time,hits,ranged,replacement)};
  }
  const rest=classBearing(job,kind,null,1,ranged);
  let bearing=classBearing(job,kind,time,action?.strokes??hits,ranged);
  if(action?.held)bearing=rest;
  if(action){
   const leverage={sword:.42,mace:.29,dagger:.55,offhand:-.5,shield:-.48,book:.31}[kind]??1;
   bearing+=action.pitch*leverage;
   if(Number.isFinite(action.aim)&&['staff','mace','dagger'].includes(kind)){
    // At the two fades the authored direction is constant. Interpolate from
    // guard, so crossing the +/-180 seam never reverses a partially drawn swing.
    bearing=rest+arc(rest,action.aim)*ease(action.weight)-action.lean;
   }
   if(kind==='mace'&&action.id===9)bearing=rest+arc(rest,-111)*ease(action.weight);
  }
  const angle=bearing-flatBearing(key,part);
  const projected=weaponDepth.view(key,part,pose,angle,time,hits,ranged,replacement,{bearing});
  return {key,part,angle,projected};
 }
 // Find where the nocked shaft crosses the bow's riser. The cheek and
 // bow hand both stay on the original painted fingers, even on long-limbed bows.
 function bowShelf(tip,cheek,ends,pose){
  if(pose!==1||!cheek)return tip;
  const slope=Math.tan(8*DEG),dx=ends[1][0]-ends[0][0],dy=ends[1][1]-ends[0][1];
  const cross=dy-slope*dx;
  if(Math.abs(cross)<1)return tip;
  const u=(cheek[1]-tip[1]+slope*(tip[0]-cheek[0]))/cross;
  return [tip[0]+u*dx,tip[1]+u*dy];
 }
 function strikingPart(job,id,time){
  if(job==='paladin'&&id===9)return 'shield';
  if(job==='shadow'&&(id===5||id===7)&&time>=305&&Math.floor((time-235)/70)%2)return 'offhand';
  return {warrior:'sword',shadow:'dagger',paladin:'mace',mage:'staff',archer:'bow'}[job];
 }
 function contactPoint(item,pose){
  const {key,part,angle,projected}=item;
  if(part.kind==='shield'){
   if(projected){
    const corners=[];
    for(const region of projected.frame.slice(0,2))if(region){
     const [,,w,h,x,y]=region;
     corners.push([x+w,y+h*.5]);
    }
    const p=corners.reduce((a,b)=>b[0]>a[0]?b:a);
    return rotated(part,pose,projected.angle/DEG,[part.pivot[0]+p[0],part.pivot[1]+p[1]]);
   }
   return rotated(part,pose,angle,[part.rect[2]-2,part.pivot[1]]);
  }
  return projected?.tip||rotated(part,pose,angle,flatTip(key,part));
 }
 // Use the projected weapon at the damage beat when placing the attack stride.
 function contactTip(key,id,hits){
  const rig=SKIN_RIGS[key],job=key.split('-')[0];if(!rig)return [.88,.51];
  const action=skillMotion.sample(job,id,270,hits,false),pose=attackPose(key,270,hits,2,action,false);
  const paintedShield=id===9&&rig.contacts?.shield?.[pose];
  const part=rig.parts.find(p=>p.kind===(id===9?'shield':'sword'))||
   rig.parts.find(p=>!['shield','offhand','book'].includes(p.kind));
  if(!part)return [.88,.51];
  const {angle,projected}=weaponPose(key,part,pose,270,hits,false,selectedWeaponAppearance(job),action);
  let [x,y]=paintedShield||contactPoint({key,part,angle,projected},pose);
  if(action){
   const foot=rig.body[0],cx=foot[4]+foot[2]/2,cy=foot[5]+foot[3],a=action.lean*DEG;
   const dx=x-cx,dy=y-cy;
   x=cx+action.x+dx*Math.cos(a)-dy*Math.sin(a);y=cy+action.y+dx*Math.sin(a)+dy*Math.cos(a);
  }
  return [x/512,y/512];
 }
 function paintLayers(ctx,img,rig,key,pose,time,hits=1,ranged=false,replacement=null,action=null,secondary=null){
  const job=key.split('-')[0];
  if(action?.twilight)return twilightRain.paint(ctx,img,rig,key,time,action,secondary,replacement,paintPose);
  let muzzle=null;
  const foot=rig.body[0],pivotX=foot[4]+foot[2]/2,pivotY=foot[5]+foot[3];
  if(action){
   ctx.save();ctx.translate(pivotX+action.x,pivotY+action.y);ctx.rotate(action.lean*DEG);ctx.translate(-pivotX,-pivotY);
  }
  // Retimed skill draws use the same release for the string, the depth view and the arrow.
  const handClock=action?.clock??time,shots=action?.salvo??hits;
  const equipment=rig.parts.map(part=>weaponPose(key,action?.arm&&part.kind==='mace'?action.arm.mace:part,pose,handClock,shots,ranged,replacement,action));
  function flat(part,angle){
   if(replacement&&!replacement.failed&&part.kind!=='shield'&&part.kind!=='book'){
    if(replacement.ready)muzzle=paintSignaturePart(ctx,replacement,part,pose,angle,handClock,shots)||muzzle;
   }else{
    paintPart(ctx,img,part,pose,angle,handClock,shots);
    if(part.tip){
     muzzle=rotated(part,pose,angle,part.tip);
     if(part.stringTips)muzzle=bowShelf(muzzle,part.drawHands?.[1],part.stringTips.map(end=>rotated(part,pose,angle,end)),pose);
    }
    else if(['sword','mace','dagger'].includes(part.kind)){
     const far=part.pivot[0]<part.rect[2]/2?part.rect[2]-2:2;
     muzzle=rotated(part,pose,angle,[far,part.rect[3]*.5]);
    }
   }
  }
  for(const item of equipment){
   if(item.projected)weaponDepth.paint(ctx,item.projected,false);
   else if(item.part.order<0)flat(item.part,item.angle);
  }
  secondaryMotion.paint(ctx,secondary,false);
  if(action?.walk?.image&&action.walk.frame){
   const walk=action.walk,half=walk.image.naturalWidth/2;
   ctx.drawImage(walk.image,(walk.frame-1)*half,0,half,walk.image.naturalHeight,0,0,512,512);
  }else if(action?.arm)paintPose(ctx,action.arm.image,action.arm.body);
  else paintPose(ctx,img,rig.body[pose]);
  secondaryMotion.paint(ctx,secondary,true);
  for(const item of equipment){
   if(item.projected){
    weaponDepth.paint(ctx,item.projected,true);
    if(!['offhand','shield','book'].includes(item.part.kind))muzzle=item.projected.tip;
   }else if(item.part.order>=0)flat(item.part,item.angle);
  }
  const strike=strikingPart(job,action?.id,time);
  const contact=equipment.find(item=>item.part.kind===strike);
  if(strike==='shield'&&rig.contacts?.shield?.[pose])muzzle=rig.contacts.shield[pose];
  else if(contact&&strike!=='bow')muzzle=contactPoint(contact,pose);
  const nocked=action?.nocked??((time>=65&&time<137)||(time>=155&&time<137+(hits-1)*70&&(time-137)%70>=18));
  if(job==='archer'&&time!==null&&nocked&&typeof archerFlight!=='undefined'){
   const bow=equipment.find(item=>item.part.kind==='bow');
   if(bow&&muzzle){
    const nock=bow.projected?.string?.nock||bowLine(bow.part,pose,bow.angle,handClock,shots)[1];
    const drawArrow=typeof rangedCombat==='undefined'?archerFlight.nocked:rangedCombat.drawNockedArrow;
    drawArrow(ctx,nock,muzzle,bow.part.drawHands?.[1]||nock,action?.id??-1);
   }
  }
  if(action?.arm)paintPose(ctx,action.arm.image,action.arm.palm);
  else paintPose(ctx,img,rig.palm[pose]);
  if(action){
   ctx.restore();
   if(muzzle){
    const x=muzzle[0]-pivotX,y=muzzle[1]-pivotY,angle=action.lean*DEG;
    muzzle=[pivotX+action.x+x*Math.cos(angle)-y*Math.sin(angle),pivotY+action.y+x*Math.sin(angle)+y*Math.cos(angle)];
   }
  }
  return muzzle;
 }
 function paintActor(ctx,img,rig,key,pose,time,hits=1,ranged=false,replacement=null,slot=-1,skillId=-1,walk=null,movement=null){
  if(typeof hairVolume!=='undefined'){
   img=hairVolume.texture(img,key,'rig');
   if(walk?.image)walk={...walk,image:hairVolume.texture(walk.image,key,'walk')};
  }
  let action=walk?{pose:0,x:0,y:0,lean:0,pitch:walk.pitch,walk}:skillId<0?null:skillMotion.sample(key.split('-')[0],skillId,time,hits,ranged);
  if(action?.id===57&&key.startsWith('archer-'))action.twilight=twilightRain.sample(key,time);
  pose=action?.twilight?.frame.basePose??attackPose(key,time,hits,pose,action,ranged);
  // Select the plated hand and the shaft socket as one exposure before adding root motion.
  const arm=paladinMotion.sample(key,time,action);
  if(arm){
   pose=arm.base;
   action={x:0,y:0,lean:0,pitch:0,...action,arm};
  }
  if(!action&&time===null&&movement?.animate){
   const breath=Math.sin(movement.now*.00215);
   action={x:0,y:0,lean:.16*breath,pitch:0};
  }
  const attachmentPose=walk?.image&&walk.frame?3+walk.frame:(pose<4?pose:-1);
  const secondary=secondaryMotion.tick(movement?.owner,key,attachmentPose,action,movement);
  return slot>=0&&typeof unityHeroes!=='undefined'?unityHeroes.draw(slot,ctx,img,rig,key,pose,time,hits,ranged,replacement,paintLayers,action,secondary):
   paintLayers(ctx,img,rig,key,pose,time,hits,ranged,replacement,action,secondary);
 }
 return {attackPose,weaponAngle,bowShelf,strikingPart,spring,impulse,tension,contactTip,attackStride,strideAt,swing,rotated,bowLine,heroFrame,poseIndex,swordAngle,paintActor};
})();
