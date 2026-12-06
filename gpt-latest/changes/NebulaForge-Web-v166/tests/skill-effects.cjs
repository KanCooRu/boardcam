const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {ctx,run}=require('./harness.cjs');
const frames=[],draws=[];
let now=0,reduced=false;
ctx.performance.now=()=>now;
ctx.matchMedia=()=>({matches:reduced});
ctx.requestAnimationFrame=cb=>{frames.push(cb);return frames.length};
const gradient={addColorStop(){}};
function node(){
 const context={translate(){},rotate(){},scale(){},save(){},restore(){},clearRect(){},fillRect(){},createRadialGradient:()=>gradient,
  drawImage(im,...args){draws.push({image:im.src,sourceX:args[0],sourceY:args[1],alpha:this.globalAlpha})}};
 return {hidden:false,isConnected:true,children:[],dataset:{},style:{},setAttribute(){},getContext:()=>context,
  appendChild(o){o.parentNode=this;this.children.push(o)}};
}
ctx.document.createElement=node;
ctx.host=node();ctx.anchor={};ctx.startCast=(id,ordinal=0)=>run(`combatEffects.emit(host,{id:${id},job:CLASSES[skillOwnerIndex(${id})].id,ordinal:${ordinal},echo:${ordinal>0},group:1,anchor,size:180,x:100,y:100,duration:600})`);
const all=run('SKILL_IMPACTS.map(([name])=>name)');
assert.equal(new Set(all).size,60);
for(const name of all){
 const asset=path.join(__dirname,'../dist/client/assets/skill-impacts',name+'.webp');
 assert(fs.statSync(asset).size>1000);
}
assert(run('SKILL_IMPACTS.every(f=>f[5]===12)'));
run('s.effects=true;s.powerSaving=false;document.hidden=false;');
for(let id=0;id<60;id++){
 run(`Object.assign(combatEffects.load(${id}),{naturalWidth:1024,naturalHeight:768,complete:true})`);
 ctx.startCast(id);const count=ctx.host.children.length;ctx.startCast(id,1);assert.equal(ctx.host.children.length,count);
 now+=93;draws.length=0;frames.shift()(now);
 assert(draws.length>=2&&draws.every(d=>d.image.split('?')[0].endsWith('/'+all[id]+'.webp')),all[id]);
 assert(draws.some(d=>d.alpha>0&&d.alpha<1));
 run('combatEffects.clear(host)');now+=700;frames.shift()?.(now);
}
reduced=true;draws.length=0;run('Object.assign(combatEffects.load(18),{naturalWidth:1024,naturalHeight:768,complete:true})');ctx.startCast(18);const still=d=>d.sourceX===0&&d.sourceY===256;assert(draws.some(still));
now+=100;frames.shift()(now);assert(draws.every(still));
run('combatEffects.clear(host);s.effects=false');ctx.startCast(18);assert.equal(run('combatEffects.counts(host).playing'),0);
console.log('PASS all 60 registered skills retain their art across follow-through, blend adjacent frames, and honor reduced and disabled effects');

assert.equal(run('combatEffects.load(6).src'),'./assets/skill-impacts/dark-brand.webp?paint=2');

