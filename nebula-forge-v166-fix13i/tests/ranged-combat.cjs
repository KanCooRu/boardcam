'use strict';
const assert=require('node:assert/strict');
const {ctx,run}=require('./harness.cjs');
let now=1000,passed=0,paintCalls=0;
ctx.performance={now:()=>now};ctx.HTMLCanvasElement=class{};
const blank=()=>{},context={
 setTransform:blank,clearRect:blank,fillRect:blank,save:blank,restore:blank,translate:blank,rotate:blank,
 scale:blank,beginPath:blank,moveTo:blank,lineTo:blank,closePath:blank,quadraticCurveTo:blank,ellipse:blank,arc:blank,
 drawImage(){paintCalls++},stroke(){paintCalls++},fill(){paintCalls++},createRadialGradient:()=>({addColorStop:blank})
};
ctx.document.createElement=()=>({style:{},setAttribute:blank,getContext:()=>context});
const get=ctx.document.getElementById;
const rects={heroActor:[45,210,134],battlePet:[15,260,48],mobActor:[185,218,103],mobTwo:[220,160,102],mobThree:[298,219,103],battle:[0,0,390]};
ctx.document.getElementById=id=>{const n=get(id);n.id=id;n.querySelector=()=>null;
 n.getBoundingClientRect=()=>{const [left,top,width]=rects[id]||[0,0,50];return {left,top,width,height:width}};
 return n;
};
function reset(job='archer'){
 run(`rangedCombat.clear();s=starter();s.classId='${job}';s.stage=34;s.auto=false;s.effects=true;s.activePet=5;s.pets[5]=1;s.wear=0;s.powerSaving=false;s.speed=1;heroCurrentHp=health();dungeonRun=null;view='';activeScreen='home';document.hidden=false;combatSerial=22;ensureEncounter();s.tactics.encounter.readyAt=0`);
}
function test(name,fn){reset();fn();passed++;console.log('PASS',name)}
const stats=()=>run('rangedCombat.stats()');
test('draw, release and impact resolve once per arrow; changes of target follow the combat decision',()=>{
 for(const speed of [1,2]){
  reset();const base=stats().arrivals;
  run(`s.speed=${speed};rangedCombat.heroCast(17,1/s.speed,combatSerial,ensureEncounter())`);
  assert.equal(stats().active,4);
  const start=now;
  for(let j=0;j<3;j++){
   now=start+(270+70*j)/speed;
   run(`rangedCombat.render(performance.now()-8,Date.now());s.tactics.encounter.target=${j};rangedCombat.heroHit(combatSerial,${j},foeNode(${j}));rangedCombat.heroHit(combatSerial,${j},foeNode(${j}))`);
   assert.equal(stats().arrivals-base,2+j);
  }
  assert(paintCalls>0);
  now+=500;run('rangedCombat.render(performance.now(),Date.now())');assert.equal(stats().active,0);
 }
});
test('area attacks have a flight for each living victim and the companion assists only once',()=>{
 run('s.tactics.encounter.foes[1].hp=0;s.stageKills=1;rangedCombat.heroCast(19,1,combatSerial,ensureEncounter())');
 assert.equal(stats().active,11);const start=stats().arrivals;
 for(let hit=0;hit<5;hit++)for(const index of [0,2])run(`rangedCombat.heroHit(combatSerial,${hit},foeNode(${index}))`);
 assert.equal(stats().arrivals-start,11);
});
test('a caster dies or is stunned before damage and its projectile expires without impact',()=>{
 const start=stats().arrivals;
 for(const change of ["f.hp=0","f.status.stun={until:Date.now()+900}"]){
  reset();run(`(()=>{const e=ensureEncounter(),f=e.foes[0],wall=Date.now();f.nextAttack=wall+525;rangedCombat.planEnemy(foeNode(0),'cap',f,e,wall,1);rangedCombat.planEnemy(foeNode(0),'cap',f,e,wall+250,1);${change}})()`);
  assert.equal(stats().active,1);run('rangedCombat.render(performance.now(),Date.now())');assert.equal(stats().active,0);assert.equal(stats().arrivals,start);
 }
});
test('enemy projectile reaches the hero when combat resolves, at both speeds and during a boss fight',()=>{
 for(const speed of [1,2]){
  reset();run(`s.stage=100;s.speed=${speed};heroCurrentHp=30000;const b${speed}=bossStatus();b${speed}.nextAttack=Date.now()+320;rangedCombat.planEnemy(foeNode(0),'hydra',b${speed},null,Date.now(),s.speed)`);
  const before=stats();assert.equal(before.active,1);now+=500;
  run(`rangedCombat.render(performance.now(),Date.now());rangedCombat.enemyHit(foeNode(0),'hydra',b${speed},null)`);
  assert.equal(stats().arrivals,before.arrivals+1);assert.equal(run('heroCurrentHp'),30000);
 }
});
test('all 12 companions pose and release once on a melee attack; support and recall cancel flight',()=>{
 for(let id=0;id<12;id++){
  reset('warrior');run(`s.activePet=${id};s.pets[${id}]=1;rangedCombat.heroCast(-1,1,combatSerial,ensureEncounter())`);
  assert.equal(stats().active,1);
  const [f,p,q]=run(`[companionMotion.frame(${id},119),companionMotion.socket(${id},6),companionMotion.style()[0]]`);
  assert.equal(f,6);assert(p.every(v=>v>=0&&v<=1));assert(q);
  run('s.activePet=-1;rangedCombat.render(performance.now(),Date.now())');assert.equal(stats().active,0);
  run(`s.activePet=${id};rangedCombat.heroCast(21,1,combatSerial,ensureEncounter())`);assert.equal(stats().active,0);
 }
});
test('replaced encounters, cancelled attacks and menus leave no outgoing flight',()=>{
 for(const change of ['s.tactics.encounter=null','combatSerial++','cancelCombatAnimation()']){
  reset();run('rangedCombat.heroCast(19,1,combatSerial,ensureEncounter());'+change+';rangedCombat.render(performance.now(),Date.now())');
  assert.equal(stats().active,0);
 }
 reset();run("view='skills';rangedCombat.heroCast(-1,1,combatSerial,ensureEncounter())");assert.equal(stats().active,0);
});
test('presentation at full and reduced effects yields identical damage for the same equipped pet',()=>{
 const results=[];run('spawnClassFx=damageText=playSound=()=>{}');
 for(const enabled of [true,false]){
  reset('mage');run(`s.effects=${enabled};const enc${enabled}=combatEncounter();s.tactics.encounter.target=0;rangedCombat.heroCast(-1,1,combatSerial,ensureEncounter());combatImpact(35,false,enc${enabled},combatSerial,'fire',false,-1,false,1,0)`);
  results.push(run('s.tactics.encounter.foes[0].max-s.tactics.encounter.foes[0].hp'));
 }
 assert(results[0]>0);assert.equal(results[0],results[1]);
});
console.log(JSON.stringify({passed}));

