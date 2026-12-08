// Job change: records stay, skins move to the new job at the same grade with their stars and copies, the job's own
// weapon and skills follow the job, and a signed-in knight changes job only through the server's rule (one change a
// minute). The device's 5-second change window is checked in the browser.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';
const require=createRequire(import.meta.url);
const {run}=require('./harness.cjs');
function check(label,code){assert.equal(run('(()=>{'+code+'})()'),true,label);console.log('PASS',label)}

const knight=`s=starter();chooseClass('warrior');s.level=40;s.maxStage=60;s.campaignCleared=59;s.gold=12345;
 const W=classIndex('warrior')*OUTFIT_STRIDE,M=classIndex('mage')*OUTFIT_STRIDE;
 s.costumes=[W,W+1,W+3];s.skinUpgrades={[W+3]:4};s.skinCopies={[W+3]:2,[W+1]:1};s.wear=W+3;rememberClass();`;
check('records stay and every skin moves to the mage at the same grade, stars and copies',knight+`
 const gear=JSON.stringify(s.gear),stats=JSON.stringify(s.stats);
 const r=changeClassRule(s,{job:'mage'},1e12);
 return r.to==='mage'&&s.classId==='mage'&&s.level===40&&s.maxStage===60&&s.gold===12345&&JSON.stringify(s.gear)===gear&&JSON.stringify(s.stats)===stats&&
  JSON.stringify(s.costumes)===JSON.stringify([M,M+1,M+3])&&s.skinUpgrades[M+3]===4&&s.skinCopies[M+3]===2&&s.skinCopies[M+1]===1&&
  !(W+3 in s.skinUpgrades)&&s.wear===M+3&&s.skills[classIndex('mage')*4]===1&&s.classChangedAt===1e12;`);
check('the skin effect of a grade does not change except for the job affinity of that grade',knight+`
 const before=Object.keys(holdingOutfitStats()).length;changeClassRule(s,{job:'mage'},1e12);
 return Object.keys(holdingOutfitStats()).length>=before-1&&costumeBonus('attack')>0;`);
check('a limited skin moves with the knight, worn and upgraded',knight+`
 const id=Object.keys(s.costumeEvents)[0];s.costumeEvents[id].classes.warrior.owned=true;s.eventWear.warrior=id;s.skinUpgrades['warrior:'+id]=3;
 changeClassRule(s,{job:'archer'},1e12);
 return s.costumeEvents[id].classes.archer.owned&&!s.costumeEvents[id].classes.warrior.owned&&s.eventWear.archer===id&&!s.eventWear.warrior&&s.skinUpgrades['archer:'+id]===3;`);
check('the old job keeps its weapon, skills and loadout for the way back',knight+`
 s.weapons.warrior.plus=9;s.skills[1]=5;s.slots=[0,1,-1,-1];rememberClass();
 changeClassRule(s,{job:'mage'},1e12);const mageWeapon=s.weapons.mage.plus;
 changeClassRule(s,{job:'warrior'},1e12+60000);
 return mageWeapon===0&&s.weapons.warrior.plus===9&&s.skills[1]===5&&s.slots[0]===0&&s.slots[1]===1&&s.wear===W+3&&s.costumes.includes(W+3);`);
check('a grade the new job already holds stays where it is, nothing is merged away',knight+`
 s.costumes=[W,W+3,M+3];s.skinUpgrades={[W+3]:2,[M+3]:5};changeClassRule(s,{job:'mage'},1e12);
 return s.costumes.includes(W+3)&&s.costumes.includes(M+3)&&s.skinUpgrades[W+3]===2&&s.skinUpgrades[M+3]===5;`);
check('one change a minute, the same job and an unknown job are refused',knight+`
 changeClassRule(s,{job:'mage'},1e12);const fail=f=>{try{f();return false}catch(e){return /[가-힣]/.test(e.message)}};
 return fail(()=>changeClassRule(s,{job:'archer'},1e12+59000))&&fail(()=>changeClassRule(s,{job:'mage'},1e12+61000))&&
  fail(()=>changeClassRule(s,{job:'knight'},1e12+61000))&&changeClassRule(s,{job:'archer'},1e12+60000).to==='archer';`);
check('the change time survives the save and a knight with no job has none',knight+`
 changeClassRule(s,{job:'mage'},1e12);const back=migrate(JSON.parse(JSON.stringify(s)));
 return back.classChangedAt===1e12&&migrate(JSON.parse(JSON.stringify(starter()))).classChangedAt===0;`);
check('the 직업 tab shows every job and another job has the 직업 변경 button',`
 s=starter();chooseClass('warrior');screenTab='class';classPreview='warrior';let html=characterScreen();
 const now=html.includes('class-change-selector')&&html.includes('현재')&&!html.includes('class-change-open');
 classPreview='paladin';html=characterScreen();
 return now&&html.includes('class-change-open')&&html.includes('성기사로 직업 변경');`);

// The server: the job changes through its rule and the ranking board follows; an upload cannot change the job.
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db);
let now=Date.UTC(2026,10,24,3);Date.now=()=>now;
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const stored=owner=>JSON.parse(latest(owner).data);
const change=(owner,job)=>request(owner,'POST',{job},{path:'/api/class/change',
 headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(latest(owner).revision)}});
db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run('k1','k1','k1');
let r=await request('k1','POST',{baseRevision:0,data:JSON.stringify(rankedAction(null,{action:'register',job:'warrior'},now).state)});
assert.equal(r.status,200,'first record');
db.prepare("INSERT INTO ranked_progress(owner,job,power,current_power,sheet,last_action_at) VALUES('k1','warrior',100,100,'{}',0)").run();
// A device that writes another job into its save is not believed.
{
 const state=stored('k1');state.classId='mage';now+=6000;
 r=await request('k1','POST',{baseRevision:latest('k1').revision,data:JSON.stringify(state)});
 assert.equal(stored('k1').classId,'warrior','an upload cannot change the job ('+r.status+')');
 console.log('PASS an uploaded save cannot change the job');
}
// The change time cannot be rewound by an upload either.
r=await change('k1','mage');
assert.equal(r.status,200,'change '+r.status+' '+(r.body?.error||''));
assert.equal(stored('k1').classId,'mage');
assert.equal(db.prepare("SELECT job FROM ranked_progress WHERE owner='k1'").get().job,'mage');
console.log('PASS the server changes the job and the ranking board shows the new one');
{
 const state=stored('k1');state.classChangedAt=1;now+=6000;
 await request('k1','POST',{baseRevision:latest('k1').revision,data:JSON.stringify(state)});
 assert.equal(stored('k1').classChangedAt>1,true,'an upload cannot rewind the change time');
}
now+=10000;r=await change('k1','archer');
assert.equal(r.status,422,'a second change within the minute is refused: '+r.status);
assert.match(r.body.error,/초 뒤에 다시/);
assert.equal(stored('k1').classId,'mage');
now+=60000;r=await change('k1','archer');
assert.equal(r.status,200,'after a minute: '+r.status);
assert.equal(stored('k1').classId,'archer');
r=await change('k1','archer');
assert.equal(r.status,422,'the same job is refused: '+r.status);
r=await request('k1','POST',{job:'mage',extra:1},{path:'/api/class/change',headers:{'If-Match':String(latest('k1').revision)}});
assert.equal(r.status,400,'extra fields are refused');
console.log('PASS one change a minute on the server, and malformed requests are refused');
