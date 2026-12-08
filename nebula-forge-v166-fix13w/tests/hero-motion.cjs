'use strict';
// Base outfits play the baked idle/attack/run films; other outfits, reduced effects and forged weapons keep the rig.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ctx,run}=require('./harness.cjs');
let checks=0;
const test=(name,body)=>{body();checks++;console.log('PASS',name)};
const dir=path.join(__dirname,'../dist/client/assets/hero-motion');
const jobs=['warrior','shadow','paladin','mage','archer'];
const films=run('HERO_FILMS');

test('every class has idle, attack and run grid sheets that match the geometry table',()=>{
 let total=0;
 for(const job of jobs)for(const clip of ['idle','attack','run']){
  const file=fs.readFileSync(path.join(dir,job+'-'+clip+'.webp')),c=films[job][clip];
  assert.equal(file.toString('ascii',8,12),'WEBP');assert.equal(file.toString('ascii',12,16),'VP8X');
  const width=file.readUIntLE(24,3)+1,height=file.readUIntLE(27,3)+1;
  assert.equal(width,c.cols*c.w,job+'-'+clip);assert.equal(height,Math.ceil(c.count/c.cols)*c.h,job+'-'+clip);
  assert(width<=4096&&height<=4096,'sheets stay within mobile texture limits');
  assert(c.ox>=0&&c.oy>=0&&c.ox+c.w<=256&&c.oy+c.h<=256);
  assert(clip==='attack'?c.count===32:c.count>=60);assert.equal(c.fps,15);
  total+=file.length;
 }
 assert(total<8*1048576,'films stay under 8 MB');
});
test('films stand on the rig feet line at the rig body height',()=>{
 for(const job of jobs){
  const f=films[job];
  assert(f.scale>2.2&&f.scale<2.6,job);
  // The baked feet (source y=232) land on the rig cell floor (y=481).
  assert(Math.abs(f.y+232*f.scale-481)<3,job);
 }
});
test('the attack film lands its painted contact on the combat hit time at every speed and hit count',()=>{
 for(const job of jobs){
  const {start,contact,count}=films[job].attack;
  for(const release of [99,137,151,270])for(const hits of [1,2,3,5]){
   const at=t=>run(`heroMotion.attackFrame('${job}',${t},${release},${hits})`);
   assert.equal(at(0),start);assert.equal(at(release),contact);assert.equal(at(650),count-1);
   const frames=Array.from({length:651},(_,t)=>at(t));
   assert(frames.every(n=>Number.isInteger(n)&&n>=0&&n<count));
   if(hits===1)for(let t=1;t<frames.length;t++)assert(frames[t]>=frames[t-1],'one swing never plays backwards');
  }
 }
});
test('only base outfits without a forged weapon appearance use the films',()=>{
 for(const job of jobs){
  assert.equal(run(`heroMotion.eligible('${job}-0',null)`),true);
  assert.equal(run(`heroMotion.eligible('${job}-0',{skin:0})`),true);
  assert.equal(run(`heroMotion.eligible('${job}-0',{skin:3})`),false);
  for(const rank of [1,5,'event','season2'])assert.equal(run(`heroMotion.eligible('${job}-${rank}',null)`),false);
 }
 assert.equal(run('heroMotion.loop("warrior","idle",0)'),0);
 assert.equal(run(`heroMotion.loop("warrior","idle",${1000*films.warrior.idle.count/15})`),0,'idle loops seamlessly');
 assert.equal(run('heroMotion.loop("warrior","run",1000,2)'),30);
});

// Drive actorMotion with a recorded 2D context, as tests/actor-motion.cjs does.
const dom=new Map(),requests=[],frames=new Map(),strokes=[];
let elapsed=1000,serial=0;
ctx.HTMLCanvasElement=class{};ctx.performance={now:()=>elapsed};
ctx.requestAnimationFrame=cb=>{frames.set(++serial,cb);return serial};
ctx.cancelAnimationFrame=id=>frames.delete(id);
const oldGet=ctx.document.getElementById;
ctx.document.getElementById=id=>{
 if(!dom.has(id)){const n=oldGet(id),set=new Set();n.id=id;n.offsetLeft=id==='heroActor'?42:150;n.offsetWidth=id==='heroActor'?135:105;
  n.appendChild=c=>{c.parentNode=n};n.classList={add:x=>set.add(x),remove:x=>set.delete(x),contains:x=>set.has(x),toggle(){}};
  dom.set(id,n);
 }return dom.get(id);
};
ctx.document.createElement=()=>({style:{},hidden:true,setAttribute(){},getContext(){return {drawImage(...args){strokes.push(args)},clearRect(){},save(){},translate(){},rotate(){},restore(){}}}});
ctx.Image=class{constructor(){this.naturalWidth=0;this.naturalHeight=0;requests.push(this)}};
function tick(ms=35){elapsed+=ms;const jobs=[...frames.values()];frames.clear();jobs.forEach(f=>f(elapsed))}
function loadAll(){for(const img of requests)if(!img.naturalWidth&&img.onload){img.naturalWidth=1536;img.naturalHeight=1344;img.onload()}}
const filmDraws=clip=>strokes.filter(([image])=>String(image.src).includes('/hero-motion/warrior-'+clip+'.webp'));
run("s.auto=false;s.effects=true;s.powerSaving=false;activeScreen='home';view='';");
for(let i=0;i<3;i++)run(`foeNode(${i}).dataset.tacticArt='creature_0_${i}';`);

