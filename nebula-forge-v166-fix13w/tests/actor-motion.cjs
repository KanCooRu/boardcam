'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ctx,run}=require('./harness.cjs');
let checks=0;
const test=(name,body)=>{body();checks++;console.log('PASS',name)};
const dist=path.join(__dirname,'../dist/client/assets/actor-poses');
test('all cosmetics, regional monsters, bosses and companions have a decodable WebP signature',()=>{
 const names=[...Array.from({length:40},(_,i)=>'creature_'+(i>>2)+'_'+(i%4)),
  ...Array.from({length:12},(_,i)=>'companion-'+i),
  ...['warrior','shadow','paladin','mage','archer'].flatMap(c=>[0,1,2,3,4,5,'event'].map(k=>'hero-'+c+'-'+k))];
 for(const name of names){const file=fs.readFileSync(name.startsWith('hero-')?path.join(dist,'../hero-rigs',name.slice(5)+'.webp'):path.join(dist,name+'.webp'));assert.equal(file.toString('ascii',8,12),'WEBP',name)}
 assert.equal(names.length,87);
});
test('each profession reaches contact on the scheduled damage frame in all hit counts',()=>{
 for(const c of ['warrior','shadow','paladin','mage','archer'])for(const hits of [1,2,3,4,5]){
  for(let j=0;j<hits;j++)for(const speed of [1,2]){const t=(270+70*j)/speed;assert.equal(run(`actorMotion.heroFrame('${c}',${t}*${speed},${hits})`),20)}
  for(const frame of run(`Array.from({length:651},(_,ms)=>actorMotion.heroFrame('${c}',ms,${hits}))`))assert(frame>=0&&frame<=45);
 }
});
test('archer releases at the bow and mage releases at the casting hand',()=>{
 for(const [c,release] of [['archer',137],['mage',151]])assert.equal(run(`actorMotion.heroFrame('${c}',${release},1)`),20);
 assert.notEqual(run("actorMotion.heroFrame('paladin',151,1)"),20);
});
const dom=new Map(),requests=[],frames=new Map();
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
const baseBlade=fs.readFileSync(path.join(dist,'../weapon-forge/warrior-0.webp'));
const bladeWidth=baseBlade.readUIntLE(24,3)+1,bladeHeight=baseBlade.readUIntLE(27,3)+1;
const strokes=[];
ctx.document.createElement=()=>({style:{},hidden:true,setAttribute(){},getContext(){return {drawImage(...args){strokes.push(args)},clearRect(){},save(){},translate(){},rotate(){},restore(){}}}});
ctx.Image=class{constructor(){this.naturalWidth=0;this.naturalHeight=0;requests.push(this)}};
function tick(ms=35){elapsed+=ms;const jobs=[...frames.values()];frames.clear();jobs.forEach(f=>f(elapsed))}
run("s.auto=false;s.activePet=5;s.pets[5]=1;s.effects=true;s.powerSaving=false;activeScreen='home';view='';");
for(let i=0;i<3;i++)run(`foeNode(${i}).dataset.tacticArt='creature_0_${i}';`);
test('nothing hides while a fresh sheet is loading',()=>{
 run('ensureEncounter();actorMotion.init()');tick();assert.equal(requests.filter(img=>!img.src.includes('/hair-volume/')).length,6);
 assert(requests.some(img=>img.src.includes('/companion-motion/companion-5.webp')));
 assert.equal(requests.filter(img=>img.src.includes('/hair-volume/warrior-0.webp')).length,1);assert.equal(requests.filter(img=>img.src.includes('weapon-forge/warrior-0.webp')).length,1);
 for(const n of dom.values())assert(!n.classList.contains('has-actor-motion'));
});
test('all five actors draw, reuse one clock and the target can complete a contact',()=>{
 for(const img of requests){const blade=img.src.includes('weapon-forge/');
  img.naturalWidth=blade?bladeWidth:8*192;img.naturalHeight=blade?bladeHeight:7*192;img.onload()}tick();
 assert.equal(run('actorMotion.stats().active'),5);assert.equal(frames.size,1);
 run("actorMotion.attack(combatSerial,.5,1);actorMotion.hurt($('heroActor'),.5);actorMotion.contact(foeNode(0),'attack')");
 assert.equal(run('actorMotion.stats().contacts'),1);tick();
});
test('with the base films off, the default warrior rig holds a longer greatsword through the entire attack',()=>{
 // The base outfit plays hero-motion films (tests/hero-motion.cjs); this checks the rig they fall back to.
 run('heroMotion.enabled=false');
 strokes.length=0;run("actorMotion.attack(combatSerial,1,1)");
 for(let i=0;i<20;i++)tick();
 const blades=strokes.filter(([image])=>image.src?.includes('/weapon-views/warrior-skin0.'));
 assert(blades.length>4);
 const views=run("WEAPON_VIEWS['warrior-skin0'].sword");
 const pieces=views.flatMap(frame=>[frame[0],frame[1]]).filter(Boolean);
 const drawn=new Set();
 for(const [img,sx,sy,w,h,x,y,outWidth,outHeight] of blades){
  const part=pieces.find(r=>r[0]===sx&&r[1]===sy&&r[2]===w&&r[3]===h);
  assert(part,'render must use a complete projected sword layer');
  const zoom=(run("SKIN_RIGS['warrior-0'].parts[0].rect[2]-2-SKIN_RIGS['warrior-0'].parts[0].pivot[0]"))*1.23/250;
  assert(Math.abs(outWidth-w*zoom)+Math.abs(outHeight-h*zoom)<.001);
  assert(Math.abs(x-part[4]*zoom)+Math.abs(y-part[5]*zoom)<.001);
  drawn.add(sx+','+sy);
 }
 assert(drawn.size>=4);
 run('heroMotion.enabled=true');
 const a=run("Array.from({length:651},(_,ms)=>actorMotion.swordAngle(ms,1))");
 assert(a.every(Number.isFinite));assert(Math.min(...a)<-155);assert(Math.max(...a)>30);
});
test('hit-stop holds only the struck actor and hero through overlapping contacts',()=>{
 tick(800);
 run("actorMotion.hurt(foeNode(0));actorMotion.hurt(foeNode(1));actorMotion.hurt($('heroActor'))");tick(17);
 const picture=()=>Array.from(run("[actorMotion.canvas($('heroActor')),actorMotion.canvas(foeNode(0)),actorMotion.canvas(foeNode(1)),actorMotion.canvas($('battlePet'))].map(c=>String(c.style.transform)+'/'+String(c.parentNode.style.translate))"));
 const before=picture(),frame=run('actorMotion.stats().frames');
 assert.equal(run('actorMotion.hitStop(60,foeNode(0))'),true);
 tick(35);
 const mid=picture();
 assert.deepEqual(mid.slice(0,2),before.slice(0,2));
 assert.notEqual(mid[2],before[2]);assert.notEqual(mid[3],before[3]);
 assert.equal(run('actorMotion.hitStop(120,foeNode(0))'),true);
 tick(119);assert.deepEqual(picture().slice(0,2),before.slice(0,2));
 tick(36);const after=picture();
 assert.notEqual(after[0],before[0]);assert.notEqual(after[1],before[1]);
 assert.equal(run('actorMotion.stats().frames'),frame+3);
 run('s.powerSaving=true');assert.equal(run('actorMotion.hitStop(120,foeNode(0))'),false);run('s.powerSaving=false');
});
test('fresh attack tokens respect 70 percent of the visible swing at both speeds and the fastest cadence',()=>{
 for(const [speed,factor] of [[1,1],[2,.5],[2,190/650]]){
  tick(800);
  run('s.speed='+speed);
  const next=()=>run('actorMotion.attack(++combatSerial,'+factor+',1,-1)');
  assert.equal(next(),true);
  const threshold=.7*650*factor;
  tick(threshold-1);assert.equal(next(),false);
  assert.equal(run('actorMotion.hitStop(60,foeNode(0))'),true);
  tick(60);assert.equal(next(),false);
  tick(2);assert.equal(next(),true);
 }
 run('s.speed=1');tick(800);
});
test('a replacement trial boss releases the previous contact and hit-stop even with identical art',()=>{
 run("dungeonRun={mode:'trial',n:1,bosses:0};bossStatus();actorMotion.sync(null)");
 const key=run('encounterFor(s.stage,dungeonRun).art');
 const boss=requests.find(img=>img.src.includes('/enemy-motion/'+key+'.webp'));
 boss.naturalWidth=1536;boss.naturalHeight=1344;boss.onload();
 tick();assert.equal(run("actorMotion.contact(foeNode(0),'attack')"),true);
 run('actorMotion.hurt(foeNode(0));actorMotion.hitStop(120,foeNode(0))');
 assert.equal(run('actorMotion.targetMoving(foeNode(0))'),true);
 run('actorMotion.sync(null)');assert.equal(run('actorMotion.targetMoving(foeNode(0))'),true);
 run('dungeonRun.n++;dungeonRun.bosses++;actorMotion.sync(null)');
 assert.equal(run('encounterFor(s.stage,dungeonRun).art'),key);
 assert.equal(run('actorMotion.targetMoving(foeNode(0))'),false);
 assert.equal(run('actorMotion.canvas(foeNode(0))'),null);
 tick(16);assert(run('!!actorMotion.canvas(foeNode(0))'),'replacement paints before old hit-stop elapses');
 assert.equal(run("actorMotion.contact(foeNode(0),'attack')"),true);
 run('dungeonRun=null;actorMotion.sync(ensureEncounter())');tick();
});
test('an old sheet completing during an outfit switch cannot replace the new identity',()=>{
 run("s.wear=1;s.costumes.push(1);actorMotion.sync(ensureEncounter())");const first=requests.at(-1);
 run("s.wear=2;s.costumes.push(2);actorMotion.sync(ensureEncounter())");
 first.naturalWidth=1536;first.naturalHeight=1344;first.onload();tick();assert(!dom.get('heroActor').classList.contains('has-actor-motion'));
 const second=requests.at(-1);second.naturalWidth=1536;second.naturalHeight=1344;second.onload();tick();assert(dom.get('heroActor').classList.contains('has-actor-motion'));
});
test('a missing sheet keeps the base art and a hidden tab stops the frame clock',()=>{
 run("s.wear=3;s.costumes.push(3);actorMotion.sync(ensureEncounter())");requests.at(-1).onerror();tick();assert(!dom.get('heroActor').classList.contains('has-actor-motion'));
 ctx.document.hidden=true;tick();assert.equal(frames.size,0);assert.equal(run('actorMotion.stats().active'),0);
});
console.log(JSON.stringify({passed:checks}));

