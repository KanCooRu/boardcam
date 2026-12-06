'use strict';
const assert=require('node:assert/strict');
const {ctx,run}=require('./harness.cjs');

for(const job of ['warrior','shadow','paladin','mage','archer']){
 ctx.job=job;
 run('s.classId=job;s.weapons[job].skin=1');
 for(const rank of [0,1,2,3,4,5,'event','season2']){
  ctx.rank=rank;
  const portrait=run("rank==='season2'?eventCostumeSprite(job,'',SEASON_TWO_ID):rank==='event'?eventCostumeSprite(job):classSprite(job,rank)");
  assert(portrait.includes('data-weapon-outfit')&&portrait.includes('data-rig="'+job+'-'+rank+'"'));
  assert(!run("classSprite(job,0,'',false)").includes('weapon-portrait'));
  for(let i=0;i<4;i++){
   const draws=[];
   ctx.pen={drawImage(...args){draws.push(args)},save(){},restore(){},rotate(){},translate(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}};
   ctx.atlas={};ctx.image={naturalWidth:100,naturalHeight:300};ctx.pose=i;
   const parts=run("SKIN_RIGS[job+'-'+rank].parts");
   const replacement=parts.filter(p=>!['shield','book'].includes(p.kind));
   run("skinMotion.paintActor(pen,atlas,SKIN_RIGS[job+'-'+rank],job+'-'+rank,pose,200,1,false,{job,skin:1,ready:true,image})");
   assert.equal(draws.filter(([source])=>source===ctx.image).length,replacement.length);
   for(const {rect} of replacement){
    assert(!draws.some(([source,...coords])=>source===ctx.atlas&&coords.slice(0,4).join()===rect.join()));
   }
   const palm=run("SKIN_RIGS[job+'-'+rank].palm[skinMotion.attackPose(job+'-'+rank,200,1,pose,null,false)]");
   if(palm)assert.deepEqual(draws.at(-1).slice(1,5),Array.from(palm).slice(0,4));
   draws.length=0;
   run("skinMotion.paintActor(pen,atlas,SKIN_RIGS[job+'-'+rank],job+'-'+rank,pose,null,1,false,{job,skin:1,ready:false,image})");
   for(const {rect} of replacement)assert(!draws.some(([source,...coords])=>source===ctx.atlas&&coords.slice(0,4).join()===rect.join()));
   draws.length=0;
   run("skinMotion.paintActor(pen,atlas,SKIN_RIGS[job+'-'+rank],job+'-'+rank,pose,null,1,false,{job,skin:1,ready:false,failed:true,image})");
   for(const {rect} of replacement)assert(draws.some(([source,...coords])=>source===ctx.atlas&&coords.slice(0,4).join()===rect.join()));
  }
 }
 run('s.weapons[job].skin=0');
 assert(run('classSprite(job,0)').includes('weapon-portrait'),'all five default outfits use the same depth compositor as combat');
}
console.log('Passed: equipped, unequipped, loading and native secondary items across all 40 outfits and 160 painted poses.');

// Capture the drawn sword transform, including skin-specific grip and the farthest attack poses.
const fs=require('node:fs'),path=require('node:path');
ctx.swordDims=Array.from({length:7},(_,i)=>{
 const data=fs.readFileSync(path.join(__dirname,'../dist/client/assets',i?'season-weapons':'weapon-forge','warrior-'+i+'.webp'));
 // WebP VP8X uses little-endian 24-bit fields for alpha canvas extents.
 assert.equal(data.toString('ascii',12,16),'VP8X');
 return {naturalWidth:data.readUIntLE(24,3)+1,naturalHeight:data.readUIntLE(27,3)+1};
});
assert(run(`(()=>{
 const pad=weaponFramePadding('warrior');
 // Pixel measurements from the opaque tip of each original costume sprite.
 const nativeReach={'warrior-0':211,'warrior-1':209,'warrior-2':199,'warrior-3':207,'warrior-4':221,'warrior-5':216,'warrior-event':224,'warrior-season2':209};
 for(const [key,reach] of Object.entries(nativeReach)){
  const rig=SKIN_RIGS[key];
  for(let skin=0;skin<swordDims.length;skin++){
   const image=swordDims[skin],replacement={job:'warrior',skin,image,ready:true};
   for(let time=0;time<=650;time+=10){
    const part=rig.parts[0],pose=skinMotion.attackPose(key,time,1,skinMotion.poseIndex(skinMotion.heroFrame('warrior',time,1)),null,false);
    const angle=skinMotion.weaponAngle(key,part,time,1);
    let anchor,rotation,bounds;
    const ctx={save(){},restore(){},translate(x,y){anchor=[x,y]},rotate(a){rotation=a},drawImage(_,x,y,w,h){bounds=[x,y,w,h]}};
    paintSignaturePart(ctx,replacement,part,pose,angle,time,1);
    const [x,y,w,h]=bounds,[ax,ay]=anchor;
    const grip=appearanceGrip('warrior',skin),tip=skin===0?[.4920,.0082]:seasonWeaponGeometry('warrior',skin).tip;
    if(anchor.join()!==part.hands[pose].join()||Math.abs(x+w*grip[0])+Math.abs(y+h*grip[1])>.01)return false;
    if(Math.abs(w/h-image.naturalWidth/image.naturalHeight)>.0001)return false;
    const tx=x+w*tip[0],ty=y+h*tip[1],rad=angle*Math.PI/180;
    const targetReach=reach*1.23;
    const errorX=tx*Math.cos(rotation)-ty*Math.sin(rotation)-targetReach*Math.cos(rad);
    const errorY=tx*Math.sin(rotation)+ty*Math.cos(rotation)-targetReach*Math.sin(rad);
    if(Math.hypot(errorX,errorY)>2)return false;
    for(const u of [x,x+w])for(const v of [y,y+h]){
     const px=ax+u*Math.cos(rotation)-v*Math.sin(rotation),py=ay+u*Math.sin(rotation)+v*Math.cos(rotation);
     if(Math.min(px,py)<-pad||Math.max(px,py)>512+pad)return false;
    }
   }
  }
 }
 return true;
})()`),'All seven swords must stay attached and inside the battle canvas for every costume and attack');
console.log('Passed: seven swords hold their longer blade reach and original hand position across all eight warrior outfits.');

