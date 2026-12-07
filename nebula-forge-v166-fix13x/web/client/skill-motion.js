'use strict';
// Hand and body stay registered to an intact drawing. Motion uses the original 512px coordinates.
const skillMotion=(()=>{
 // Drawing, weapon pitch (degrees clockwise), travel, rise/drop, body lean.
 const rest=[0,0,0,0,0];
 const forms={
  cleave:   [[1,-34,-12,0,-6],[2,19,18,1,7],[3,32,13,1,5]],
  breaker:  [[1,-67,-14,-10,-8],[2,35,16,3,10],[3,43,11,2,8]],
  backcut:  [[3,45,-10,2,7],[2,-42,18,-3,-6],[1,-26,8,-2,-4]],
  flurry:   [[1,-34,-7,1,-5],[2,22,15,2,7],[3,-28,9,-2,-3]],
  lunge:    [[3,14,-13,3,-6],[2,-11,26,0,11],[1,-4,13,1,6]],
  counter:  [[3,31,-12,3,-5],[1,-31,-5,2,-3],[2,20,19,0,8]],
  ward:     [[3,16,-4,1,-2],[1,-46,-10,2,-6],[1,-34,-5,1,-4]],
  salute:   [[3,9,-3,1,1],[1,-69,-3,-5,-7],[1,-44,0,-1,-3]],
  throw:    [[1,-61,-10,1,-8],[2,22,18,0,7],[3,36,11,1,6]],
  wheel:    [[3,39,-10,3,6],[2,-39,20,-4,-6],[1,-55,7,0,-8]],
  bind:     [[1,-18,-7,1,-4],[3,-48,5,0,5],[1,-34,2,0,2]],
  cast:     [[1,-46,-8,1,-6],[2,27,16,0,8],[3,16,8,1,5]],
  sky:      [[1,-25,-7,1,-4],[1,-64,-5,-5,-9],[2,-21,8,-2,2]],
  plant:    [[1,-42,-6,-4,-5],[2,49,12,3,9],[3,31,9,2,6]],
  hook:     [[3,34,-9,2,5],[2,-34,17,-1,-5],[3,21,-6,1,-6]],
  vanish:   [[3,31,-6,3,4],[1,-42,-16,-9,-6],[3,12,2,1,3]],
  thrust:   [[1,-38,-8,1,-6],[2,-6,22,-2,9],[3,8,12,0,6]]
 };
 // Entries follow each job's three tiers. The lift, stroke and recovery of the family are
 // shared; the accent, fraction of the beat spent loading, and hold after striking are authored per skill.
 const books={
  warrior:[['cleave',4,.65,50],['flurry',6,.48,26],['breaker',10,.73,80],['wheel',-10,.52,36],['breaker',-8,.80,50],['salute',-6,.45,132],['backcut',9,.61,57],['plant',15,.66,100],['hook',-9,.67,63],['throw',-3,.74,47],['counter',5,.77,48],['breaker',-14,.52,77]],
  shadow: [['lunge',-8,.83,34],['flurry',-8,.54,18],['hook',-13,.62,70],['flurry',14,.42,20],['throw',-11,.62,34],['wheel',8,.47,65],['lunge',12,.88,54],['vanish',10,.52,100],['throw',7,.72,40],['vanish',-16,.78,53],['counter',-9,.82,32],['throw',-17,.54,45]],
  paladin:[['breaker',1,.72,67],['ward',-10,.46,100],['salute',9,.53,121],['sky',-6,.57,118],['plant',-12,.60,109],['cast',-9,.72,82],['ward',13,.66,100],['bind',2,.53,110],['throw',-6,.71,62],['salute',-16,.40,122],['breaker',15,.76,78],['thrust',-11,.66,67]],
  mage:   [['cast',-2,.68,64],['bind',8,.55,93],['sky',-7,.51,71],['salute',-12,.56,130],['plant',11,.64,99],['bind',-12,.68,107],['salute',10,.40,125],['ward',-11,.49,103],['thrust',-12,.73,34],['wheel',-10,.55,105],['sky',12,.74,82],['sky',-18,.48,130]]
 };
 // Unlike a basic loose, an aimed skill keeps the drawing hand at the cheek until
 // release. Each shot registers its own draw and recovery.
 const bows={
  //                          set            loose          recoil           set by       hold
  16:{keys:[[1,-14,-6,0,-4],[1,-19,2,-6,-7],[2,9,-5,-1,-1]],load:.55,hold:43},
  17:{keys:[[1,16,3,2,4],[1,8,7,1,3],[2,-12,-5,0,-4]],load:.44,hold:24},
  18:{keys:[[1,-24,-12,2,-6],[1,-28,-10,2,-7],[2,8,-18,-2,-11]],load:.48,hold:108},
  19:{keys:[[1,-22,-5,2,-7],[1,-49,15,-21,-19],[2,-36,17,-27,-15]],load:.62,hold:74},
  36:{keys:[[1,24,-7,2,5],[1,32,4,2,9],[2,10,-7,0,3]],load:.66,hold:86},
  37:{keys:[[1,-13,3,1,3],[1,-10,9,1,5],[2,-4,7,1,2]],load:.41,hold:77},
  38:{keys:[[1,14,-6,1,4],[1,36,8,3,12],[2,26,8,2,7]],load:.70,hold:74},
  39:{keys:[[1,-6,-14,2,-9],[1,-16,-8,2,-5],[2,-15,-11,0,-6]],load:.40,hold:113},
  56:{keys:[[1,-13,-9,1,-5],[1,-25,11,-12,-10],[2,-7,14,-5,-4]],load:.65,hold:47},
  57:{keys:[[1,-31,0,0,0],[1,-60,0,0,0],[2,-45,0,0,0]],load:.67,hold:96},
  58:{keys:[[1,-9,1,1,-2],[1,26,10,3,9],[2,35,3,2,5]],load:.49,hold:72},
  59:{keys:[[1,-24,-9,2,-6],[1,-42,2,-8,-12],[2,-18,-8,-4,-8]],load:.54,hold:87}
 };
 // World-space aiming directions for the primary focus or thrown blade. A staff and a
 // hammer point in different directions in their source drawings, including between skins.
 // Choose the direction of the business end, independent of that texture orientation.
 const focusAngles={
  10:[-140,-85,-99],11:[-126,-82,-61],24:[-142,2,36],28:[-92,31,10],29:[-118,3,-21],
  31:[-127,-36,-68],44:[-121,-9,24],47:[-137,-18,6],48:[-116,-7,21],49:[-118,-84,-103],51:[-109,-17,-2],
  12:[-121,2,-32],13:[-58,-114,-88],14:[-131,-83,-61],15:[-143,-95,-114],
  32:[-107,35,21],33:[-134,16,-35],34:[-76,-111,-97],35:[-46,-64,-68],
  52:[-103,-14,-37],53:[-23,28,-46],54:[-123,-67,-12],55:[-139,-103,-80]
 };
 const focusKeys={};
 for(const [id,angles] of Object.entries(focusAngles)){
  const job=['warrior','shadow','paladin','mage'][Math.floor((id%20)/4)];
  const [form]=books[job][Math.floor(id/20)*4+id%4];
  focusKeys[id]=forms[form].map((step,i)=>[...step,angles[i]]);
 }
 const heldForms=new Set(['ward','salute','bind','vanish']);
 const alternating=new Set(['flurry','wheel','backcut','counter']);
 const ease=t=>t*t*(3-2*t);
 function blend(a,b,t){
  const u=ease(Math.max(0,Math.min(1,t))),mix=i=>a[i]+(b[i]-a[i])*u;
  const pose={from:a[0],to:b[0],mix:u,pose:u<.5?a[0]:b[0],pitch:mix(1),x:mix(2),y:mix(3),lean:mix(4)};
  if(a.length>5||b.length>5){const from=a[5]??b[5],to=b[5]??a[5];pose.aim=from+(to-from)*u}
  return pose;
 }
 function bowCast(id,t,hits){
  const shot=bows[id];if(!shot)return null;
  const release=archerFlight.spec(id).release,drawn=release*shot.load;
  const salvo=id===19||id===57?1:hits,last=release+70*(salvo-1);
  const [set,loose,kick]=shot.keys;
  // The cheek and extended arm must still be in their release drawing on the spawn frame.
  const endKick=Math.min(555,last+47),settle=Math.min(600,endKick+shot.hold);
  let p,clock,nocked;
  if(t<release){
   p=t<drawn?blend(rest,set,t/drawn):blend(set,loose,(t-drawn)/(release-drawn));
   clock=130*Math.min(1,t/drawn);nocked=t>=Math.min(37,drawn*.5);
  }else if(t<last){
   const unit=(t-release)%70;
   p=unit<28?blend(loose,kick,unit/28):blend(kick,loose,(unit-28)/42);
   p.pose=unit<10||unit>=35?1:2;
   clock=137+(t-release);nocked=unit>=35;
  }else{
   if(t<endKick){p=blend(loose,kick,(t-last)/(endKick-last));p.pose=t-last<14?1:2}
   else if(t<settle)p=blend(kick,kick,1);
   else{
    const recovery=(t-settle)/(650-settle);
    p=blend(kick,rest,recovery);
    const middle=.45;
    p.from=recovery<middle?2:3;p.to=recovery<middle?3:0;
    p.mix=ease(recovery<middle?recovery/middle:(recovery-middle)/(1-middle));
    p.pose=p.mix<.5?p.from:p.to;
   }
   clock=137+(t-release);nocked=false;
  }
  return Object.assign(p,{id,clock,salvo,nocked,held:false,weight:Math.min(1,t/drawn,(650-t)/(650-settle))});
 }
 function sample(job,id,t,hits=1,ranged=false){
  if(t===null||t<=0||t>=650||!Number.isInteger(id)||id<0||id>=60)return null;
  if(job==='archer')return bowCast(id,t,Math.max(1,hits));
  const entry=books[job]?.[Math.floor(id/20)*4+id%4];if(!entry)return null;
  const [form,accent,load,hold]=entry,[set,strike,follow]=focusKeys[id]||forms[form];
  const held=heldForms.has(form),alternate=alternating.has(form);
  const release=ranged?releaseTime(job,id):270;
  const swings=held||form==='sky'||form==='plant'||id===50?1:Math.max(1,hits);
  const last=release+70*(swings-1),wind=release*(ranged&&focusKeys[id]?Math.min(.51,load):load);
  const followAt=Math.min(584,last+Math.min(85,(650-last)*.38));
  const settle=Math.min(610,followAt+hold);
  let p;
  if(t<wind)p=blend(rest,set,t/wind);
  else if(t<release)p=blend(set,strike,(t-wind)/(release-wind));
  else if(t<last){
   const stroke=Math.floor((t-release)/70),unit=(t-release)%70/70;
   if(alternate)p=stroke%2?blend(follow,strike,unit):blend(strike,follow,unit);
   else p=unit<.48?blend(strike,set,unit/.48):blend(set,strike,(unit-.48)/.52);
  }else{
   const end=alternate&&swings%2===0?follow:strike;
   if(t<followAt)p=blend(end,follow,(t-last)/(followAt-last));
   else if(t<settle)p=blend(follow,follow,1);
   else p=blend(follow,rest,(t-settle)/(650-settle));
  }
  const weight=Math.min(1,t/wind,(650-t)/(650-settle));
  p.pitch+=weight*accent;
  return Object.assign(p,{id,form,held,weight,strokes:swings});
 }
 function releaseTime(job,id=-1){return job==='archer'?archerFlight.spec(id).release:job==='mage'?151:145}
 // The release and collision share this clock with the compositor. Preserve the
 // original attack period by borrowing from recovery at very high attack speed.
 function clock(job,id,factor){
  const pivot=id<0&&(job==='archer'||job==='mage')?releaseTime(job,id):270;
  const duration=650*factor,windup=id<0?Math.max(80,pivot*factor):pivot*factor;
  const before=windup/pivot,after=(duration-windup)/(650-pivot);
  return {
   elapsed:t=>t===650?duration:t<=pivot?t*before:windup+(t-pivot)*after,
   pose:t=>t<=windup?t/before:pivot+(t-windup)/after
  };
 }
 return {sample,releaseTime,clock};
})();
