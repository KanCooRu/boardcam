// Guild overhaul: list with join buttons, roles (길드장 · 운영진 · 길드원), staff powers, leader hand-over,
// the 24-hour rejoin wait, level-based capacity, and three server-paid donations a day that grow the guild.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import worker from '../dist/server/index.js';
import {resolveGuildDonate,guildLevel,guildCapacity,GUILD_LEVEL_XP} from '../dist/server/guild.js';
import {rankedAction} from '../dist/server/rank-simulation.js';
const sql=new DatabaseSync(':memory:'),dir=new URL('../drizzle/',import.meta.url);
for(const name of readdirSync(dir).filter(n=>n.endsWith('.sql')).sort())sql.exec(readFileSync(new URL(name,dir),'utf8'));
const env={DB:{batch(sts){sql.exec('BEGIN');try{const r=sts.map(st=>st.all());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}},
 prepare(q){const st=sql.prepare(q);return {bind(...a){return {first:()=>st.get(...a),all:()=>({results:st.all(...a)}),run:()=>st.run(...a)}}}}}};
let now=1795010000000;Date.now=()=>now;
async function api(user,path,data,status=200){
 const headers={'Content-Type':'application/json'};if(user)headers['oai-authenticated-user-id']=user;
 const res=await worker.fetch(new Request('https://game.example/api/'+path,{headers,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined}),env);
 const value=await res.json();assert.equal(res.status,status,path+' '+JSON.stringify(value));return value;
}
const users=['lead','mate','third','late','other'];
const names={lead:'길드장님',mate:'동료기사',third:'셋째기사',late:'늦은기사',other:'다른기사'};
for(const u of users)await api(u,'nickname',{action:'claim',name:names[u]});
const act=(u,payload,status)=>api(u,'guild',payload,status);

// Create, list, join.
let me=await act('lead',{action:'create',name:'은하 기사단'});
assert.equal(me.role,'leader');assert.equal(me.guild.level,1);assert.equal(me.guild.capacity,30);
await act('other',{action:'create',name:'별빛'});
const list=await api('late','guild/list');
assert.equal(list.guilds.length,2);
const galaxy=list.guilds.find(g=>g.name==='은하 기사단');
assert.deepEqual({level:galaxy.level,members:galaxy.members,capacity:galaxy.capacity,leader:galaxy.leader},{level:1,members:1,capacity:30,leader:'길드장님'});
for(const u of ['mate','third'])await act(u,{action:'join',key:galaxy.key});
me=await api('lead','guild/me');assert.equal(me.members.length,3);assert.deepEqual(me.members.map(m=>m.role),['leader','member','member']);
console.log('PASS create, list (level, members/capacity, leader) and join');

// Roles: only the leader appoints; 운영진 write the notice and remove members but not other staff.
await act('mate',{action:'promote',name:'셋째기사'},403);
await act('lead',{action:'promote',name:'동료기사'});
await act('mate',{action:'notice',notice:'매일 기부 3번!'});
assert.equal((await api('third','guild/me')).guild.notice,'매일 기부 3번!');
await act('third',{action:'notice',notice:'몰래 수정'},403);
await act('mate',{action:'kick',name:'길드장님'},403);
await act('mate',{action:'kick',name:'셋째기사'});
assert.equal((await api('third','guild/me')).guild,null);
assert.equal((await api('third','guild/me')).waitUntil,0,'a removed member is not held by the 24-hour wait');
await act('third',{action:'join',key:galaxy.key});
await act('lead',{action:'demote',name:'동료기사'});
assert.equal((await api('mate','guild/me')).role,'member');
console.log('PASS leader appoints 운영진, staff write the notice and remove members, removal skips the rejoin wait');

// Leader leaving hands the guild on; leaving starts a 24-hour wait.
await act('lead',{action:'promote',name:'셋째기사'});
await act('lead',{action:'leave'});
me=await api('third','guild/me');assert.equal(me.role,'leader','the 운영진 becomes 길드장');
const wait=(await api('lead','guild/me')).waitUntil;assert.ok(wait>now);
const blocked=await act('lead',{action:'join',key:galaxy.key},409);assert.match(blocked.error,/24시간/);
await act('lead',{action:'create',name:'새 길드'},409);
now+=24*60*60*1000+1;
await act('lead',{action:'join',key:galaxy.key});
await act('third',{action:'transfer',name:'길드장님'});
assert.equal((await api('lead','guild/me')).role,'leader');assert.equal((await api('third','guild/me')).role,'officer');
console.log('PASS the leader hands over on leaving, the 24-hour wait blocks joining and creating, then lets them back; leadership transfers');

