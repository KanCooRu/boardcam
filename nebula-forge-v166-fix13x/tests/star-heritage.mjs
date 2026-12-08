// Star heritage ranks are read from records the server keeps, never stored or claimed, and the server's own
// power reading includes them. The growth nudges on the device (craft comparison, boss retry) are checked too.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {rankedAction} from '../dist/server/rank-simulation.js';
const require=createRequire(import.meta.url);
const {run}=require('./harness.cjs');
function check(label,code){assert.equal(run('(()=>{'+code+'})()'),true,label);console.log('PASS',label)}

check('a new knight has no rank and no bonus',`
 s=starter();s.classId='warrior';return heritageRank()===0&&heritageBonus('atk')===0&&heritageBonus('hp')===0;`);
check('three goals met make rank 1, and power rises by its 3%',`
 s=starter();s.classId='warrior';const before=power();
 s.campaignCleared=10;s.crafted=10;s.stats=s.stats.map((v,i)=>i===0?15:v);
 const rank=heritageRank(),after=power();
 // Raising attack's level alone also lifts power, so compare against the same save with the bonus off.
 const keep=HERITAGE_RANKS[0][2].atk;HERITAGE_RANKS[0][2].atk=0;const plain=power();HERITAGE_RANKS[0][2].atk=keep;
 return rank===1&&after===Math.floor(plain*1.03)&&after>before;`);
check('a rank needs every goal of every rank before it',`
 s=starter();s.classId='warrior';s.campaignCleared=3000;s.crafted=0;s.forgeLevel=30;s.stats=s.stats.map(()=>900);s.gearSlotLevels=s.gearSlotLevels.map((v,p)=>p?15:0);
 return heritageRank()===0;`);
check('the rank is not kept in the save: it is read again from the records',`
 s=starter();s.classId='warrior';s.campaignCleared=20;s.crafted=10;s.forgeLevel=2;s.stats=s.stats.map((v,i)=>i===0?40:v);
 const saved=JSON.stringify(migrate(JSON.parse(JSON.stringify(s))));
 return heritageRank()===2&&!/heritage/i.test(saved);`);
check('the 성좌 tab shows the heritage card with the next goals',`
 s=starter();s.classId='warrior';screenTab='constellation';const html=characterScreen();
 return html.includes('heritage-card')&&html.includes('별씨앗')&&html.includes('star-map');`);

// The server reads power through the same rules: a rank shows in its verified power.
const base={...JSON.parse(run('JSON.stringify((()=>{const a=starter();a.classId="warrior";return a})())'))};
const plain=rankedAction({state:base},{action:'power',verify:true,guildLevel:0},Date.now()).power;
const ranked={...base,campaignCleared:10,maxStage:11,crafted:10,stats:base.stats.map((v,i)=>i===0?15:v)};
const lifted=rankedAction({state:ranked},{action:'power',verify:true,guildLevel:0},Date.now()).power;
const sameStats={...base,stats:ranked.stats};
const statsOnly=rankedAction({state:sameStats},{action:'power',verify:true,guildLevel:0},Date.now()).power;
assert.ok(lifted>statsOnly&&statsOnly>=plain,'server power includes the heritage rank: '+[plain,statsOnly,lifted]);
console.log('PASS the server reads the heritage rank into the verified power');

check('the craft result compares old and new, and 장착 equips the better item',`
 s=starter();s.classId='warrior';s.autoEquip=false;
 craftBefore=wornSnapshot();
 const g={id:'g_test_1',p:2,r:3,plus:0,set:0,locked:false};s.gear.push(g);
 const html=craftCompareHTML([g]);
 const ok1=html.includes('cc-equip')&&html.includes('▲');
 equipFromCompare('g_test_1');
 const html2=craftCompareHTML([g]);
 return ok1&&s.equipped[2]==='g_test_1'&&html2.includes('장착됨');`);
check('a lost boss is tried again once power rises 5%, only when the automatic challenge was on',`
 s=starter();s.classId='warrior';s.autoBoss=true;s.campaignCleared=9;s.maxStage=10;s.stage=10;activeScreen='home';view='';dungeonRun=null;
 retreatBoss('defeated');
 const lost=s.stage===9&&!s.autoBoss&&bossRetryPending();
 const early=checkBossRetry();
 s.stats[0]+=80;
 const retried=checkBossRetry();
 // Off by hand before the loss: no retry.
 s.autoBoss=false;s.stage=10;s.campaignCleared=9;retreatBoss('defeated');
 return lost&&!early&&retried&&!bossRetryPending();`);
check('the boss is also tried again after the wait, which doubles with each loss',`
 s=starter();s.classId='warrior';s.autoBoss=true;s.campaignCleared=9;s.maxStage=10;s.stage=10;activeScreen='home';view='';dungeonRun=null;
 retreatBoss('defeated');const first=bossRetryWait();
 const t=bossRetry.at;
 const before=checkBossRetry(t+first-1000),after=checkBossRetry(t+first+10);
 s.stage=10;retreatBoss('defeated');
 return first===60000&&!before&&after&&bossRetryWait()===120000;`);
