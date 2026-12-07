'use strict';

// The grip and bow nocks are normalized coordinates in the transparent item art.
// Warrior wind-ups sweep farther above the 512-unit body frame.
const weaponFramePadding=job=>job==='warrior'?288:192;
function seasonWeaponGeometry(job,id){
 return typeof SEASON_WEAPON_GEOMETRY!=='undefined'?SEASON_WEAPON_GEOMETRY[job]?.[id-1]:null;
}
const weaponArtCache=new Map();
function loadAppearanceImage(path){
 const image=new Image();
 image.decoding='async';
 const entry={image,ready:false,loaded:null};
 entry.loaded=new Promise(resolve=>{
  image.onload=()=>{entry.ready=true;resolve(true)};
  image.onerror=()=>{entry.failed=true;resolve(false)};
 });
 image.src=path;
 return entry;
}
// The archer and warrior have fully rigged default weapons as well as cosmetic skins.
const BASE_WEAPON_GRIPS={warrior:[.5000,.8858],archer:[.90764,.51691]};
const BASE_BOW_NOCKS=[[.02842,.07729],[.03020,.93076]];
function appearanceGrip(job,skin){
 return skin===0?BASE_WEAPON_GRIPS[job]:seasonWeaponGeometry(job,skin)?.grip;
}
function weaponAppearance(job,skin){
 if(!Number.isInteger(skin)||!appearanceGrip(job,skin))return null;
 const key=job+'-'+skin;
 if(!weaponArtCache.has(key)){
  const entry=loadAppearanceImage(skin?'./assets/season-weapons/'+key+'.webp':'./assets/weapon-forge/'+key+'.webp?v=49');
  entry.job=job;entry.skin=skin;weaponArtCache.set(key,entry);
  entry.loaded.then(()=>{
   if(typeof actorMotion!=='undefined')actorMotion.refreshAppearance();
  });
 }
 return weaponArtCache.get(key);
}
function selectedWeaponAppearance(job){
 if(typeof s==='undefined'||s?.classId!==job)return null;
 const entry=weaponAppearance(job,s.weapons?.[job]?.skin);
 return entry?.failed?null:entry;
}
function paintedWeaponAngle(part,custom){
 const {kind,rect,pivot}=part;
 if(kind==='bow')return 0;
 const {job,skin,image}=custom,grip=appearanceGrip(job,skin);
 const tip=seasonWeaponGeometry(job,skin)?.tip||[.492,.0082];
 const catalog=Math.atan2((tip[1]-grip[1])*image.naturalHeight,(tip[0]-grip[0])*image.naturalWidth);
 const dagger=kind==='dagger'||kind==='offhand';
 const native=part.tip||(dagger?[pivot[0]>rect[2]/2?0:rect[2]-1,rect[3]*.8]:
  [pivot[0]<rect[2]/2?rect[2]-2:2,rect[3]*.5]);
 // The flat greatsword is authored along the positive local X axis.
 const original=kind==='sword'?0:Math.atan2(native[1]-pivot[1],native[0]-pivot[0]);
 return (original-catalog)*180/Math.PI;
}
function paintSignaturePart(ctx,replacement,part,pose,angle,time,hits){
 const {job,skin,image}=replacement;
 const grip=appearanceGrip(job,skin);
 const shape=part.kind;
 const aspect=image.naturalWidth/image.naturalHeight;
 let h;
 if(shape==='sword'){
  // Measure from the outfit grip to its native tip, then extend the greatsword's reach.
  const reach=(part.rect[2]-2-part.pivot[0])*1.23;
  const tip=skin===0?[.4920,.0082]:seasonWeaponGeometry(job,skin).tip;
  const dx=(tip[0]-grip[0])*aspect,dy=tip[1]-grip[1];
  h=reach/Math.hypot(dx,dy);

 }else{
  h={dagger:108,offhand:90,staff:403,bow:302,mace:177}[shape];

 }
 const w=h*aspect;
 const rotation=angle+paintedWeaponAngle(part,replacement);
 const joint={pivot:[w*grip[0],h*grip[1]],hands:part.hands,drawHands:part.drawHands};
 if(shape==='bow'){
  joint.stringTips=(skin===0?BASE_BOW_NOCKS:seasonWeaponGeometry(job,skin).nocks).map(([x,y])=>[w*x,h*y]);
  const [a,n,b]=skinMotion.bowLine(joint,pose,rotation,time,hits);
  ctx.save();ctx.beginPath();ctx.strokeStyle='#e4daaf';ctx.lineWidth=1.45;
  ctx.moveTo(...a);ctx.lineTo(...n);ctx.lineTo(...b);ctx.stroke();ctx.restore();
 }
 ctx.save();ctx.translate(...part.hands[pose]);ctx.rotate(rotation*Math.PI/180);
 ctx.drawImage(image,-joint.pivot[0],-joint.pivot[1],w,h);ctx.restore();
 if(['staff','mace','sword','dagger'].includes(shape)){
  const tip=seasonWeaponGeometry(job,skin)?.tip||(shape==='sword'?[.492,.0082]:[.5,.10]);
  return skinMotion.rotated(joint,pose,rotation,[w*tip[0],h*tip[1]]);
 }
 if(shape==='bow'){
  const shelf=skinMotion.rotated(joint,pose,rotation,[joint.pivot[0]+5,joint.pivot[1]-4]);
  return skinMotion.bowShelf(shelf,part.drawHands?.[1],joint.stringTips.map(end=>skinMotion.rotated(joint,pose,rotation,end)),pose);
 }
 return null;
}

