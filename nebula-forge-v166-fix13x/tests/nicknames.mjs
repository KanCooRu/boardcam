import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
const db=new DatabaseSync(':memory:');
for(const file of ['0000_nicknames.sql','0002_chat.sql','0009_social.sql','0017_security_hardening.sql'])db.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
const env={DB:{prepare(sql){const q=db.prepare(sql);return {bind(...args){return {first:()=>q.get(...args),run:()=>q.run(...args)}}}}}};
async function api(owner,action,name){
 const headers={'Content-Type':'application/json'};if(owner)headers['oai-authenticated-user-id']=owner;
 return worker.fetch(new Request('https://game.example/api/nickname',{method:action?'POST':'GET',headers,body:action?JSON.stringify({action,name}):undefined}),env);
}
const race=await Promise.all(['a','b'].map(x=>api(x,'claim','별빛 Ａ')));
assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
const owner=race[0].ok?'a':'b',other=owner==='a'?'b':'a';
assert.equal((await api(other,'check','별빛 a')).status,409);
assert.equal((await (await api(owner,'claim','다른 이름')).json()).name,'별빛 A');
assert.equal((await api(other,'claim','별빛 b')).status,200);
assert.equal((await api(owner,'rename','별빛 B')).status,409);
assert.equal((await (await api(owner)).json()).name,'별빛 A');
assert.equal((await api(owner,'rename','새벽별')).status,200);
assert.equal((await api(other,'rename','별빛 a')).status,200);
assert.equal((await api(null,'rename','비회원')).status,401);
assert.equal((await api(owner,'rename','<')).status,400);
db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES (?,?,?)').run('legacy','별','별');
assert.equal((await (await api('legacy')).json()).name,'별');
assert.equal((await (await api('legacy','claim','별')).json()).name,'별');
for(const action of ['claim','check','rename']){
 assert.equal((await api('new-user',action,' 별 ')).status,400);
 assert.equal((await api('legacy',action,'빛')).status,400);
}
assert.equal((await api('new-user','claim','별님')).status,200);
assert.equal((await api('legacy','rename','별님')).status,409);
assert.equal((await api('legacy','rename','달님')).status,200);
assert.equal((await api('legacy','claim','별')).status,400);
const longest='별'.repeat(12);
assert.equal((await api(owner,'rename',longest)).status,200);
assert.equal((await api(owner,'rename',longest+'빛')).status,400);
console.log('PASS nickname uniqueness, concurrent registration, normalization, retry, rename, access and validation');
