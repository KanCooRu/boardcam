// Screen actions (navigate, openMenu, render...) are extended in many files. Each extension is registered with
// actionLayer() in game-core.js, so the order is listed in one place and a later "function navigate(" in another
// file cannot silently drop the layers before it. This pins the order and checks the live functions are the last layer.
const assert=require('node:assert/strict');
const {run}=require('./harness.cjs');
function check(label,code){assert.equal(run('(()=>{'+code+'})()'),true,label);console.log('PASS',label)}
const want={
 render:['navigation-and-bag','dungeon-and-forge','profile-and-settings','growth-pass','reward-reveal','equipment-collection','reward-wheel','combat-balance','soundtrack','collection','weapon-forge'],
 renderScreen:['haven-and-wardrobe','growth-pass','equipment-collection','reward-wheel','player-experience','screen-dock'],
 navigate:['professions','campaign-difficulties','growth-pass','combat-feedback','summons-and-seasons','soundtrack','combat-motion','guided-ui','player-hit','minigames'],
 openMenu:['campaign-difficulties','combat-feedback','reward-reveal','equipment-collection','soundtrack','combat-motion','guided-ui','player-hit','arsenal-screens'],
 dismissPopup:['reward-reveal','soundtrack','collection','membership-screens'],
 closeMenu:['reward-reveal','soundtrack','collection','membership-screens'],
 switchScreenTab:['reward-reveal','soundtrack']
};
check('every action lists its layers in load order',`
 const got=Object.fromEntries(Object.entries(ACTION_LAYERS).map(([k,v])=>[k,v.map(e=>e.owner)]));
 return JSON.stringify(got)===${JSON.stringify(JSON.stringify(want))};`);
// The harness swaps render/renderScreen for stubs after loading, so only the other five are compared live.
check('the live functions are the last layer of each chain',`
 const broken=actionLayersBroken().filter(n=>n!=='render'&&n!=='renderScreen');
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