// A portrait uses the same four-layer compositor as battle. Replacing the whole
// painted pose keeps both the hand mask and secondary book/shield in front.
const appearanceRigs=new Map(),appearanceStills=new Map();
function weaponStill(key,replacement){
 const id=key+':'+(replacement?.skin??'native');
 if(appearanceStills.has(id))return appearanceStills.get(id);
 if(!appearanceRigs.has(key))appearanceRigs.set(key,loadAppearanceImage(heroRigURL(key)));
 const atlas=appearanceRigs.get(key);
 const pending=Promise.all([atlas.loaded,replacement?.loaded??true,weaponDepth.readyFor(key,replacement),secondaryMotion.ready(key)]).then(async ([bodyReady,weaponReady])=>{
  if(!bodyReady)return null;
  if(!weaponReady)await weaponDepth.readyFor(key,null);
  const canvas=document.createElement('canvas');
  canvas.width=704;canvas.height=704;
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  ctx.translate(96,96);
  skinMotion.paintActor(ctx,atlas.image,SKIN_RIGS[key],key,0,null,1,false,weaponReady?replacement:null);
  // Encode one shared still; frequent menu redraws reuse the browser's image
  // decoder and create only a lightweight image node for each portrait.
  return new Promise(resolve=>canvas.toBlob(blob=>{
   if(!blob){resolve(null);return}
   const file=new FileReader();
   file.onload=()=>resolve(file.result);file.onerror=()=>resolve(null);
   file.readAsDataURL(blob);
  },'image/webp',.94));
 }).catch(()=>null);
 appearanceStills.set(id,pending);
 if(appearanceStills.size>18)appearanceStills.delete(appearanceStills.keys().next().value);
 if(appearanceRigs.size>8)appearanceRigs.delete(appearanceRigs.keys().next().value);
 return pending;
}
function weaponPortraitMarkup(job,rank,skin=typeof s!=='undefined'&&s?.classId===job?s.weapons?.[job]?.skin:undefined){
 return SKIN_RIGS[job+'-'+rank]&&(skin===0||appearanceGrip(job,skin))?'<weapon-portrait data-rig="'+job+'-'+rank+'" data-skin="'+skin+'" aria-hidden="true"></weapon-portrait>':'';
}
if(typeof customElements!=='undefined'&&!customElements.get('weapon-portrait')){
 customElements.define('weapon-portrait',class extends HTMLElement{
  connectedCallback(){
   const key=this.dataset.rig,rig=SKIN_RIGS[key];if(!rig||this.firstChild)return;
   const replacement=weaponAppearance(key.split('-')[0],+this.dataset.skin);
   weaponStill(key,replacement).then(src=>{
    if(!this.isConnected||this.firstChild)return;
    if(!src){this.nativePortrait(key);return}
    const image=new Image();image.alt='';image.decoding='async';
    image.onerror=()=>this.nativePortrait(key);image.src=src;this.appendChild(image);
   });
  }
  nativePortrait(key){
   const owner=this.parentElement;
   this.replaceChildren();
   if(owner?.hasAttribute('data-weapon-outfit')){
    owner.removeAttribute('data-weapon-outfit');
    this.hidden=true;
    return;
   }
   // A standalone shop try-on also has a native outfit fallback.
   const [job,rank]=key.split('-'),a=rank==='event'&&!MATURE_ART[key]?
    {image:'var(--royal-'+job+')',size:'400% 500%',y:100}:classAtlas(job,rank==='event'?rank:+rank);
   this.style.backgroundImage=a.image;this.style.backgroundSize=a.size;
   this.style.backgroundPosition='0 '+a.y+'%';this.style.backgroundRepeat='no-repeat';
  }
 });
}
