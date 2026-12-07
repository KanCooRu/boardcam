// The gear path card lists the four sources of armour and weapons in the order they open, says where each is worn,
// and only offers "가 보기" for steps that are open.
const assert=require('node:assert/strict');
const {run}=require('./harness.cjs');
function check(label,code){assert.equal(run('(()=>{'+code+'})()'),true,label);console.log('PASS',label)}
check('a new character sees step 1 open and the rest with their stage',`
 s.maxStage=10;const html=gearPathPopup();
 return (html.match(/<li class="open"/g)||[]).length===1&&(html.match(/<li class="locked"/g)||[]).length===3&&
  html.includes('STAGE 60 클리어 시 열림')&&html.includes('STAGE 60·70·80 클리어 시 열림')&&html.includes('STAGE 90 · Lv.30 · 모루 Lv.7 시 열림');`);
check('after stage 60 the expedition and material steps open and link to their screens',`
 s.maxStage=200;const html=gearPathPopup();
 return html.includes("navigate('dungeon','expedition')")&&html.includes("navigate('forge','weapon')")&&(html.match(/<li class="open"/g)||[]).length>=3;`);
check('every forge tab shows the gear path link; tab names say armour or weapon',`
 s.maxStage=10;const labels=SCREEN_TABS.forge.map(([,n])=>n).join('|');
 if(labels!=='방어구 제작|무기 대장간|명장 방어구')return false;
 for(const t of ['craft','weapon','masterwork']){screenTab=t;smithMode='home';if(!forgeScreen().includes("openMenu('gearPath')"))return false}
 return EXTRA_POPUPS.gearPath[0]==='장비 성장 순서';`);
