'use strict';
// The native combat camera serves the stage, dungeon, world boss and raid.
const enemyUnity=(()=>{
 // Select the backing store once. Keep the fixed 3 × 4 orthographic layout.
 const physical=(window.innerWidth||384)*Math.min(3,window.devicePixelRatio||1);
 const tile=physical>640?576:physical>400?512:384,slots=Array.from({length:5},()=>({actor:-1,serial:0,painted:0,time:0}));
 let columns=2,rows=3;
 let build=null,loading=false,ready=false,canvas,back,brush,version=0;
 const revisions=new Uint32Array(12);
 function invalidate(tile){
  version++;
  if(tile===undefined)revisions.fill(version);else revisions[tile]=version;
 }
 function configure(options){
  build=options;
  if(options.protocol===2){columns=3;rows=4;
   if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
   else start();
  }
 }
 // The browser player is optional. Only an explicit native test loads its activation script.
 function loadSelectedBuild(){
  const url=document.querySelector('meta[name="nebula-unity-build"]')?.getAttribute('content');
  if(!url)return;
  const script=document.createElement('script');
  script.src=url;script.onerror=failed;document.head.appendChild(script);
 }
 if(new URLSearchParams(location.search).get('renderer')==='unity'){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',loadSelectedBuild,{once:true});
  else loadSelectedBuild();
 }
 // The existing Unity WebGL player decodes PNG in native code. Expand a shared WebP
 // only for its texture request, leaving the surrounding page's fetch pipeline alone.
 function bridgeEnemyPaint(module){
  const folder=new URL('./assets/enemy-motion/',location.href);
  for(const key of ['fetchWithProgress','cachedFetch']){
   const original=module[key];
   if(typeof original!=='function')continue;
   module[key]=async(url,init={})=>{
    const source=new URL(url,location.href);
    if(source.origin!==folder.origin||!source.pathname.startsWith(folder.pathname)||
       !/^[a-z0-9_-]+\.png$/.test(source.pathname.slice(folder.pathname.length)))
     return original.call(module,url,init);
    source.pathname=source.pathname.replace(/\.png$/,'.webp');
    const reply=await fetch(source,{signal:init.signal});
    let response=reply;
    if(reply.ok){
     const blob=await reply.blob(),objectUrl=URL.createObjectURL(blob);
     try{
      const image=new Image();image.src=objectUrl;await image.decode();
      const surface=document.createElement('canvas');surface.width=image.naturalWidth;surface.height=image.naturalHeight;
      surface.getContext('2d').drawImage(image,0,0);
      const png=await new Promise((resolve,reject)=>surface.toBlob(data=>data?resolve(data):reject(Error('Texture decode failed')),'image/png'));
      response=new Response(png,{headers:{'Content-Type':'image/png','Content-Length':String(png.size)}});
     }finally{URL.revokeObjectURL(objectUrl)}
    }
    return module.readBodyWithProgress(response,init.onProgress||(()=>{}),init.enableStreamingDownload);
   };
  }
 }
 function start(){
  if(!build||loading||typeof HTMLCanvasElement==='undefined'||typeof WebGL2RenderingContext==='undefined')return;
  loading=true;
  // Skip downloading and starting the player when this browser cannot create its context.
  const probe=document.createElement('canvas'),test=probe.getContext('webgl2');
  if(!test)return;
  test.getExtension?.('WEBGL_lose_context')?.loseContext();
  canvas=document.createElement('canvas');canvas.id='nebula-unity-combat';canvas.width=tile*columns;canvas.height=tile*rows;
  canvas.style.cssText='position:fixed;left:-10000px;top:0;'+'width:'+canvas.width+'px;height:'+canvas.height+'px;pointer-events:none';
  canvas.tabIndex=-1;canvas.setAttribute('aria-hidden','true');document.body.appendChild(canvas);
  back=document.createElement('canvas');back.width=canvas.width;back.height=canvas.height;brush=back.getContext('2d');
  canvas.addEventListener('webglcontextlost',failed,{once:true});
  const loader=document.createElement('script');loader.src=build.loader;
  loader.onload=()=>createUnityInstance(canvas,{...build.config,preRun:[...(build.config?.preRun||[]),bridgeEnemyPaint],devicePixelRatio:1,matchWebGLToCanvasSize:false,
    webglContextAttributes:{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true}})
    .then(()=>{ready=true;invalidate()}).catch(failed);
  loader.onerror=failed;document.head.appendChild(loader);
 }
 function failed(reason){console.warn('Unity combat renderer unavailable:',reason?.message||reason?.type||String(reason));ready=false;invalidate();canvas?.remove();canvas=null}
 function draw(id,actor,pose,ctx,x,y,w,h){
  if(!build)return false;
  if(!loading)start();
  if(!ready||!canvas||id<0||id>=slots.length)return false;
  const s=slots[id];s.time=performance.now();
  if(s.actor!==actor||s.phase!==pose.phase||s.frame!==pose.frame||s.x!==pose.x||s.y!==pose.y||s.angle!==pose.angle){
   Object.assign(s,pose,{actor,serial:s.serial+1});
  }
  // Never show an older pose on a contact beat or a previous encounter identity.
  if(s.shownActor!==actor||s.shownFrame!==pose.frame||Math.abs(pose.angle-s.shownAngle)>.7)return false;
  const sh=tile*h/w,sx=id%columns*tile,sy=Math.floor(id/columns)*tile+(tile-sh)/2;
  ctx.drawImage(back,sx,sy,tile,sh,x,y,w,h);return true;
 }
 function read(id,field){
  const s=slots[id];
  if(performance.now()-s.time>300)return field===0?-1:0;
  switch(field){case 0:return s.actor;case 1:return s.frame||0;case 2:return s.x||0;case 3:return s.y||0;case 4:return s.angle||0;case 5:return s.serial;default:return s.phase||0}
 }
 function complete(id,actor,frame,angle,serial){
  if(!canvas||!brush)return;
  const s=slots[id];if(s.actor!==actor||s.serial!==serial||s.painted===serial)return;
  copyTile(id);
  Object.assign(s,{shownActor:actor,shownFrame:frame,shownAngle:angle,painted:serial});invalidate(id);
 }
 function copyTile(id){
  const x=id%columns*tile,y=Math.floor(id/columns)*tile;
  brush.clearRect(x,y,tile,tile);brush.drawImage(canvas,x,y,tile,tile,x,y,tile,tile);
 }
 function heroReady(){
  if(build?.protocol!==2)return false;
  if(!loading)start();
  return ready;
 }
 function revision(tile){return revisions[tile]}
 function copyHero(slot){copyTile(5+slot);invalidate(5+slot)}
 function blitEffect(index,ctx,x,y,size){
  const id=10+index;
  ctx.drawImage(canvas,id%columns*tile,Math.floor(id/columns)*tile,tile,tile,x,y,size,size);
 }
 function blitHero(slot,ctx,x,y,size){
  const id=5+slot;ctx.drawImage(back,id%columns*tile,Math.floor(id/columns)*tile,tile,tile,x,y,size,size);
 }
 // Keep the existing encounter clocks in milliseconds. Once the player is live,
 // display refresh advances presentation; native Update prepares its next camera pass.
 let nativeTickSeen=false;
 function requestFrame(cb){return requestAnimationFrame(cb)}
 function cancelFrame(id){cancelAnimationFrame(id)}
 function nativeFrame(){
  nativeTickSeen=true;
  window.NebulaHeroUnity?.prepare?.();
 }
 const bridge={requestFrame,cancelFrame,frame:nativeFrame,get engine(){return ready&&nativeTickSeen?(build?.engineVersion?'Unity '+build.engineVersion:'Unity'):'웹'},configure,draw,read,complete,heroReady,revision,copyHero,blitHero,blitEffect,get version(){return version}};
 if(typeof window!=='undefined')window.NebulaEnemyUnity=bridge;
 return bridge;
})();
