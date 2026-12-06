import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';

// Stored record -> rule fuzz (review 2, R2-05). One field of an evidence save is changed; the record is uploaded
// ("upload": the server must normalise or refuse it) or put straight into the table as an old record ("direct": the
// rules must read it or repair it). Then every command route, the record as an arena opponent and as a public card,
// its own GET and two more uploads run. No answer may be 5xx.
//
// In the suite this runs the PINNED changes (each one answered 503 before the fix) and a sample of the rest.
// The whole corpus:  FUZZ_EVERY=1 node tests/record-fuzz.mjs          (about 17,000 records; several minutes a core)
// One slice of it:   FUZZ_EVERY=4 FUZZ_OFFSET=0..3 FUZZ_FIXTURE=player-stage53.json FUZZ_MODE=upload node tests/record-fuzz.mjs
const every=Math.max(1,Number(process.env.FUZZ_EVERY)||199),offset=(Number(process.env.FUZZ_OFFSET)||0)%every;
const fixtures=process.env.FUZZ_FIXTURE?[process.env.FUZZ_FIXTURE]:['player-stage53.json','player-stage1200-v9.json'];
const modes=process.env.FUZZ_MODE?[process.env.FUZZ_MODE]:['upload','direct'];
const PINNED=[
 'weekly del','season x','season -1','journey true','journey -1','discoveryClaimed true','discoveryClaimed -1','achievements -1','collectionClaimed -1','costumeEvents -1',
 'costumeEvents.phoenix-202611 -1','costumeEvents.phoenix-202611.classes -1','costumeEvents.phoenix-202611.missions -1','dungeonWins -1','equipped -1','eventClaims -1',
 'forgeLevel x','gear [null]','gear.0 del','gearSlotLevels -1','guidance -1','monthlyAttendance -1','passClaimed -1','relics -1','skills -1','titlesOwned -1','unlocked -1'
];

