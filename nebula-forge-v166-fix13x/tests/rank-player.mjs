// The ranking knight card shows only public records, finds names regardless of case and width,
// shows the verified sheet's abilities, and never exposes account ids.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker from '../dist/server/index.js';
const sql=new DatabaseSync(':memory:'),dir=new URL('../drizzle/',import.meta.url);
for(const name of readdirSync(dir).filter(n=>n.endsWith('.sql')).sort())sql.exec(readFileSync(new URL(name,dir),'utf8'));
const env={DB:{batch(sts){return sts.map(st=>st.all())},
 prepare(q){const st=sql.prepare(q);return {bind(...a){return {first:()=>st.get(...a),all:()=>({results:st.all(...a)}),run:()=>st.run(...a)}}}}}};
async function api(actor,path,status=200,data){
 const headers={'Content-Type':'application/json'};if(actor)headers['oai-authenticated-user-id']=actor;
 const response=await worker.fetch(new Request('https://game.example/api/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined}),env);
 const value=await response.json();assert.equal(response.status,status,path+' '+JSON.stringify(value));return value;
}
for(const [id,name] of [['a','별빛검사'],['b','Moon Ra'],['c','구름']])await api(id,'nickname',200,{action:'claim',name});
const put=(o,job,power,stage,sheet='{}')=>sql.prepare('INSERT INTO ranked_progress(owner,job,power,current_power,stage,tower,revision,sheet,last_action_at) VALUES(?,?,?,?,?,0,0,?,0)').run(o,job,power,power-100,stage,sheet);
const fixture=JSON.parse(readFileSync(new URL('./evidence/player-stage53.json',import.meta.url),'utf8'));
put('a','warrior',92000,61);put('b','mage',70500,53,JSON.stringify({state:fixture}));
sql.prepare('INSERT INTO raid_profiles(owner,level,job,outfit,weapon,portrait) VALUES(?,?,?,?,?,?)').run('a',72,'warrior','3',2,4);
sql.prepare("INSERT INTO world_boss_bests(owner,damage,achieved) VALUES('a',4820000,0)").run();
const a=(await api('c','rankings/player?name='+encodeURIComponent('별빛검사'))).player;
assert.equal(a.name,'별빛검사');assert.equal(a.job,'warrior');assert.equal(a.level,72);assert.equal(a.power,92000);
assert.equal(a.stage,61);assert.equal(a.worldBoss,4820000);assert.deepEqual(a.ranks,{power:1,stage:1});assert.equal(a.mine,false);
assert.equal(JSON.stringify(a).includes('"a"'),false,'no account id in the card');
const b=(await api('b','rankings/player?name='+encodeURIComponent('moon  ra'))).player;
assert.equal(a.stats,null,'an unreadable sheet shows no abilities');
assert.ok(b.stats.hp>0&&b.stats.attack>0&&b.stats.defense>0&&b.stats.speed>=1,'abilities from the verified sheet');
assert.ok(b.stats.crit>0&&b.stats.crit<1&&b.stats.mitigation>0&&b.stats.mitigation<=.4);
assert.equal('skills' in b||'pet' in b||typeof b.weapon==='object'&&b.weapon!==null,false,'the card shows abilities only');
assert.equal(b.name,'Moon Ra');assert.equal(b.mine,true);assert.deepEqual(b.ranks,{power:2,stage:2});assert.equal(b.level,null);
sql.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run('c',3,JSON.stringify(fixture),0);
const c=(await api('a','rankings/player?name='+encodeURIComponent('구름'))).player;
 // The stage-53 save holds 별의 계승 rank 3 (attack +6%, health +3%).
 assert.equal(c.stats.attack,10252,'abilities come from the stored adventure save');assert.equal(c.stats.hp,82220);
assert.deepEqual(c.ranks,{power:null,stage:null});assert.equal(c.power,0);
await api('a','rankings/player?name='+encodeURIComponent('없는기사'),404);
await api('a','rankings/player?name='+encodeURIComponent('<script>'),400);
await api(null,'rankings/player?name='+encodeURIComponent('구름'),401);
console.log('rank player card ok');
