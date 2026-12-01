import {rankRecords} from './rank-records.js';
import {rankedAction} from './rank-simulation.js';
import {community, prohibitedChat} from './community.js';
import {playerSaveRoute} from './save-store.js';
import {trialTodayRoute} from './trial-runs.js';
import {trialRankingRoute} from './trial-ranking.js';
import {economyRoute,economyPath} from './economy-actions.js';
function reply(status,data){
 return Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
}
async function nickname(request,env){
 const owner=request.headers.get('oai-authenticated-user-id');
 if(!owner)return reply(401,{error:'로그인 후 이름을 등록해 주세요.'});
 const db=env.DB;
 const current=()=>db.prepare('SELECT name FROM nicknames WHERE owner=?').bind(owner).first();
 if(request.method==='GET')return reply(200,{name:(await current())?.name||null});
 if(request.method!=='POST')return reply(405,{error:'지원하지 않는 요청입니다.'});
 if(request.headers.get('Origin')&&request.headers.get('Origin')!==new URL(request.url).origin)return reply(403,{error:'게임에서 다시 시도해 주세요.'});
 if(!request.headers.get('content-type')?.startsWith('application/json'))return reply(415,{error:'입력 형식을 확인해 주세요.'});
 const body=await request.json().catch(()=>null);
 const name=typeof body?.name==='string'?body.name.normalize('NFKC').trim().replace(/\s+/gu,' '):'';
 // A returning account can resume its own previously registered one-character name.
 if(body?.action==='claim'&&Array.from(name).length===1&&(await current())?.name===name)return reply(200,{name});
 if(!/^[\p{L}\p{N} _-]{2,12}$/u.test(name)||!['claim','rename','check'].includes(body?.action))return reply(400,{error:'이름을 2~12자로 입력해 주세요.'});
 const key=name.toLowerCase();
 const conflict=()=>reply(409,{error:'이미 사용 중인 이름입니다.'});
 if(body.action==='check'){
  const existing=await db.prepare('SELECT owner FROM nicknames WHERE name_key=?').bind(key).first();
  return existing&&existing.owner!==owner?conflict():reply(200,{name});
 }
 const policy=body.action==='rename'?'DO UPDATE SET name=excluded.name,name_key=excluded.name_key':'DO NOTHING';
 try{
  await db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES (?,?,?) ON CONFLICT(owner) '+policy).bind(owner,key,name).run();
 }catch(error){
  if(/unique constraint|SQLITE_CONSTRAINT_UNIQUE/i.test(String(error?.cause||error)))return conflict();
  throw error;
 }
 return reply(200,{name:(await current()).name});
}
const raidJobs=new Set(['warrior','shadow','paladin','mage','archer']);
const raidOutfits=new Set(['0','1','2','3','4','5','event','season2']);
// A ranked knight's public card: only what the rankings, raids and guild lists already show to everyone.
// No account id, wallet or save leaves the server.
// Verified sheets change only with a new revision, so a card is computed once per revision.
const profileCache=new Map();
async function rankPlayer(request,db){
 const owner=request.headers.get('oai-authenticated-user-id');
 if(!owner)return reply(401,{error:'로그인 후 이용해 주세요.'});
 if(request.method!=='GET')return reply(405,{error:'지원하지 않는 요청입니다.'});
 const name=String(new URL(request.url).searchParams.get('name')||'').normalize('NFKC').trim().replace(/\s+/gu,' ');
 if(!/^[\p{L}\p{N} _-]{1,12}$/u.test(name))return reply(400,{error:'기사 이름을 확인해 주세요.'});
 const row=await db.prepare(`SELECT n.owner AS who,n.name,p.job,p.power,p.current_power,p.stage,p.tower,p.revision,p.sheet,
   r.level,r.job AS raid_job,r.outfit,r.weapon,r.portrait,g.name AS guild,w.damage AS boss,ps.data AS save,ps.revision AS save_revision
   FROM nicknames n LEFT JOIN ranked_progress p ON p.owner=n.owner LEFT JOIN raid_profiles r ON r.owner=n.owner
   LEFT JOIN player_saves ps ON ps.owner=n.owner
   LEFT JOIN chat_members m ON m.owner=n.owner LEFT JOIN chat_guilds g ON g.guild_key=m.guild_key
   LEFT JOIN world_boss_bests w ON w.owner=n.owner WHERE n.name_key=?`).bind(name.toLowerCase()).first();
 if(!row)return reply(404,{error:'기사를 찾을 수 없습니다.'});
 const above=async(column,value)=>value>0?1+Number((await db.prepare(`SELECT COUNT(*) AS c FROM ranked_progress p JOIN nicknames n ON n.owner=p.owner WHERE p.${column}>?`).bind(value).first())?.c||0):null;
 const power=Number(row.power)||0,stage=Number(row.stage)||0;
 // Abilities come from the stored adventure save, the same character the ranked power is measured from.
 // The ranked sheet is the fallback (a row adopted from the adventure keeps its starter sheet).
 let detail=null;
 const source=row.save?{key:row.who+':save:'+row.save_revision,read:()=>{
   const save=JSON.parse(row.save);if(!save||typeof save!=='object'||save.testOnly)return null;
   const state=rankedAction({state:save},{action:'economyMigrate'});
   return rankedAction({state},{action:'socialProfile'});
  }}:row.sheet?{key:row.who+':sheet:'+row.revision,read:()=>rankedAction(JSON.parse(row.sheet),{action:'socialProfile'})}:null;
 if(source){
  detail=profileCache.get(source.key);
  if(!detail){
   try{detail=source.read()}catch{detail=null}
   if(detail){if(profileCache.size>5000)profileCache.clear();profileCache.set(source.key,detail)}
  }
 }
 return reply(200,{player:{
  name:row.name,mine:row.who===owner,job:row.raid_job||row.job||null,level:row.level??null,
  outfit:row.outfit??null,weapon:row.weapon??null,portrait:row.portrait??null,
  power,currentPower:Number(row.current_power)||0,stage,tower:Number(row.tower)||0,guild:row.guild||null,worldBoss:Number(row.boss)||0,
  ranks:{power:await above('power',power),stage:await above('stage',stage)},
  stats:detail?.stats||null
 }});
}
async function raidProfile(request,env,recruit){
 const owner=request.headers.get('oai-authenticated-user-id');
 if(!owner)return reply(401,{error:'로그인 후 이용해 주세요.'});
 if(request.method!=='POST')return reply(405,{error:'지원하지 않는 요청입니다.'});
 if(request.headers.get('Origin')&&request.headers.get('Origin')!==new URL(request.url).origin)return reply(403,{error:'게임에서 다시 시도해 주세요.'});
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply(415,{error:'입력 형식을 확인해 주세요.'});
 const row=await request.json().catch(()=>null);
 if(!row||!Number.isSafeInteger(row.level)||row.level<1||row.level>1000000||!raidJobs.has(row.job)||!raidOutfits.has(row.outfit)||
  !Number.isInteger(row.weapon)||row.weapon<0||row.weapon>6||!Number.isInteger(row.portrait)||row.portrait< -1||row.portrait>=20)
  return reply(400,{error:'기사 기록을 확인해 주세요.'});
 // Membership is tied to an authenticated, registered player. Nickname changes are read at recruitment.
 await env.DB.prepare(`INSERT INTO raid_profiles (owner,level,job,outfit,weapon,portrait)
   SELECT owner,?,?,?,?,? FROM nicknames WHERE owner=?
   ON CONFLICT(owner) DO UPDATE SET level=excluded.level,job=excluded.job,outfit=excluded.outfit,
   weapon=excluded.weapon,portrait=excluded.portrait`).bind(row.level,row.job,row.outfit,row.weapon,row.portrait,owner).run();
 if(!recruit)return reply(200,{ok:true});
 const batch=await env.DB.prepare(`SELECT n.name,p.level,p.job,p.outfit,p.weapon,p.portrait FROM raid_profiles AS p
    JOIN nicknames AS n ON n.owner=p.owner WHERE p.level BETWEEN ? AND ? AND p.owner<>?
    ORDER BY RANDOM() LIMIT 4`).bind(Math.max(1,row.level-10),row.level+10,owner).all();
 return reply(200,{members:batch.results});
}
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(path==='/api/chat/moderation'||path.startsWith('/api/community/')){
   try{return await community(request,env,path)}catch{return reply(503,{error:'서버에서 기록을 불러오지 못했습니다.'})}
  }
  if(path==='/api/trial/today'||path==='/api/trial/ranking'){
   try{return path.endsWith('/today')?await trialTodayRoute(request,env.DB):await trialRankingRoute(request,env.DB)}
   catch{return reply(503,{error:'오늘의 탑 기록을 불러오지 못했습니다.'})}
  }
  if(economyPath(path)){
   try{return await economyRoute(request,env.DB,path)}
   catch{return reply(503,{error:'서버 판정을 확인하지 못했습니다.'})}
  }
  if(path==='/api/save'){
   try{return await playerSaveRoute(request,env.DB)}
   catch{return reply(503,{error:'서버 저장을 확인하지 못했습니다.'})}
  }
  if(path==='/api/ranked-progress'){
   try{return await rankRecords(request,env.DB)}
   catch{return reply(503,{error:'검증 서버에 연결할 수 없습니다.'})}
  }
  if(path==='/api/rankings/player'){
   try{return await rankPlayer(request,env.DB)}
   catch{return reply(503,{error:'기사 정보를 불러오지 못했습니다.'})}
  }
  if(path==='/api/rankings'){
   try{return await gameRankings(request,env.DB)}
   catch{return reply(503,{error:'랭킹 서버에 연결할 수 없습니다.'})}
  }
  if(path==='/api/chat'||path==='/api/chat/guild'){
   try{return await gameChat(request,env,path.endsWith('/guild'))}
   catch{return reply(503,{error:'채팅 서버 연결을 확인해 주세요.'})}
  }
  if(path==='/api/raid/profile'||path==='/api/raid/recruit'){
   try{return await raidProfile(request,env,path.endsWith('/recruit'))}
   catch{return reply(503,{error:'기사 기록을 불러올 수 없습니다.'})}
  }
  if((path==='/unity-battle/UnityPlayer.wasm'||path==='/unity-battle/UnityPlayer.data')&&
     (request.method==='GET'||request.method==='HEAD')){
   const code=path.endsWith('.wasm');
   const packedUrl=new URL(code?'./player-code.bin':'./player-data.bin',request.url);
   const packed=await env.ASSETS.fetch(new Request(packedUrl,{method:request.method}));
   // A Windows build can also be deployed with its regular, uncompressed Unity output.
   if(!packed.ok)return env.ASSETS.fetch(request);
   const body=packed.body&&request.method==='GET'?packed.body.pipeThrough(new DecompressionStream('gzip')):null;
   return new Response(body,{headers:{'Content-Type':code?'application/wasm':'application/octet-stream','Cache-Control':'public, max-age=3600'}});
  }
  if(path!=='/api/nickname')return env.ASSETS.fetch(request);
  try{return await nickname(request,env)}
  catch{return reply(503,{error:'이름 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'})}
 }
};