for(const width of [320,390,620]){
 const length=run(`rangedCombat.arrowLength(${width})`);
 assert(length>=34&&length<=58);
 for(const style of ['arrow','pierce','rain','ice']){
  const sample=t=>run(`rangedCombat.arrowPose({x:60,y:180},{x:285,y:140},${t},'${style}',${width})`);
  assert.equal(sample(0).x,60);assert.equal(sample(1).y,140);
  for(const t of [.1,.5,.9]){
   const a=sample(t-.001),b=sample(t+.001);
   assert(Math.abs(sample(t).angle-Math.atan2(b.y-a.y,b.x-a.x))<1e-8);
  }
 }
}
console.log('PASS shared arrow size, contact point and orientation on straight and arcing shots');
test('the drawn arrow follows the bowstring until release on each archer outfit',()=>{
 ctx.nockTestBrush=context;
 run(`(()=>{
  const original=rangedCombat.drawNockedArrow,calls=[];
  rangedCombat.drawNockedArrow=(_ctx,nock,tip,hand)=>calls.push({nock,tip,hand});
  try{
   for(const [key,rig] of Object.entries(SKIN_RIGS).filter(([key])=>key.startsWith('archer-'))){
    const previous=calls.length;
    for(const time of [null,0,100,136,137,210]){
     const pose=time===null?0:skinMotion.poseIndex(skinMotion.heroFrame('archer',time,1));
     skinMotion.paintActor(nockTestBrush,{},rig,key,pose,time,1,true);
    }
    if(calls.length!==previous+2||calls.slice(previous).some(p=>!p.nock.every(Number.isFinite)||p.tip[0]<=p.hand[0]))throw Error(key);
   }
  }finally{rangedCombat.drawNockedArrow=original;}
 })()`);
});

test('all forty campaign opponents have a painted body and a lower contact for ground skills',()=>{
 const node=ctx.document.getElementById('mobActor');
 for(let region=0;region<10;region++)for(let species=0;species<4;species++){
  node.dataset.tacticArt='creature_'+region+'_'+species;
  const torso=run('rangedCombat.hitPoint(foeNode(0),false)'),foot=run('rangedCombat.hitPoint(foeNode(0),true)');
  assert(foot.y-torso.y>10,node.dataset.tacticArt);
  assert(torso.x>185&&torso.x<288&&foot.x>185&&foot.x<288);
 }
 assert(run('combatEffects.ground(58) && combatEffects.ground(36) && combatEffects.ground(57) && !combatEffects.ground(18)'));
 for(const id of [14,54]){
  assert(run('combatEffects.ground('+id+')'));
  for(let cel=0;cel<12;cel++){
   const [x,y]=run('impactDepth.root('+id+','+cel+')');
   assert(x>0&&x<1&&y>.7&&y<1,'missing painted lightning terminal '+id+' / '+cel);
  }
 }
 assert(run('impactDepth.atCaster(35)&&!impactDepth.atCaster(14)'));
});

test('piercing and explosive shots loose a single arrow even in an area attack',()=>{
 for(const id of [18,36]){
  reset();run(`s.activePet=-1;rangedCombat.heroCast(${id},1,combatSerial,ensureEncounter())`);
  assert.equal(stats().active,1);
 }
});
test('a crystal shaft continues through contact and rain reaches the registered floor from above',()=>{
 for(const width of [320,390,620]){
  const sample=(id,t)=>run(`archerFlight.pose({x:66,y:138},{x:237,y:182},${t},'arrow',${width},${id})`);
  assert.match(run('archerFlight.texture(18).src'),/piercing/);
  assert.notEqual(run('archerFlight.texture(18).src'),run('archerFlight.texture(-1).src'));
  assert(sample(18,1.4).x>sample(18,1).x+45);
  for(const id of [19,36,57]){assert.equal(sample(id,1).y,182);assert(sample(id,.90).y<182)}
  assert(sample(57,.45).y<95);assert(sample(57,.96).angle>Math.PI/4);
  assert(sample(36,0).angle>0);
 }
});