// Sample the presentation clock without advancing combat or creating new poses.
for(const speed of [1,2]){
 const at=t=>run(`skinMotion.spring(skinMotion.impulse(null,0,125,1,${speed}),${t/speed})`);
 assert.equal(at(0).x,0);assert(at(38).x>0);assert(Math.abs(at(500).x)<.01);
 const before=at(45),again=run(`(()=>{const hit=skinMotion.impulse(null,0,125,1,${speed});return skinMotion.impulse(hit,${45/speed},125,1,${speed})})()`);
 assert(Math.abs(before.x-again.x)<1e-9);assert(again.v>before.v);
}
for(const [job,effect] of [['warrior','quake'],['shadow','dash'],['paladin','shield'],['mage','fire'],['archer','rain']]){
 const poses=run(`(()=>{const path=skinMotion.attackStride('${job}',120,50,${!['archer','mage'].includes(job)},3,'${effect}');return [0,218,270,340,410,650].map(t=>skinMotion.strideAt(path,t))})()`);
 assert.deepEqual(Array.from(poses[0]),[0,0,0]);assert.deepEqual(Array.from(poses[5]),[0,0,0]);
 for(const i of [2,3,4])assert(Math.abs(poses[i][0]-(effect==='shield'?33.5:50))<1e-8);
}
console.log('PASS continuous recoil across successive hits and painted stride at all contact times');

