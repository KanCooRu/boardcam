'use strict';
const assert=require('node:assert/strict'),{run,ctx}=require('./harness.cjs');
const commands=[];
let next=0;
ctx.setTimeout=()=>++next;ctx.clearTimeout=()=>{};
ctx.defer=(kind,body)=>new Promise(resolve=>commands.push({kind,body:{...body},resolve}));
run("saveGuard.usesServer=()=>true;saveGuard.command=defer;saveGuard.canTransact=()=>true;s=starter();s.classId='warrior';s.maxStage=60;resetDay();initializeEconomyClaims(s)");
const initial=run('s.gems');
async function resolve(source,subject,apply){
 const command=commands.shift();assert.equal(command?.kind,'claim');assert.equal(command.body.source,source);
 assert.equal(command.body.id,subject);if(apply)run(apply);
 command.resolve({source,id:subject,day:run('today()'),attempt:1,rewards:{}});
 await new Promise(done=>setImmediate(done));
}
(async()=>{
 const day=run('today()');
 run('gainXP(playerXpGoal())');assert.equal(run('s.gems'),initial);assert.equal(run('s.pendingLevelReward'),2);
 const levels=run('settleEarnedClaims()');await resolve('level',2,'creditEconomyLevels(s)');await levels;
 assert.equal(run('s.gems'),initial+5);
 const rush=run('startRush()');assert.equal(run('dungeonRun'),null);
 await resolve('rushEntry',day+'/1');await rush;assert.equal(run('dungeonRun.claimAttempt'),1);
 run('dungeonRun.bosses=3;dungeonRun.damage=1000;finishDungeon(true)');assert.equal(run('s.gems'),initial+5);
 const pending=run('settleEarnedClaims()');await resolve('rush',day+'/1',"s.pendingEconomyRuns.rush={};s.gems+=19");await pending;
 assert.equal(run('startTower(1)'),false);assert.equal(run('dungeonRun'),null);
 await run('settleEarnedClaims()');assert.equal(commands.length,0);assert.equal(run('s.gems'),initial+24);
 run('const online=onlineState();online.raidBest=1000000;LocalOnlineService.command("raid",{sweep:true})');
 assert.equal(run('s.gems'),initial+24);
 const wr=run('settleEarnedClaims()');await resolve('worldBoss',run('onlineDay()')+'/1',"s.pendingEconomyRuns.worldBoss={};s.gems+=300");await wr;
 assert.equal(run("redeemRewardCode('26111101')").mailed,true);const coupon=run("claimMailById('coupon:folzun-first-gift')");assert.equal(run('s.gems'),initial+324);
 await resolve('coupon','folzun-first-gift');await coupon;assert.equal(commands.length,0);
 console.log('PASS level, rush, world boss and coupon await receipts, while a retired tower request cannot award gems');
})().catch(error=>{console.error(error);process.exitCode=1});