test('the base warrior idles, attacks and runs on the baked films',()=>{
 run('ensureEncounter();actorMotion.init()');tick();loadAll();tick();loadAll();tick();
 assert.equal(['idle','attack','run'].filter(c=>requests.some(img=>String(img.src).includes('/hero-motion/warrior-'+c+'.webp'))).length,3);
 strokes.length=0;for(let i=0;i<10;i++)tick();
 const idle=filmDraws('idle');assert(idle.length>=4,'idle film steps');
 const c=films.warrior.idle;
 for(const [,sx,sy,w,h,,, dw,dh] of idle){assert.equal(w,c.w);assert.equal(h,c.h);assert.equal(sx%c.w,0);assert.equal(sy%c.h,0);
  assert(Math.abs(dw-c.w*films.warrior.scale)<1e-6&&Math.abs(dh-c.h*films.warrior.scale)<1e-6)}
 assert(!strokes.some(([image])=>String(image.src).includes('/hero-rigs/')),'no rig pose under the film');
 // Each fresh swing restarts the attack film from its first frame.
 for(let swing=0;swing<2;swing++){
  tick(800);strokes.length=0;
  run('actorMotion.attack(++combatSerial,1,1,-1)');
  const first=filmDraws('attack')[0];assert(first,'attack film starts on the swing');
  const a=films.warrior.attack;assert.equal(first[1],(a.start%a.cols)*a.w);
  for(let i=0;i<20;i++)tick();
  assert(new Set(filmDraws('attack').map(d=>d[1]+','+d[2])).size>=8,'the swing steps through many film frames');
 }
 assert.deepEqual(Array.from(run('actorMotion.emitter()')).map(n=>Math.round(n*512)),
  [Math.round(films.warrior.x+films.warrior.attack.tip[0]*films.warrior.scale),Math.round(films.warrior.y+films.warrior.attack.tip[1]*films.warrior.scale)]);
 // The wave advance plays the run film.
 const landscape={dataset:{},style:{setProperty(){}}};const previous=ctx.document.querySelector;
 ctx.document.querySelector=selector=>selector==='.landscape'?landscape:previous(selector);
 dom.get('battle').clientWidth=390;tick(800);strokes.length=0;
 assert(run('actorMotion.advanceWave(ensureEncounter())')>0);
 for(let i=0;i<20;i++)tick();
 assert(new Set(filmDraws('run').map(d=>d[1]+','+d[2])).size>=6,'run film plays between waves');
 for(let i=0;i<40;i++)tick();strokes.length=0;tick();tick();
 assert(filmDraws('idle').length>=1,'idle film returns after the run');
});
test('reduced effects, other outfits and forged weapons keep the rig',()=>{
 run('s.effects=false;applyPreferences?.()');strokes.length=0;run('actorMotion.sync(ensureEncounter())');
 assert(!strokes.some(([image])=>String(image.src).includes('/hero-motion/')),'reduced effects draws the still rig');
 run('s.effects=true;applyPreferences?.();actorMotion.sync(ensureEncounter())');tick(800);
 run("s.wear=1;s.costumes.push(1);actorMotion.sync(ensureEncounter())");loadAll();tick();strokes.length=0;
 for(let i=0;i<6;i++)tick();
 assert(!strokes.some(([image])=>String(image.src).includes('/hero-motion/')),'a non-base outfit keeps its rig');
 run("s.wear=0;actorMotion.sync(ensureEncounter())");loadAll();tick();
 run("s.weapons.warrior=s.weapons.warrior||{};s.weapons.warrior.skin=3");strokes.length=0;
 for(let i=0;i<6;i++)tick();
 assert(!strokes.some(([image])=>String(image.src).includes('/hero-motion/')),'a forged weapon appearance keeps the rig');
 run("s.weapons.warrior.skin=0");strokes.length=0;for(let i=0;i<6;i++)tick();
 assert(filmDraws('idle').length>=1,'the base weapon returns to the film');
});
console.log(JSON.stringify({passed:checks}));
