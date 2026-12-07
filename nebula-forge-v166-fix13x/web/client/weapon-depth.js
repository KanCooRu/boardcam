'use strict';

// These transparent views were projected from each item's actual painted surface.
// Each view contains disjoint back/front coverage and its projected strike or string points.
const weaponDepth=(()=>{
 const sheets=new Map();
 let revision=0;
 const clamp=t=>Math.max(0,Math.min(1,t));
 const timings={warrior:[145,270],shadow:[95,270],paladin:[163,270],mage:[112,151],archer:[102,137]};
 function texture(key){
  if(!WEAPON_VIEWS[key])return null;
  let item=sheets.get(key);
  if(item){sheets.delete(key);sheets.set(key,item);return item}
  item=loadAppearanceImage('./assets/weapon-views/'+key+'.webp?v=102');
  sheets.set(key,item);
  // Reloading a gallery or changing equipment should release old decoded sheets.
  if(sheets.size>14)sheets.delete(sheets.keys().next().value);
  item.loaded.then(ready=>{
   if(!ready)return;
   revision++;
   if(typeof actorMotion!=='undefined')actorMotion.refreshAppearance();
  });
  return item;
 }
 function readyFor(key,replacement){
  const needsNative=!replacement||SKIN_RIGS[key].parts.some(p=>p.kind==='shield'||p.kind==='book');
  const native=needsNative&&texture(key),skin=replacement&&texture(replacement.job+'-skin'+replacement.skin);
  return Promise.all([native?.loaded,skin?.loaded]);
 }
 function moment(job,time,hits,ranged){
  if(time===null||time<=0||time>=650)return 0;
  const [wind,hit]=ranged&&job!=='mage'&&job!=='archer'?[108,145]:timings[job];
  const end=hit+(hits-1)*70,follow=end+(650-end)*.35;
  let stage;
  if(time<wind)stage=time/wind;
  else if(time<hit)stage=1+(time-wind)/(hit-wind);
  else if(time<end)stage=2-.2*Math.sin(Math.PI*((time-hit)%70)/70);
  else if(time<follow)stage=2+(time-end)/(follow-end);
  else stage=3+(time-follow)/(650-follow);
  return Math.round(stage*3)%12;
 }
 function view(key,part,pose,angle,time,hits,ranged,replacement,socket=null){
  const job=key.split('-')[0],kind=part.kind;
  const custom=replacement&&!replacement.failed&&kind!=='shield'&&kind!=='book';
  if(custom&&!replacement.ready)return null;
  const id=custom?job+'-skin'+replacement.skin:key,sheet=texture(id);
  if(!sheet?.ready)return null;
  const phase=moment(job,time,hits,ranged);
  const frame=WEAPON_VIEWS[id]?.[kind]?.[phase];
  if(!frame)return null;
  let zoom=1;
  if(Number.isFinite(socket?.bearing)){
   angle=socket.bearing-Math.atan2(frame[2][1],frame[2][0])*180/Math.PI;
   if(custom&&kind==='sword')zoom=(part.rect[2]-2-part.pivot[0])*1.23/250;
  }else if(custom&&kind!=='bow'){
   // The registered vectors already include perspective for this exact view.
   const nativeTip=WEAPON_VIEWS[key][kind][phase][2],customTip=frame[2];
   angle+=(Math.atan2(nativeTip[1],nativeTip[0])-Math.atan2(customTip[1],customTip[0]))*180/Math.PI;
   if(kind==='sword')zoom=(part.rect[2]-2-part.pivot[0])*1.23/250;
  }
  // A lowered bow is carried diagonally beside the body; its upper limb recedes.
  // Extreme native gallery cant would display the whole catalogue face across the waist.
  if(!socket&&kind==='bow'&&angle>18)angle=18+(angle-18)*.33;
  const radians=angle*Math.PI/180,cs=Math.cos(radians),sn=Math.sin(radians);
  const hand=socket?.hand||part.hands[pose];
  function point(local){return [hand[0]+zoom*(local[0]*cs-local[1]*sn),hand[1]+zoom*(local[0]*sn+local[1]*cs)]}
  let string=null,tip=point(frame[2]);
  if(frame[3]){
   const ends=frame[3].map(point),middle=ends[0].map((v,i)=>(v+ends[1][i])*.5);
   // Pose two is the follow-through: the drawing hand has already flown behind
   // the cheek. The released arrow/string must never be attached to that hand.
   const cheek=socket?.nock||part.drawHands?.[1]||middle;
   if(!socket)tip=skinMotion.bowShelf(tip,cheek,ends,pose);
   const pull=socket?.pull??skinMotion.tension(time,hits);
   const nock=socket&&!socket.released?socket.nock:middle.map((v,i)=>v+(cheek[i]-v)*pull);
   string={ends,nock,depths:frame[3].map(p=>p[2]),nockDepth:pull*16+(1-pull)*(frame[3][0][2]+frame[3][1][2])/2};
  }
  return {sheet:sheet.image,frame,hand,angle:radians,zoom,string,tip};
 }
 function bowLines(ctx,string,front){
  for(let i=0;i<2;i++){
   let a=string.ends[i],b=string.nock;
   const za=string.depths[i],zb=string.nockDepth;
   const aNear=za>=0,bNear=zb>=0;
   if(aNear!==bNear){
    const t=clamp(za/(za-zb)),cut=a.map((v,j)=>v+(b[j]-v)*t);
    if(aNear===front)b=cut;else a=cut;
   }else if(aNear!==front)continue;
   ctx.beginPath();ctx.strokeStyle=front?'#e4daaf':'#c4bc9d';ctx.lineWidth=front?1.45:1.1;
   ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
  }
 }
 function paint(ctx,projected,front){
  if(projected.string){ctx.save();bowLines(ctx,projected.string,front);ctx.restore()}
  const region=projected.frame[front?1:0];
  if(!region)return;
  const [x,y,w,h,dx,dy]=region,k=projected.zoom;
  ctx.save();ctx.translate(...projected.hand);ctx.rotate(projected.angle);
  ctx.drawImage(projected.sheet,x,y,w,h,dx*k,dy*k,w*k,h*k);ctx.restore();
 }
 return {view,paint,readyFor,version:()=>revision};
})();
