import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker from '../dist/server/index.js';
import {rankedAction} from '../dist/server/rank-simulation.js';
const sql=new DatabaseSync(':memory:'),dir=new URL('../drizzle/',import.meta.url);
for(const name of readdirSync(dir).filter(n=>n.endsWith('.sql')).sort())sql.exec(readFileSync(new URL(name,dir),'utf8'));
const env={DB:{batch(sts){sql.exec('BEGIN');try{const result=sts.map(st=>st.all());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}},
 prepare(q){const st=sql.prepare(q);return {bind(...a){return {first:()=>st.get(...a),all:()=>({results:st.all(...a)}),run:()=>st.run(...a)}}}}}};
let now=1795010000000;Date.now=()=>now;
async function api(actor,path,data,status=200) {
 const headers={'Content-Type':'application/json'};if(actor)headers['oai-authenticated-user-id']=actor;
 const response=await worker.fetch(new Request('https://game.example/api/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined}),env);
 const value=await response.json();assert.equal(response.status,status,path+' '+JSON.stringify(value));return value;
}
for(const [id,name] of [['a','은별'],['b','단풍'],['c','구름']])await api(id,'nickname',{action:'claim',name});
const guild=(actor,action,name)=>api(actor,'chat/guild',{action,name});
const say=(actor,channel,text,fields={},status=200)=>{now+=1100;return api(actor,'chat',{channel,text,nonce:crypto.randomUUID(),...fields},status)};
const mod=(actor,action,id,reason,status=200)=>api(actor,'chat/moderation',{action,id,reason},status);
await guild('a','create','별');await guild('b','join','별');await guild('c','resume','없는길드');
assert.equal((await guild('c','resume','별')).guild.name,null);
await say('b','world','안녕하세요');await say('b','guild','길드 인사',{room:'별'});
await say('a','whisper','비공개',{to:'단풍'});
const world=(await api('a','chat?channel=world')).messages[0],privateMsg=(await api('a','chat?channel=whisper')).messages[0];
await mod('c','report',privateMsg.id,'광고·도배',404);
await mod('a','report',world.id,'욕설·괴롭힘');await mod('a','report',world.id,'욕설·괴롭힘');
assert.equal(sql.prepare('SELECT count(*) AS c FROM chat_reports').get().c,1);
await mod('a','block',world.id);
for(const channel of ['world','guild'])assert.deepEqual((await api('a','chat?channel='+channel+'&preview=1')).messages,[]);
await say('a','whisper','안녕',{to:'단풍'},403);await say('b','whisper','안녕',{to:'은별'},403);
await api('b','nickname',{action:'rename',name:'새단풍'});
assert.deepEqual((await api('a','chat/moderation')).names,['새단풍']);
await api('a','chat/moderation',{action:'unblock',name:'새단풍'});await say('b','whisper','다시 인사',{to:'은별'});
assert.equal((await api('a','chat?channel=world')).messages.length,1);
await say('b','world','개.새.끼',{},422);
await api('a','community/guild-notice',{notice:'토벌 준비'});await api('c','community/guild-notice',{notice:'공지'},403);
console.log('PASS moderation visibility, repeat reports, account-wide block across rename, whispers, filters, membership and guild notices');
if(!sql.prepare("SELECT 1 FROM sqlite_master WHERE name='ranked_progress'").get())throw Error('Verified ranking migration is required');
for(const [actor,job] of [['a','archer'],['b','warrior']])await api(actor,'ranked-progress',{action:'register',job});
await api('b','raid/profile',{job:'warrior',level:9,outfit:'0',weapon:0,portrait:0});
const roster=await api('a','community/roster');
assert.equal(roster.notice,'토벌 준비');assert.deepEqual(roster.rows.map(m=>[m.name,m.role]),[['은별','leader'],['새단풍','member']]);
assert.deepEqual((await api('c','community/roster')).rows,[]);
// The arena lists knights whose verified stage has opened it (stage 40), nobody below.
assert.deepEqual((await api('a','community/arena')).rows,[]);
sql.prepare('UPDATE ranked_progress SET stage=40 WHERE owner=(SELECT owner FROM nicknames WHERE name=?)').run('새단풍');
const opponents=await api('a','community/arena');assert.deepEqual(opponents.rows.map(x=>x.name),['새단풍']);
// Duels are economy commands on the player's save; tests/arena-server.mjs covers them.
await api('a','community/arena',{id:crypto.randomUUID(),name:'새단풍'},404);
// A world boss run is certified with the character of the stored save; an account without one cannot record a run.
for(const [actor,job] of [['a','archer'],['b','warrior']])sql.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)')
 .run(actor,1,JSON.stringify(Object.assign(rankedAction(null,{action:'register',job},now).state,{stage:51,maxStage:51,campaignCleared:50})),now-10000);
const trial=(actor,data,status)=>api(actor,'community/worldboss',data,status);
assert.deepEqual((await trial('a')).rows,[]);await trial('c',{action:'start',skills:[]},409);
await trial('a',{action:'start',skills:[0]},400);
const {id}=await trial('a',{action:'start',skills:[16,null]});
await trial('a',{action:'finish',id,casts:[]},409);
now+=31000;
await trial('b',{action:'finish',id,casts:[]},404);
const record=await trial('a',{action:'finish',id,casts:[[800,16],[8600,16]]});assert(record.damage>0);
assert.equal((await trial('a',{action:'finish',id,casts:[]})).damage,record.damage);
const standings=(await trial('b')).rows;assert.deepEqual(standings.map(r=>r.name),['은별']);
assert.equal(standings[0].score,record.damage);assert.equal((await trial('a')).rows[0].mine,1);
const cancel=await trial('b',{action:'start',skills:[0]});await trial('b',{action:'cancel',id:cancel.id});
await trial('b',{action:'finish',id:cancel.id,casts:[]},404);
console.log('PASS real guild roster and notices, verified opponents, retired direct duel route, boss tickets, timing, verified score, cancel and real standings');
// The world boss sheet wears the client fight's companion and skills, not the ones saved for hunting.
const verifiedSheet=JSON.parse(sql.prepare("SELECT sheet FROM ranked_progress WHERE owner='a'").get().sheet);
const wear=(pet,skills)=>{const sheet=JSON.parse(JSON.stringify(verifiedSheet));sheet.state.pets={0:20,2:20};sheet.state.activePet=2;return rankedAction(sheet,{action:'socialFighter',skills,pet},now).world};
const skillPet=wear(0,[16,null]),none=wear(-1,[16,null]),saved=wear(undefined,[16,null]),unowned=wear(5,[16,null]);
assert(skillPet.skills[0].hit>none.skills[0].hit&&skillPet.fighter.hp<saved.fighter.hp&&none.fighter.hp<saved.fighter.hp);
assert.deepEqual(unowned,saved);assert.equal(wear(-1,[null,16]).skills[1].hit,none.skills[0].hit);
console.log('PASS world boss sheet takes the entry companion and skills');
