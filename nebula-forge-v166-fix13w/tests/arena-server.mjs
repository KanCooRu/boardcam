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

// The board follows the ledger in the same write: one row a knight, one log line a settled duel (the resent
// request and the refused sixth duel wrote nothing), and the arena screen reads all of it in one answer.
{const board=owner=>request(owner,'GET',undefined,{path:'/api/community/arena'});
 assert.deepEqual({...db.prepare('SELECT rating,wins,losses FROM arena_ratings WHERE owner=?').get(me)},{rating:record.rating,wins:record.wins,losses:record.losses});
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM arena_results WHERE owner=?').get(me).n,5);
 const mine=(await expectStatus(200,board(me))).body;
 assert.deepEqual(mine.me,{place:1,rating:record.rating,wins:record.wins,losses:record.losses,power:mine.me.power});
 assert.deepEqual(mine.board.map(row=>[row.place,row.name,row.rating,row.mine]),[[1,'은별',record.rating,1]]);
 assert.equal(mine.total,1);assert.equal(mine.log.length,5);
 assert(mine.log.every(line=>line.name==='단풍'&&typeof line.won==='boolean'&&Number.isSafeInteger(line.change)&&line.at>0));
 assert.equal(mine.log.reduce((sum,line)=>sum+line.change,1000),record.rating);
 // (Opponents are listed by verified stage; tests/community.mjs covers who is offered.)
 assert(Array.isArray(mine.rows));
 // A knight who has not fought is shown the starting rating and no place, and gets no row for asking.
 const theirs=(await expectStatus(200,board('arena-b'))).body;
 assert.deepEqual([theirs.me.place,theirs.me.rating,theirs.me.wins,theirs.log.length],[null,1000,0,0]);
 assert.deepEqual(theirs.board.map(row=>[row.name,row.mine]),[['은별',0]]);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM arena_ratings').get().n,1);
 // A knight who fought before the board existed is entered from the ledger of the stored save, once.
 db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run('arena-c','구름','구름');
 await expectStatus(200,request('arena-c','POST',{action:'register',job:'mage'},{path:'/api/ranked-progress'}));
 const old=Object.assign(rankedAction(null,{action:'register',job:'mage'},now).state,{stage:50,maxStage:50,campaignCleared:49});
 old.economyClaims={...old.economyClaims,arenaRecord:{wins:9,losses:2,rating:1160}};
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run('arena-c',1,JSON.stringify(old),now-10000);
 const veteran=(await expectStatus(200,board('arena-c'))).body;
 assert.deepEqual([veteran.me.rating,veteran.me.wins,veteran.me.losses],[1160,9,2]);
 assert.equal(veteran.me.place,1160>record.rating?1:2);
 assert.deepEqual(veteran.board.map(row=>row.name).sort(),['구름','은별']);
 await board('arena-c');assert.equal(db.prepare('SELECT COUNT(*) AS n FROM arena_ratings').get().n,2);
 // "다른 상대": later pages offer the next nearest knights; a page outside the range reads as the first.
 assert.deepEqual((await expectStatus(200,request(me,'GET',undefined,{path:'/api/community/arena?page=1'}))).body.rows,[]);
 assert.equal((await expectStatus(200,request(me,'GET',undefined,{path:'/api/community/arena?page=99'}))).body.page,0);
 db.prepare('DELETE FROM arena_ratings WHERE owner=?').run('arena-c');db.prepare('DELETE FROM player_saves WHERE owner=?').run('arena-c');
 db.prepare('DELETE FROM ranked_progress WHERE owner=?').run('arena-c');db.prepare('DELETE FROM raid_profiles WHERE owner=?').run('arena-c');db.prepare('DELETE FROM nicknames WHERE owner=?').run('arena-c');
 console.log('PASS the arena board, the own place, the opponents and the duel log come from the server in one answer');}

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

// A knight keeps the latest twenty duels: older lines leave as new ones arrive.
{for(let i=0;i<30;i++)db.prepare('INSERT INTO arena_results(owner,id,opponent,at,result) VALUES(?,?,?,?,?)').run(me,'old-'+i,'arena-b',now-86400000*3-i,'{"won":true,"change":20,"rating":1000}');
 await expectStatus(200,duel());
 const kept=db.prepare('SELECT id FROM arena_results WHERE owner=? ORDER BY at DESC').all(me);
 assert.equal(kept.length,20);assert(!kept[0].id.startsWith('old-'));
 console.log('PASS the duel log keeps a knight\'s latest twenty duels');}

// The duel wears the companion of the arena preset when the verified sheet owns it.
{const sheetOf=owner=>JSON.parse(db.prepare('SELECT sheet FROM ranked_progress WHERE owner=?').get(owner).sheet);
 const sheet=sheetOf(me);sheet.state.pets={2:20};sheet.state.activePet=-1;
 const enemy=rankedAction(sheetOf('arena-b'),{action:'socialFighter'}).arena;
 const hp=pet=>rankedAction(JSON.parse(JSON.stringify(sheet)),{action:'socialDuel',enemy,skills:[],pet,seed:7},now).sheets[0].fighter.hp;
 assert(hp(2)>hp(-1)&&hp(5)===hp(-1)&&hp(undefined)===hp(-1));
 await expectStatus(200,duel(undefined,{name:'단풍',skills:[],pet:2}));
 console.log('PASS the arena sheet wears the companion of the arena preset');}
