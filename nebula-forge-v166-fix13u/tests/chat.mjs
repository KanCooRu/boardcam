import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker from '../dist/server/index.js';
const sql=new DatabaseSync(':memory:'),dir=new URL('../drizzle/',import.meta.url);
for(const name of readdirSync(dir).filter(n=>n.endsWith('.sql')).sort())sql.exec(readFileSync(new URL(name,dir),'utf8'));
const env={DB:{batch(statements){
 sql.exec('BEGIN');
 try{const results=statements.map(st=>st.all());sql.exec('COMMIT');return results}
 catch(error){sql.exec('ROLLBACK');throw error}
},prepare(query){const st=sql.prepare(query);return {bind(...args){return {
 first:()=>st.get(...args),run:()=>st.run(...args),all:()=>({results:st.all(...args)})}}}}}};
let now=1795010000000;Date.now=()=>now;
async function api(user,path,data,status=200){
 const headers={'Content-Type':'application/json'};
 if(user)headers['oai-authenticated-user-id']=user;
 const res=await worker.fetch(new Request('https://game.example/api/'+path,{headers,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined}),env);
 const value=await res.json();assert.equal(res.status,status,path+' '+JSON.stringify(value));return value;
}
const guild=(user,action,name,status)=>api(user,'chat/guild',{action,name},status);
const read=async(user,channel,query='',status=200)=>(await api(user,'chat?channel='+channel+query,undefined,status)).messages;
async function send(user,channel,text,options={},status=200){
 now+=1100;return api(user,'chat',{channel,text,nonce:crypto.randomUUID(),...options},status);
}
for(const [id,name] of [['a','별하나'],['b','별둘'],['c','달셋']])await api(id,'nickname',{action:'claim',name});
await read(null,'world','',401);await read('unregistered','world','',403);
await send('a','world','전체 인사');
assert.equal((await read('c','world'))[0].sender,'별하나');
assert.equal((await guild('a','create','은하')).guild.role,'leader');
await guild('b','join','은하');await guild('c','create','다른 길드');
await send('b','guild','길드 인사',{room:'은하'});
assert.equal((await read('a','guild','&guild=다른길드'))[0].body,'길드 인사');
assert.deepEqual(await read('c','guild','&guild=은하'),[]);
await send('c','guild','잘못된 대상',{room:'은하'},409);
await guild('b','leave','은하');await read('b','guild','',403);
assert.equal((await guild('b','resume','은하')).guild.name,null);
await guild('b','create','은하',409);await guild('b','join','은하',409);now+=86400001;await guild('b','join','은하');
const nonce=crypto.randomUUID();
await send('a','whisper','귓속말',{to:'별둘',nonce});await send('a','whisper','귓속말',{to:'별둘',nonce});
assert.deepEqual(await read('c','whisper','&to=별둘'),[]);
const inbox=await read('b','whisper');assert.equal(inbox.length,1);assert.equal(inbox[0].mine,0);
assert.equal((await read('a','whisper'))[0].mine,1);
await api('b','nickname',{action:'rename',name:'새이름'});assert.equal((await read('a','whisper'))[0].recipient,'새이름');
await send('b','whisper','답장',{to:'별하나'});
assert.deepEqual((await read('a','whisper','&after='+inbox[0].id)).map(m=>m.body),['답장']);
await send('a','whisper','대상 없음',{to:'없는 이름'},400);
await send('a','events','임의 공지',{},400);await send('a','world',' ',{},400);
await send('a','world','가'.repeat(201),{},400);
const world=await read('a','world','&preview=1');assert.deepEqual(world.map(m=>m.body),['전체 인사']);
assert(!('owner' in inbox[0]));assert(!('nonce' in inbox[0]));
console.log('PASS three accounts: shared world, separate guilds, leave/rejoin after the 24-hour wait, private whispers, rename, retry, cursor, read-only feeds');