// Check all six advanced appearances, including their attachment coordinates in preview and combat.
for(const job of ['warrior','shadow','paladin','mage','archer']){
 ctx.job=job;
 for(let id=1;id<=6;id++){
  ctx.skin=id;
  const candidate=run('weaponAppearance(job,skin)');
  assert(candidate.image.src.endsWith('season-weapons/'+job+'-'+id+'.webp'));
  const icon=run('weaponIcon(job,skin)').match(/src="([^"]+)"/)[1];
  // The icon is the same current art as the battle weapon (shadow shows the equipped pair).
  assert.equal(icon,job==='shadow'?'./assets/season-weapons/icons/shadow-'+id+'.webp':'./assets/season-weapons/'+job+'-'+id+'.webp');
  assert(fs.existsSync(path.join(__dirname,'../dist/client',icon)));
  assert(run(`(()=>{
   const geometry=seasonWeaponGeometry(job,skin);
   const points=[geometry.grip,geometry.strike,geometry.tip,...(geometry.nocks||[])];
   return points.every(p=>p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
    &&(job!=='archer'||(geometry.nocks.length===2&&geometry.nocks[0][1]<geometry.grip[1]&&geometry.nocks[1][1]>geometry.grip[1]));
  })()`),job+'-'+id+' must have complete valid anchors');
 }
}
console.log('Passed: all 30 catalog illustrations, attachment points, forge contacts and bow nocks.');

// Advance real weapons through all 25 attempts. Check the same active save against each renderer.
const milestones=[0,5,10,15,20,23,25];
for(const job of ['warrior','shadow','paladin','mage','archer']){
 ctx.job=job;
 run("s=starter();chooseClass(job);s.effects=false;s.gold=s.stones=s.starIron=1e8;s.forgeGuards=1;s.forgeGuardOn=true;Math.random=()=>0");
 for(let level=0;level<=25;level++){
  const tier=milestones.findLastIndex(n=>n<=level);
  ctx.level=level;
  if(level){
   assert.equal(run("openWeaponRitual('weaponEnhance');attemptWeaponEnhance()"),true);
   assert.equal(run('weaponRitual.result.outcome'),'success');
   const result=run("ritualContent('weaponEnhance')");
   assert.equal(result.includes('깨어났습니다'),milestones.includes(level),job+' +'+level+' awakening');
   if(milestones.includes(level))assert.ok(result.includes(run('weaponSkinName('+tier+')')));
  }
  assert.deepEqual(Array.from(run('[currentWeapon().plus,currentWeapon().skin,currentWeapon().peakPlus,weaponAppearanceTier(level)]')),[level,tier,level,tier]);
  if(!milestones.includes(level))continue;
  const combat=run('selectedWeaponAppearance(job)');
  if(tier||job==='warrior'||job==='archer'){
   assert.equal(combat.skin,tier);
   assert.ok(combat.image.src.includes(job+'-'+tier+'.webp'));
   assert.ok(fs.existsSync(path.join(__dirname,'../dist/client',combat.image.src.split('?')[0])));
  }else{
   // The starter for these classes is already painted into the outfit's native rig.
   assert.equal(combat,null);
   assert.ok(run("SKIN_RIGS[job+'-0'].parts.length>0"));
  }
  assert.ok(run("classSprite(job,0)").includes('data-skin="'+tier+'"'));
  assert.ok(run('weaponTile()').includes(job==='archer'&&!tier?'archer-base-display.webp':job+'-'+tier+'.webp'));
  const forge=run("openWeaponRitual('weaponEnhance');ritualContent('weaponEnhance')");
  const shown=job==='archer'&&!tier?'archer-base-display':job+'-'+tier;
  assert.ok(forge.includes(shown+'.webp'),job+' +'+level+' forge');
 }
}
console.log('PASS all five classes advance through all 25 paid levels with matching weapon portraits, combat, icons and forge art');
