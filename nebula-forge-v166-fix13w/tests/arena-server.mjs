import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests,expectStatus} from './save-worker-fixture.mjs';

// The arena is settled on the server: entries, rewards, rating and record. The device only shows the receipt.
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
const dir=new URL('../drizzle/',import.meta.url);
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db),me='arena-a';
let now=Date.UTC(2026,10,24,11);Date.now=()=>now;
for(const [owner,name,job] of [[me,'은별','archer'],['arena-b','단풍','warrior']]){
 db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,name,name);
 await expectStatus(200,request(owner,'POST',{action:'register',job},{path:'/api/ranked-progress'}));
}
const start=rankedAction(null,{action:'register',job:'archer'},now).state;
Object.assign(start,{stage:60,maxStage:60,campaignCleared:59,arenaPass:0,gold:5000,stones:100});
for(const table of ['player_saves','player_save_history'])
 db.prepare(`INSERT INTO ${table}(owner,revision,data,${table==='player_saves'?'updated_at':'saved_at'}) VALUES(?,?,?,?)`).run(me,1,JSON.stringify(start),now-10000);
// The opponent fights with the character of its own stored save (a knight who has reached the arena, stage 40).
db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run('arena-b',1,
 JSON.stringify(Object.assign(rankedAction(null,{action:'register',job:'warrior'},now).state,{stage:41,maxStage:41,campaignCleared:40})),now-10000);
const latest=()=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(me);
const stored=()=>JSON.parse(latest().data);
const duel=(id=crypto.randomUUID(),body={name:'단풍',skills:[]})=>
 request(me,'POST',body,{path:'/api/arena/duel',headers:{'X-Nebula-Request-Id':id,'If-Match':String(latest().revision)}});

// One duel: the server spends the free entry, pays from its own replay and keeps the record in its ledger.
const first=crypto.randomUUID(),{body}=await expectStatus(200,duel(first));
let state=JSON.parse(body.data),o=state.onlineTest,r=body.result;
const prize=r.won?{gold:1000,stones:10,coins:20,rating:1020}:{gold:100,stones:0,coins:10,rating:990};
assert.equal(state.economyClaims.arena.claims.free,1);assert.equal(o.daily.arena,1);assert.equal(r.free,4);
assert.equal(state.gold,start.gold+prize.gold);assert.equal(state.stones,start.stones+prize.stones);assert.equal(o.arenaCoins,prize.coins);
assert.deepEqual(state.economyClaims.arenaRecord,{wins:r.won?1:0,losses:r.won?0:1,rating:prize.rating});
assert(o.lastResult.kind==='arena'&&o.lastResult.won===r.won&&o.lastResult.events.length>0&&o.lastResult.duration<=60000&&o.lastResult.name==='단풍');
// The receipt carries the seed and both sheets; the client rules replay them to the same timeline.
{const {run}=createRequire(import.meta.url)('./harness.cjs');
 const replay=JSON.parse(run(`JSON.stringify(simulateArena(${JSON.stringify(r.sheets[0])},${JSON.stringify(r.sheets[1])},${r.seed}))`));
 for(const key of ['won','duration','playerMax','enemyMax','moves','events','stats'])assert.deepEqual(replay[key],o.lastResult[key],key);}
console.log('PASS the server spends the entry, pays from its own replay and records the result');

// The same request settles once.
const revision=latest().revision,again=await expectStatus(200,duel(first));
assert.equal(latest().revision,revision);assert.deepEqual(again.body.result,r);assert.equal(stored().gold,state.gold);
assert.equal(stored().economyClaims.arena.claims.free,1);
console.log('PASS a resent duel request returns its first receipt and pays nothing more');

// Five free duels a day; a sixth is refused without an arena pass.
for(let i=2;i<=5;i++)await expectStatus(200,duel());
state=stored();assert.equal(state.economyClaims.arena.claims.free,5);
const record=state.economyClaims.arenaRecord;assert.equal(record.wins+record.losses,5);
const before=latest();
const refused=await expectStatus(422,duel());assert.match(refused.body.error,/입장/);
assert.deepEqual(latest(),before);
console.log('PASS a sixth duel in one day is refused by the server');

// A device save cannot restore entries, rewrite the record or add arena coins.
now+=60000;const forgedLedger=stored();forgedLedger.economyClaims.arena.claims.free=0;forgedLedger.economyClaims.arenaRecord.rating=99999;
await expectStatus(409,request(me,'POST',{baseRevision:before.revision,data:JSON.stringify(forgedLedger)}));
now+=60000;const forged=stored();Object.assign(forged.onlineTest,{rating:99999,wins:999,losses:0,arenaCoins:forged.onlineTest.arenaCoins+5000});forged.onlineTest.daily.arena=0;
await expectStatus(200,request(me,'POST',{baseRevision:before.revision,data:JSON.stringify(forged)}));
state=stored();
assert.equal(state.onlineTest.arenaCoins,JSON.parse(before.data).onlineTest.arenaCoins);
assert.deepEqual(state.economyClaims.arenaRecord,record);assert.equal(state.economyClaims.arena.claims.free,5);
await expectStatus(422,duel());
// A pass bought for the day admits one more duel; its rating moves from the server's record, not the device's.
const withPass=stored();withPass.arenaPass=1;
db.prepare('UPDATE player_saves SET data=? WHERE owner=?').run(JSON.stringify(withPass),me);
const extra=await expectStatus(200,duel());state=JSON.parse(extra.body.data);
assert.equal(state.arenaPass,0);assert.equal(state.economyClaims.arena.claims.passes,1);
assert.equal(state.economyClaims.arenaRecord.rating,Math.max(0,record.rating+(extra.body.result.won?20:-10)));
assert.equal(state.onlineTest.rating,state.economyClaims.arenaRecord.rating);
console.log('PASS forged entries, record and arena coins in a device save are not accepted');

// The count renews with the haven day (09:00 KST); unknown opponents and malformed picks are refused.
now+=86400000;
const next=await expectStatus(200,duel());assert.equal(JSON.parse(next.body.data).economyClaims.arena.claims.free,1);
await expectStatus(404,duel(undefined,{name:'없는기사',skills:[]}));
await expectStatus(400,duel(undefined,{name:'단풍',skills:[1,1]}));
await expectStatus(400,duel(undefined,{name:'단풍',skills:[],gold:999}));
console.log('PASS entries renew with the day; unknown opponents and malformed requests are refused');

// The duel wears the companion of the arena preset when the verified sheet owns it.
{const sheetOf=owner=>JSON.parse(db.prepare('SELECT sheet FROM ranked_progress WHERE owner=?').get(owner).sheet);
 const sheet=sheetOf(me);sheet.state.pets={2:20};sheet.state.activePet=-1;
 const enemy=rankedAction(sheetOf('arena-b'),{action:'socialFighter'}).arena;
 const hp=pet=>rankedAction(JSON.parse(JSON.stringify(sheet)),{action:'socialDuel',enemy,skills:[],pet,seed:7},now).sheets[0].fighter.hp;
 assert(hp(2)>hp(-1)&&hp(5)===hp(-1)&&hp(undefined)===hp(-1));
 await expectStatus(200,duel(undefined,{name:'단풍',skills:[],pet:2}));
 console.log('PASS the arena sheet wears the companion of the arena preset');}
