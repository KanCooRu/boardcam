// Early pace and the launch gift: stages 11-49 are gentler and stage 50 onward is unchanged; the launch mail and
// the launch code pay once per account, only inside the launch window and only to a knight with a job. The server
// checks run on SQLite with the production migrations through the real reward route.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';
const require=createRequire(import.meta.url);
const {run}=require('./harness.cjs');
function check(label,code){assert.equal(run('(()=>{'+code+'})()'),true,label);console.log('PASS',label)}

check('stages 11-49 are gentler, the first ten and stage 50 onward are unchanged',`
 const old=st=>campaignEnemyHp(st,NORMAL_HP_ANCHORS);
 for(const st of [1,5,9,10])if(campaignEnemyHp(st)!==old(st))return false;
 for(const st of [11,15,19,20,25,30,35,40,45,49])if(!(campaignEnemyHp(st)<old(st)))return false;
 for(const st of [50,55,60,75,100])if(campaignEnemyHp(st)!==old(st))return false;
 for(let st=2;st<=60;st++)if(st%10&&(st-1)%10&&campaignEnemyHp(st)<campaignEnemyHp(st-1))return false;
 const oldAttack=st=>Math.ceil(6*Math.pow(baselineMonsterHp(st,NORMAL_HP_ANCHORS)/65,.44))*MONSTER_DIFFICULTY;
 return campaignEnemyAttack(19)<oldAttack(19)&&campaignEnemyAttack(60)===oldAttack(60);`);
check('the launch mail shows only inside the window',`
 const real=Date.now;s=starter();chooseClass('warrior');
 const at=t=>{Date.now=()=>t;return mailDefs().some(m=>m.id==='launch-gift')};
 const r=[at(LAUNCH_WINDOW.from-1),at(LAUNCH_WINDOW.from),at(LAUNCH_WINDOW.until-1),at(LAUNCH_WINDOW.until)];Date.now=real;
 return JSON.stringify(r)==='[false,true,true,false]';`);
check('the launch code works only inside the window and goes to the mailbox once',`
 const real=Date.now;s=starter();chooseClass('warrior');save=()=>{};
 Date.now=()=>LAUNCH_WINDOW.from-1;const early=redeemRewardCode('starheir');
 Date.now=()=>LAUNCH_WINDOW.until;const late=redeemRewardCode('STARHEIR');
 Date.now=()=>LAUNCH_WINDOW.from+1000;const ok=redeemRewardCode('STAR-HEIR'),again=redeemRewardCode('STARHEIR');
 const shown=mailDefs().some(m=>m.coupon==='launch-starheir');Date.now=real;
 return /아직/.test(early)&&/끝난/.test(late)&&ok.mailed===true&&/이미/.test(again)&&shown;`);

const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db);
const FROM=Date.UTC(2026,11,7,15),UNTIL=Date.UTC(2027,2,31,15);
let now=FROM+3600000;Date.now=()=>now;
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const stored=owner=>JSON.parse(latest(owner).data);
const claim=(owner,source,id)=>request(owner,'POST',{source,id},{path:'/api/reward/claim',
 headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(latest(owner).revision)}});
function seed(owner){
 const state=rankedAction(null,{action:'register',job:'warrior'},now).state;
 db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner);
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(state),now-10000);
}
seed('k1');
{
 const before=stored('k1');
 let r=await claim('k1','mail','launch-gift');
 assert.equal(r.status,200,'launch mail '+r.status+' '+(r.body?.error||''));
 const after=stored('k1');
 assert.equal(after.gold-before.gold,30000);assert.equal(after.ore-before.ore,300);
 assert.equal(after.stones-before.stones,300);assert.equal(after.gems-before.gems,1500);
 r=await claim('k1','mail','launch-gift');
 assert.notEqual(r.status,200,'the launch mail pays once');
 assert.equal(stored('k1').gems,after.gems);
 // An upload that clears the mail's claimed mark does not open it again.
 const state=stored('k1');delete state.mailbox['launch-gift'];now+=6000;
 await request('k1','POST',{baseRevision:latest('k1').revision,data:JSON.stringify(state)});
 now+=6000;r=await claim('k1','mail','launch-gift');
 assert.notEqual(r.status,200,'a reset mailbox cannot claim again');
 assert.equal(stored('k1').gems,after.gems);
 console.log('PASS the server pays the launch mail once per account');
}
{
 let r=await claim('k1','coupon','launch-starheir');
 assert.equal(r.status,200,'launch code '+r.status+' '+(r.body?.error||''));
 const gems=stored('k1').gems;
 r=await claim('k1','coupon','launch-starheir');
 assert.notEqual(r.status,200,'the launch code pays once');
 assert.equal(stored('k1').gems,gems);
 console.log('PASS the server pays the launch code once per account');
}
{
 seed('k2');now=UNTIL+1000;
 let r=await claim('k2','mail','launch-gift');
 assert.equal(r.status,422,'after the window the mail is closed: '+r.status);assert.match(r.body.error,/기간/);
 r=await claim('k2','coupon','launch-starheir');
 assert.notEqual(r.status,200,'after the window the code is closed');
 now=FROM-60000;seed('k3');
 r=await claim('k3','mail','launch-gift');
 assert.notEqual(r.status,200,'before the window the mail is closed');
 console.log('PASS the server refuses the launch gift outside the window');
}
{
 now=FROM+7200000;
 const state=rankedAction(null,{action:'register',job:'warrior'},now).state;state.classId='';
 db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run('k4','k4','k4');
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run('k4',1,JSON.stringify(state),now-10000);
 const r=await claim('k4','mail','launch-gift');
 assert.equal(r.status,422,'a knight without a job cannot take the launch mail: '+r.status);assert.match(r.body.error,/직업/);
 console.log('PASS the launch mail needs a chosen job');
}
