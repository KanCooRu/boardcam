'use strict';
// The plated forearm, gauntlet and palm are registered together on each painted cel.
// The complete figure uses the contact pose's feet, shield, cape and hair attachments.
const paladinMotion=(()=>{
 const sheets=new Map(),ranks=new Map();
 function sheet(key){
  let item=sheets.get(key);
  if(!item){item=loadAppearanceImage('./assets/paladin-motion/'+key+'.webp');sheets.set(key,item)}
  return item;
 }
 function ready(key){return PALADIN_MOTION[key]&&sheet(key).loaded}
 function frameIndex(t,action){
  if(t===null||t<=0||t>=650||action?.walk)return -1;
  let swing,follow;
  if(!action){
   if(t>=157&&t<270)swing=(t-157)/113;
   else if(t>=287&&t<349)follow=(t-287)/62;
  }else if(action.from===1&&action.to===2)swing=action.mix;
  else if(action.from===2&&action.to===1)swing=1-action.mix;
  else if(action.from===2&&action.to===3)follow=action.mix;
  return swing>=.1&&swing<.84?(swing<.33?0:swing<.6?1:2):follow>=.12&&follow<.68?3:-1;
 }
 function sample(key,t,action){
  if(!PALADIN_MOTION[key])return null;
  const i=frameIndex(t,action);
  if(i<0||!sheet(key).ready)return null;
  let frames=ranks.get(key);
  if(!frames){
   const part=SKIN_RIGS[key].parts.find(p=>p.kind==='mace');
   frames=PALADIN_MOTION[key].map((frame,index)=>{
    const hands=part.hands.slice();hands[frame.base]=frame.grip;
    return {...frame,index,image:sheet(key).image,mace:{...part,hands}};
   });
   ranks.set(key,frames);
  }
  return frames[i];
 }
 return {sample,ready,frameIndex};
})();
