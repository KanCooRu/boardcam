import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../dist/server/index.js';
const db=new DatabaseSync(':memory:');
for(const file of ['0000_nicknames.sql','0001_raid_profiles.sql','0002_chat.sql','0009_social.sql','0010_player_saves.sql','0017_security_hardening.sql'])db.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
// The listed level is the server save's level; the device's claimed level is ignored.
const saveLevel=(id,level)=>db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,1,?,0) ON CONFLICT(owner) DO UPDATE SET data=excluded.data').run(id,JSON.stringify({level}));
const env={DB:{prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {first:()=>stmt.get(...args),run:()=>stmt.run(...args),all:()=>({results:stmt.all(...args)})}}}}}};
async function api(id,route,body){
 const headers={'Content-Type':'application/json'};if(id)headers['oai-authenticated-user-id']=id;
 return worker.fetch(new Request('https://preview.example/api/'+route,{method:'POST',headers,body:JSON.stringify(body)}),env);
}
const profile=level=>({level,job:'archer',outfit:'0',weapon:0,portrait:3});
for(const [n,level] of [46,35,36,56,57].entries()){
 await api('id'+n,'nickname',{name:'기사'+n,action:'claim'});saveLevel('id'+n,level);
 assert.equal((await api('id'+n,'raid/profile',profile(level===46?1000000:level))).status,200);
}
const recruit=async()=> (await (await api('id0','raid/recruit',profile(46))).json()).members;
assert.deepEqual((await recruit()).map(p=>p.level).sort((a,b)=>a-b),[36,56]);
assert.equal((await api('id2','nickname',{name:'새이름',action:'rename'})).status,200);
assert((await recruit()).some(p=>p.name==='새이름'));
for(let i=0;i<5;i++){
 await api('extra'+i,'nickname',{name:'추가'+i,action:'claim'});saveLevel('extra'+i,46);
 await api('extra'+i,'raid/profile',profile(46));
}
const draws=new Set();
for(let i=0;i<8;i++){const row=await recruit();assert.equal(row.length,4);assert.equal(new Set(row.map(p=>p.name)).size,4);row.forEach(p=>{assert(!('owner'in p)&&p.name!=='기사0');draws.add(p.name)})}
assert(draws.size>4);
assert.equal((await api(null,'raid/recruit',profile(46))).status,401);
assert.equal((await api('id0','raid/profile',{...profile(46),job:'unknown'})).status,400);
assert.equal(db.prepare('SELECT level FROM raid_profiles WHERE owner=?').get('id0').level,46);
console.log('PASS server save levels, persistent offline records, ±10 boundaries, name changes, random selection, self-exclusion and auth');

