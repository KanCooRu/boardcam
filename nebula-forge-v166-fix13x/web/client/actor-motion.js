'use strict';
// Silhouettes are immutable painted poses. Combat owns all clocks, hits, targeting and saves.
// A local pose clock subtracts only the union of real-time holds; gameplay uses its own clock.
function createActorMotionClock(){
 let until=0,stoppedFor=0;
 return {
  now:realNow=>Math.max(realNow,until)-stoppedFor,
  held:realNow=>realNow<until,
  hold(ms,realNow){
   if(!(ms>0)||!Number.isFinite(ms))return;
   const end=Math.max(until,realNow+ms);
   stoppedFor+=end-Math.max(realNow,until);until=end;
  },
  reset(){until=0;stoppedFor=0}
 };
}
const actorMotion=(()=>{
 const slots=new Map(),cache=new Map();
 const bodyTypes=[
  ['hound','boar','hare','stag'],['cap','spider','sapling','tree'],['scorpion','hound','fighter','giant'],
  ['toad','serpent','fighter','hydra'],['imp','hound','beetle','giant'],['hound','bat','giant','mammoth'],
  ['fighter','gargoyle','wraith','knight'],['hound','fighter','pyromancer','knight'],['griffin','orb','knight','seraph'],
  ['tentacle','centipede','oracle','leviathan']
 ];
 const bossAtlas=key=>/^creature_[0-9]_3$/.test(key);
 // Contact cel tips are in original 320px picture coordinates, including the illustrated overhang.
 const bladeTips={creature_2_2:-.103,creature_5_2:-.097,creature_6_0:-.109,creature_6_2:-.103,creature_7_1:-.106,creature_8_2:-.081};
 // Mouth, casting palm, grimoire or crystal in the full extension painting.
 const muzzlePoints={creature_1_0:[.125,.55],creature_1_2:[.15,.60],creature_3_0:[.20,.55],
  creature_4_0:[.247,.581],creature_7_2:[.088,.355],creature_8_1:[.103,.505],creature_9_2:[.138,.284]};
 const strikePoints={creature_0_1:[.115,.65],creature_0_2:[.20,.55],creature_1_1:[.36,.61],
  creature_2_0:[.10,.58],creature_2_1:[.075,.60],creature_3_1:[.074,.40],creature_3_2:[.058,.41],
  creature_4_1:[.103,.54],creature_4_2:[.094,.68],creature_5_0:[.11,.37],creature_5_1:[.11,.56],
  creature_6_1:[.047,.700],creature_7_0:[.188,.661],creature_8_0:[.112,.568],
  creature_9_0:[.069,.403],creature_9_1:[.119,.481]};
 const hasAttackStrip=key=>enemyRegistration[key]?.rows>1;
 const plainFoe=key=>/^creature_\d_[012]$/.test(key);
 const fullBody=key=>hasAttackStrip(key);
 // Emission points measured on the whole 400px contact cels, one per tower enemy or guardian.
 const towerTips=[[.15,.69],[.10,.305],[.13,.4],[.045,.47],[.12,.67],[.21,.48],[.055,.39],
  [.22,.31],[.07,.47],[.075,.52],[.18,.395],[.12,.74],[.105,.40],[.108,.378],[.155,.395],
  [.043,.37],[.17,.415],[.085,.47],[.35,.755],[.145,.225],[.165,.53],[.135,.50],[.09,.365],
  [.11,.62],[.0125,.5225],[.10,.425],[.12,.478]];
 const guardianTips=[[.10,.66],[.16,.76],[.26,.74],[.10,.53],[.45,.38],[.13,.56],[.09,.34],[.03,.77],[.03,.46],[.50,.44]];
 const companions=['drake','fox','stag','phoenix','owl','ray','tortoise','giant','hare','hound','cap','griffin'];
 const floating=new Set(['ray','bat','phoenix','orb','seraph','wraith','nautilus','tentacle','oracle','leviathan']);
 const heavy=new Set(['boar','tree','giant','knight','mammoth','tortoise']);
 let initialized=false,raf=0,sequence=0,heroMove=null,paused=true,encounter=null;
 let journey=null,trail=0,landscape=null,trailScene=null,poseEncounter=null;
 const clamp=n=>Math.max(0,Math.min(1,n));
 const ease=n=>{const t=clamp(n);return t*t*(3-2*t)};
 const sample=(first,last,t)=>Math.round(first+(last-first)*clamp(t));
 const stats={painted:0,frames:0,requests:0,contacts:0};

 function trim(){
  const active=new Set([...slots.values()].map(v=>v.key));
  const hero=slots.get('heroActor');if(hero?.key)active.add('walk-'+hero.identity);
  let pixels=0;for(const item of cache.values())pixels+=item.image.naturalWidth*item.image.naturalHeight;
  for(const [key,item] of [...cache].sort((a,b)=>a[1].used-b[1].used)){
   if(cache.size<=7&&pixels<=14000000)break;
   if(active.has(key))continue;
   pixels-=item.image.naturalWidth*item.image.naturalHeight;cache.delete(key);
  }
 }
 function request(key){
  let item=cache.get(key);
  if(item){item.used=++sequence;return item}
  const image=new Image();item={image,ready:false,used:++sequence};cache.set(key,item);stats.requests++;
  image.decoding='async';
  image.onload=()=>{
   const ready=()=>{item.ready=true;trim();if(key.startsWith('hero-'))refreshAppearance();wake()};
   if(image.decode)image.decode().then(ready,()=>{if(image.naturalWidth)ready()});else ready();
  };
  image.onerror=()=>{item.failed=true;if(key===slots.get('heroActor')?.key)delete $('heroActor').dataset.weaponOutfit};
  image.src=key.startsWith('walk-')?'./assets/hero-walk/'+key.slice(5)+'.webp?v=134':enemyRegistration[key]?'./assets/enemy-motion/'+key+'.webp':key.startsWith('companion-')?companionMotion.url(Number(key.slice(10))):key.startsWith('hero-')?heroRigURL(key.slice(5)):'./assets/actor-poses/'+key+'.webp';trim();return item;
 }
 function native(slot){
  slot.node.classList.remove('has-actor-motion');slot.last=-1;
  slot.transform=null;slot.distanceX=slot.distanceY=slot.tilt=0;slot.node.style.translate='';if(slot.hud)slot.hud.style.translate='';
  if(slot.canvas){slot.canvas.hidden=true;slot.canvas.style.transform=''}
 }
 function reset(slot){
  slot.clock.reset();slot.filmState=null;slot.filmKey=null;slot.cueDeadline=undefined;slot.cueOffset=0;slot.lastCastPhase=null;slot.strike=slot.contact=slot.hurt=slot.follow=slot.cast=slot.recoil=slot.lastFoePose=slot.paintPose=null;slot.prep=0;native(slot);
 }
 function bind(id,key,body,identity,foe,index){
  const node=$(id);if(!node)return;
  let slot=slots.get(id);
  if(!slot){slot={node,id,seed:(slots.size*.237)%1,clock:createActorMotionClock()};slots.set(id,slot)}
  if(key!==slot.key||identity!==slot.identity){
   reset(slot);slot.key=key;slot.identity=identity;slot.item=null;slot.body=body;
   slot.mini=key?.startsWith('tower_mini_');
   slot.boss=slot.mini||bossAtlas(key);slot.armed=Object.hasOwn(bladeTips,key);slot.wolf=key==='creature_0_0';
   slot.animal=plainFoe(key)&&!slot.wolf&&!slot.armed&&hasAttackStrip(key);
   slot.sequence=slot.boss||slot.armed||slot.animal;
   if(slot.boss){
    const region=slot.mini?TOWER_MINIS[Number(key.slice(-2))].technique:Number(key.split('_')[1]);
    const mini=slot.mini?TOWER_MINIS[Number(key.slice(-2))]:null;
    slot.emitter=mini?towerTips[Number(mini.id)]:guardianTips[region];
    slot.release=(mini?.shot||[3,6,8,9].includes(region)) ? .32 : .64;
    bossTechniques.preload(region);
   }else slot.release=muzzlePoints[key] ? .45 : .64;
   slot.rig=id==='heroActor'?SKIN_RIGS[identity]:null;slot.muzzle=null;
   if(id==='heroActor'){heroMove=null;Promise.all([secondaryMotion.ready(identity),twilightRain.ready(identity),paladinMotion.ready(identity)]).then(()=>{if(slot.identity===identity)refreshAppearance()})}
   slot.needsMeasure=true;
  }
  slot.foe=foe;slot.index=index;
  if(key&&!slot.item)slot.item=request(key);
 }
 function refreshAppearance(){
  if(!initialized||document.hidden||activeScreen!=='home'||view)return;
  const slot=slots.get('heroActor');
  if(!slot?.item?.ready||slot.body!==s?.classId)return;
  if(awake()){
   const realNow=performance.now();
   if(!slot.clock.held(realNow))renderHero(slot,slot.clock.now(realNow));
   wake();
  }else draw(slot,0);
 }
 function awake(){return initialized&&warriorMotion.visible()&&!document.body.classList.contains('low-motion')}
 function wake(){if(!raf&&awake())raf=enemyUnity.requestFrame(tick)}
 function suspend(){
  if(raf)enemyUnity.cancelFrame(raf);raf=0;
  finishTravel(false);
  adventureFx.clear();rangedCombat.clear();bossTechniques.clear();if(paused)return;paused=true;heroMove=null;poseEncounter=null;warriorMotion.clearHolds?.();
  for(const slot of slots.values())reset(slot);
 }
 function currentBoss(){
  const boss=bossTacticState;
  return boss?.save===s&&boss.encounter===(dungeonRun||s.stageBossAttempt)&&boss.wave===(dungeonRun?.bosses||0)?boss:null;
 }
 function sync(pair){
  if(!initialized)return;
  const scene=dungeonRun||campaignPosition(s.stage).area;
  if(scene!==trailScene){finishTravel(false);trail=0;if(landscape)delete landscape.dataset.trail;trailScene=scene}
  const outfit=s.classId+'-'+outfitRigRank();
  const hero=$('heroActor');
  if(selectedWeaponAppearance(s.classId)&&!cache.get('hero-'+outfit)?.failed)hero.dataset.weaponOutfit=outfit;
  else delete hero.dataset.weaponOutfit;
  // Use the intact resting painting during decode and when motion is disabled.
  for(let i=0;i<3;i++){
   const n=foeNode(i);if(!n)continue;
   const key=n.hidden?'':pair?n.dataset.tacticArt:encounterFor(s.stage,dungeonRun).art;
   const rest=key&&(fullBody(key)||key==='creature_0_0')?key:'';
   if(n.dataset.restArt!==rest){
    n.dataset.restArt=rest;n.classList.toggle('enemy-rest',!!rest);
    if(rest)n.style.setProperty('--rest-art','url("./assets/enemy-motion/rest/'+key+'.webp")');
    else n.style.removeProperty('--rest-art');
   }
  }
  if(!awake()){
   suspend();
   if(s.classId&&!document.hidden&&activeScreen==='home'&&!view&&!motionAllowed()){
    bind('heroActor','hero-'+outfit,s.classId,outfit,null,0);
    draw(slots.get('heroActor'),0);
   }
   return;
  }
  if(!poseEncounter||!sameEncounter(poseEncounter)){
   heroMove=null;
   for(const slot of slots.values())reset(slot);
   warriorMotion.clearHolds?.();poseEncounter=combatEncounter();
  }
  paused=false;encounter=pair;
  bind('heroActor','hero-'+outfit,s.classId,outfit,null,0);
  for(let i=0;i<3;i++){
   const node=foeNode(i);if(!node)continue;
   const foe=pair?pair.foes[i]:i===0?currentBoss():null;
   const key=node.hidden?'':pair?node.dataset.tacticArt:encounterFor(s.stage,dungeonRun).art;
   const codes=key?.match(/^creature_(\d+)_(\d+)$/);
   const mini=key?.startsWith('tower_mini_')?TOWER_MINIS[Number(key.slice(-2))]:null;
   bind(node.id,codes||mini?key:'',mini?mini.body:codes?bodyTypes[+codes[1]][+codes[2]]:'',pair||dungeonRun||s.stage,foe,i);
  }
  const pet=s.activePet,hasPet=Number.isInteger(pet)&&pet>=0&&pet<companions.length;
  bind('battlePet',hasPet?'companion-'+pet:'',companions[pet],pet,null,0);
  if([...slots.values()].some(slot=>slot.needsMeasure))measure();
  wake();
 }
 function canvasFor(slot){
  if(!slot.canvas){
   const c=document.createElement('canvas');c.className='actor-cel';c.setAttribute('aria-hidden','true');
   const ctx=c.getContext('2d');if(!ctx||typeof ctx.drawImage!=='function')return false;
   slot.canvas=c;slot.ctx=ctx;
  }
  if(slot.canvas.parentNode!==slot.node)slot.node.appendChild(slot.canvas);
  return true;
 }
 function draw(slot,frame,x=0,y=0,angle=0,time=null,bossPhase=0,walk=null){
  const film=slot.rig?slot.film:null;slot.film=null;
  if(!slot.item?.ready||!canvasFor(slot))return;
  const canvas=slot.canvas,img=slot.item.image,rig=slot.rig;
  const rows=enemyRegistration[slot.key]?.rows||0;
  const pet=slot.id==='battlePet';
  const cell=rig?512:rows?img.naturalWidth/rows:pet?img.naturalWidth/4:img.naturalWidth;
  const pad=rig?weaponFramePadding(slot.body):0,extent=cell+2*pad;
  const className=rig?'actor-cel rigid-weapon'+(slot.body==='warrior'?' greatsword-cel':''):slot.sequence?'actor-cel enemy-sequence':'actor-cel';
  if(canvas.className!==className)canvas.className=className;
  if(rig)canvas.actorPadding=pad/cell;
  if(canvas.width!==extent||canvas.height!==extent){canvas.width=canvas.height=extent;slot.ctx.imageSmoothingQuality='high';slot.last=-1}
  const pos=slot.sequence?enemyMotion.position(bossPhase,slot.release):slot.wolf?bossPhase:0;
  const pose=rows?enemyMotion.sample(slot.key,pos):null;
  const index=rows?pose.frame:rig?skinMotion.poseIndex(frame):pet?frame:0,ctx=slot.ctx;
  const replacement=rig?selectedWeaponAppearance(slot.body):null;
  const weapon=replacement?.ready?replacement.image:null;
  const depthVersion=rig&&typeof weaponDepth!=='undefined'?weaponDepth.version():0;
  const realNow=performance.now(),now=slot.clock.now(realNow);
  if(film){
   // A base-outfit film frame replaces the whole painted rig (body, weapon and cloth).
   const key=film.clip+':'+film.index+(film.fade?'/'+film.fade.clip+':'+film.fade.index+':'+film.fade.k.toFixed(2):'');
   if(key!==slot.filmKey){
    ctx.clearRect(0,0,extent,extent);ctx.save();ctx.translate(pad,pad);
    heroMotion.paint(ctx,slot.body,film);ctx.restore();
    slot.filmKey=key;slot.muzzle=heroMotion.tip(slot.body);slot.last=film.index;slot.materialFrame=null;stats.painted++;
   }
  }else if(slot.filmKey){slot.filmKey=null;slot.last=-1}
  const animate=rig&&motionAllowed();
  const moving=!!(walk?.moving||heroMove||slot.recoil);
  // Skin, hair and cloth reuse the last idle painting between 30 Hz samples.
  // The planted-body transform below still follows the display refresh.
  const idleFrame=animate&&!moving?Math.floor(now*30/1000):'';
  const materialFrame=rig&&!film?secondaryMotion.stamp(slot.identity,slot,now,moving,animate)+'|'+idleFrame:'';
  if(!film&&(materialFrame!==slot.materialFrame||index!==slot.last||(rows&&(pos!==slot.motionPos||slot.engineRevision!==enemyUnity.revision(slot.index)))||(rig&&(slot.heroRevision!==enemyUnity.revision(5)||slot.walkFrame!==(walk?.frame||0)||slot.walkImage!==walk?.image||slot.poseTime!==time||slot.weaponImage!==weapon||slot.weaponSkin!==replacement?.skin||slot.weaponViewVersion!==depthVersion)))){
   slot.weaponImage=weapon;slot.weaponSkin=replacement?.skin;slot.weaponViewVersion=depthVersion;
   ctx.clearRect(0,0,extent,extent);
   if(rig){
    ctx.save();ctx.translate(pad,pad);
    const hits=heroMove?.hits||1,ranged=!!heroMove?.ranged;
    slot.walkFrame=walk?.frame||0;slot.walkImage=walk?.image;
    slot.materialFrame=materialFrame;
    const recoil=slot.recoil?skinMotion.spring(slot.recoil,now).x:0;
    const unit=512/Math.max(1,slot.width||1);
    const movement={owner:slot,now,animate,x:(x+recoil)*5.12+warriorMotion.advance(realNow)*unit,
     y:y*5.12,lean:angle+recoil*.45,air:(walk?.speed||0)*unit};
    slot.muzzle=skinMotion.paintActor(ctx,img,rig,slot.identity,index,time,hits,ranged,replacement,0,heroMove?.skillId??-1,walk,movement);
    ctx.restore();
    slot.poseTime=time;slot.heroRevision=enemyUnity.revision(5);
   }else if(rows){
    slot.motionPos=pos;slot.engineRevision=enemyUnity.revision(slot.index);slot.paintPose=pose;
    enemyMotion.paint(ctx,img,slot.key,slot.index,pose,0,0,cell,cell);
   }else if(pet){
    companionMotion.draw(ctx,img,index,0,0,cell);
   }else{
    ctx.drawImage(img,0,0,cell,cell,0,0,cell,cell);
   }
   slot.last=index;stats.painted++;
  }
  if(slot.id.startsWith('mob')){
   slot.lastFoePose={frame,x,y,angle,bossPhase};slot.tilt=angle;
   const desired=x*(slot.width||0)/100,dy=y*(slot.width||0)/100;
   const dx=slot.limits?Math.max(slot.limits[0],Math.min(slot.limits[1],desired)):desired;
   if(dx!==slot.distanceX||dy!==slot.distanceY){const offset=dx||dy?dx.toFixed(2)+'px '+dy.toFixed(2)+'px':'';
    slot.node.style.translate=offset;if(slot.hud)slot.hud.style.translate=offset;slot.distanceX=dx;slot.distanceY=dy;
   }
   x=0;y=0;
  }
  // Recoil moves the painted cel around its planted foot, independently of hitboxes and HP bars.
  if(slot.recoil){
   const {x:shift,v}=skinMotion.spring(slot.recoil,now);
   if(Math.abs(shift)<.01&&Math.abs(v)<.15)slot.recoil=null;
   x+=shift;y-=Math.abs(shift)*.12;angle+=shift*.45;
  }
  if(rig){x*=cell/extent;y*=cell/extent}
  const transform=x||y||angle?'translate('+x.toFixed(2)+'%,'+y.toFixed(2)+'%) rotate('+angle.toFixed(2)+'deg)':'';
  if(slot.transform!==transform){canvas.style.transform=transform;slot.transform=transform}
  if(canvas.hidden||!slot.node.classList.contains('has-actor-motion')){
   canvas.hidden=false;slot.node.classList.add('has-actor-motion');
  }
 }
 function idle(slot,now){
  const b=slot.body,period=floating.has(b)?1080:heavy.has(b)?2600:b==='shadow'||b==='hare'?1550:2080;
  const phase=(now/period+slot.seed)%1,cycle=Math.floor(now/period+slot.seed);
  if(slot.id!=='heroActor'&&cycle%4===2)return 44+Math.floor(phase*12);
  return Math.floor(phase*12);
 }
 // Keep the full panorama in its original orientation. Three overlapping copies
 // let the last 16% of the painting blend into its next left edge off the camera.
 function panTrail(value){
  const field=$('battle'),panel=Math.max(field.clientWidth,field.clientHeight*1.5||0);
  if(!panel||!landscape)return;
  trail=value%.84;
  const initial=(1-field.clientWidth/panel)/2,phase=((initial+trail-.16)%.84+.84)%.84;
  landscape.style.setProperty('--trail-pan',(-100*(phase+.16)).toFixed(4)+'%');
 }
 function finishTravel(complete){
  if(!journey)return;
  if(complete)panTrail(journey.from+journey.distance);
  journey.hero.style.translate='';
  if(journey.bar)journey.bar.style.translate='';
  if(journey.pet)journey.pet.style.translate='';
  journey=null;
 }
 function advanceWave(group){
  if(!awake()||dungeonRun||!group||document.hidden||!motionAllowed())return;
  const hero=$('heroActor'),field=$('battle');
  landscape=document.querySelector('.landscape');
  if(!hero||!landscape?.dataset||!field?.clientWidth)return;
  finishTravel(true);
  const key=s.classId+'-'+outfitRigRank(),width=field.clientWidth;
  const panel=Math.max(width,field.clientHeight*1.5||width),walkDistance=width*.92;
  const duration=combatMs(1540);
  landscape.dataset.trail='';panTrail(trail);
  journey={hero,bar:$('heroHealth'),pet:$('battlePet'),at:performance.now(),duration,width,walkDistance,distance:walkDistance/panel,from:trail,
   originStage:s.stage,walk:request('walk-'+key)};
  wake();return duration;
 }
 function travelFrame(now){
  if(!journey)return null;
  if(dungeonRun||s.stage!==journey.originStage){finishTravel(false);return null}
  const t=clamp((now-journey.at)/journey.duration);
  if(t>=1){finishTravel(true);return null}
  // The first foot takes the weight before the camera catches up. World and
  // camera distance are both monotone, and reach the same position at rest.
  const q=ease(clamp((t-.06)/.94)),camera=q*q*(1.28-.28*q);
  const offset=(q-camera)*journey.walkDistance;
  panTrail(journey.from+camera*journey.distance);
  journey.hero.style.translate=offset.toFixed(2)+'px 0';
  if(journey.bar)journey.bar.style.translate=journey.hero.style.translate;
  if(journey.pet&&!journey.pet.hidden)journey.pet.style.translate=(offset*.78).toFixed(2)+'px 0';
  const phase=q*8*Math.PI,step=Math.sin(phase),weight=Math.sin(Math.PI*q);
  const frame=Math.abs(step)<.28?0:step>0?1:2;
  const phaseTime=clamp((t-.06)/.94);
  const speed=6*phaseTime*(1-phaseTime)*journey.walkDistance*1000/(journey.duration*.94);
  return {frame,speed,image:journey.walk.ready?journey.walk.image:null,lean:weight*(1.8+.45*step),
   lift:-1.35*Math.abs(step)*weight,pitch:2*step*weight,moving:q>0,elapsed:now-journey.at,rate:1540/journey.duration};
 }
 // Base outfits use the baked films while effects are on; the rig stays the fallback.
 function filmJob(slot){
  if(slot.id!=='heroActor'||!motionAllowed()||!heroMotion.eligible(slot.identity,selectedWeaponAppearance(slot.body)))return '';
  heroMotion.prepare(slot.body);
  return heroMotion.failed(slot.body)?'':slot.body;
 }
 function renderFilm(slot,clip,index,now,x=0,y=0,angle=0){
  if(!heroMotion.ready(slot.body,clip))return false;
  slot.film=heroMotion.choose(slot.filmState||(slot.filmState={}),clip,index,now);
  draw(slot,0,x,y,angle);return true;
 }
 function idleFilm(slot,job,now){
  const state=slot.filmState||{},since=state.clip==='idle'?state.since:now;
  return renderFilm(slot,'idle',heroMotion.loop(job,'idle',now-since),now);
 }
 function renderHero(slot,now,walk=null){
  const job=filmJob(slot);
  if(walk?.moving){heroMove=null;
   // The run cycle starts on its first stride and follows the battle speed of the camera pan.
   if(job&&renderFilm(slot,'run',heroMotion.loop(job,'run',walk.elapsed,1.2*walk.rate),now,0,walk.lift*.35,walk.lean*.3))return;
   draw(slot,0,0,walk.lift,walk.lean,null,0,walk);return}
  if(heroMove&&heroMove.token===combatSerial){
   const t=heroMove.clock.pose(now-heroMove.at);
   if(t<650){
    const ranged=heroMove.ranged,release=rangedCombat.releaseTime(slot.body,heroMove.skillId);
    if(slot.body==='archer'&&heroMove.skillId===57){
     draw(slot,skinMotion.heroFrame(slot.body,t,heroMove.hits),0,0,0,t);return;
    }
    // Restart the attack film on every swing: its painted contact lands on the hit time.
    if(job&&renderFilm(slot,'attack',heroMotion.attackFrame(job,t,ranged?release:270,heroMove.hits),now))return;
    const pull=ranged?Math.sin(Math.PI*clamp(t/release)):0;
    const beat=t-release,last=(heroMove.hits-1)*70;
    const recoil=ranged&&beat>=0&&beat<last+100?Math.sin(Math.PI*clamp((beat<last?beat%70:beat-last)/ (beat<last?70:100))):0;
    const poseBody=ranged&&slot.body!=='archer'&&slot.body!=='mage'?'mage':slot.body;
    draw(slot,skinMotion.heroFrame(poseBody,t,heroMove.hits),-2.5*pull-1.8*recoil,-.8*pull,-2.4*pull+2.8*recoil,t);
    return;
   }
   heroMove=null;
  }
  const rec=slot.hurt;
  if(rec){const t=(now-rec.at)/rec.duration;if(t<1){if(job&&idleFilm(slot,job,now))return;draw(slot,sample(28,33,t));return}slot.hurt=null}
  if(job&&idleFilm(slot,job,now))return;
  const phase=now*.0028+slot.seed,breath=Math.sin(phase),shift=Math.sin(phase*.53);
  draw(slot,idle(slot,now),.38*shift,.20*breath,1.12*breath+.48*shift);
 }
 function renderPet(slot,now){
  const f=slot.follow,flight=floating.has(slot.body)||slot.body==='drake'||slot.body==='griffin';
  const phase=now/1200+slot.seed,restX=flight?1.7*Math.sin(phase):0,restY=flight?2.8*Math.sin(phase*1.4):0;
  let x=restX,y=restY,angle=flight?2.4*Math.sin(phase*.85):0,frame=0;
  if(slot.cast){
   const cast=slot.cast,t=cast.clock.pose(now-cast.at);
   if(t<companionMotion.finishMs){
    const beat=companionMotion.releaseMs,gather=ease(t/beat),release=clamp((t-beat)/75),settle=ease((t-beat-75)/(companionMotion.finishMs-beat-75));
    const snap=Math.sin(Math.PI*release);
    frame=companionMotion.frame(slot.identity,t);
    x=(cast.x*(1-gather)-3.5*gather+5*snap)*(1-settle)+restX*settle;
    y=(cast.y*(1-gather)-(flight?8:1.2)*gather+2*snap)*(1-settle)+restY*settle;
    angle=(cast.angle*(1-gather)-(flight?4:2)*gather+5*snap)*(1-settle)+angle*settle;
    slot.petX=x;slot.petY=y;slot.petAngle=angle;draw(slot,frame,x,y,angle);return;
   }
   slot.cast=null;
  }
  if(f){
   const t=clamp((now-f.at)/f.duration);
   if(t<1){
    const direction=f.defend?-1:1,reach=flight?29:21;
    if(t<.17){
     const k=ease(t/.17);
     x=f.startX+(-2*direction-f.startX)*k;y=f.startY+(2-f.startY)*k;angle=f.startAngle*(1-k);

    }else if(t<.62){
     const k=ease((t-.17)/.45);x=direction*(-2+(reach+2)*k);y=2-(flight?13:8)*Math.sin(k*Math.PI*.85);
     angle=direction*(flight?-10:-3)*Math.sin(Math.PI*k);
    }else{
     const k=ease((t-.62)/.38);x=direction*reach*(1-k)+restX*k;
     y=2*(1-k)-(flight?8:3)*Math.sin(k*Math.PI)+restY*k;
     angle=direction*(flight?10:4)*Math.sin(Math.PI*k);
    }
   }else slot.follow=null;
  }
  slot.petX=x;slot.petY=y;slot.petAngle=angle;draw(slot,frame,x,y,angle);
 }
 function follow(slot,now,duration,defend){
  if(!slot||!slot.key)return;
  slot.follow={at:now,duration,defend,startX:slot.petX||0,startY:slot.petY||0,startAngle:slot.petAngle||0};
 }
 function planMelee(node,foe,wall,speed){
  const slot=slots.get(node?.id),left=foe.nextAttack-wall;
  if(!slot||!awake()||left<=0||left*speed>1000)return;
  if(slot.strike?.deadline===foe.nextAttack&&slot.strike.foe===foe)return;
  // HP resolves on the first 250-ms combat tick at or after the authored deadline.
  slot.strike={foe,deadline:foe.nextAttack,at:slot.clock.now(performance.now())+250*Math.ceil(left/250)};
 }
 function availableReach(slot,now){
  const realNow=performance.now();
  const advance=100*warriorMotion.advance(now+realNow-slot.clock.now(realNow))/Math.max(1,slot.width||1);
  return Math.max(0,(slot.reach||40)-advance);
 }
 function retreat(slot,ms,duration,startX,startY,startAngle){
  const t=clamp(ms/duration),remaining=(1-t)*(1-t)*(1+1.7*t);
  const bounce=slot.body==='hare'||slot.body==='toad'?8:floating.has(slot.body)?5:2;
  const frame=t<.26?sample(30,35,ease(t/.26)):12+Math.floor((t-.26)*21)%12;
  draw(slot,frame,startX*remaining,startY*remaining-bounce*Math.sin(Math.PI*t),startAngle*remaining,null,slot.animal?.64+.36*t:slot.wolf?2+2*ease(t):0);
 }
 function approach(slot,progress,now){
  const b=slot.body,cast=!!rangedCombat.enemyStyle(b),flight=floating.has(b)||b==='griffin';
  // Load on the rear foot, push off, then arrive at the scheduled contact.
  const p=clamp(progress),load=heavy.has(b)?.48:b==='hare'||b==='toad'?.54:.31;
  const wind=ease(p/load),stride=ease((p-load)/(1-load));
  const frame=p<load?sample(24,27,wind):p<.78?12+Math.floor(stride*14)%12:sample(27,30,ease((p-.78)/.22));
  const travel=cast?5:availableReach(slot,now);
  const plant=heavy.has(b)?2.8:b==='spider'?.6:1.3;
  const pitch=b==='spider'?1.3:b==='serpent'?5:heavy.has(b)?3.7:2.5;
  return [cast?(p<.78?sample(24,27,wind):sample(27,30,(p-.78)/.22)):frame,
    (plant+1.5)*wind*(1-stride)-travel*stride,
    (cast?0:slot.contactY||0)*stride+(flight?0:plant)*wind*(1-stride)-(flight?13:b==='hare'||b==='toad'?21:b==='hound'||b==='stag'?8:heavy.has(b)?1.8:4)*Math.sin(stride*Math.PI),
    cast?0:pitch*wind*(1-stride)+(flight?-7:b==='spider'?-1:-3)*Math.sin(stride*Math.PI)];
 }
 function renderFoe(slot,now,wall,speed,realNow){
  const f=encounter?slot.foe:currentBoss();
  // The projectile and combat deadline stay on real time. Rebase each new telegraph
  // separately so a previous foe animation's stop never delays the following shot.
  if(slot.cueDeadline!==f?.nextAttack){slot.cueDeadline=f?.nextAttack;slot.cueOffset=realNow-now}
  const cueNow=now+slot.cueOffset,cueWall=wall-(realNow-cueNow);
  if(slot.node.dataset.dying||f?.status?.stun?.until>wall){
   slot.strike=slot.contact=null;slot.prep=0;
   const hold=slot.lastFoePose;
   if(hold)draw(slot,hold.frame,hold.x,hold.y,hold.angle,null,hold.bossPhase);else draw(slot,0);
   return;
  }
  const entryWall=wall-(realNow-now);
  if(encounter&&entryWall<encounter.spawnAt+encounter.entryDuration+slot.index*encounter.entryStagger){
   const t=clamp((entryWall-encounter.spawnAt-slot.index*encounter.entryStagger)/encounter.entryDuration);
   const step=Math.sin(Math.PI*t),flight=floating.has(slot.body);
   if(slot.body==='boar'||slot.body==='hare'){
    const phase=(t*(slot.body==='hare'||slot.body==='cap'?2:3))%1;
    draw(slot,0,0,-(slot.body==='hare'?9:2)*Math.sin(Math.PI*phase)**2,0,null,phase);return;
   }
   const contactStep=.5-.5*Math.cos(4*Math.PI*t),lift=flight?(3+2*contactStep)*step:contactStep*2.2;
   draw(slot,0,0,-lift,step*(heavy.has(slot.body)?-.8:-1.5),null,slot.animal?slot.release*.44*contactStep:0);return;
  }
  const breathing=Math.sin(now/(heavy.has(slot.body)?700:490)+slot.seed*6);
  const hovering=floating.has(slot.body),weight=Math.sin(now/(slot.boss?1330:940)+slot.seed*7);
  const lift=hovering?-2.4*breathing:.22*breathing,lean=(heavy.has(slot.body)?1.04:1.35)*breathing+.42*weight;
  if(slot.boss){
   const action=bossTechniques.pose(f,cueNow);
   if(action){
    const tip=(enemyMotion.landmark(slot.key,slot.emitter,3)[0]-.1)*1.25;
    const reach=Math.min(56,Math.max(0,availableReach(slot,now)-100*(.32-tip)));
    const idleWeight=1-Math.sin(action.phase*Math.PI);
    draw(slot,0,action.back*.65-action.advance*reach,action.y*.70+lift*idleWeight,action.angle*.76+lean*idleWeight,null,action.phase);return
   }
   draw(slot,0,.48*weight,lift,lean);return;
  }
  if(slot.armed){
   const strike=slot.strike,after=slot.contact,reach=slot.weaponReach||0;
   let phase=0;
   if(after){const age=(now-after.at)/after.duration;if(age<1)phase=.64+.36*clamp(age);else slot.contact=null}
   if(!phase&&strike&&strike.foe===f&&strike.deadline===f?.nextAttack)phase=.64*clamp(1-(strike.at-now)*speed/660);
   const advance=phase<=.64?ease((phase-.28)/.36):1-ease((phase-.64)/.36);
   const load=Math.sin(Math.PI*clamp(phase/.64))*(1-advance);
   draw(slot,0,3*load-Math.max(0,reach-100*warriorMotion.advance(realNow)/Math.max(1,slot.width))*advance,(slot.contactY||0)*advance+lift*(1-advance),lean*(1-advance)+2.4*load-2*advance,null,phase);return;
  }
  const cast=rangedCombat.enemyPose(f,cueNow);
  if(cast){
   const wind=ease(cast.draw),release=cast.flight,recover=ease(release/.78);
   const frame=release>0?sample(30,35,recover):wind<.8?sample(24,27,wind/.8):sample(27,30,(wind-.8)/.2);
   // The caster plants its feet; the upper body springs back as the shot leaves.
   const push=Math.sin(Math.PI*release);
   const phase=release>0?slot.release+(1-slot.release)*recover:slot.release*wind;slot.lastCastPhase=phase;
   draw(slot,frame,(6.5*wind-8.5*push)*(1-recover),-1.8*wind*(1-recover),4*wind*(1-recover)-6*push,null,phase);return;
  }
  if(slot.contact){
   const t=(now-slot.contact.at)/slot.contact.duration;
   if(t<1){
    const a=slot.contact;
    if(a.heal){draw(slot,sample(24,35,t),0,-2.5*Math.sin(Math.PI*t),0,null,slot.animal?slot.release*.68*Math.sin(Math.PI*t):0);return}
    if(a.cast){
     const phase=a.phase+(1-a.phase)*ease(t);
     draw(slot,idle(slot,now),0,-1.3*(1-ease(t)),1.4*(1-ease(t)),null,phase);return;
    }
    retreat(slot,now-a.at,a.duration,a.x,a.y,a.angle);return;
   }
   slot.contact=null;
  }
  const engaged=!!dungeonRun||s.auto||(encounter?encounter.engaged:f?.engaged);
  const strike=slot.strike&&slot.strike.foe===f&&slot.strike.deadline===f?.nextAttack?slot.strike:null;
  const remaining=strike?(strike.at-now)*speed:(f?.nextAttack-cueWall)*speed;
  if(engaged&&f&&f.hp!==0&&remaining<660&&!heroReviveUntil){
   if(strike&&remaining<=0){
    // A delayed simulation callback must not pin the actor at the contact point.
    if(!strike.arrival)strike.arrival=[-availableReach(slot,strike.at),slot.contactY||0,0];
    retreat(slot,now-strike.at,combatMs(heavy.has(slot.body)?580:460),...strike.arrival);return;
   }
   slot.prep=clamp(1-remaining/660);const pose=approach(slot,slot.prep,now);
   draw(slot,...pose,null,slot.animal?.64*slot.prep:slot.wolf?2*slot.prep:0);return;
  }
  slot.prep=0;
  if(slot.hurt){const t=(now-slot.hurt.at)/slot.hurt.duration;if(t<1){draw(slot,sample(36,43,t));return}slot.hurt=null}
  const breath=Math.sin(now/(heavy.has(slot.body)?640:460)+slot.seed*6);
  draw(slot,idle(slot,now),.55*weight,hovering?breath*2.2:.25*breath,lean);
 }
 function tick(now){
  raf=0;if(!awake()){suspend();return}paused=false;
  stats.frames++;
  const wall=Date.now(),speed=Math.max(1,s.speed||1),walk=travelFrame(now);
  for(const slot of slots.values()){
   if(!slot.key||!slot.item?.ready||slot.node.hidden||slot.clock.held(now))continue;
   if(slot.id==='heroActor')renderHero(slot,slot.clock.now(now),walk);
   else if(slot.id==='battlePet')renderPet(slot,now);
   else renderFoe(slot,slot.clock.now(now),wall,speed,now);
  }
  rangedCombat.render(now,wall);bossTechniques.render(now);wake();
 }
 function measure(){
  if(landscape?.dataset.trail!==undefined)panTrail(trail);
  const h=$('heroActor'),battle=$('battle');if(!h?.offsetWidth||!battle)return;
  for(const slot of slots.values())slot.needsMeasure=false;
  for(let i=0;i<3;i++){const node=foeNode(i),slot=slots.get(node?.id);if(!slot||!node.offsetWidth)continue;
   slot.width=node.offsetWidth;
   const fieldWidth=battle.clientWidth;
   if(fieldWidth){
    const scale=typeof getComputedStyle==='function'?parseFloat(getComputedStyle(node).scale)||1:1;
    // Reserve room beyond the art for recoil, foot rotation, and weapon overhang.
    const margin=node.offsetWidth*((slot.sequence?.66:.57)*scale-.5)+2;
    slot.limits=[margin-node.offsetLeft,fieldWidth-node.offsetLeft-node.offsetWidth-margin];
   }
   const hud=encounter?$('foeHud'+i):i===0&&stageBossActive()?document.querySelector('.enemy-status'):null;
   if(slot.hud!==hud&&slot.hud)slot.hud.style.translate='';
   slot.hud=hud;
   if(slot.armed){
    const tip=(enemyMotion.landmark(slot.key,[.10+bladeTips[slot.key]/1.25,.5],3)[0]-.10)*1.25;
    slot.weaponReach=Math.max(0,100*(node.offsetLeft+node.offsetWidth*tip-h.offsetLeft-h.offsetWidth*.62)/node.offsetWidth);
   }
   const contact=strikePoints[slot.key];
   const tip=contact?enemyMotion.landmark(slot.key,contact,3):null;
   const x=tip?1.25*tip[0]-.125:.32,y=tip?1.25*tip[1]-.125:.53;
   slot.reach=Math.max(0,100*(node.offsetLeft+node.offsetWidth*x-h.offsetLeft-h.offsetWidth*.64)/node.offsetWidth);
   slot.contactY=Number.isFinite(h.offsetTop)&&Number.isFinite(node.offsetTop)?
    Math.max(-56,Math.min(56,100*(h.offsetTop+h.offsetWidth*.53-node.offsetTop-node.offsetWidth*y)/node.offsetWidth)):0;
  }
 }
 function attack(token,factor,hits,k=-1){
  if(!initialized||!awake())return;
  finishTravel(true);
  const now=performance.now(),ranged=!!rangedCombat.heroStyle(s.classId,k);
  const outfit=s.classId+'-'+outfitRigRank();
  // A first cast can arrive between a costume change and the next encounter paint.
  // Bind the intended rig before arming the cast so the next sync cannot cancel it.
  bind('heroActor','hero-'+outfit,s.classId,outfit,null,0);
  const actor=slots.get('heroActor'),poseNow=actor.clock.now(now),clock=skillMotion.clock(s.classId,k,factor);
  const recent=heroMove&&(heroMove.token===token||heroMove.token===token-1)&&poseNow-heroMove.at<.7*heroMove.clock.elapsed(650);
  if(recent)heroMove.token=token;
  else{
   heroMove={at:poseNow,factor,hits,token,ranged,skillId:k,clock};
   if(actor.item?.ready&&!actor.clock.held(now))renderHero(actor,poseNow);
  }
  wake();
  const companion=companionMotion.active();
  if(companion>=0)bind('battlePet','companion-'+companion,companions[companion],companion,null,0);
  const pet=slots.get('battlePet');
  if(pet&&rangedCombat.petStyle()&&skillMeta(k).target!=='self'){
   pet.follow=null;pet.cast={at:now,factor,clock,x:pet.petX||0,y:pet.petY||0,angle:pet.petAngle||0};
  }else follow(pet,now,Math.max(340,790*factor),false);
  return actor.item?.ready?!recent:undefined;
 }
 function contact(node,kind){
  const slot=slots.get(node?.id);if(!slot?.item?.ready||!awake())return false;
  const realNow=performance.now(),now=slot.clock.now(realNow),cast=!slot.armed&&!!rangedCombat.enemyStyle(slot.body);
  const strike=kind==='attack'&&!cast?slot.strike:null;
  let at=now,x=100*(slot.distanceX||0)/(slot.width||1),y=100*(slot.distanceY||0)/(slot.width||1),angle=slot.tilt||0;
  if(strike&&strike.foe===slot.foe&&now>=strike.at-18){
   at=Math.min(now,strike.at);
   [x,y,angle]=strike.arrival||[-availableReach(slot,at),slot.contactY||0,0];
  }
  slot.strike=null;
  slot.contact={at,duration:combatMs(heavy.has(slot.body)?580:460),x,y,angle,cast,phase:cast?(slot.lastCastPhase??slot.release):.64,heal:kind==='heal'};
  slot.lastCastPhase=null;slot.prep=0;stats.contacts++;
  // Draw the impact pose on the same game callback as the health deduction.
  if(!slot.clock.held(realNow))renderFoe(slot,now,Date.now(),s.speed||1,realNow);
  return true;
 }
 function hurt(node,factor=1,strength=115){
  const slot=slots.get(node?.id);if(!slot?.item?.ready||!awake())return false;
  const now=slot.clock.now(performance.now()),hero=node.id==='heroActor';
  const mass=slot.boss?2.6:heavy.has(slot.body)?1.65:hero&&slot.body==='paladin'?1.5:1;
  slot.recoil=skinMotion.impulse(slot.recoil,now,1.25*strength*(hero?-1:1),mass,1/Math.max(.44,factor));
  slot.hurt={at:now,duration:Math.max(100,260*factor)};
  const pet=slots.get('battlePet');if(node.id==='heroActor'&&pet&&!pet.follow)follow(pet,performance.now(),Math.max(260,490*factor),true);
  return true;
 }
 function hitStop(ms,target){
  if(!Number.isFinite(ms)||ms<=0||!motionAllowed()||!warriorMotion.visible())return false;
  const targets=(Array.isArray(target)?target:[target]).filter(node=>node?.id&&!node.hidden);
  if(!targets.length)return false;
  const now=performance.now();
  slots.get('heroActor')?.clock.hold(ms,now);
  for(const node of targets){
   slots.get(node.id)?.clock.hold(ms,now);
   warriorMotion.holdActor?.(ms,node);
  }
  wake();return true;
 }
 function init(){
  if(initialized||typeof HTMLCanvasElement==='undefined')return;
  initialized=true;adventureFx.init($('battle'));document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else sync(isDuoBattle()?s?.tactics?.encounter:null)});
  new ResizeObserver(measure).observe($('battle'));
  window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change',()=>sync(isDuoBattle()?s?.tactics?.encounter:null));
  sync(isDuoBattle()?s?.tactics?.encounter:null);measure();
 }
 function emitter(){
  const slot=slots.get('heroActor');
  return slot?.muzzle&&slot.last>=0?slot.muzzle.map(x=>x/512):null;
 }
 const contactMarks=[
  [[.51,.53,.44,.80],[.52,.54,.47,.80],[.52,.61,.43,.80],[.52,.60,.46,.80]],
  [[.56,.58,.73,.80],[.53,.52,.53,.81],[.51,.60,.44,.80],[.50,.52,.41,.81]],
  [[.54,.59,.76,.72],[.50,.50,.42,.80],[.53,.62,.65,.80],[.50,.50,.32,.80]],
  [[.52,.59,.59,.80],[.49,.54,.51,.82],[.49,.50,.69,.82],[.49,.61,.53,.80]],
  [[.50,.57,.65,.80],[.51,.54,.43,.79],[.54,.55,.40,.76],[.49,.53,.64,.80]],
  [[.54,.52,.45,.77],[.49,.49,.49,.76],[.51,.52,.61,.80],[.53,.51,.47,.79]],
  [[.53,.58,.64,.80],[.50,.55,.61,.78],[.47,.56,.50,.79],[.50,.57,.55,.80]],
  [[.51,.62,.61,.79],[.51,.61,.63,.80],[.51,.58,.51,.81],[.49,.62,.56,.79]],
  [[.50,.52,.42,.72],[.50,.46,.50,.73],[.48,.60,.41,.80],[.48,.59,.48,.80]],
  [[.50,.40,.50,.71],[.52,.53,.49,.69],[.47,.43,.48,.71],[.47,.62,.49,.80]]
 ];
 function targetMark(node,feet=false){
  const slot=slots.get(node.id),key=slot?.key||node.dataset?.tacticArt||node.dataset?.art||'';
  if(node.id==='heroActor')return feet?[.50,.90]:[.50,.48];
  const match=/^creature_(\d)_(\d)$/.exec(key),m=match&&contactMarks[+match[1]]?.[+match[2]];
  const mark=m?m.slice(feet?2:0,feet?4:2):feet?[.5,.82]:[.5,.54];
  return slot?.paintPose?enemyMotion.place(mark,slot.paintPose):mark;
 }
 function monsterMuzzle(node){
  const slot=slots.get(node?.id),point=muzzlePoints[slot?.key];
  if(!point||!slot.paintPose)return null;
  const contact=enemyMotion.landmark(slot.key,point,3);
  return enemyMotion.place(contact,slot.paintPose);
 }
 function towerMuzzle(node,origin){
  const slot=slots.get(node?.id);
  if(!slot?.boss||slot.last<0||!slot.emitter)return origin;
  const weight=[0,.14,.6,1,.71,.25][slot.last];
  const contact=enemyMotion.landmark(slot.key,slot.emitter,3);
  const base=origin.map((n,i)=>(.10+n/1.25)*(1-weight)+contact[i]*weight);
  const [x,y]=enemyMotion.place(base,slot.paintPose).map(n=>(n-.1)*1.25);
  const angle=(slot.tilt||0)*Math.PI/180,dx=x-.5,dy=y-.963;
  return [.5+dx*Math.cos(angle)-dy*Math.sin(angle),.963+dx*Math.sin(angle)+dy*Math.cos(angle)];
 }
 function targetMoving(node){const slot=slots.get(node?.id);return !!(slot?.contact||slot?.prep||slot?.distanceX)}
 // Pictures a run will need (its background and each wave's monster), fetched and decoded before they are shown.
 // A picture first met on screen paints empty until it arrives, which on phones reads as the field flashing at the
 // entrance and again at every new wave. The pictures are held in a short list of their own, apart from the cache
 // above, so warming never pushes out a sheet that is on screen.
 const warmed=new Map();
 function warmURL(url){
  if(!url||warmed.has(url)||typeof Image==='undefined')return;
  const image=new Image();image.decoding='async';image.onload=()=>{if(image.decode)image.decode().catch(()=>{})};image.src=url;warmed.set(url,image);
  while(warmed.size>16)warmed.delete(warmed.keys().next().value);
 }
 function cssURL(name){const m=/url\(\s*['"]?([^'")]+)/.exec(getComputedStyle(document.documentElement).getPropertyValue(name));return m?m[1]:''}
 // One encounter (the object encounterFor returns): its field and its monster.
 function warmFoe(e){
  if(!e)return;
  if(e.background)warmURL(cssURL('--'+e.background));
  if(e.art&&(fullBody(e.art)||e.art==='creature_0_0'))warmURL('./assets/enemy-motion/rest/'+e.art+'.webp');
  if(e.art&&enemyRegistration[e.art]&&motionAllowed())warmURL('./assets/enemy-motion/'+e.art+'.webp');
  if(e.boss&&Number.isInteger(e.region))bossTechniques.preload(e.region);
 }
 // Every wave of a run (run.phases), or its first encounter when it has no waves.
 function warmEncounter(run){
  const waves=Array.isArray(run?.phases)?run.phases.length:1;
  for(let phase=0;phase<waves;phase++){let e=null;try{e=encounterFor(s.stage,{...run,phase})}catch{}warmFoe(e)}
 }
 return {warmFoe,warmEncounter,init,sync,advanceWave,targetMark,canvas:node=>{const slot=slots.get(node.id);return slot?.last>=0&&!slot.canvas?.hidden?slot.canvas:null},refreshAppearance,measure,attack,contact,hurt,hitStop,planMelee,emitter,monsterMuzzle,towerMuzzle,isArmed:node=>Object.hasOwn(bladeTips,node?.dataset?.tacticArt),body:node=>slots.get(node?.id)?.body,suspend,targetMoving,heroFrame:skinMotion.heroFrame,swordAngle:skinMotion.swordAngle,stats:()=>({...stats,cache:cache.size,active:[...slots.values()].filter(v=>v.key&&v.last>=0).length})};
})();
initClassesCombat=actionLayer('initClassesCombat','actor-motion',initClassesCombat,prev=>function(){prev();actorMotion.init()});
