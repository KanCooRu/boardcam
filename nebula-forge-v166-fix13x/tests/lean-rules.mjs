import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {setLeanRules,leanReport,leanRules} from '../dist/server/rule-cache.js';
import {saveRequests} from './save-worker-fixture.mjs';

// The lean rule calls (dist/server/rule-cache.js) must give the answers of the long way, to the last value.
//  1. Rule level: for the evidence records and every growth input changed one at a time, in the stored record and in
//     the upload, the spend review, the audited upload and the pace object are identical both ways; so are the stage
//     reach and the arena sheet. Each growth input must also be SEEN to change the answer, and a call must not
//     remember the character of the call before it (A, B, A again).
//  2. Route level: a sample of single-field changes of the evidence records goes through the real routes in check
//     mode (every lean answer worked out the long way as well and compared): uploads, commands that carry unsaved
//     play, arena duels. No difference may be reported.
// The whole corpus: run any test with NEBULA_RULE_CACHE=check, e.g.
//   NEBULA_RULE_CACHE=check node tests/honest-pace.cjs        (433 honest saves; that test always runs this way)
//   NEBULA_RULE_CACHE=check FUZZ_EVERY=1 node tests/record-fuzz.mjs
const now0=Date.UTC(2026,11,7,3);
let failures=0;
async function check(name,fn){
 try{const note=await fn();console.log('PASS',name+(note?' ('+note+')':''))}
 catch(error){failures++;console.log('FAIL',name,'-',String(error?.message||error).replace(/\s+/g,' ').slice(0,600))}
}
const fixture=name=>rankedAction({state:JSON.parse(readFileSync(new URL('./evidence/'+name,import.meta.url),'utf8'))},{action:'economyMigrate'},now0);
const FIXTURES=['player-stage53.json','player-stage1200-v9.json'];
const spendOf=x=>({stats:x.stats,relics:x.relics,skills:x.skills,pets:x.pets,constellation:x.constellation,anvilAwakening:x.anvilAwakening,campaignCleared:x.campaignCleared});
// The two ways of one upload review. Each works on its own copy of the upload (the growth audit corrects it in place).
function plainReview(stored,upload,elapsed,guildLevel){
 const next=structuredClone(upload),facts={guildLevel};
 const upgrades=rankedAction({state:stored},{action:'upgradeSpend',next:spendOf(next),growth:{next,facts}},now0);
 const pace=rankedAction({state:stored},{action:'progressPace',next,elapsed,shown:upgrades.audit.showcased,guildLevel},now0);
 return {upgrades,pace,next};
}
function leanReview(stored,upload,elapsed,guildLevel){
 const next=structuredClone(upload),facts={guildLevel};
 const both=rankedAction({state:stored},{action:'uploadPace',lean:true,spend:spendOf(next),growth:{next,facts},next,elapsed,guildLevel},now0);
 return {...both,next};
}
const attempt=run=>{try{return {value:run()}}catch(error){return {error:String(error?.message)}}};
// One growth input each. `seen`: the pace of the upload must differ from the pace of the unchanged upload.
const worn=s=>s.slots.find(k=>k>=0&&s.skills[k]);
const GROWTH=[
 ['attack level',s=>{s.stats[0]+=400},true],['attack level lost',s=>{s.stats[0]=1},true],['health level',s=>{s.stats[1]+=400},false],['gold level',s=>{s.stats[2]+=40},true],
 ['attack relic',s=>{s.relics[0]+=30},true],['skill relic',s=>{s.relics[2]+=30},true],['gold relic',s=>{s.relics[3]+=30},true],
 ['a worn skill',s=>{s.skills[worn(s)]+=40},true],['no skills worn',s=>{s.slots=[-1,-1,-1,-1]},true],
 ['a companion',s=>{const i=s.activePet>=0?s.activePet:Number(Object.keys(s.pets)[0]);s.pets[i]=(s.pets[i]||0)+30;s.activePet=i},true],['another companion out',s=>{const own=Object.keys(s.pets).map(Number).filter(i=>s.pets[i]>0);s.activePet=s.activePet>=0?-1:own[0]??-1},true],
 ['constellation',s=>{s.constellation=(s.constellation||0)+40},true],['slot levels',s=>{s.gearSlotLevels=s.gearSlotLevels.map((n,i)=>i?(n>=15?6:15):0)},true],
 ['slot levels lost',s=>{s.gearSlotLevels=s.gearSlotLevels.map(()=>0)},true],
 ['worn gear taken off',s=>{s.equipped={}},true],['weapon forge level',s=>{const w=s.weapons[s.classId];w.plus=w.plus>=12?0:25;w.peakPlus=Math.max(w.peakPlus,w.plus)},true],
 ['weapon runes',s=>{const w=s.weapons[s.classId];for(const k of Object.keys(w.runes))w.runes[k]=w.runes[k]?0:5},true],
 ['collection',s=>{s.unlocked={}},true],['wardrobe',s=>{s.costumes=[s.costumes[0]];s.costumeLevels={[s.costumes[0]]:1}},true],
 ['dungeon levels',s=>{s.dungeonLevel=s.dungeonLevel.map(n=>n+9)},true],['stage',s=>{s.campaignCleared+=40;s.maxStage=s.campaignCleared+1;s.stage=s.maxStage},true],
 ['knight level',s=>{s.level+=50},true],['guild level in the save',s=>{s.guildLevel=9},false],['class',s=>{s.classId=s.classId==='mage'?'warrior':'mage'},true],
 ['kills and gold only',s=>{s.kills+=30;s.gold+=900},true],['ore and items made',s=>{s.ore+=50;s.crafted+=20},true],['time away banked',s=>{s.offlineRewards={seconds:900,gold:5000,ore:20,xp:300}},true]
];
for(const name of FIXTURES){
 const base=fixture(name);
 await check(name+': the spend review, the audited upload and the pace are identical both ways for every growth input, and each input is seen',()=>{
  const same=(stored,upload,elapsed,guild,label)=>{
   const plain=attempt(()=>plainReview(stored,upload,elapsed,guild)),lean=attempt(()=>leanReview(stored,upload,elapsed,guild));
   assert.deepEqual(lean,plain,label);return plain.value;
  };
  const still=same(base,base,6,0,'unchanged'),unseen=[];let compared=1;
  for(const [label,change,seen] of GROWTH){
   const changed=structuredClone(base);change(changed);
   // The input changed in the upload, in the stored record, and in both; after a short and a long pause.
   const up=same(base,changed,6,0,label+' in the upload');
   same(changed,base,6,0,label+' in the stored record');same(changed,changed,1800,3,label+' in both');compared+=3;
   const differs=JSON.stringify(up?.pace)!==JSON.stringify(still.pace)||JSON.stringify(up?.upgrades)!==JSON.stringify(still.upgrades)||JSON.stringify(up?.next)!==JSON.stringify(base);
   // (An input the record does not have, such as a companion for a knight who owns none, changes no record.)
   if(seen&&!differs&&JSON.stringify(changed)!==JSON.stringify(base))unseen.push(label);
  }
  assert.deepEqual(unseen,[],'inputs that changed nothing in the answer');
  // A call does not remember the call before it: strong, weak, strong again.
  const weak=structuredClone(base);weak.stats[0]=1;weak.equipped={};weak.slots=[-1,-1,-1,-1];
  const first=leanReview(base,base,6,0),between=leanReview(weak,weak,6,0),again=leanReview(base,base,6,0);
  assert.deepEqual(again,first,'the same record gives the same answer after another record was reviewed');
  assert.notDeepEqual(between.pace,first.pace,'a weaker character has another pace');
  assert.deepEqual(between,plainReview(weak,weak,6,0));
  return compared+' reviews compared';
 });
 await check(name+': the stage reach and the arena sheet are identical both ways for every growth input',()=>{
  const reach={stage:270,boss:90};let compared=0,moved=0;
  const cleared=Math.floor(base.campaignCleared)||0;
  for(const [label,change] of [['unchanged',()=>{}],...GROWTH]){
   const state=structuredClone(base);change(state);
   for(const ideal of [true,false]){
    const command={action:'stageReach',from:Math.max(0,cleared-30),to:cleared+60,limits:reach,ideal,guildLevel:2};
    const plain=attempt(()=>rankedAction({state},command,now0)),lean=attempt(()=>rankedAction({state},{...command,lean:true},now0));
    assert.deepEqual(lean,plain,'stage reach, '+label);compared++;
   }
   const plain=attempt(()=>rankedAction({state},{action:'socialFighter',verify:true,guildLevel:2},now0).arena);
   const lean=attempt(()=>rankedAction({state},{action:'socialFighter',verify:true,guildLevel:2,lean:true,only:'arena'},now0).arena);
   assert.deepEqual(lean,plain,'arena sheet, '+label);compared++;
   moved+=JSON.stringify(plain)!==JSON.stringify(attempt(()=>rankedAction({state:base},{action:'socialFighter',verify:true,guildLevel:2},now0).arena));
  }
  assert(moved>=10,'growth inputs change the arena sheet: '+moved);
  return compared+' answers compared';
 });
}