test('a cleared wave advances the hero and camera together at either speed and every outfit has walking art',()=>{
 const landscape={dataset:{},style:{setProperty(name,value){this[name]=value}}};
 const previous=ctx.document.querySelector;
 ctx.document.querySelector=selector=>selector==='.landscape'?landscape:previous(selector);
 ctx.document.hidden=false;
 const hero=dom.get('heroActor'),field=dom.get('battle');
 field.clientWidth=390;
 for(const speed of [1,2]){
  run(`s.wear=0;s.speed=${speed};actorMotion.sync(ensureEncounter())`);
  const duration=run('actorMotion.advanceWave(ensureEncounter())');
  assert.equal(duration,1540/speed);
  const start=parseFloat(landscape.style['--trail-pan']);
  const samples=[];
  for(let i=0;i<Math.ceil(duration/35)+1;i++){
   tick();
   samples.push([parseFloat(hero.style.translate)||0,parseFloat(landscape.style['--trail-pan'])]);
  }
  assert(Math.max(...samples.map(([x])=>x))>field.clientWidth*.14);
  let traveled=0,last=start;
  for(const [,camera] of samples){const delta=(last-camera+84)%84;assert(delta<15);traveled+=delta;last=camera;}
  assert.equal(hero.style.translate,'');const pan=traveled/100*Math.max(field.clientWidth,field.clientHeight*1.5);
  assert(Math.abs(pan-.92*field.clientWidth)<.02);
 }
 run('actorMotion.advanceWave(ensureEncounter());actorMotion.suspend()');
 assert.equal(hero.style.translate,'');
 for(const key of run('Object.keys(SKIN_RIGS)')){
  const data=fs.readFileSync(path.join(dist,'../hero-walk',key+'.webp'));
  assert.equal(data.toString('ascii',8,12),'WEBP');assert(data.length>10000);
 }
 for(const [idx,job] of ['warrior','shadow','paladin','mage','archer'].entries()){
  const ids=[0,20,40].flatMap(base=>Array.from({length:4},(_,n)=>base+idx*4+n));
  const traces=ids.map(id=>run(`[44,132,218,270,344,491,630].map(t=>skillMotion.sample('${job}',${id},t,3,${job==='mage'||job==='archer'}))`));
  assert(traces.every(trace=>trace.every(p=>p&&Number.isFinite(p.pitch+p.lean+p.x+p.y)&&p.pose>=0&&p.pose<=3)));
  assert.equal(new Set(traces.map(t=>JSON.stringify(t))).size,12);
 }
});
