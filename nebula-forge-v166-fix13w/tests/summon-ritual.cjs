const assert = require('node:assert/strict');
const {run,ctx} = require('./harness.cjs');
const timers = new Map();
let serial=0;
ctx.setTimeout = fn => {timers.set(++serial,fn);return serial};
ctx.clearTimeout = id => timers.delete(id);
function reset(kind){
 ctx.drawStage=kind==='pet'?16:1;
 run("cancelResultAction();dismissPopup();s=starter();chooseClass('warrior');s.maxStage=drawStage;s.gems=3000;s.summonTickets=12;s.shards=0;s.effects=true;openShopSummons('"+kind+"')");
}
function callback(timer){
 const fn=timers.get(run(timer));
 assert.equal(typeof fn,'function');
 return fn;
}
// Every displayed item probability must use the same class and tier as the draw.
for(const job of JSON.parse(run('JSON.stringify(CLASSES.map(c=>c.id))'))){
 run('s.classId='+JSON.stringify(job));
 const table=run('summonRates()');
 assert.equal((table.match(/class="summon-rate-group"/g)||[]).length,4);
 assert.equal(run('skillOddsRows().reduce((sum,row)=>sum+row.chance,0)'),100);
 assert.equal(run('classSkillIds().length'),12);
 for(const [name,rate] of JSON.parse(run(`JSON.stringify(classSkillIds().map(id=>{
  const tier=SKILL_RULES[id].tier;
  return [SK[id][0],petPercent(SKILL_RATES[tier]/classSkillIds().filter(k=>SKILL_RULES[k].tier===tier).length)];
 }))`))){
  assert.ok(table.includes('<span>'+name+'</span><b>'+rate+'</b>'),job+' '+name);
 }
}
reset('skill');
assert.equal(run('animateSummon(10,true)'),true);
assert.equal(run('view'),'summonRitual');
assert.equal(run('animateSummon(10,true)'),false);
const staleCommit=callback('resultTimer');
run('summonSkip()');
staleCommit();
assert.equal(run('view'),'summonResult');
assert.equal(run('s.summonTickets'),2);
assert.equal(run('s.shards'),run('summonResults.reduce((total,item)=>total+item.shards,0)'));
assert.equal(run('s.gems'),3000);
assert.equal(run('summonResults.length'),10);
assert.ok(run("summonArrival('skill',summonResults).includes(SK[summonResults.reduce((a,b)=>SKILL_RULES[b.id].tier>SKILL_RULES[a.id].tier?b:a).id][0])"));
callback('resultUnlockTimer')();

reset('pet');
assert.equal(run('animatePetSummon(1)'),true);
assert.equal(run("s.gems===3000&&!resultAction&&$('diamondConfirm').open"),true);
run('cancelDiamondUse()');
assert.equal(run('acceptDiamondUse()'),false);
assert.equal(run('animatePetSummon(1)&&acceptDiamondUse()'),true);
const cancelled=callback('resultTimer');
run('closeMenu()');cancelled();
assert.equal(run('s.gems'),3000);
assert.equal(run('Object.values(s.pets).some(Boolean)'),false);
assert.notEqual(run('view'),'summonRitual');
assert.equal(run('animatePetSummon(10)&&acceptDiamondUse()'),true);
run('s.gems=100');callback('resultTimer')();
assert.notEqual(run('view'),'summonRitual');
assert.equal(run('resultAction'),null);
assert.equal(run('s.gems'),100);
assert.equal(run('Object.values(s.pets).some(Boolean)'),false);
run('s.gems=2000;s.powerSaving=true');
assert.equal(run('animatePetSummon(10)&&acceptDiamondUse()'),true);
assert.notEqual(run('view'),'summonRitual');
callback('resultTimer')();
assert.equal(run('view'),'petSummonResult');
assert.equal(run('s.gems'),0);
assert.equal(run('petSummonResults.length'),10);
assert.ok(run("petSummonPopup().includes('다이아 2,000 사용')"));
assert.ok(!run("petSummonPopup().includes('arrived moving')"));
callback('resultUnlockTimer')();

