// Screen actions (navigate, openMenu, render...) are extended in many files. Each extension is registered with
// actionLayer() in game-core.js, so the order is listed in one place and a later "function navigate(" in another
// file cannot silently drop the layers before it. This pins the order and checks the live functions are the last layer.
const assert=require('node:assert/strict');
const {run}=require('./harness.cjs');
function check(label,code){assert.equal(run('(()=>{'+code+'})()'),true,label);console.log('PASS',label)}
// Every layered function and its owners in load order. Regenerate this file on purpose when a layer is added, moved or removed.
const want=JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname,'action-layers.json'),'utf8'));
check('every action lists its layers in load order',`
 const got=Object.fromEntries(Object.entries(ACTION_LAYERS).map(([k,v])=>[k,v.map(e=>e.owner)]));
 return JSON.stringify(got)===${JSON.stringify(JSON.stringify(want))};`);
// The harness swaps a few drawing functions for stubs after loading, so those are left out of the live comparison.
check('the live functions are the last layer of each chain',`
 const stubbed=['render','renderScreen','paint','paintBattle'];
 const broken=actionLayersBroken().filter(n=>!stubbed.includes(n));
 return broken.length===0;`);
check('a layer added twice or with nothing to extend is refused',`
 try{actionLayer('navigate','soundtrack',navigate,p=>p);return false}catch(e){}
 try{actionLayer('navigate','new-file',undefined,p=>p);return false}catch(e){}
 try{actionLayer('navigate','new-file',navigate,()=>1);return false}catch(e){}
 return ACTION_LAYERS.navigate.length===10;`);
check('a redeclared action is reported as broken',`
 const keep=navigate;navigate=function(){};const hit=actionLayersBroken().includes('navigate');navigate=keep;return hit;`);
check('navigation still runs through every layer',`
 s.maxStage=900;navigate('forge','craft');const a=activeScreen==='forge'&&screenTab==='craft';
 navigate('dungeon','expedition');return a&&activeScreen==='dungeon'&&screenTab==='expedition';`);
