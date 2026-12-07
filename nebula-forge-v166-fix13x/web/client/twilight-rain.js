'use strict';
// Registered body poses for the skyward loose. The combat clock and the two rainfall hits
// are independent of display cadence. The same draw list is consumed by Unity and Canvas.
const twilightRain=(()=>{
 const pictures=new Map(),release=112,rad=Math.PI/180;
 const times=TWILIGHT_RAIN_POSES.times,releaseIndex=times.indexOf(release);
 function sheet(key){
  if(!TWILIGHT_RAIN_POSES.skins[key])return null;
  let item=pictures.get(key);
  if(!item){
   item=loadAppearanceImage('./assets/twilight-rain/'+key+'.webp?v=140');
   pictures.set(key,item);
   if(pictures.size>8)pictures.delete(pictures.keys().next().value);
  }
  return item;
 }
 function ready(key){return sheet(key)?.loaded}
 function sample(key,time){
  const texture=sheet(key);
  if(!texture?.ready)return null;
  const skin=TWILIGHT_RAIN_POSES.skins[key];
  let i=0;
  while(i<times.length-1&&time>=(times[i]+times[i+1])*.5)i++;
  return {image:texture.image,lower:skin.lower,index:i,frame:skin.frames[i]};
 }
 function arrowTip(frame){
  const a=frame.aim*rad;
  return [frame.hand[0]+9*Math.cos(a),frame.hand[1]+9*Math.sin(a)];
 }
 function releaseTip(key){
  const skin=TWILIGHT_RAIN_POSES.skins[key];
  return skin&&pictures.get(key)?.ready?arrowTip(skin.frames[releaseIndex]):null;
 }
 function paint(ctx,img,rig,key,time,action,secondary,weapon,paintPose){
  const {image,lower,frame}=action.twilight;
  const bow=rig.parts.find(part=>part.kind==='bow'),angle=frame.angle*rad;
  const socket={hand:frame.hand,nock:frame.nock,pull:frame.pull,released:time>release};
  const projection=weaponDepth.view(key,bow,frame.basePose,frame.angle,action.clock,1,true,weapon,socket);
  if(projection)weaponDepth.paint(ctx,projection,false);
  secondaryMotion.paint(ctx,secondary,false,frame.secondary);
  paintPose(ctx,image,lower);paintPose(ctx,image,frame.body);
  secondaryMotion.paint(ctx,secondary,true,frame.secondary);
  if(projection)weaponDepth.paint(ctx,projection,true);
  else{
   // The registered native limb remains attached while an equipped bow's depth views decode.
   const [sx,sy,w,h]=bow.rect,[px,py]=bow.pivot;
   const ends=bow.stringTips.map(([x,y])=>[frame.hand[0]+(x-px)*Math.cos(angle)-(y-py)*Math.sin(angle),
    frame.hand[1]+(x-px)*Math.sin(angle)+(y-py)*Math.cos(angle)]);
   const nock=time<=release?frame.nock:ends[0].map((v,i)=>{
    const middle=(v+ends[1][i])/2;return middle+(frame.nock[i]-middle)*frame.pull;
   });
   ctx.save();ctx.strokeStyle='#e4daaf';ctx.lineWidth=1.4;ctx.beginPath();
   ctx.moveTo(...ends[0]);ctx.lineTo(...nock);ctx.lineTo(...ends[1]);ctx.stroke();
   ctx.translate(...frame.hand);ctx.rotate(angle);ctx.drawImage(img,sx,sy,w,h,-px,-py,w,h);ctx.restore();
  }
  const tip=arrowTip(frame);
  if(action.nocked&&time>=58){
   const draw=typeof rangedCombat==='undefined'?archerFlight.nocked:rangedCombat.drawNockedArrow;
   ctx.save();
   ctx.globalAlpha=Math.min(1,(time-58)/17);
   draw(ctx,frame.nock,tip,frame.nock,57);
   ctx.restore();
  }
  paintPose(ctx,image,frame.palm);
  return tip;
 }
 return {ready,sample,releaseTip,paint};
})();
