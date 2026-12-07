// Save setup and tab rows each have one owner: addSaveStep() for save fields (game-core.js) and the SCREEN_TABS
// literal (navigation-and-bag.js). This pins both so a content file cannot reorder or drop them by wrapping again.
const assert=require('node:assert/strict');
const {run}=require('./harness.cjs');
function check(label,code){assert.equal(run('(()=>{'+code+'})()'),true,label);console.log('PASS',label)}
check('save steps run once each, in load order',`
 const want=['player-level-v2','mailbox','classes','campaign','passes','benefits','masterworks','discoveries','titles','royal-roulette','growth-steps',
  'skin-levels','journey','tactics','guide','gear-slots','weapons','admission','feature-unlocks','constellation'];
 return JSON.stringify(SAVE_STEPS.map(step=>step.name))===JSON.stringify(want);`);
check('a new save and a reloaded save agree on every field the steps add',`
 const fresh=starter(),again=migrate(JSON.parse(JSON.stringify(fresh)));
 const keys=Object.keys(fresh).filter(k=>!['lastSeen','lastSave','createdAt'].includes(k));
 return keys.every(k=>k in again)&&again.playerXpVersion===2&&again.classVersion===2&&again.season.rewardVersion===2&&typeof again.seenUnlocks==='object';`);
check('a second step with a taken name or without load is refused',`
 try{addSaveStep('mailbox',{start:a=>a,load:a=>a});return false}catch(e){}
 try{addSaveStep('new-one',{start:a=>a});return false}catch(e){}
 return SAVE_STEPS.length===20;`);
check('tab rows are listed once and cannot be changed by content files',`
 const rows=Object.fromEntries(Object.entries(SCREEN_TABS).map(([k,v])=>[k,v.map(([key])=>key)]));
 const want={character:['growth','equipment','class','relics','pets','costume','collection','constellation'],skills:[],
  forge:['craft','weapon','masterwork'],dungeon:['challenges','expedition','content','records','minigames'],
  shop:['diamonds','exchange','summon','costumes','packages'],content:[]};
 if(JSON.stringify(rows)!==JSON.stringify(want))return false;
 try{SCREEN_TABS.dungeon.push(['x','x']);return false}catch(e){}
 return Object.isFrozen(SCREEN_TABS)&&Object.isFrozen(SCREEN_TABS.forge[0]);`);
check('the world map stays reachable without a dungeon tab',`
 s.maxStage=100;navigate('dungeon','regions');return view==='worldMap'&&!SCREEN_TABS.dungeon.some(([k])=>k==='regions');`);