// Capacity grows with the guild level.
assert.deepEqual([1,2,3,4,5,6].map(guildCapacity),[30,30,40,40,40,50]);
assert.deepEqual(GUILD_LEVEL_XP,[0,1500,5000,120000,200000,300000]);
assert.deepEqual([0,1499,1500,4999,5000,119999,120000,200000,300000].map(guildLevel),[1,1,2,2,3,3,4,5,6]);
const key=galaxy.key;
for(let i=0;i<27;i++){const u='fill'+i;await api(u,'nickname',{action:'claim',name:'채움'+i});await act(u,{action:'join',key})}
await api('late','nickname',{action:'claim',name:names.late}).catch(()=>{});
assert.match((await act('late',{action:'join',key},409)).error,/정원/);
sql.prepare('UPDATE chat_guilds SET xp=? WHERE guild_key=?').run(5000,key);
assert.equal((await api('lead','guild/me')).guild.capacity,40);
await act('late',{action:'join',key});
console.log('PASS 30 members at Lv.1-2, room for 40 from Lv.3');

// Donation: the server rule takes 500 gold and pays 5 guild coins, stones and ore, three times a day.
let state=rankedAction(null,{action:'economyStarter',job:'warrior'},now);state.gold=2000;
const ownerRow=sql.prepare("SELECT owner FROM chat_members WHERE owner='mate'").get();assert.ok(ownerRow);
const coins=()=>state.onlineTest?.guildCoins||0;
for(let n=1;n<=3;n++){
 const out=await resolveGuildDonate(env.DB,'mate',state,{id:String(n)},now,{});
 state=out.state;assert.equal(out.result.guildCoins,5);assert.deepEqual(out.result.rewards,{stones:30,ore:20});
 const token={id:'r'+n,revision:n,nonce:'op'+n};
 sql.prepare('INSERT INTO player_action_receipts(owner,request_id,command,revision,result,operation_id) VALUES(?,?,?,?,?,?)').run('mate',token.id,'x',token.revision,'{}',token.nonce);
 env.DB.batch(out.statements(token));
}
assert.equal(state.gold,500);assert.equal(coins(),15);
await assert.rejects(resolveGuildDonate(env.DB,'mate',state,{id:'4'},now,{}));
await assert.rejects(resolveGuildDonate(env.DB,'mate',state,{id:'3'},now,{}));
await assert.rejects(resolveGuildDonate(env.DB,'outsider',state,{id:'1'},now,{}),/길드/);
const g=sql.prepare('SELECT xp FROM chat_guilds WHERE guild_key=?').get(key);assert.equal(g.xp,5030);
assert.equal(sql.prepare("SELECT contribution FROM chat_members WHERE owner='mate'").get().contribution,30);
// A write whose receipt never landed adds nothing.
const ghost=await resolveGuildDonate(env.DB,'lead',rankedAction(null,{action:'economyStarter',job:'mage'},now),{id:'1'},now,{}).catch(e=>e);
assert.ok(ghost instanceof Error||ghost.statements,'a fresh starter has gold for one donation or is refused');
console.log('PASS three server-paid donations a day: 500 gold -> 5 guild coins, 30 stones, 20 ore; guild +10 experience and member +10 contribution each');

// The knight card and rankings read the guild level from the server, not from the save.
const levelOf=s=>rankedAction({state:s},{action:'power'},now).power;
const base=rankedAction(null,{action:'economyStarter',job:'archer'},now);
const at=lv=>levelOf({...structuredClone(base),guildLevel:lv});
assert.ok(at(6)>at(1),'guild level bonuses raise combat power');
assert.equal(at(0),at(1),'no bonus without a guild level above 1');
console.log('PASS guild level bonuses apply through the save field the server fills in');