const chatChannels=new Set(['world','guild','whisper']);
const normalizedName=value=>typeof value==='string'?value.normalize('NFKC').trim().replace(/\s+/gu,' '):'';
const guildState=(db,owner)=>db.prepare(`SELECT g.name,CASE WHEN g.founder=? THEN 'leader' ELSE 'member' END AS role
 FROM chat_members m LEFT JOIN chat_guilds g ON g.guild_key=m.guild_key WHERE m.owner=?`).bind(owner,owner).first();

async function chatGuild(db,owner,data){
 const state=await guildState(db,owner);
 const {action}=data;
 if(!['resume','join','create','leave'].includes(action))return reply(400,{error:'길드 동작을 확인해 주세요.'});
 const name=normalizedName(data.name),key=name.toLowerCase();
 if(action==='resume')return reply(200,{guild:state||{name:null}});
 if(action==='leave'){
  await db.batch([
   db.prepare(`INSERT OR REPLACE INTO guild_power_order(guild_key)
    SELECT guild_key FROM chat_members WHERE owner=? AND guild_key=?`).bind(owner,key),
   db.prepare(`INSERT INTO chat_members(owner,guild_key) VALUES(?,NULL) ON CONFLICT(owner)
    DO UPDATE SET guild_key=NULL WHERE chat_members.guild_key=?`).bind(owner,key)
  ]);
 }else{
  if(!/^[\p{L}\p{N} _-]{1,12}$/u.test(name))return reply(400,{error:'길드 이름을 확인해 주세요.'});
  if(state?.name&&state.name.toLowerCase()!==key)return reply(409,{error:'현재 길드에서 먼저 탈퇴해 주세요.'});
  const starter=key==='별빛 기사단';
  if(action!=='join'||starter){
   await db.prepare('INSERT INTO chat_guilds(guild_key,name,founder) VALUES(?,?,?) ON CONFLICT DO NOTHING')
    .bind(key,name,starter?null:owner).run();
  }
  const group=await db.prepare('SELECT founder FROM chat_guilds WHERE guild_key=?').bind(key).first();
  if(!group)return reply(404,{error:'해당 이름의 길드를 찾을 수 없습니다.'});
  if(action==='create'&&group.founder!==owner)return reply(409,{error:'이미 있는 길드입니다. 가입을 눌러 주세요.'});
  await db.batch([
   db.prepare(`INSERT OR REPLACE INTO guild_power_order(guild_key)
    SELECT ? WHERE NOT EXISTS (SELECT 1 FROM chat_members WHERE owner=? AND guild_key IS NOT NULL)`).bind(key,owner),
   db.prepare(`INSERT INTO chat_members(owner,guild_key) SELECT ?,? WHERE
    (SELECT COUNT(*) FROM chat_members WHERE guild_key=?)<30
    ON CONFLICT(owner) DO UPDATE SET guild_key=excluded.guild_key WHERE chat_members.guild_key IS NULL`).bind(owner,key,key)
  ]);
 }
 const updated=await guildState(db,owner);
 if(action!=='leave'&&!updated?.name)return reply(409,{error:'이 길드의 정원이 가득 찼습니다.'});
 return reply(200,{guild:updated||{name:null}});
}