reset('skill');
run('globalThis.originalSkillRoll=rollSkill;rollSkill=()=>PRACTICE_AREA[classIndex(s.classId)]');
const free="startQuotedDraw('skill',1,'daily')";
const paid="startQuotedDraw('skill',1,false)";
run("s.gems=300;s.summonTickets=1;globalThis.realNow=Date.now;globalThis.mockNow=Date.parse('2026-11-15T14:59:58Z');Date.now=()=>mockNow;lastSkillClockDay=skillDrawDay()");
assert.equal((run('summonScreen()').match(/data-result-action/g)||[]).length,2);
assert.ok(run("summonScreen().includes('무료 소환<span>일일 1회')"));
assert.equal(run(free),true);
const cancelFree=callback('resultTimer');
run('closeMenu()');cancelFree();
assert.equal(run('dailySkillAvailable()'),true);
assert.equal(run(free),true);
assert.equal(run(free),false);
run('globalThis.priorRandom=Math.random;Math.random=()=>.5');
const oldTick=callback('resultTimer');oldTick();oldTick();
assert.equal(run('view'),'summonResult');
assert.equal(run('s.skills[PRACTICE_AREA[classIndex(s.classId)]]'),1);
assert.equal(run('s.gems===300&&s.summonTickets===1&&s.shards===5'),true);
assert.ok(run("resultFooter({kind:'skill',n:1,freeDay:skillDrawDay()}).includes('소환권 1')"));
callback('resultUnlockTimer')();
run('s=migrate(JSON.parse(JSON.stringify(s)))');
assert.equal(run(free),false);
assert.equal(run("startQuotedDraw('skill',1,true)"),true);
callback('resultTimer')();callback('resultUnlockTimer')();
assert.equal(run('s.summonTickets===0&&s.gems===300'),true);
assert.equal(run(paid),true);
assert.equal(run('acceptDiamondUse()'),true);
callback('resultTimer')();callback('resultUnlockTimer')();
assert.equal(run('s.gems'),150);
assert.equal(run(paid),true);
assert.equal(run('acceptDiamondUse()'),true);
run('mockNow+=2000');
callback('resultTimer')();
assert.equal(run('s.gems===150&&dailySkillAvailable()'),true,'midnight must not settle a stale paid quote');
run("openShopSummons('skill');globalThis.skillRepaints=0;renderScreen=()=>skillRepaints++;refreshSkillDrawClock();refreshSkillDrawClock()");
assert.equal(run('skillRepaints'),1);
assert.equal(run(paid),false);
assert.equal(run(free),true);callback('resultTimer')();callback('resultUnlockTimer')();
assert.equal(run('s.gems===150&&s.summonTickets===0&&s.shards===50&&!dailySkillAvailable()'),true);
run('Date.now=realNow;rollSkill=originalSkillRoll;Math.random=priorRandom');
console.log('PASS daily single draw, starter guarantee, Korea midnight with shop open, cancellation, reload, ticket and gem fallback');

for(const kind of ['skill','pet','costume','eventCostume']){
 for(const stock of [0,1,9,10]){
  reset(kind==='skill'?'skill':'pet');
  run(`s.gems=50000;if('${kind}'==='eventCostume'){const j=wheelJournal();j.claimed=Array.from({length:${stock}},(_,i)=>'qa'+i);j.spent=0}else{s[DRAW_WALLETS['${kind}'].key]=${stock}}`);
  const markup=run(kind==='eventCostume'?'wheelEventActions()':`drawControls('${kind}')`);
  const unit=['skill','pet'].includes(kind)?'장':'개';
  assert.equal((markup.match(/class="draw-balance"/g)||[]).length,1);
  assert.ok(markup.includes('<b>'+stock+unit+'</b>'));
  assert.ok(run(`resultFooter({kind:'${kind}',n:1}).includes('<b>${stock}${unit}</b>')`));
  for(const n of [1,10])assert.equal(run(`drawPayment('${kind}',${n}).ticket`),stock>=n);
  assert.equal(run(`(drawControls('${kind}').match(/data-result-action/g)||[]).length`),2);
 }
}
reset('pet');run("s.petTickets=1;s.gems=50000;render=()=>{if(RESULT_VIEWS.has(view)&&resultCommitting)resultSnapshot={view,action:currentResultAction(view)}}");
assert.equal(run("startQuotedDraw('pet',1,true)"),true);callback('resultTimer')();callback('resultUnlockTimer')();
assert.equal(run("s.petTickets===0&&s.gems===50000&&resultActionLabel(resultSnapshot.action).includes('다이아')"),true);
assert.equal(run("repeatResult(false)&&acceptDiamondUse()"),true);callback('resultTimer')();callback('resultUnlockTimer')();
assert.equal(run('s.gems===50000-PET_SUMMON_PRICE'),true);
console.log('PASS four wallets, 1/10 quotes and repeat after the final companion ticket');

