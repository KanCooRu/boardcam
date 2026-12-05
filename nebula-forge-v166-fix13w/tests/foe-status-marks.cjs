'use strict';
// Monster debuffs show as marks on the creature (data-marks), not as words under the HP bar.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {run}=require('./harness.cjs');
let checks=0;
const test=(name,body)=>{body();checks++;console.log('PASS',name)};
run("s.auto=true;s.effects=true;activeScreen='home';view='';");
const until='Date.now()+60000';
function setStatus(list){
 run(`(()=>{const e=ensureEncounter();e.readyAt=0;e.spawnAt=0;e.foes.forEach((f,i)=>{f.hp=f.max=1e12;f.nextAttack=Date.now()+1e9;f.status={};
  for(const k of ${JSON.stringify(list)}[i]||[])f.status[k]={until:${until},next:${until},damage:1}})})()`);
}
test('each debuff on each wave monster becomes its own mark',()=>{
 for(const k of ['burn','break','weaken','stun','poison']){
  setStatus([[k],[k],[k]]);
  assert.deepEqual([0,1,2].map(i=>Array.from(run(`foeStatusMarks.active(${i})`))),[[k],[k],[k]]);
 }
 setStatus([['burn','break'],['poison','stun'],['weaken']]);
 assert.deepEqual([0,1,2].map(i=>Array.from(run(`foeStatusMarks.active(${i})`))),[['burn','break'],['stun','poison'],['weaken']]);
 run('battleSlowUntil=Date.now()+4000');
 assert.deepEqual(Array.from(run('foeStatusMarks.active(2)')),['slow','weaken'],'a frost slow marks every monster');
 run('battleSlowUntil=0');
 run(`ensureEncounter().foes[0].status.burn.until=Date.now()-1`);
 assert.deepEqual(Array.from(run('foeStatusMarks.active(0)')),['break'],'expired effects disappear');
});
test('the HUD keeps its line but no longer prints the debuff words; screen readers still get them',()=>{
 setStatus([['burn','break'],['poison'],['stun']]);
 run("foeNode(0).setAttribute=function(k,v){(this.attrs||(this.attrs={}))[k]=v}");
 run('paintTactics()');
 for(let i=0;i<3;i++){
  const hud=run(`$('foeHud${i}').innerHTML`);
  assert.match(hud,/<small><\/small>/);
  for(const word of ['화상','약화','중독','기절'])assert(!hud.includes(word),word+' is drawn, not written');
 }
 assert.match(run("foeNode(0).attrs['aria-label']"),/ · 화상, 약화 · 집중 공격$/);
 const node=run('foeNode(0).dataset.marks');
 assert.equal(node,'burn break');
 setStatus([[],[],[]]);run('paintTactics()');
 assert.equal(run('foeNode(0).dataset.marks'),undefined);
});
test('a stage boss shows the shared boss status',()=>{
 run("s.stage=10;s.maxStage=Math.max(s.maxStage,11);tacticsState().encounter=null");
 assert.equal(run('ensureEncounter()'),null);
 run(`(()=>{const b=bossStatus();b.status={stun:{until:${until}},poison:{until:${until},next:${until},damage:1}}})()`);
 assert.deepEqual(Array.from(run('foeStatusMarks.active(0)')),['stun','poison']);
 assert.deepEqual(Array.from(run('foeStatusMarks.active(1)')),[]);
 run("s.stage=1");
});
test('marks are small CSS drawings that stop moving with reduced effects',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../dist/client/foe-status-marks.css'),'utf8');
 for(const k of ['burn','slow','break','weaken','stun','poison'])assert(css.includes(`data-marks~="${k}"`),k);
 assert.match(css,/body\.low-motion #battle \.foe-marks \*,body\.power-saving #battle \.foe-marks \*\{animation:none!important\}/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/\.foe-marks\{position:absolute;inset:0;z-index:1;pointer-events:none/);
 const html=fs.readFileSync(path.join(__dirname,'../dist/client/index.html'),'utf8');
 const sheets=[...html.matchAll(/href="\.\/(game-bundle-[0-9a-f]+\.css)"/g)].map(m=>fs.readFileSync(path.join(__dirname,'../dist/client',m[1]),'utf8')).join('');
 assert(sheets.includes('.fm-burn')&&sheets.includes('fmOrbit'),'built bundle carries the mark styles');
 assert.equal(run('typeof foeStatusMarks.paint'),'function');
});
console.log(JSON.stringify({passed:checks}));