// Board ordering fixtures represent records already certified by the Worker. Actual
// receipt issuance, settlement and rejection are covered end to end in ranked-progress.mjs.
function verified(id,{power,stage=0,tower=0,currentPower}){
 const old=sql.prepare('SELECT power,current_power FROM ranked_progress WHERE owner=?').get(id);
 sql.prepare(`INSERT INTO ranked_progress(owner,job,power,current_power,stage,tower,sheet,last_action_at)
  VALUES(?,'warrior',?,?,?,?, '{}',?) ON CONFLICT(owner) DO UPDATE SET power=MAX(power,excluded.power),
  stage=MAX(stage,excluded.stage),tower=MAX(tower,excluded.tower),current_power=excluded.current_power`)
  .run(id,Math.max(power,old?.power||0),currentPower??old?.current_power??power,stage,tower,now++);
}
const postScore=(id,power,stage)=>verified(id,{power,stage,currentPower:power});
const board=async(id,key)=>(await api(id,'rankings?board='+key)).rows;
await api(null,'rankings?board=power',undefined,401);
await api('nobody','rankings',{power:77,stage:1},405);await api('a','rankings',{power:77,stage:1201},405);
await Promise.all([postScore('a',100,300),postScore('b',300,25),postScore('c',300,0)]);
await postScore('a',50,301);await postScore('b',280,1);
await api('a','raid/profile',{level:20,job:'archer',outfit:'event',weapon:0,portrait:17});
let scores=await board('b','power');assert.deepEqual(scores.map(x=>[x.score,x.place]),[[300,1],[300,1],[100,3]]);
assert.equal(scores.filter(x=>x.mine).length,1);assert.equal(scores.find(x=>x.mine).name,'새이름');
assert.deepEqual((await board('c','stage')).map(x=>x.score),[301,25]);
let teams=await board('a','guild');assert.deepEqual(teams.map(x=>[x.name,x.score]),[['은하',330],['다른 길드',300]]);
assert(teams[0].mine);assert(!('portrait' in teams[0]));
await guild('b','leave','은하');now+=86400001;await guild('b','join','다른 길드');
teams=await board('a','guild');assert.deepEqual(teams.map(x=>[x.name,x.score]),[['다른 길드',580],['은하',50]]);
await api('b','nickname',{action:'rename',name:'새기사'});assert((await board('c','power')).some(x=>x.name==='새기사'));
for(let i=0;i<52;i++){
 const id='rank'+i;await api(id,'nickname',{action:'claim',name:'신규'+i});verified(id,{power:500+i,stage:1,tower:i+10});
}
scores=await board('a','power');assert.equal(scores.length,51);assert.equal(scores.at(-1).name,'별하나');
assert.equal(scores.at(-1).place,55);assert.equal(scores.at(-1).mine,1);
assert(!scores.some(row=>'owner' in row||'id' in row));
console.log('PASS separate rankings, persistent per-player maxima, ties, guild transfers, same-account rename and rank outside the top 50');

sql.prepare('INSERT INTO player_rankings(owner,power,stage,tower,current_power) VALUES(?,?,?,?,?)').run('a',999,1,99,999);
await api('a','rankings?board=tower',undefined,400);
assert.equal(sql.prepare('SELECT tower FROM player_rankings WHERE owner=?').get('a').tower,99);
const own=scores.at(-1);assert.deepEqual([own.job,own.outfit,own.portrait],['archer','event',17]);
assert.equal(scores[0].job,null);
console.log('PASS retired board is unavailable, historical values persist, and power rankings retain profile art');

const standings=async()=>(await board('a','guild')).map(({name,score,place})=>[name,score,place]);
await api('d','nickname',{action:'claim',name:'새길드장'});await guild('d','create','세번째 길드');
assert.deepEqual((await standings()).at(-1),['세번째 길드',null,null]);
verified('d',{power:900,stage:0,currentPower:400});
verified('b',{power:321,stage:25,currentPower:80});
assert.deepEqual(await standings(),[['세번째 길드',400,1],['다른 길드',380,2],['은하',50,3]]);
// A legacy client knows its lifetime peak only; it must not undo a fresh current contribution.
await api('b','rankings',{power:800,stage:26},405);
assert.equal((await standings())[1][1],380);
verified('b',{power:800,stage:26,currentPower:100});
assert.deepEqual(await standings(),[['세번째 길드',400,1],['다른 길드',400,2],['은하',50,3]]);
verified('d',{power:900,stage:2,currentPower:400});
await guild('d','join','세번째 길드');
assert.equal((await standings())[0][0],'세번째 길드');
await postScore('d',390,2);await postScore('d',400,2);
assert.deepEqual((await standings()).slice(0,2),[['다른 길드',400,1],['세번째 길드',400,2]]);
await guild('b','leave','다른 길드');now+=86400001;await guild('b','join','은하');
assert.deepEqual(await standings(),[['세번째 길드',400,1],['다른 길드',300,2],['은하',150,3]]);
await guild('d','leave','세번째 길드');
assert.deepEqual(await standings(),[['다른 길드',300,1],['은하',150,2]]);
const mine=(await board('a','guild')).filter(row=>row.mine);
assert.equal(mine.length,1);assert.equal(mine[0].name,'은하');
for(const invalid of [null,0,-1,1.2,'55',901])await api('b','rankings',{power:900,stage:1,currentPower:invalid},405);
await postScore('d',150,2);
now+=86400001;await guild('d','join','은하');
assert.deepEqual(await standings(),[['다른 길드',300,1],['은하',300,2]]);
await guild('d','leave','은하');
assert.deepEqual(await standings(),[['다른 길드',300,1],['은하',150,2]]);
console.log('PASS guild totals, first arrival on tied scores, unchanged resubmits, reattainment and membership changes');
