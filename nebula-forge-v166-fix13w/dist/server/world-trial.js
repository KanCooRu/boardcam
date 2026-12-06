import {rankedAction} from './rank-simulation.js';
import {verifiedSave} from './growth-checks.js';
const jobs=['warrior','shadow','paladin','mage','archer'];
const length=30000;
export async function worldTrial(request,db,owner,reply){
 if(request.method==='GET'){
  const {results}=await db.prepare(`WITH places AS (SELECT owner,damage,ROW_NUMBER() OVER(ORDER BY damage DESC,achieved,owner) AS place FROM world_boss_bests)
   SELECT p.place,n.name,p.damage AS score,(p.owner=?) AS mine,profile.job,profile.outfit,profile.portrait FROM places p
   JOIN nicknames n ON n.owner=p.owner LEFT JOIN raid_profiles profile ON profile.owner=p.owner
   WHERE p.place<=50 OR p.owner=? ORDER BY p.place`).bind(owner,owner).all();
  return reply(200,{rows:results});
 }
 if(request.method!=='POST')return reply(405,{error:'지원하지 않는 요청입니다.'});
 if(request.headers.get('Origin')&&request.headers.get('Origin')!==new URL(request.url).origin)return reply(403,{error:'게임에서 다시 시도해 주세요.'});
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply(415,{error:'JSON 요청이 필요합니다.'});
 const data=await request.json().catch(()=>null),now=Date.now(),day=Math.floor(now/86400000);
 if(data?.action==='start'){
  // The run is certified with the character of the stored save (verified on every upload), so every account
  // that has saved a chosen class can record a run.
  const verified=await verifiedSave(db,owner,now);
  if(!verified)return reply(409,{error:'인증된 전투 기록이 필요합니다.'});
  const job=jobs.indexOf(verified.job),skills=data.skills,pet=Number.isInteger(data.pet)&&data.pet>=-1&&data.pet<64?data.pet:undefined;
  const picked=Array.isArray(skills)?skills.filter(id=>id!=null):[];
  if(job<0||!Array.isArray(skills)||skills.length>4||new Set(picked).size!==picked.length||
   picked.some(id=>!Number.isInteger(id)||id<0||id>=60||Math.floor((id%20)/4)!==job))return reply(400,{error:'직업 스킬 구성을 확인해 주세요.'});
  const sheet=rankedAction({state:verified.state},{action:'socialFighter',skills,pet},now),snapshot=sheet.world;
  // The boss opens with its stage, like its chests (the claim rule): a record below it certifies no run and takes
  // no place on the damage board. The game offers the boss only past that stage, so play is unchanged.
  if(sheet.worldGate!=='')return reply(403,{code:'feature_locked',error:String(sheet.worldGate||'월드보스가 아직 열리지 않았습니다.')});
  const seed=crypto.getRandomValues(new Uint32Array(1))[0];
  const id=crypto.randomUUID();
  const created=await db.prepare(`INSERT INTO world_boss_runs(id,owner,day,started,seed,snapshot)
   SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM world_boss_runs WHERE owner=? AND day=? AND damage IS NOT NULL)<3
   AND NOT EXISTS(SELECT 1 FROM world_boss_runs WHERE owner=? AND damage IS NULL AND started>?) RETURNING id`)
   .bind(id,owner,day,now,seed,JSON.stringify(snapshot),owner,day,owner,now-75000).first();
  if(!created)return reply(409,{error:'진행 중인 도전 또는 오늘의 기록 횟수를 확인해 주세요.'});
  await db.prepare('DELETE FROM world_boss_runs WHERE owner=? AND day<?').bind(owner,day-1).run();
  return reply(200,{id});
 }
 if(!['finish','cancel'].includes(data?.action)||typeof data.id!=='string'||data.id.length!==36)return reply(400,{error:'도전 정보를 확인해 주세요.'});
 if(data.action==='cancel'){
  await db.prepare('DELETE FROM world_boss_runs WHERE id=? AND owner=? AND damage IS NULL').bind(data.id,owner).run();return reply(200,{ok:true});
 }
 const run=await db.prepare('SELECT started,snapshot,seed,damage FROM world_boss_runs WHERE id=? AND owner=?').bind(data.id,owner).first();
 if(!run)return reply(404,{error:'도전 기록을 찾을 수 없습니다.'});
 if(run.damage!=null)return reply(200,{damage:run.damage});
 if(now-run.started<length||now-run.started>75000)return reply(409,{error:'도전 시간을 확인해 주세요.'});
 if(!Array.isArray(data.casts)||data.casts.length>120)return reply(400,{error:'시전 기록을 확인해 주세요.'});
 let last=-1;
 const bad=data.casts.some(pair=>{
  if(!Array.isArray(pair)||pair.length!==2)return true;
  const [time,id]=pair,valid=Number.isInteger(time)&&time>=0&&time>=last&&time<=length&&Number.isInteger(id)&&id>=0&&id<60;
  last=time;return !valid;
 });
 if(bad)return reply(400,{error:'시전 기록을 확인해 주세요.'});
 const damage=rankedAction({seed:run.seed},{action:'worldReplay',world:JSON.parse(run.snapshot),casts:data.casts},now).damage;
 if(!damage)return reply(400,{error:'시전 기록을 확인해 주세요.'});
 await db.batch([
  db.prepare('UPDATE world_boss_runs SET damage=? WHERE id=? AND owner=? AND damage IS NULL').bind(damage,data.id,owner),
  db.prepare(`INSERT INTO world_boss_bests(owner,damage,achieved) SELECT owner,damage,? FROM world_boss_runs WHERE id=? AND owner=? AND damage IS NOT NULL
   ON CONFLICT(owner) DO UPDATE SET damage=excluded.damage,achieved=excluded.achieved WHERE excluded.damage>world_boss_bests.damage`).bind(now,data.id,owner)
 ]);
 return reply(200,{damage:(await db.prepare('SELECT damage FROM world_boss_runs WHERE id=? AND owner=?').bind(data.id,owner).first()).damage});
}
