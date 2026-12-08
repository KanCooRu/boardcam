'use strict';
const assert=require('node:assert/strict');
const {run,ctx}=require('./harness.cjs');

const timeouts=new Map(),polls=new Map();
let nextTimer=0;
ctx.setTimeout=(fn,ms)=>{timeouts.set(++nextTimer,{fn,ms});return nextTimer};
ctx.clearTimeout=id=>timeouts.delete(id);
ctx.setInterval=(fn,ms)=>{polls.set(ms,[...(polls.get(ms)||[]),fn]);return ++nextTimer};
run(`let guideTestClock=1782822000000;Date.now=()=>guideTestClock;performance.now=()=>guideTestClock;
 s=starter();s.classId='warrior';s.effects=false;s.auto=false;s.ore=10;s.gold=50000;
 unlockClassSkills();heroCurrentHp=health();resetDay();initClassesCombat();startPlayerJourney();`);
assert.equal(polls.get(500)?.length,1,'the guide registers one 500 ms poll');
const poll=()=>polls.get(500)[0]();
const tick=ms=>{run('guideTestClock+='+ms);poll()};
const step=()=>run('guidance().step');
const banner=()=>run('quickGuideHTML()');
function releaseTimer(id){
 const task=timeouts.get(id);
 assert.ok(task,'the actual result action scheduled a callback');
 timeouts.delete(id);task.fn();
}
function finishReceipt(){
 releaseTimer(run('resultTimer'));
 releaseTimer(run('resultUnlockTimer'));
}
function buttonHandler(markup,marker){
 const all=markup.match(/<button\b[^>]*>/gi)||[];
 const selected=all.find(b=>b.includes('data-guide="'+marker+'"')&&!/\sdisabled(?:\s|=|>)/.test(b));
 assert.ok(selected,'an enabled '+marker+' control exists on the actual screen');
 const handler=selected.match(/\bonclick="([^"]+)"/i);
 assert.ok(handler,'the marked '+marker+' control has a real action');
 return handler[1];
}
function press(screen,marker){return run(buttonHandler(run(screen),marker))}
function checkTargetRestoration(){
 const original=ctx.document.querySelector;
 const createTarget=()=>{
  buttonHandler(run('forgeScreen()'),'craft');
  const classes=new Set();
  return {classes,classList:{add:key=>classes.add(key),remove:key=>classes.delete(key)}};
 };
 let node=createTarget();
 ctx.document.querySelector=function(selector){
  return selector==='#screenContent [data-guide="craft"]:not(:disabled)'?node:original.call(this,selector);
 };
 try{
  poll();assert.ok(node.classes.has('guide-target'));
  run("navigate('character','growth')");poll();
  assert.equal(node.classes.has('guide-target'),false,'other screens do not retain the highlight');
  run("navigate('forge','craft')");poll();
  assert.ok(node.classes.has('guide-target'));
  const old=node;node=createTarget();poll();
  assert.equal(old.classes.has('guide-target'),false,'the replaced DOM node is unmarked');
  assert.ok(node.classes.has('guide-target'),'the newly rendered control is marked');
  run("openMenu('settings')");poll();
  assert.equal(node.classes.has('guide-target'),false,'a modal hides the control behind it');
  run('dismissPopup()');poll();
  assert.ok(node.classes.has('guide-target'),'closing the modal restores the visible control');
 }finally{ctx.document.querySelector=original}
}
function finishStep(index){
 poll();
 assert.equal(step(),index);
 assert.match(banner(),/완료/);
 tick(1499);
 assert.equal(step(),index,'the completion message remains for 1.5 seconds');
 tick(1);
 assert.equal(step(),index+1,'the poll advances exactly one step');
}