const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db),clock=Date.now,quiet=console.error;
const start=Date.UTC(2026,11,7,3);let now=start;Date.now=()=>now;console.error=()=>{};
const routes={craft:'/api/forge/craft',claim:'/api/reward/claim',forge:'/api/forge/enhance',duel:'/api/arena/duel',draw:'/api/draw',shop:'/api/shop/buy',
 trialStart:'/api/trial/start',trialFinish:'/api/trial/finish',trialClaim:'/api/trial/claim',donate:'/api/guild/donate'};
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const command=(owner,action,input,headers={})=>request(owner,'POST',input,{path:routes[action],headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(latest(owner)?.revision??0),...headers}});
const register=owner=>db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner);
const day=new Date(now+9*3600000).toISOString().slice(0,10),utcDay=new Date(now).toISOString().slice(0,10);
const steps=[
 ['forge',{useGuard:false},{'X-Nebula-Manual':'true','X-Nebula-Timing':'perfect'}],['draw',{kind:'skill',count:1}],['draw',{kind:'pet',count:1},{'X-Nebula-Payment':'gems'}],
 ['draw',{kind:'costume',count:1},{'X-Nebula-Payment':'gems'}],['draw',{kind:'roulette',count:1},{'X-Nebula-Payment':'gems'}],
 ['shop',{itemId:'exchange-ore-30'}],['shop',{itemId:'gold-box-15'}],['shop',{itemId:'town-raid-ore'}],['shop',{itemId:'debris-guard'}],['shop',{itemId:'passcoin-summonTickets-1'}],
 ['craft',{count:10}],['craft',{masterwork:0,part:1}],
 ...[['level',1],['quest',0],['guide','first'],['orderDaily','temper'],['chestDaily',0],['orderWeekly','temper'],['chestWeekly',0],['growthPass','all'],['seasonPass','all'],
  ['attendance','pending'],['monthlyAttendance','pending'],['collection',0],['achievement',0],['achievement',9],['newbie',0],['newbie',4],['newbie',6],['trialFloor',10],
  ['furnace','small'],['furnace','start'],['petBoardDeal',day],['petBoard',day+'/1/0///'],['nightmare',1],['mail','welcome'],['wheelMission','kills'],['wheelMission','arena'],
  ['shopDaily','gems'],['shopAdStart','gems:1'],['shopAd','gems:1'],['passMission','daily:kills'],['passMission','weekly:kills'],['expeditionSend',0],['expedition',0],
  ['partyRaid','clear'],['guildMission','daily'],['rushEntry',day+'/1'],['rush',day+'/1'],['worldBoss',utcDay+'/1']].map(([source,id])=>['claim',{source,id}]),
 ['trialStart',{}],['trialFinish',{runId:'run-00000000',score:1000,floors:1}],['trialClaim',{weekKey:'2026-11-30'}],['donate',{id:'1'}],['duel',{name:'rival',skills:[]}]
];
const get=(o,p)=>p.reduce((x,k)=>x?.[k],o);
const set=(o,p,v)=>{const t=p.slice(0,-1).reduce((x,k)=>x?.[k],o);if(!t||typeof t!=='object')return false;if(v===undefined)delete t[p.at(-1)];else t[p.at(-1)]=v};
const changes=v=>{
 const out=[['del',undefined],['null',null],['x','x'],['-1',-1],['0.5',.5],['[]',[]],['{}',{}],['true',true]];
 if(typeof v==='number')out.push(['big',1e15]);
 if(typeof v==='string')out.push(['empty',''],['old','2026-11-01']);
 if(Array.isArray(v))out.push(['[null]',[null]],['[x]',['x']],['nested',[[1]]]);
 else if(v&&typeof v==='object')out.push(['allNull',Object.fromEntries(Object.keys(v).map(k=>[k,null]))],['allX',Object.fromEntries(Object.keys(v).map(k=>[k,'x']))]);
 return out;
};
const hits=[],real=performance.now();let serial=0,tried=0,refused=0,pinned=0;
try{
 for(const fixture of fixtures){
  const base=rankedAction({state:JSON.parse(readFileSync(new URL('./evidence/'+fixture,import.meta.url),'utf8'))},{action:'economyMigrate'},now);
  // A ranked rival for the arena and a guild, so donations and the guild mission run.
  const rival='rival-'+fixture,rank=o=>db.prepare('INSERT INTO ranked_progress(owner,job,power,current_power,sheet,last_action_at,stage) VALUES(?,?,?,?,?,?,?)').run(o,base.classId,5000,5000,'{}',start,base.campaignCleared||0);
  register(rival);db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(rival,1,JSON.stringify(base),start-10000);rank(rival);
  db.prepare('INSERT INTO chat_guilds(guild_key,name,founder,xp) VALUES(?,?,?,?)').run('g-'+fixture,'길드'+fixtures.indexOf(fixture),rival,0);
  db.prepare('INSERT INTO chat_members(owner,guild_key,role,joined_at) VALUES(?,?,?,?)').run(rival,'g-'+fixture,'leader',start);
  const paths=[];
  (function walk(v,p,depth){
   if(p.length)paths.push(p);if(depth>=3||!v||typeof v!=='object')return;
   for(const k of Array.isArray(v)?(v.length?[0]:[]):Object.keys(v).slice(0,depth?30:1000))walk(v[k],[...p,k],depth+1);
  })(base,[],0);
  for(const mode of modes){
   let n=0;
   for(const p of paths){
    // The reward ledger cannot be uploaded at all (409); as an old record it is fuzzed like any other part.
    if(p[0]==='economyClaims'&&mode==='upload')continue;
    for(const [label,v] of changes(get(base,p))){
     const name=p.join('.')+' '+label,fixed=PINNED.includes(name);
     if(n++%every!==offset&&!fixed)continue;
     const owner='t'+(++serial),state=structuredClone(base);
     if(set(state,p,structuredClone(v))===false)continue;
     tried++;pinned+=fixed;now=start;
     const where=fixture+' '+mode+' '+name;
     register(owner);rank(owner);db.prepare('INSERT INTO chat_members(owner,guild_key,role,joined_at) VALUES(?,?,?,?)').run(owner,'g-'+fixture,'member',now);
     if(mode==='direct')db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(state),now-10000);
     else{
      db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(base),now-10000);
      const up=await request(owner,'POST',{baseRevision:1,data:JSON.stringify(state)});
      if(up.status>=500)hits.push(where+' :: upload -> '+up.status);
      if(up.status!==200)refused++;
     }
     now+=46000;
     for(const [action,input,headers] of steps){
      let r;try{r=await command(owner,action,input,headers)}catch(e){r={status:599}}
      if(r.status>=500)hits.push(where+' :: '+action+' '+JSON.stringify(input)+' -> '+r.status);
     }
     const mine=()=>latest(owner),more=()=>{const s=JSON.parse(mine().data);s.kills=(Number(s.kills)||0)+3;return JSON.stringify(s)};
     for(const [who,method,body,opts] of [
      [rival,'POST',()=>({name:owner,skills:[]}),()=>({path:routes.duel,headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(latest(rival).revision)}})],
      [rival,'GET',()=>undefined,()=>({path:'/api/rankings/player?name='+owner})],[owner,'GET',()=>undefined,()=>({path:'/api/save'})],
      [owner,'POST',()=>({baseRevision:mine().revision,data:mine().data}),()=>({})],[owner,'POST',()=>({baseRevision:mine().revision,data:more()}),()=>({})]]){
      let r,o={};try{o=opts();now+=6000;r=await request(who,method,body(),o)}catch(e){r={status:599}}
      if(r.status>=500)hits.push(where+' :: '+method+' '+(o.path||'/api/save')+' -> '+r.status);
     }
     for(const table of ['chat_members','ranked_progress','player_limits','player_action_receipts','player_save_history','player_saves','nicknames'])try{db.prepare(`DELETE FROM ${table} WHERE owner=?`).run(owner)}catch{}
    }
   }
  }
 }
}finally{Date.now=clock;console.error=quiet}
const records=new Set(hits.map(h=>h.split(' :: ')[0]));
console.log(JSON.stringify({fixtures,modes,every,offset,records:tried,pinned,refusedUploads:refused,answers5xx:hits.length,recordsWith5xx:records.size,seconds:Math.round((performance.now()-real)/1000)}));
for(const hit of hits.slice(0,60))console.log('FAIL',hit);
console.log(hits.length?'record-fuzz: '+records.size+' records made a route answer 5xx.':'record-fuzz: no record made any route answer 5xx.');
if(hits.length)process.exitCode=1;
