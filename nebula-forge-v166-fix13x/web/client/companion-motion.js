'use strict';
// Authored in normalized image coordinates. A cast uses the same clock and socket for art and flight.
const companionMotion=(()=>{
 const releaseMs=119,finishMs=420,contactMs=270;
 const books=[
  ['ember','fire','#ffa553',.09],['ice','shard','#a6e3ff',.05],['seed','pod','#afe59a',.16],
  ['cinder','fire','#ffb374',.11],['feather','gold','#f0dbad',.12],['lunar','frost','#a6e7ff',.10],
  ['stone','shard','#dac59b',.23],['light','gold','#ffe4a2',.05],['lunar','frost','#b4cafd',.16],
  ['spectral','plasma','#c4adfa',.085],['spore','pod','#efc183',.22],['feather','gold','#ffda89',.08]
 ];
 const cache=new Map(),particles=new Map();
 const clamp=x=>Math.max(0,Math.min(1,x));
 function active(id=s.activePet){return Number.isInteger(id)&&books[id]&&s.pets?.[id]>0?id:-1}
 function imageFor(map,key,url){
  let picture=map.get(key);
  if(!picture){
   picture=new Image();picture.decoding='async';picture.src=url;
   if(map===cache&&map.size>=3)map.delete(map.keys().next().value);
   map.set(key,picture);
  }
  return picture;
 }
 const url=id=>'./assets/companion-motion/companion-'+id+'.webp';
 function sheet(id){return imageFor(cache,id,url(id))}
 function frame(id,ms){
  if(ms==null||ms<=0||ms>=finishMs)return 0;
  const data=COMPANION_CELS[id],p=ms<releaseMs?ms/releaseMs*data.release:
   data.release+(1-data.release)*(ms-releaseMs)/(finishMs-releaseMs);
  let i=0;
  while(i+1<data.times.length&&p>(data.times[i]+data.times[i+1])/2)i++;
  return i;
 }
 function draw(ctx,atlas,index,x,y,size){
  if(!atlas?.naturalWidth)return false;
  const cell=atlas.naturalWidth/4;
  const source=window.NebulaEnemyUnity?.heroReady()&&window.NebulaHeroUnity?.scheduleCel(atlas,index)||atlas;
  ctx.drawImage(source,index%4*cell,Math.floor(index/4)*cell,cell,cell,x,y,size,size);
  return true;
 }
 function socket(id,index){const d=COMPANION_CELS[id];return d.points?.[index]||d.muzzle}
 function style(id=active()){return books[id]?[books[id][0],...COMPANION_CELS[id].muzzle]:null}
 function flight(ctx,id,a,b,t,fade,width){
  const [kind,texture,color,arc]=books[id],u=clamp(t);
  const dx=b.x-a.x,dy=b.y-a.y,k=Math.max(.80,Math.min(1.6,width/390));
  const rise=Math.min(width*.75,Math.hypot(dx,dy))*arc;
  const point=v=>[a.x+dx*v,a.y+dy*v-4*rise*v*(1-v)];
  const [x,y]=point(u),angle=Math.atan2(dy-4*rise*(1-2*u),dx);
  const sprite=imageFor(particles,texture,'./assets/adventure-fx/'+texture+'.webp');
  ctx.save();ctx.lineCap='round';ctx.strokeStyle=color;
  const tail=.10+.03*Math.sin(Math.PI*u);
  for(let i=0;i<4;i++){
   const s=point(Math.max(0,u-tail*(1-i/4))),e=point(Math.max(0,u-tail*(1-(i+1)/4)));
   ctx.globalAlpha=fade*(.13+i*.12);ctx.lineWidth=(1+i*.57)*k;
   ctx.beginPath();ctx.moveTo(...s);ctx.lineTo(...e);ctx.stroke();
  }
  ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=fade;
  const length=(kind==='light'||kind==='feather'||kind==='cinder'?22:16)*k;
  if(kind==='lunar'){
   ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-5*k,-7*k);
   ctx.quadraticCurveTo(12*k,-k,-5*k,7*k);ctx.quadraticCurveTo(2*k,0,-5*k,-7*k);ctx.fill();
  }else if(kind==='feather'||kind==='cinder'){
   ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(7*k,0);ctx.quadraticCurveTo(-2*k,-7*k,-12*k,-2*k);
   ctx.quadraticCurveTo(-9*k,4*k,7*k,0);ctx.fill();
   ctx.strokeStyle='#fff4d7';ctx.lineWidth=k;ctx.beginPath();ctx.moveTo(-12*k,2*k);ctx.lineTo(5*k,0);ctx.stroke();
  }else if(sprite.naturalWidth){
   const h=length*sprite.naturalHeight/sprite.naturalWidth;
   ctx.drawImage(sprite,-length*.72,-h*.5,length,h);
  }
  else{ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(0,0,5*k,2.5*k,0,0,Math.PI*2);ctx.fill()}
  ctx.restore();
 }
 function assist(ctx,id,ms,box,target,impact,cast,width){
  const index=frame(id,ms),atlas=sheet(id);
  draw(ctx,atlas,index,box.x,box.y,box.w);
  if(!cast||ms<releaseMs||ms>impact+85)return;
  if(!cast.petOrigin){
   const [sx,sy]=COMPANION_CELS[id].muzzle;
   cast.petOrigin={x:(box.x+box.w*sx)/width,y:(box.y+box.w*sy)/width};
  }
  const from={x:cast.petOrigin.x*width,y:cast.petOrigin.y*width};
  flight(ctx,id,from,target,clamp((ms-releaseMs)/(impact-releaseMs)),1-clamp((ms-impact)/85),width);
 }
 return {active,style,url,sheet,frame,socket,draw,flight,assist,releaseMs,finishMs,contactMs};
})();
