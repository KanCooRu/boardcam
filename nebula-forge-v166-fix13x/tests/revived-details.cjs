// Small features that were once buried under later overwrites and are now part of the single definitions:
// the reset rule on the mission list, the unlock stage on masterwork gear, and returning to the top of the 임무
// popup after a claim. (The 진동 setting's buzz on notices is checked in the browser; the harness stubs notice.)
const assert=require('node:assert/strict');
const {run}=require('./harness.cjs');
function check(label,ok){assert.equal(ok,true,label);console.log('PASS',label)}
check('the daily list names its reset rule',run(`adventureMissionList('daily').includes('매일 0시(한국) 초기화')`));
check('the weekly list names its reset rule',run(`adventureMissionList('weekly').includes('매주 월 0시(한국) 초기화')`));
check('masterwork gear shows the stage that unlocks it',run(`(()=>{
 const t=MASTERWORKS[0];s.gear.push({id:'mw-check',p:1,r:t.r,plus:0,set:0,masterwork:0});tab='mw-check';
 const html=gearPopup();s.gear=s.gear.filter(g=>g.id!=='mw-check');
 return html.includes('명장 · '+stageText(t.stage)+' 해금 · 기본 효과 +5%');})()`));
(async()=>{
 run(`(()=>{view='quests';const page=adventureBook().daily;for(const r of orderRows('daily'))page.count[r.key]=1e6;
  globalThis.__claimed=claimAdventure('daily',orderRows('daily').find(r=>r.ready&&!r.claimed).id);$('content').scrollTop=400;})()`);
 await new Promise(r=>setImmediate(r));
 check('a claim in the 임무 popup returns the list to the top',run(`__claimed===true&&$('content').scrollTop===0`));
 run(`(()=>{view='inventory';$('content').scrollTop=400;globalThis.__claimed=claimAdventure('daily',orderRows('daily').find(r=>r.ready&&!r.claimed).id)})()`);
 await new Promise(r=>setImmediate(r));
 check('a claim elsewhere leaves the scroll alone',run(`__claimed===true&&$('content').scrollTop===400`));
})().catch(e=>{console.error(e);process.exit(1)});
