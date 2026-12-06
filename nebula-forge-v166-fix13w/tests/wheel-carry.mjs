// Limited roulette missions last a whole season. A mission a knight finished before the server began counting
// activity (the 13w upgrade) must stay claimable after the first week, and only by what the stored record showed.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db),DAY=86400000;
let now=Date.UTC(2026,11,6,3);Date.now=()=>now;   // deploy day, 12:00 in Korea (a Sunday)
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const stored=owner=>JSON.parse(latest(owner).data);
const claim=(owner,source,id)=>request(owner,'POST',{source,id},{path:'/api/reward/claim',headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(latest(owner).revision)}});
const upload=(owner,state)=>{now+=6000;return request(owner,'POST',{baseRevision:latest(owner).revision,data:JSON.stringify(state)})};
const season='phoenix-202611';
function seed(owner,count={arena:4,kills:160,worldBoss:3}){
 const state=rankedAction(null,{action:'register',job:'warrior'},now).state;
 Object.assign(state,{stage:61,maxStage:61,campaignCleared:60,gems:8000,gold:150000,starIron:500,stones:5000,shards:1500,kills:5000});
 // Earned on 13v, not yet claimed: 4 arena duels and 160 kills of the limited roulette missions.
 Object.assign(state.costumeEvents[season].missions.count,count);
 db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner);
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(state),now-10000);
}
const play=async(owner,kills)=>{const s=stored(owner);s.kills+=kills;s.battleCount=(s.battleCount||0)+kills;s.gold+=kills*30;return upload(owner,s)};
// A: claimed in the week of the upgrade.
seed('early');assert.equal((await play('early',9)).status,200);
assert.equal((await claim('early','wheelMission','arena')).status,200,'claim in the upgrade week');
// B: the same record, claimed nine days later after ordinary play. Failed before the fix with 422.
seed('later');await play('later',9);
now+=9*DAY;for(let i=0;i<6;i++){now+=60000;await play('later',40)}
for(const id of ['arena','worldBoss','kills']){
 const r=await claim('later','wheelMission',id);assert.equal(r.status,200,id+' finished before the upgrade: '+r.status+' '+(r.body?.error||''));
}
assert.deepEqual(stored('later').costumeEvents[season].missions.claimed.sort(),['arena','kills','worldBoss']);
assert.equal((await claim('later','wheelMission','arena')).status>=400,true,'a mission pays once');
// C: only what the stored record showed is carried. One duel on record, four on the device a week later: refused.
seed('partial',{arena:1});await play('partial',9);
now+=9*DAY;{const s=stored('partial');s.costumeEvents[season].missions.count.arena=4;s.kills+=40;assert.equal((await upload('partial',s)).status,200)}
assert.equal((await claim('partial','wheelMission','arena')).status,422,'counts the device adds later are not carried');
// D: an account created after the upgrade carries nothing.
db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run('fresh','fresh','fresh');
{const s=rankedAction(null,{action:'register',job:'warrior'},now).state;s.costumeEvents[season].missions.count.arena=4;
 assert.equal((await request('fresh','POST',{baseRevision:0,data:JSON.stringify(s)})).status,200)}
assert.equal((await claim('fresh','wheelMission','arena')).status,422,'a new account carries nothing');
console.log('wheel-carry: ok');