const field=node(),oldGet=ctx.document.getElementById;
ctx.document.getElementById=id=>id==='classFx'?field:oldGet(id);
function frame(ms){now+=ms;frames.splice(0).forEach(cb=>cb(now))}
function fieldCast(echo=false,feet=false){
 run(`combatEffects.emit($('classFx'),{id:18,job:'archer',group:5,anchor:foeNode(0),follow:foeNode(0),
  echo:${echo},ordinal:${echo?1:0},feet:${feet},x:100,y:100,size:120,duration:600})`);
}
const playing=()=>run("combatEffects.counts($('classFx')).playing");
reduced=false;run("s.effects=true;view='';activeScreen='home';foeNode(0).dataset.wave='boss'");
for(const mode of ['trial','rush']){
 run(`dungeonRun={mode:'${mode}',n:1,bosses:0}`);
 fieldCast();fieldCast(true);frame(80);assert.equal(playing(),1);
 run('dungeonRun.n++;dungeonRun.bosses++');frame(16);
 assert.equal(playing(),0,'old spell on next '+mode+' boss');
 fieldCast(false,true);run('dungeonRun.n++;dungeonRun.bosses++');
 fieldCast(true,true);frame(16);assert.equal(playing(),1,'new boss receives its own echo');
 run("view='settings'");frame(16);assert.equal(playing(),0);
 run("view=''");
}
run("dungeonRun=null;ensureEncounter();foeNode(0).dataset.wave='1'");
fieldCast();run('tacticsState().encounter=null;ensureEncounter()');frame(16);assert.equal(playing(),0);
console.log('PASS field spells keep legitimate multi-hits and stop on wave, boss or screen replacement');

// Terrain must stay behind the actor. Its separate dust painting must rise into
// uncompressed space, including a smaller near plume at the outside of the feet.
function painter(){
 return {canvas:{},calls:[],save(){},restore(){},rotate(){},scale(){},translate(){},
  clearRect(){this.calls.push(['clear'])},drawImage(...args){this.calls.push(args)}};
}
ctx.front=painter();ctx.rear=painter();
run("impactDepth.split(front,rear,256,'fault')");
assert.deepEqual(ctx.front.calls,[['clear']]);
const groundRows=ctx.rear.calls.filter(row=>row.length===9);
assert.equal(groundRows.length,16);
assert(groundRows[0][7]<groundRows.at(-1)[7]);
assert(groundRows[0][6]>100 && groundRows.at(-1)[6]+groundRows.at(-1)[8]<=256);
ctx.air={naturalWidth:1024};ctx.rock={naturalWidth:288};
for(const id of [2,23]){
 ctx.front.calls=[];ctx.rear.calls=[];
 run('impactDepth.ejecta(front,rear,air,rock,'+id+',.5,256,0)');
 const far=ctx.rear.calls.find(row=>row[0]===ctx.air),near=ctx.front.calls.find(row=>row[0]===ctx.air);
 assert(far&&near&&far[8]>180&&far[8]>near[8]*1.7);
 assert(ctx.front.calls.some(row=>row[0]===ctx.rock)&&ctx.rear.calls.some(row=>row[0]===ctx.rock));
}
ctx.front.calls=[];ctx.rear.calls=[];
run('impactDepth.ejecta(front,rear,air,rock,14,.5,256,0)');
assert.equal(ctx.front.calls.length+ctx.rear.calls.length,0);
console.log('PASS terrain perspective and independent rear/front airborne dust, debris, and skill selection');

for(const id of [2,23]){
 run("combatEffects.emit(host,{id:"+id+",job:'warrior',self:true,x:40,y:50,size:120,duration:600})");
 run("combatEffects.emit(host,{id:"+id+",job:'warrior',follow:{id:'heroActor'},x:40,y:50,size:120,duration:600})");
 assert.equal(run('combatEffects.counts(host).playing'),0);
}
function maskingPlane(){
 return {ops:[],save(){},restore(){},clearRect(){this.ops.push('clear')},
  createLinearGradient(...points){this.ops.push(points);return {addColorStop(){}}},
  fillRect(){this.ops.push(this.globalCompositeOperation)}};
}
for(const direction of [1,-1]){
 ctx.front=maskingPlane();ctx.rear=maskingPlane();
 run('impactDepth.excludeCaster(front,rear,200,.5,'+direction+')');
 for(const plane of [ctx.front,ctx.rear]){
  assert.deepEqual(plane.ops,[[100,0,100+direction*24,0],'destination-in']);
 }
}
console.log('PASS offensive faults reject the caster and fade both planes toward the target from either side');
