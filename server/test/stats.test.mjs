// The operator's play report against a real PostgreSQL, with accounts whose numbers are known.
//   PG_ADMIN=postgres://user:pass@127.0.0.1:5432/postgres node stats.test.mjs [game folder]
// (the role must be allowed to create databases; the test makes one and drops it). With a game folder, the report's
// list of main quests is checked against the game's own (web/game/game-core.js).
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import pg from '../host/node_modules/pg/lib/index.js';
import {migrate} from '../host/migrate.mjs';
import {report,text,MAIN_QUESTS} from '../host/stats.mjs';

const core=process.argv[2]&&path.join(process.argv[2],'web/game/game-core.js');
if(core&&existsSync(core)){
 const list=/const Q=\[(.*?)\];/.exec(readFileSync(core,'utf8'))?.[1]||'';
 assert.deepEqual([...list.matchAll(/\['([^']+)',\(\)=>/g)].map(match=>match[1]),MAIN_QUESTS,'the report names the quests as the game does');
}
const ADMIN=process.env.PG_ADMIN;
if(!ADMIN){console.log('SKIP play report: set PG_ADMIN to a PostgreSQL address to run it');process.exit(0)}
const admin=new pg.Client({connectionString:ADMIN});await admin.connect();
const name='stats_test_'+process.pid;
await admin.query(`CREATE DATABASE ${name} TEMPLATE template0 LC_COLLATE 'C'`);
const pool=new pg.Pool({connectionString:ADMIN.replace(/\/[^/]*$/,'/'+name),max:2});
let client=null;
try{
 await migrate(pool);
 client=await pool.connect();
 const q=(sql,args)=>client.query(sql,args);
 // Noon on 7 December in Korea.
 const now=Date.parse('2026-12-07T03:00:00Z');
 const players={
  // started 1 Dec, back the next day and three days later, then gone
  a:{first:'2026-12-01',days:['2026-12-01','2026-12-02','2026-12-04'],save:{maxStage:12,quest:6,classId:'archer'},
   limits:{activity:{days:{'2026-12-02':{t:600},'2026-12-04':{t:1200}}}}},
  b:{first:'2026-12-01',days:['2026-12-01'],save:{maxStage:3,quest:3,classId:'mage'}},
  // started 5 Dec and plays every day; today's play is not counted (the day is not over)
  c:{first:'2026-12-05',days:['2026-12-05','2026-12-06','2026-12-07'],save:{maxStage:45,quest:15,classId:'warrior'},
   limits:{activity:{days:{'2026-12-06':{t:1800},'2026-12-07':{t:9999}}}}},
  // started yesterday: its next day is today, not over yet, so it is not in the 1-day rate
  d:{first:'2026-12-06',days:['2026-12-06','2026-12-07'],save:{maxStage:1,quest:0},limits:'not json'},
  // was there before visits were recorded: not new, not in any start day
  e:{first:'2026-12-02',legacy:1,days:['2026-12-07'],save:'not json'},
  f:{first:'2026-12-07',days:['2026-12-07']}
 };
 for(const [id,p] of Object.entries(players)){
  const owner='fb:'+id;
  await q('INSERT INTO nicknames VALUES($1,$2,$3)',[owner,id,id]);
  await q('INSERT INTO player_visit_origin(owner,first_day,legacy) VALUES($1,$2,$3)',[owner,p.first,p.legacy||0]);
  for(const day of p.days)await q('INSERT INTO player_visits(owner,day) VALUES($1,$2)',[owner,day]);
  if(p.save)await q('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES($1,1,$2,$3)',[owner,typeof p.save==='string'?p.save:JSON.stringify(p.save),now]);
  if(p.limits)await q('INSERT INTO player_limits(owner,state,updated_at) VALUES($1,$2,$3)',[owner,typeof p.limits==='string'?p.limits:JSON.stringify(p.limits),now]);
 }
 // A page of two rows makes the report read the tables in several pages.
 const r=await report(client,{now,batch:2});
 assert.equal(r.today,'2026-12-07');
 assert.deepEqual(r.visits,{today:4,yesterday:2,average7:1,new:{today:1,days7:5,days30:5},total:6});
 assert.deepEqual(r.returns.d1,{started:3,returned:2,rate:66.7},'1 Dec (a back, b not) and 5 Dec (c back); 6 Dec waits for today to end');
 assert.deepEqual(r.returns.d3,{started:2,returned:1,rate:50});
 assert.deepEqual(r.returns.d7,{started:0,returned:0,rate:null},'no start day is seven whole days old');
 assert.deepEqual(r.cohorts,[
  {day:'2026-12-01',started:2,d1:50,d3:50,d7:null},
  {day:'2026-12-05',started:1,d1:100,d3:null,d7:null},
  {day:'2026-12-06',started:1,d1:null,d3:null,d7:null}]);
 assert.deepEqual(r.play,{minutesPerDay:20,accountDays:3},'(600+1200+1800)/3 seconds');
 const p=r.progress;
 assert.equal(p.active.players,2);assert.equal(p.away.players,2);assert.equal(p.unreadable,1);
 assert.deepEqual(p.active.stages.filter(row=>row.players).map(row=>[row.stages,row.players]),[['1-5',1],['41-60',1]]);
 assert.deepEqual(p.away.stages.filter(row=>row.players).map(row=>[row.stages,row.players]),[['1-5',1],['11-20',1]]);
 assert.deepEqual(p.away.quests,[{step:3,quest:'STAGE 5 도달',players:1,rate:50},{step:6,quest:'STAGE 10 도달',players:1,rate:50}]);
 assert.deepEqual(p.classes,{archer:1,mage:1,warrior:1,none:1});
 const printed=text(r);
 assert.match(printed,/오늘 4명 · 어제 2명/);assert.match(printed,/1일 뒤 66\.7% \(2\/3\)/);assert.match(printed,/4번 STAGE 5 도달/);
 assert.doesNotMatch(printed,/fb:/,'no account id is printed');
 // An empty database gives a report too.
 await q('DELETE FROM player_saves');await q('DELETE FROM player_limits');await q('DELETE FROM player_visits');await q('DELETE FROM player_visit_origin');
 const empty=await report(client,{now});
 assert.equal(empty.returns.d1.rate,null);assert.equal(empty.play.minutesPerDay,null);
 assert.ok(text(empty).includes('지난 7일 기록 없음'));
 console.log('PASS play report: visits, return rates by start day, play time, where players stop, empty database');
}finally{
 client?.release();await pool.end();
 await admin.query(`DROP DATABASE ${name}`);await admin.end();
}