// Navigation and repeated taps on the guide can never substitute for a game action.
for(let i=0;i<3;i++)run('guideAction()');
assert.equal(step(),0);assert.match(banner(),/첫 모험 1\/7/);
assert.equal(run("activeScreen==='forge'&&screenTab==='craft'&&s.crafted===0&&s.ore===10"),true);
checkTargetRestoration();
press('forgeScreen()','craft');finishReceipt();
assert.equal(run("view==='loot'&&s.lastLoot.length===1&&s.crafted===1&&s.ore===9"),true);
poll();assert.equal(run("!$('popupGuide').hidden&&$('popupGuide').innerHTML.includes('완료')"),true);
finishStep(0);
assert.equal(run('view'),'loot','first craft receipt stays open until the player closes it');
run('dismissPopup();guideAction()');
assert.equal(run("activeScreen==='character'&&screenTab==='growth'&&s.stats[0]===1"),true);
press('characterScreen()','growth');
assert.equal(run('s.stats[0]>1'),true);finishStep(1);

run('guideAction()');
assert.equal(run("activeScreen==='shop'&&screenTab==='summon'&&dailySkillAvailable()"),true);
press('shopScreen()','summon');finishReceipt();
assert.equal(run("view==='summonResult'&&!dailySkillAvailable()"),true);
assert.equal(step(),2,'drawing the skill is not equipping it');
run('dismissPopup();guideAction()');
assert.equal(run("activeScreen==='skills'"),true);
press('skillsScreen()','hunt');
assert.equal(run("s.slots.some(k=>k>=0&&skillMeta(k).target==='all')"),true);
finishStep(2);
run('guideAction();ensureEncounter();guideTestClock+=1000');
const castSlot=run("s.slots.findIndex(k=>k>=0&&skillMeta(k).target==='all')");
assert.equal(run('guidance().areaUses'),0);
run('paintSkillButtons()');
assert.equal(press("$('skillbuttons').innerHTML",'cast'),true);
assert.ok(run('guidance().areaUses')>0);
finishStep(3);

run('guideAction()');
// The weapon tab opens on Bron's smithy; the guide must land on its enhance page, where the marked control is.
assert.equal(run("activeScreen==='forge'&&screenTab==='weapon'&&smithMode==='enhance'&&currentWeapon().plus===0"),true);
press('forgeScreen()','enhance');
assert.equal(run("view==='weaponEnhance'&&currentWeapon().plus===0"),true);
press("ritualContent('weaponEnhance')",'enhance');
assert.equal(run('currentWeapon().plus'),1);finishStep(4);
run("dismissPopup();guideAction()");
assert.equal(run("view==='quests'&&missionTab==='daily'"),true);
assert.equal(run("Object.values(adventureBook().daily.claimed).some(Boolean)"),false);
press("missionList('daily')",'claim');
assert.equal(run("Object.values(adventureBook().daily.claimed).some(Boolean)"),true);
finishStep(5);
run('dismissPopup();for(let stage=s.stage;stage<5;stage++){for(let kill=0;kill<campaignKillsNeeded(stage);kill++)advanceCampaign(stage)}guideAction()');
assert.equal(run('s.stage===5&&s.maxStage===5&&s.campaignCleared===4'),true);
assert.match(banner(),/STAGE 5를 넘으면 이어집니다/);
assert.equal(run('dungeonRun===null'),true);
assert.equal(step(),6);
run('for(let kill=0;kill<campaignKillsNeeded(5);kill++)advanceCampaign(5);guideAction()');
assert.equal(run('s.stage===6&&s.maxStage===6&&s.campaignCleared===5'),true);
assert.doesNotMatch(banner(),/STAGE 5를 넘으면/);
assert.equal(run("activeScreen==='dungeon'&&screenTab==='challenges'&&dungeonRun===null"),true);
run("navigate('home');travel(-1);guideAction()");
assert.equal(run('s.stage<6&&s.maxStage===6'),true);
assert.equal(run("activeScreen==='dungeon'&&screenTab==='challenges'"),true,'previously cleared stage five remains eligible');
assert.doesNotMatch(banner(),/STAGE 5를 넘으면/);
const oldGems=run('s.gems');
press('dungeonScreen()','dungeon');
if(!run('dungeonRun'))press("EXTRA_POPUPS[view][1]()",'dungeon');
assert.equal(run("dungeonRun?.mode==='daily'"),true);
run('finishDungeon(true)');finishStep(6);
assert.equal(run('guidance().status'),'done');
assert.equal(run('view'),'firstAdventureComplete');
assert.equal(run('s.gems'),oldGems+150);
for(let i=0;i<5;i++)tick(500);
assert.equal(run('s.gems'),oldGems+150);
console.log('PASS seven real controls, first gear receipt, 500 ms polling, 1.5 s completion and stage-five clearance');

