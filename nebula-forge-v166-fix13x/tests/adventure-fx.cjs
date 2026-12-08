'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../web/client/adventure-fx.js'),'utf8');
let ms=1000,rafId=0;
const queue=new Map(),draws=[];
function canvas(){
 const gradient={addColorStop(){}};
 const g={createRadialGradient(){return gradient},createLinearGradient(){return gradient},drawImage(...args){draws.push({source:args[0],image:args[0].src,x:args[1],y:args[2]})}};
 for(const name of ['setTransform','quadraticCurveTo','save','restore','moveTo','lineTo','fillRect','beginPath','clearRect','fill','stroke','translate','rotate','scale','closePath'])g[name]=()=>{};
 return {getContext:()=>g,style:{},setAttribute(){},remove(){}};
}
const sandbox={HTMLCanvasElement:class{},performance:{now:()=>ms},window:{devicePixelRatio:2},
 document:{hidden:false,createElement:canvas},ResizeObserver:class{observe(){}disconnect(){}},
 Image:class{constructor(){this.complete=true;this.naturalWidth=32;this.naturalHeight=12}},
 requestAnimationFrame(cb){queue.set(++rafId,cb);return rafId},cancelAnimationFrame(id){queue.delete(id)},
};
vm.createContext(sandbox);vm.runInContext(source,sandbox);
const fx=vm.runInContext('adventureFx',sandbox);
const host={clientWidth:390,clientHeight:420,appendChild(){}};
assert(fx.init(host));assert(fx.init(host));assert(fx.ready());assert.equal(queue.size,0);
function frame(dt=16){ms+=dt;const jobs=[...queue];queue.clear();for(const [,f] of jobs)f(ms)}
const hit={x:238,y:194,floorY:205,surface:'steel',from:{x:160,y:197},heavy:true};
let regularLight;
for(const [heavy,critical,echo,life] of [[false,false,false,110],[false,true,false,200],[true,false,true,200]]){
 assert(fx.impact({...hit,heavy,critical,echo,flashOnly:true}));
 const light=fx.lights()[0];
 assert.equal(light.x,hit.x);assert.equal(light.y,hit.y);assert.equal(fx.stats().particles,0);
 if(life===110)regularLight=light;
 else {assert(light.radius>regularLight.radius);assert(light.intensity>regularLight.intensity)}
 frame(life-1);assert.equal(fx.lights().length,1);assert(fx.stats().active);
 frame(1);assert.equal(fx.lights().length,0);assert.equal(fx.stats().active,false);
}
console.log('PASS single contact flash, normal/strong/echo size and exact 110/200 ms lifetime');
for(const job of ['warrior','shadow','paladin','archer','mage'])assert(fx.impact({...hit,job,skillId:0}));
assert.equal(fx.lights().length,4);assert(fx.lights().every(l=>l.radius>0&&l.rgb.length===3));
assert.equal(fx.trace,undefined);frame();
for(const [id,style] of ['arrow','fire','ice','lightning','stone','dagger'].entries()){
 assert(fx.projectile({id,style,from:{x:104,y:110},to:{x:230,y:178},progress:.54}));
}
frame();assert(draws.some(r=>r.image?.endsWith('arrow.webp')));assert(draws.some(r=>r.image?.endsWith('dagger.webp')));assert(draws.some(r=>r.image?.endsWith('fire.webp')));
for(let i=0;i<90;i++){fx.impact({...hit,job:'warrior'});fx.projectile({id:i,from:{x:4,y:34},to:{x:190,y:94},progress:.71})}
assert(fx.stats().particles<=128);assert(fx.stats().projectiles<=24);assert.equal(queue.size,1);
for(let i=0;i<65;i++)frame();
assert.equal(queue.size,0);assert.equal(fx.stats().particles,0);assert.equal(fx.stats().projectiles,0);assert.equal(fx.lights().length,0);
host.getBoundingClientRect=()=>({left:20,top:30,width:390,height:420});
const actor={dataset:{wave:'1'},getBoundingClientRect:()=>({left:200,top:150,width:120,height:120}),
 querySelector:()=>({width:320,classList:{contains:()=>false}})};
const box=fx.deathAnchor(actor);
assert.equal(box.left,180);assert.equal(box.top,120);assert(box.still);
fx.defeat(box,2,'hard');frame(104);
assert(draws.some(draw=>draw.image?.endsWith('/defeat-mask.webp')));
assert(draws.some(draw=>draw.image?.endsWith('/boss-fx/dust.webp')));
for(let i=0;i<60;i++)frame();
assert.equal(fx.stats().active,false);assert.equal(fx.stats().particles,0);
// A DOM lane can be reused while another dead lane in the old wave is still visible.
const neighbor={...actor,dataset:{wave:'1'}};
const old=fx.deathAnchor(actor),other=fx.deathAnchor(neighbor);
fx.defeat(old,2,'hard');fx.defeat(other,2,'hard');
actor.dataset.wave='2';draws.length=0;frame(16);
assert(!draws.some(draw=>draw.source===old.still));
assert(draws.some(draw=>draw.source===other.still));
neighbor.dataset.wave='2';draws.length=0;frame(16);
assert.equal(draws.filter(draw=>draw.image?.endsWith('/defeat-mask.webp')).length,0);
assert.equal(fx.stats().particles,0,'old death particles cannot cover replacement enemies');
fx.defeat(old,2,'hard');draws.length=0;frame(16);
assert.equal(draws.filter(draw=>draw.image?.endsWith('/defeat-mask.webp')).length,0);
assert.equal(fx.stats().particles,0,'a delayed departure cannot start against a reused lane');
console.log('PASS reused lanes discard only their previous enemy’s dissolve and dust');
fx.impact(hit);sandbox.document.hidden=true;frame();assert(!fx.stats().active);assert(!fx.impact(hit));
sandbox.document.hidden=false;sandbox.motionAllowed=()=>false;
assert(!fx.impact(hit));assert.equal(queue.size,0);
console.log('PASS impact lighting, generated projectiles, capped pools, single active RAF, expiration, hidden and reduced motion');

// Exercise the same internal integrator with deterministic frame intervals and a skipped frame.
const physicsContext=vm.createContext({});
vm.runInContext(source.replace('return {init,ready:', 'return {updateParticle,init,ready:'),physicsContext);
const step=vm.runInContext('adventureFx.updateParticle',physicsContext);
function flight(steps){
 const p={kind:'chip',x:0,y:0,vx:62,vy:13,grav:400,drag:1.55,angle:0,spin:5,
  age:0,life:2,floor:8,bounce:0,wood:false};
 for(const dt of steps)step(p,dt);
 return p;
}
const positions=[30,60,120].map(hz=>flight(Array.from({length:hz/3},()=>1/hz)));
positions.push(flight([.14,.12,1/3-.26]));
for(const p of positions){
 assert.equal(p.bounce,2);assert(p.settled);assert.equal(p.y,p.floor);
 assert(Math.abs(p.x-positions[0].x)<.025);
}
console.log('PASS identical material landing at 30/60/120 Hz and after a delayed frame');