// ---- 2. the real routes in check mode --------------------------------------------------------------------------------
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db),clock=Date.now,quiet=console.error,was=leanReport().mode;
let now=now0;Date.now=()=>now;
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const register=owner=>db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner);
const get=(o,p)=>p.reduce((x,k)=>x?.[k],o);
const set=(o,p,v)=>{const t=p.slice(0,-1).reduce((x,k)=>x?.[k],o);if(!t||typeof t!=='object')return false;if(v===undefined)delete t[p.at(-1)];else t[p.at(-1)]=v};
const changes=v=>{
 const out=[['del',undefined],['null',null],['x','x'],['-1',-1],['0.5',.5],['[]',[]],['{}',{}],['true',true]];
 if(typeof v==='number')out.push(['more',v+7],['big',1e15],['less',Math.max(0,v-3)]);
 if(Array.isArray(v))out.push(['[null]',[null]],['grown',v.map(x=>typeof x==='number'?x+2:x)]);
 else if(v&&typeof v==='object')out.push(['grown',Object.fromEntries(Object.entries(v).map(([k,x])=>[k,typeof x==='number'?x+2:x]))]);
 return out;
};
try{
 console.error=()=>{};
 await check('check mode on the routes: a sample of changed records uploads, sends commands with unsaved play and duels with no difference between the two ways',async()=>{
  setLeanRules('check');
  const every=Math.max(1,Number(process.env.LEAN_EVERY)||97),before=leanReport();let serial=0,sent=0,accepted=0;
  for(const name of FIXTURES){
   const base=fixture(name);
   Object.assign(base,{gold:base.gold+5e9,gems:5e5,ore:5e5,stones:5e7});
   const rival='rival-'+name;register(rival);
   db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(rival,1,JSON.stringify(base),now0-10000);
   const rank=o=>db.prepare('INSERT INTO ranked_progress(owner,job,power,current_power,sheet,last_action_at,stage) VALUES(?,?,?,?,?,?,?)').run(o,base.classId,5000,5000,'{}',now0,base.campaignCleared||0);
   rank(rival);
   const paths=[];
   (function walk(v,p,depth){
    if(p.length)paths.push(p);if(depth>=3||!v||typeof v!=='object')return;
    for(const k of Array.isArray(v)?(v.length?[0]:[]):Object.keys(v).slice(0,depth?30:1000))walk(v[k],[...p,k],depth+1);
   })(base,[],0);
   let n=0;
   for(const p of paths){
    if(p[0]==='economyClaims')continue;
    for(const [label,v] of changes(get(base,p))){
     if(n++%every)continue;
     const owner='c'+(++serial),state=structuredClone(base);
     if(set(state,p,structuredClone(v))===false)continue;
     now=now0;register(owner);rank(owner);
     db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(base),now-10000);
     // The changed record as an autosave, then honest play on top of what was stored: an autosave, a stage claimed,
     // two commands that carry unsaved play and an arena duel with the play attached.
     const where=name+' '+p.join('.')+' '+label;
     const post=async(body,opts)=>{sent++;const r=await request(owner,'POST',body,opts);assert(r.status<500,where+' -> '+r.status+' '+(r.body?.error||''));accepted+=r.status===200;return r};
     const mine=()=>latest(owner),played=change=>{const s=JSON.parse(mine().data);s.kills=(Number(s.kills)||0)+4;s.gold=(Number(s.gold)||0)+300;change?.(s);return JSON.stringify(s)};
     const headers=()=>({'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(mine().revision)});
     await post({baseRevision:1,data:JSON.stringify(state)});
     now+=6000;await post({baseRevision:mine().revision,data:played()});
     now+=6000;await post({baseRevision:mine().revision,data:played(s=>{s.campaignCleared=(Number(s.campaignCleared)||0)+1;s.maxStage=s.campaignCleared+1;s.stage=s.maxStage})});
     now+=1100;await post({itemId:'exchange-ore-30',_progress:{data:played()}},{path:'/api/shop/buy',headers:headers()});
     now+=1100;await post({count:10,_progress:{data:played()}},{path:'/api/forge/craft',headers:headers()});
     now+=1100;await post({name:rival,skills:[],_progress:{data:played()}},{path:'/api/arena/duel',headers:headers()});
     for(const table of ['ranked_progress','player_limits','player_action_receipts','player_save_history','player_saves','nicknames'])try{db.prepare(`DELETE FROM ${table} WHERE owner=?`).run(owner)}catch{}
    }
   }
  }
  const after=leanReport();
  assert.equal(after.differences-before.differences,0,'differences between the two ways');
  assert(after.compared-before.compared>=sent*.8,'answers compared: '+(after.compared-before.compared)+' of '+sent+' requests');
  assert(accepted>=sent*.5,'accepted requests: '+accepted+' of '+sent);
  return serial+' records, '+sent+' requests, '+(after.compared-before.compared)+' answers worked out both ways';
 });
 await check('the switch: off takes the long way, on the lean one, and check compares them',async()=>{
  assert.equal(setLeanRules('off'),'off');assert.equal(leanRules(),false);
  assert.equal(setLeanRules('on'),'on');assert.equal(leanRules(),true);
  assert.equal(setLeanRules('check'),'check');assert.equal(leanRules(),true);
 });
}finally{Date.now=clock;console.error=quiet;setLeanRules(was)}
console.log(failures?failures+' checks failed.':'lean-rules: all checks passed.');
if(failures)process.exitCode=1;
