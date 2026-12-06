// The operator's account tool against a real PostgreSQL: find, export, close, put a kept save back, delete.
//   PG_ADMIN=postgres://user:pass@127.0.0.1:5432/postgres node account.test.mjs
// (the role must be allowed to create databases; the test makes one and drops it)
import assert from 'node:assert/strict';
import pg from '../host/node_modules/pg/lib/index.js';
import {migrate} from '../host/migrate.mjs';
import {find,show,exportAccount,ban,unban,saves,restoreSave,deleteAccount} from '../host/account.mjs';
const ADMIN=process.env.PG_ADMIN;
if(!ADMIN){console.log('SKIP account tool: set PG_ADMIN to a PostgreSQL address to run it');process.exit(0)}
const admin=new pg.Client({connectionString:ADMIN});await admin.connect();
const name='account_test_'+process.pid;
await admin.query(`CREATE DATABASE ${name} TEMPLATE template0 LC_COLLATE 'C'`);
const pool=new pg.Pool({connectionString:ADMIN.replace(/\/[^/]*$/,'/'+name),max:2});
let client=null;
try{
 const applied=await migrate(pool);
 assert.ok(applied.includes('9001_host_bans.sql'),'the ban list is part of the schema');
 assert.deepEqual(await migrate(pool),[],'applying the schema twice changes nothing');
 client=await pool.connect();
 const q=(sql,args)=>client.query(sql,args);
 const count=async(table,where,args)=>Number((await q(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`,args)).rows[0].n);
 const now=Date.now();
 for(const [owner,nick] of [['fb:alice','별빛 기사'],['fb:bob','Bob'],['fb:carol','Carol']])await q('INSERT INTO nicknames VALUES($1,$2,$3)',[owner,nick.toLowerCase(),nick]);
 await q(`INSERT INTO chat_guilds(guild_key,name,founder,xp) VALUES('g1','Guild',$1,500)`,['fb:alice']);
 await q(`INSERT INTO chat_members(owner,guild_key,role,contribution,joined_at,left_at) VALUES('fb:alice','g1','leader',10,1,0),('fb:bob','g1','member',5,2,0),('fb:carol','g1','officer',5,3,0)`);
 await q(`INSERT INTO chat_messages(channel,sender,recipient,guild_key,nonce,body,portrait,sent_at) VALUES
  ('world','fb:alice',NULL,NULL,'n1','hello',0,$1),('whisper','fb:bob','fb:alice',NULL,'n2','psst',0,$1),('world','fb:bob',NULL,NULL,'n3','bob here',0,$1)`,[now]);
 const ids=(await q('SELECT id,sender FROM chat_messages ORDER BY id')).rows;
 await q(`INSERT INTO chat_reports(message_id,reporter,reason,status,created_at) VALUES($1,'fb:bob','abuse','pending',$3),($2,'fb:alice','spam','pending',$3)`,[ids[0].id,ids[2].id,now]);
 await q(`INSERT INTO chat_blocks(owner,blocked) VALUES('fb:bob','fb:alice'),('fb:alice','fb:carol')`);
 await q(`INSERT INTO player_saves(owner,revision,data,updated_at) VALUES('fb:alice',7,'{"v":7}',$1),('fb:bob',2,'{"v":2}',$1)`,[now]);
 await q(`INSERT INTO player_save_history(owner,revision,data,saved_at) VALUES('fb:alice',5,'{"v":5}',$1),('fb:alice',7,'{"v":7}',$2)`,[now-86400000,now]);
 await q(`INSERT INTO player_limits(owner,state,updated_at) VALUES('fb:alice','{}',$1)`,[now]);
 await q(`INSERT INTO nickname_changes(owner,window_at,changes) VALUES('fb:alice',$1,1)`,[now]);
 await q(`INSERT INTO player_visits(owner,day) VALUES('fb:alice',20000)`);

 assert.deepEqual((await find(client,'별빛기사')).map(row=>row.owner),['fb:alice'],'a name is found without its spaces');
 assert.deepEqual(await find(client,'nobody'),[]);
 const card=await show(client,'fb:alice');
 assert.equal(card.name,'별빛 기사');assert.equal(card.save.revision,7);assert.equal(card.banned,false);
 const all=await exportAccount(client,'fb:alice');
 assert.equal(all.tables.player_saves[0].data,'{"v":7}');
 assert.equal(all.tables['chat_messages.sender'].length,1);assert.equal(all.tables['chat_messages.recipient'].length,1);
 assert.ok(!JSON.stringify(all).includes('bob here'),'another player\'s public message is not part of the export');

 await ban(client,'fb:alice','test');assert.equal((await show(client,'fb:alice')).banned,true);
 await ban(client,'fb:alice','again');assert.equal(await unban(client,'fb:alice'),1);assert.equal(await unban(client,'fb:alice'),0);

 assert.deepEqual((await saves(client,'fb:alice')).kept.map(row=>row.revision),[7,5]);
 await assert.rejects(restoreSave(client,'fb:alice',6),/no kept save/);
 assert.equal(await restoreSave(client,'fb:alice',5),8);
 assert.deepEqual((await q(`SELECT revision,data FROM player_saves WHERE owner='fb:alice'`)).rows[0],{revision:8,data:'{"v":5}'});
 assert.deepEqual((await saves(client,'fb:alice')).kept.map(row=>row.revision),[8,7,5],'the version put back is itself kept');

 const removed=await deleteAccount(client,'fb:alice');
 assert.equal(removed['guild handed to'],'fb:carol','the guild goes to its longest-serving 운영진');
 assert.equal((await q(`SELECT role FROM chat_members WHERE owner='fb:carol'`)).rows[0].role,'leader');
 assert.equal((await q(`SELECT founder FROM chat_guilds WHERE guild_key='g1'`)).rows[0].founder,null);
 for(const [table,where] of [['nicknames','owner=$1'],['chat_members','owner=$1'],['chat_messages','sender=$1 OR recipient=$1'],['chat_reports','reporter=$1'],
  ['chat_blocks','owner=$1 OR blocked=$1'],['player_saves','owner=$1'],['player_save_history','owner=$1'],['player_limits','owner=$1'],['nickname_changes','owner=$1'],['player_visits','owner=$1']])
  assert.equal(await count(table,where,['fb:alice']),0,table+' keeps nothing of a deleted account');
 assert.equal(await count('chat_reports','TRUE'),0,'reports about the deleted messages went with them');
 assert.equal(await count('chat_messages',`sender='fb:bob'`),1,'other players keep their own messages');
 assert.equal(await count('player_saves',`owner='fb:bob'`),1);assert.equal(await count('chat_members','guild_key=$1',['g1']),2);
 assert.deepEqual(await deleteAccount(client,'fb:alice'),{},'deleting twice is harmless');
 // The name is free again.
 await q('INSERT INTO nicknames VALUES($1,$2,$3)',['fb:dave','별빛 기사','별빛 기사']);
 console.log('PASS account tool: find, export, close and reopen, put a kept save back, delete with guild hand-over');
}finally{
 client?.release();
 await pool.end();
 await admin.query('DROP DATABASE IF EXISTS '+name).catch(()=>{});
 await admin.end();
}