// A skipped batch still issues its receipt and takes resources only once.
reset('skill');
run('s.ore=80; s.gear=[]');
const oreBefore=run('s.ore'),craftedBefore=run('s.crafted');
assert.equal(run('animateForge(10)'),true);
assert.equal(run('view'),'summonRitual');
assert.ok(run("ritualPreparation().includes('batch-ingot')"));
const staleForge=callback('resultTimer');
run('summonSkip()');staleForge();
assert.equal(run('view'),'loot');
assert.equal(oreBefore-run('s.ore'),10);assert.equal(run('s.crafted')-craftedBefore,10);
assert.ok(run("lootUI().includes('forge-highlight')"));
for(const kind of ['skill','pet']){
 const tiers=JSON.parse(run(kind==='pet'?'JSON.stringify(PET_TIERS.map(t=>t.pets[0]))':
  'JSON.stringify(SKILL_GRADES.map((_,t)=>classSkillIds().find(k=>SKILL_RULES[k].tier===t)))'));
 tiers.forEach((id,t)=>assert.ok(run("summonArrival('"+kind+"',[{id:"+id+",newly:true,shards:0}],true)").includes('data-tier="'+t+'"')));
}
console.log('PASS forge skip, single charge, batch receipt and 10 actual summon tier presentations.');

async function verifyServerReveal(){
 reset('skill');
 const requests=[];
 let settle;
 ctx.requestTestDraw=(action,input,meta)=>{
  requests.push(JSON.parse(JSON.stringify([action,input,meta])));
  return new Promise(resolve=>{settle=resolve});
 };
 run("saveGuard.usesServer=()=>true;saveGuard.command=requestTestDraw;rollSkill=()=>{throw Error('unexpected client roll')}");
 assert.equal(run("startQuotedDraw('skill',1,'daily')"),true);
 assert.equal(run("startQuotedDraw('skill',1,'daily')"),false);
 assert.deepEqual(requests,[['draw',{kind:'skill',count:1},{payment:'daily'}]]);
 assert.notEqual(run('view'),'summonRitual');
 assert.equal(run('resultTimer'),0);
 assert.equal(run('s.lastFreeSkillDay==null'),true);
 const items=[{id:2,newly:true,shards:5}];
 run("s.lastFreeSkillDay=skillDrawDay();s.skills[2]=1;s.shards+=5");
 settle({kind:'skill',count:1,payment:'daily',cost:0,items});
 await new Promise(setImmediate);
 assert.equal(run('view'),'summonRitual');
 callback('resultTimer')();
 assert.equal(run('view'),'summonResult');
 assert.deepEqual(JSON.parse(run('JSON.stringify(summonResults)')),items);
 assert.equal(run('s.shards'),5);
 callback('resultUnlockTimer')();
 run("closeMenu();openShopSummons('skill')");
 assert.equal(run("startQuotedDraw('skill',1,true)"),true);
 assert.equal(requests.length,2);
 run("dismissPopup();s.summonTickets--;s.shards+=13");
 settle({kind:'skill',count:1,payment:'ticket',cost:1,items:[{id:2,newly:false,shards:13}]});
 await new Promise(setImmediate);
 assert.equal(run('resultTimer'),0);
 assert.equal(run('view'),'');
 assert.deepEqual(JSON.parse(run('JSON.stringify([s.summonTickets,s.shards])')),[11,18]);
 // "Pull again" from a kept companion result: the window is inert while the server decides, and when the
 // batch is not revealed (the player opened a detail page) the kept result still shows the wallet that was spent.
 reset('pet');
 run(`s.petTickets=30;var busyMarks=[],footer={outerHTML:''};document.body.classList.add=c=>busyMarks.push(c);
  $('content').querySelector=q=>q==='.result-actions'?footer:null;
  view='petSummonResult';resultSnapshot={id:++resultSerial,view,action:{kind:'pet',n:10,ticket:true},html:'',title:''}`);
 assert.equal(run('repeatResult(true)'),true);assert.equal(run('repeatResult(true)'),false);
 assert.equal(requests.length,3);assert.deepEqual(requests[2].slice(0,2),['draw',{kind:'pet',count:10}]);
 assert.ok(run("busyMarks.includes('result-busy')"));
 run("cancelResultAction();s.petTickets-=10");
 settle({kind:'pet',count:10,payment:'ticket',cost:10,items:[]});
 await new Promise(setImmediate);
 assert.equal(run('view'),'petSummonResult');
 assert.match(run('footer.outerHTML'),/보유 동료 소환권<\/span><b>20장<\/b>/);
 console.log('PASS server receipt precedes the reveal, repeated taps send one request, and closing leaves the committed draw intact');
}
verifyServerReveal().catch(error=>{console.error(error);process.exitCode=1});
