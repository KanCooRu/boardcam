// Check the visual timeline against real board decisions. Timers are advanced without waiting for wall time.
const assert=require('node:assert/strict');
const {ctx,run}=require('./harness.cjs');
const pending=new Map();
let sequence=0;
ctx.setTimeout=callback=>{pending.set(++sequence,callback);return sequence};
ctx.clearTimeout=key=>pending.delete(key);
function tick(){
 const entry=pending.entries().next().value;
 assert.ok(entry,'the battle should have a scheduled visual beat');
 const [key,fn]=entry;pending.delete(key);fn();
}
run(`
 const makeShot=()=>{
  const stage={day:today(),n:0,stars:[],foes:[{kind:'guard',cell:2,hp:8,atk:1}]};
  const state=boardOpen(stage,[{pet:1,star:1,id:1}],[22]);
  return {stage,state,phase:'ally',current:'',turns:[],timer:0,fx:null};
 };
 const shotFrames=[];
 let actionCompleted=false;
 const beginShot=()=>{
  boardDraft.battle=makeShot();
  const b=boardDraft.battle;
  shotFrames.length=0;actionCompleted=false;
  boardShow(b,b.state.units[0],()=>{actionCompleted=true});
 };
 const framePainter=boardBattleFrame;
 boardBattleFrame=(b,fx)=>{
  shotFrames.push({phase:fx.phase,hp:b.state.units[1].hp,change:fx.hits[0]?.change,unit:fx.hits[0]?.unit===b.state.units[1],duration:fx.duration});
  framePainter(b,fx);
 };
`);
run('s.speed=1;beginShot()');
assert.equal(run('shotFrames[0].phase'),'windup');
assert.equal(run('shotFrames[0].hp'),8);
tick();
assert.equal(run('shotFrames[1].phase'),'release');
assert.equal(run('shotFrames[1].hp'),8);
tick();
assert.equal(run('shotFrames[2].phase'),'impact');
assert.equal(run('shotFrames[2].hp'),0);
assert.equal(run('shotFrames[2].change'),-8);
assert.equal(run('shotFrames[2].unit'),true);
tick();
assert.equal(run('actionCompleted'),true);
assert.equal(run('boardDraft.battle.current'),'0m2');
const normal=run('shotFrames.reduce((total,f)=>total+f.duration,0)');
console.log('PASS windup and projectile release preserve target health; contact changes health, exposes the hit unit and records the move once');

run('s.speed=2;beginShot()');
tick();tick();tick();
assert.equal(run('shotFrames.reduce((total,f)=>total+f.duration,0)'),normal);
console.log('PASS board battles keep ×1 pace even when the adventure stages are set to ×2');

run('beginShot()');
tick();
const stale=pending.values().next().value;
run('leaveBoardBattle()');
assert.equal(pending.size,0);
stale();
assert.equal(run('shotFrames.length'),2);
assert.equal(run('boardDraft.battle'),null);
assert.equal(run('actionCompleted'),false);
console.log('PASS leaving after projectile release cancels the pending impact, including stale callbacks');

const route=JSON.parse(run(`JSON.stringify((()=>{
 const stage={stars:[],foes:[]},units=[{id:1,pet:3,star:1},{id:2,pet:6,star:1}];
 const state=boardOpen(stage,units,[20,21]);
 return boardWalkRoute(state,state.units[0],17);
})())`));
assert.deepEqual(route,[15,16,17]);
console.log('PASS movement follows adjoining legal cells around the occupied tile');