async function gameChat(request,env,isGuild){
 const owner=request.headers.get('oai-authenticated-user-id'),db=env.DB;
 if(!owner)return reply(401,{error:'로그인 후 채팅을 이용해 주세요.'});
 const url=new URL(request.url),post=request.method==='POST';
 if(!post&&(isGuild||request.method!=='GET'))return reply(405,{error:'지원하지 않는 요청입니다.'});
 let data={};
 if(post){
  if(request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return reply(403,{error:'게임에서 다시 시도해 주세요.'});
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply(415,{error:'입력 형식을 확인해 주세요.'});
  data=await request.json().catch(()=>null);
  if(!data||typeof data!=='object')return reply(400,{error:'입력을 확인해 주세요.'});
 }
 if(!await db.prepare('SELECT 1 FROM nicknames WHERE owner=?').bind(owner).first())return reply(403,{error:'캐릭터 닉네임 등록 후 이용해 주세요.'});
 if(isGuild)return chatGuild(db,owner,data);
 const channel=post?data.channel:url.searchParams.get('channel');
 if(!chatChannels.has(channel))return reply(400,{error:'채널을 확인해 주세요.'});
 const room=channel==='guild'?(await guildState(db,owner))?.name:null;
 if(channel==='guild'&&!room)return reply(403,{error:'길드 가입 후 이용해 주세요.'});
 if(post&&channel==='guild'&&data.room!==room)return reply(409,{error:'길드가 변경되었습니다. 길드 채널을 다시 열어 주세요.'});
 if(!post){
  const after=Number(url.searchParams.get('after')||0);
  if(!Number.isSafeInteger(after)||after<0)return reply(400,{error:'메시지 번호를 확인해 주세요.'});
  const where={world:'',guild:'AND m.guild_key=? AND m.guild_key=(SELECT guild_key FROM chat_members WHERE owner=?)',
   whisper:'AND (m.sender=? OR m.recipient=?)'}[channel];
  const scopes=channel==='world'?[]:channel==='guild'?[room.toLowerCase(),owner]:[owner,owner];
  const limit=url.searchParams.get('preview')==='1'?1:50;
  const {results}=await db.prepare(`SELECT m.id,n.name AS sender,r.name AS recipient,m.sender=? AS mine,
    m.body,m.sent_at AS at,m.portrait FROM chat_messages m JOIN nicknames n ON n.owner=m.sender
    LEFT JOIN nicknames r ON r.owner=m.recipient WHERE m.channel=? ${where} AND m.id>?
    AND NOT EXISTS(SELECT 1 FROM chat_blocks b WHERE b.owner=? AND b.blocked=m.sender)
    ORDER BY m.id ${after?'ASC':'DESC'} LIMIT ?`).bind(owner,channel,...scopes,after,owner,limit).all();
  return reply(200,{room,messages:after?results:results.reverse()});
 }
 const body=typeof data.text==='string'?data.text.trim():'',nonce=data.nonce;
 if(!body||Array.from(body).length>200||/[\u0000-\u001f\u007f]/u.test(body)||typeof nonce!=='string'||!/^[\w-]{12,64}$/.test(nonce))
  return reply(400,{error:'메시지를 1~200자로 입력해 주세요.'});
 if(await db.prepare('SELECT id FROM chat_messages WHERE sender=? AND nonce=?').bind(owner,nonce).first())return reply(200,{ok:true});
 if(prohibitedChat(body))return reply(422,{error:'금칙어가 포함되어 전송할 수 없습니다.'});
 const target=channel==='whisper'?await db.prepare('SELECT owner FROM nicknames WHERE name_key=?').bind(normalizedName(data.to).toLowerCase()).first():null;
 if(channel==='whisper'&&(!target||target.owner===owner))return reply(400,{error:target?'다른 기사에게 보낼 수 있습니다.':'받는 기사 이름을 찾을 수 없습니다.'});
 if(target && await db.prepare('SELECT 1 FROM chat_blocks WHERE (owner=? AND blocked=?) OR (owner=? AND blocked=?)').bind(owner,target.owner,target.owner,owner).first())return reply(403,{error:'이 기사에게 귓속말을 보낼 수 없습니다.'});
 const portrait=Number.isInteger(data.portrait)&&data.portrait>=0&&data.portrait<20?data.portrait:0;
 const now=Date.now();
 // Resolve membership again in the write so leaving cannot race a guild message.
 const wrote=await db.prepare(`INSERT INTO chat_messages(channel,sender,recipient,guild_key,nonce,body,portrait,sent_at)
   SELECT ?,?,?,scope,?,?,?,? FROM (SELECT CASE WHEN ?='guild' THEN (SELECT guild_key FROM chat_members WHERE owner=?) END AS scope)
   WHERE (?<>'guild' OR scope=?) AND NOT EXISTS
   (SELECT 1 FROM chat_blocks WHERE (owner=? AND blocked=?) OR (owner=? AND blocked=?)) AND NOT EXISTS
   (SELECT 1 FROM chat_messages WHERE sender=? AND sent_at>?) ON CONFLICT(sender,nonce) DO NOTHING RETURNING id`)
   .bind(channel,owner,target?.owner||null,nonce,body,portrait,now,channel,owner,channel,room?.toLowerCase()||null,target?.owner||null,owner,owner,target?.owner||null,owner,now-1000).first();
 if(!wrote&&!await db.prepare('SELECT id FROM chat_messages WHERE sender=? AND nonce=?').bind(owner,nonce).first())
  return reply(429,{error:'잠시 후 다시 전송해 주세요.'});
 return reply(200,{ok:true});
}

async function gameRankings(request,db){
 const owner=request.headers.get('oai-authenticated-user-id');
 if(!owner)return reply(401,{error:'로그인 후 이용해 주세요.'});
 if(request.method==='POST')return reply(405,{error:'랭킹은 서버에서 확인한 전투 기록으로 갱신됩니다.'});
 if(request.method!=='GET')return reply(405,{error:'지원하지 않는 요청입니다.'});
 const board=new URL(request.url).searchParams.get('board');
 if(!['power','stage','guild'].includes(board))return reply(400,{error:'랭킹 종류를 확인해 주세요.'});
 // A guild awaits its first complete roster snapshot. A historical peak cannot fill in a missing current power.
 const scores=board==='guild'?`SELECT g.guild_key AS id,g.name,
    CASE WHEN COUNT(p.current_power)=COUNT(*) THEN SUM(p.current_power) END AS score,
    COALESCE(o.arrival,0) AS arrival,g.guild_key=(SELECT guild_key FROM chat_members WHERE owner=?) AS mine
    FROM chat_guilds g JOIN chat_members m ON m.guild_key=g.guild_key
    LEFT JOIN ranked_progress p ON p.owner=m.owner LEFT JOIN guild_power_order o ON o.guild_key=g.guild_key
    GROUP BY g.guild_key,g.name,o.arrival`:
    `SELECT p.owner AS id,n.name,p.${board} AS score,p.owner=? AS mine FROM ranked_progress p
     JOIN nicknames n ON n.owner=p.owner WHERE p.${board}>0`;
 // Pre-update ties have no arrival history. Preserve their former display order until a total changes.
 const order=board==='guild'?'score DESC,arrival,name,id':'score DESC,name,id';
 const {results}=await db.prepare(`WITH scores AS (${scores}), placed AS (
   SELECT id,name,score,mine,${board==='guild'?'':'RANK() OVER (ORDER BY score DESC) AS personal_place,'}
   ROW_NUMBER() OVER (ORDER BY ${order}) AS pos FROM scores)
   SELECT placed.name,score,COALESCE(mine,0) AS mine,
   CASE WHEN score IS NOT NULL THEN ${board==='guild'?'pos':'personal_place'} END AS place${board==='guild'?'':',profile.job,profile.outfit,profile.portrait'}
   FROM placed ${board==='guild'?'':'LEFT JOIN raid_profiles profile ON profile.owner=placed.id'}
   WHERE pos<=50 OR mine=1 ORDER BY pos`).bind(owner).all();
 return reply(200,{rows:results});
}
