const assert=require('node:assert/strict');
const {run}=require('./harness.cjs');let passed=0;
run('let qaNow=1793892000000;Date.now=()=>qaNow;');
run(`function qaClearRetryStage(){s.autoBoss=false;s.tactics.encounter=null;for(let wave=0;wave<3;wave++){qaNow+=2000;ensureEncounter();qaNow+=1000;for(let i=0;i<3;i++)hurtFoe(1e20,false,i)}}`);
function test(name,code){
 run("s=starter();s.classId='warrior';s.costumes=[0];s.wear=0;unlockClassSkills();s.stage=10;s.maxStage=10;s.auto=false;s.enemyHp=maxHp();heroCurrentHp=health();dungeonRun=null;document.hidden=false;stageBossResolving=false;cancelCombatAnimation();");
 assert.equal(run(code),true,name);passed++;console.log('PASS',name);
}
test('manual-only boss fails at exactly 30 seconds',`(()=>{stageBossTick();qaNow+=29999;if(!stageBossTick()||s.stage!==10)return false;qaNow++;return !stageBossTick()&&s.stage===9&&s.lastStageBossFailure.reason==='timeout'&&!s.autoBoss})()`);
test('hidden tab still expires using elapsed wall time',`(()=>{stageBossTick();document.hidden=true;qaNow+=45000;return !stageBossTick()&&s.stage===9})()`);
test('save migration and reload retain original deadline',`(()=>{stageBossTick();const deadline=s.stageBossAttempt.deadline;qaNow+=18000;s=migrate(JSON.parse(JSON.stringify(s)));stageBossTick();return s.stageBossAttempt.deadline===deadline})()`);
test('expired loaded save fails immediately',`(()=>{stageBossTick();s=migrate(JSON.parse(JSON.stringify(s)));qaNow+=60000;return !stageBossTick()&&s.stage===9})()`);
test('late lethal damage gives no kill or currency reward',`(()=>{stageBossTick();const before=[s.gold,s.ore,s.kills,s.bossKills,s.relicShards,s.shards];qaNow+=30000;applyDamage(1e20);return s.stage===9&&JSON.stringify(before)===JSON.stringify([s.gold,s.ore,s.kills,s.bossKills,s.relicShards,s.shards])})()`);
test('late animation start rejected and invalidated',`(()=>{stageBossTick();const serial=combatSerial;qaNow+=30000;return performClassAttack(-1,false)===false&&combatSerial>serial&&s.stage===9})()`);
test('kill before deadline advances and gives one boss clear',`(()=>{stageBossTick();qaNow+=29999;const n=s.bossKills;applyDamage(1e20);return s.stage===11&&s.bossKills===n+1&&s.stageBossAttempt===null})()`);
test('repeated retry while fighting cannot refill timer or health',`(()=>{stageBossTick();qaNow+=5000;s.enemyHp=123;const a=JSON.stringify(s.stageBossAttempt);return retryBoss()===false&&a===JSON.stringify(s.stageBossAttempt)&&s.enemyHp===123})()`);
test('fresh retry after failure has full duration and enemy health',`(()=>{stageBossTick();qaNow+=30000;stageBossTick();qaNow+=1000;paintStageBossHUD();if($('retryBoss').hidden||s.stageKills!==0)return false;return retryBoss()&&s.stage===10&&s.enemyHp===maxHp()&&s.stageBossAttempt.deadline===qaNow+30000})()`);
test('changing battle speed and auto mode does not reset clock',`(()=>{stageBossTick();s.auto=true;s.speed=2;stageBossTick();qaNow+=7000;stageBossTick();s.auto=false;s.speed=1;return stageBossAttempt().deadline-qaNow===16000})()`);
test('health loss uses failure path without false timeout reason',`(()=>{stageBossTick();return retreatBoss()&&s.stage===9&&s.lastStageBossFailure.reason==='defeated'})()`);
test('non-boss farming does not have a deadline',`(()=>{s.stage=9;stageBossTick();qaNow+=90000;stageBossTick();return s.stage===9&&!s.stageBossAttempt})()`);
test('dungeon battle uses its own outcome without stage retreat',`(()=>{dungeonRun={mode:'rush',hp:200,maxHp:200,damage:0,bosses:0};stageBossTick();qaNow+=60000;stageBossTick();applyDamage(5);return s.stage===10&&dungeonRun.hp===195&&!s.lastStageBossFailure})()`);
test('all 270 stage bosses enforce timeout',`(()=>{for(let stage=10;stage<=CAMPAIGN_LIMIT;stage+=10){s.stage=stage;s.stageBossAttempt=null;stageBossTick();qaNow+=30000;if(stageBossTick()||s.stage!==stage-1)return false}return true})()`);
test('retry starts a fresh target without retaining poison or a pending swing',`(()=>{
 stageBossTick();const old=bossStatus();putStatus(0,24);old.nextAttack=qaNow+300;old.engaged=true;
 if(!retreatBoss()||!retryBoss())return false;
 const next=bossStatus();return old!==next&&!statusOn(next.status,'poison')&&!next.engaged&&next.nextAttack-qaNow===combatMs(2400);
})()`);
test('status remains on the same boss through ordinary ticks',`(()=>{
 stageBossTick();const original=bossStatus();putStatus(0,24);qaNow+=500;stageBossTick();
 return bossStatus()===original&&statusOn(original.status,'poison');
})()`);
test('a new final boss after completion has no previous burn',`(()=>{
 s.stage=s.maxStage=CAMPAIGN_LIMIT;s.campaignCleared=CAMPAIGN_LIMIT-1;s.enemyHp=maxHp();stageBossTick();putStatus(0,32);
 applyDamage(s.enemyHp);const next=bossStatus();return s.campaignCompleted&&s.stage===CAMPAIGN_LIMIT&&!statusOn(next.status,'burn');
})()`);
test('the next rush boss gets its own attack clock and control effects',`(()=>{
 dungeonRun={mode:'rush',i:2,n:1,bosses:0,hp:50,maxHp:50,time:60,damage:0};
 const old=bossStatus();putStatus(0,23);old.nextAttack=qaNow+100;applyDamage(50);
 const next=bossStatus();return dungeonRun.bosses===1&&next!==old&&!statusOn(next.status,'stun')&&next.nextAttack-qaNow===combatMs(2400);
})()`);
test('stage 9 remains locked through eight kills and opens exactly on the ninth',`(()=>{
 s.stage=s.maxStage=9;s.campaignCleared=8;s.stageKills=0;s.autoBoss=false;s.tactics.encounter=null;
 for(let i=0;i<9;i++){qaNow+=2000;const e=ensureEncounter();qaNow+=1000;paintStageBossHUD();if(!$('retryBoss').hidden||retryBoss())return false;
  hurtFoe(1e20,false,e.foes.findIndex(f=>f.hp>0));}
 paintStageBossHUD();if($('retryBoss').hidden||!canChallengeStageBoss())return false;
 s=migrate(JSON.parse(JSON.stringify(s)));return retryBoss()&&s.stage===10;
})()`);
test('45 to 40 defeat or timeout preserves travel, gate and retry after reload',`(()=>{
 for(const reason of ['timeout','defeated']){
  s.stage=s.maxStage=45;s.campaignCleared=44;
  for(let i=0;i<5;i++)travel(-1);
  if(s.stage!==40)return false;
  stageBossTick();if(reason==='timeout'){qaNow+=30001;stageBossTick()}else retreatBoss();
  if(s.stage!==39||s.stageKills!==0||s.maxStage!==45||s.campaignCleared!==44)return false;
  s=migrate({...JSON.parse(JSON.stringify(s)),bossRetryStage:39});paintStageBossHUD();
  if($('retryBoss').hidden||!canChallengeStageBoss())return false;
  for(let i=0;i<6;i++)travel(1);
  if(s.stage!==45)return false;travel(1);if(s.stage!==45)return false;
 }return true;
})()`);
test('migrated v4 boss HP keeps its injured fraction once',`(()=>{const raw={...s,campaignBalanceVersion:4,enemyHp:3000};const a=migrate(raw);return a.enemyHp===1944&&migrate(a).enemyHp===1944})()`);
test('v5 boss keeps half HP and its deadline after repeat loads',`(()=>{
 const attempt=stageBossAttempt();const raw={...s,campaignBalanceVersion:5,enemyHp:2700};
 const first=migrate(raw),again=migrate(first);
 return first.enemyHp===1944&&again.enemyHp===1944&&again.stageBossAttempt.deadline===attempt.deadline;
})()`);
test('v6 stage 50 keeps half HP and the same deadline on repeat loads',`(()=>{
 s.stage=s.maxStage=50;const attempt=stageBossAttempt(),raw={...s,campaignBalanceVersion:6,enemyHp:1044000};
 const first=migrate(raw),again=migrate(first);
 return first.enemyHp===664200&&again.enemyHp===664200&&again.stageBossAttempt.deadline===attempt.deadline;
})()`);
test('all 12 companions use their codex portraits in menus and original sprites in combat',`COMPANIONS.every((p,i)=>petArt(i).includes('assets/court-art/pets/companion-'+i+'.webp')&&petArt(i).includes('alt="'+p[0]+'"')&&petArt(i,'','battle').includes('assets/pets/companion-'+i+'.webp'))`);
test('all rank outfits share display and animated source',`CLASSES.every(c=>[0,1,2,3,4,5].every(r=>classAtlas(c.id,r).image.includes('assets/proportions/'+c.id+'-'+r+'-combat.webp')&&classSprite(c.id,r).includes('assets/proportions/'+c.id+'-'+r+'.webp')))`);
test('all five phoenix outfits use their registered artwork for preview and combat',`CLASSES.every(c=>eventCostumeSprite(c.id,'',PHOENIX_EVENT.id).includes('assets/proportions/'+c.id+'-event.webp')&&classAtlas(c.id,'event').image.includes('assets/proportions/'+c.id+'-event-combat.webp')&&SKIN_RIGS[c.id+'-event'].body.length===4)`);
test('archer lunar becomes legendary and ornate royal becomes celestial',`COSTUME_NAMES[27]==='월광 별자리의 사수'&&COSTUME_NAMES[29]==='왕실의 명궁'&&CLASSES[4].outfits[3]===COSTUME_NAMES[27]&&CLASSES[4].outfits[5]===COSTUME_NAMES[29]`);
console.log(JSON.stringify({passed}));