// Repeat from a serialized, already rewarded account. Automatic combat can complete the attack step.
run("s=migrate(JSON.parse(JSON.stringify(s)));dismissPopup();startPlayerJourney()");
assert.equal(step(),0);assert.equal(run('guidance().rewarded'),true);
for(let index=0;index<3;index++)finishStep(index);
run("guideAction();s.tactics.encounter=null;ensureEncounter();guideTestClock+=10000;cooldowns.fill(0)");
assert.equal(run('cast('+castSlot+',true)'),true);
assert.ok(run('guidance().areaUses')>0);
for(let index=3;index<7;index++)finishStep(index);
assert.equal(run('guidance().status'),'done');
assert.equal(run('s.gems'),oldGems+150);
console.log('PASS automatic area skill, replay after reload and one completion payment per account');

// The pointing hand (guideFocus) leads one tap at a time: starting the guide opens nothing, and each route names the next button.
run("s=starter();s.classId='warrior';s.effects=false;s.auto=false;s.ore=10;s.gold=50000;dismissPopup();navigate('home');startPlayerJourney()");
assert.equal(run('activeScreen+view'),'home','starting the guide moves nothing; the hand leads from the adventure screen');
const way=i=>run('QUICK_GUIDE['+i+'].way()');
assert.equal(way(0),`.forge-dock [onclick="navigate('forge')"]`,'the anvil on the adventure screen');
run("navigate('forge','weapon')");assert.equal(way(0),'#screenTabs [data-guide="tab-craft"]','then the armour tab');
run("navigate('character')");assert.equal(way(0),'#bottomNav [data-screen="home"]','from another screen, back to the adventure first');
assert.equal(way(1),null,'already on the growth page: the step\'s own button');
run("navigate('home')");assert.equal(way(1),'#bottomNav [data-screen="character"]');
assert.equal(way(5),'.right-nav [onclick="openMissions()"]');
run("openMissions('weekly')");assert.equal(way(5),`#content .mission-tabs [onclick="showMissionTab('daily')"]`);
run("dismissPopup();navigate('forge','weapon')");assert.equal(way(4),'#screenContent .smith-request[onclick="smithEnhance()"]','Bron\'s enhance page');
// The last step points at the armory (its sentence names it) and a lost run finishes the step as well: the guide must not wait for a win.
run("guidance().step=6;s.stage=6;s.maxStage=6;s.campaignCleared=5;navigate('dungeon','challenges')");
assert.equal(run('featureOpen("material")'),true);
const armory=/<article[^>]*data-dungeon="armory"[\s\S]*?<\/article>/.exec(run('dungeonScreen()'))?.[0]||'';
assert.match(armory,/data-guide="dungeon"/);assert.match(run('QUICK_GUIDE[6].text'),/고대 무기고/);
run(buttonHandler(armory,'dungeon'));
if(!run('dungeonRun'))press("EXTRA_POPUPS[view][1]()",'dungeon');
assert.equal(run("dungeonRun?.mode==='daily'"),true);
tick(500);assert.equal(run('guidance().tried'),true,'entering is remembered');
run('finishDungeon(false)');
for(let i=0;i<8&&run('guidance().status')!=='done';i++){run('dismissPopup()');tick(500)}
assert.equal(run('guidance().status'),'done','a loss in the dungeon still finishes the first adventure');
assert.equal(run('normalizeGuide({guidance:{version:3,status:"active",step:6,tried:true}}).guidance.tried'),true,'the mark survives a reload');
console.log('PASS the hand leads one tap at a time and a lost dungeon run finishes the last step');
