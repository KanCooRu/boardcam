'use strict';
// All motion is a rigid translation/rotation of one original whole-body painting.
const enemyMotion=(()=>{
 const clamp=t=>Math.max(0,Math.min(1,t));
 // Match the Unity AnimationCurve tangents. Keep velocity through intermediate
 // poses, ease into direction changes, and start and finish each attack at rest.
 const slopes={};
 for(const [profile,keys] of Object.entries(enemyMotionClips)){
  slopes[profile]=keys.map((point,i)=>point.map((value,axis)=>{
   if(!i)return 0;
   const incoming=value-keys[i-1][axis],outgoing=keys[(i+1)%keys.length][axis]-value;
   return incoming*outgoing>0?2*incoming*outgoing/(incoming+outgoing):0;
  }));
 }
 const ids=Object.keys(enemyRegistration);

 function position(phase,release){
  const p=clamp(phase),recover=(p-release)/(1-release);
  if(p<release*.46)return p/(release*.46);
  if(p<release*.76)return 1+(p/release-.46)/.30;
  if(p<release)return 2+(p/release-.76)/.24;
  if(recover<.30)return 3+recover/.30;
  if(recover<.76)return 4+(recover-.30)/.46;
  return 5+(recover-.76)/.24;
 }
 function index(p,rows){return Math.round(Math.max(0,p))%rows}
 function sample(key,p){
  const rows=enemyRegistration[key].rows;
  if(rows===1||!p)return {frame:0,phase:0,x:0,y:0,angle:0};
  const profile=enemyRegistration[key].profile,keys=enemyMotionClips[profile],t=Math.max(0,p)%rows;
  const i=Math.floor(t),j=(i+1)%rows,u=t-i,weight=u*u*(3-2*u),bend=u*(1-u);
  const a=keys[i],b=keys[j],m=slopes[profile];
  const axis=k=>a[k]+(b[k]-a[k])*weight+bend*((1-u)*m[i][k]-u*m[j][k]);
  return {frame:index(t,rows),phase:t,x:axis(0),y:axis(1),angle:axis(2)};
 }
 function paint(ctx,image,key,slot,pose,x,y,w,h){
  const count=enemyRegistration[key].rows,sw=image.naturalWidth/count,sh=image.naturalHeight;
  if(enemyUnity.draw(slot,ids.indexOf(key),pose,ctx,x,y,w,h))return;
  ctx.save();ctx.translate(x+w*(.5+pose.x),y+h*(.875+pose.y));ctx.rotate(pose.angle*Math.PI/180);
  ctx.drawImage(image,pose.frame*sw,0,sw,sh,-w*.5,-h*.875,w,h);ctx.restore();
 }
 function landmark(key,point,row){
  const reg=enemyRegistration[key];
  return [.5+(point[0]-.5)*reg.scale,.5+(point[1]-.5)*reg.scaleY+reg.dy[row]];
 }
 function place(point,pose,aspect=1){
  const angle=pose.angle*Math.PI/180,dx=point[0]-.5,dy=(point[1]-.875)/aspect;
  return [.5+pose.x+dx*Math.cos(angle)-dy*Math.sin(angle),.875+pose.y+(dx*Math.sin(angle)+dy*Math.cos(angle))*aspect];
 }
 return {position,index,sample,paint,landmark,place};
})();
