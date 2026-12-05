// Guilds: membership, roles (길드장 · 운영진 · 길드원), shared guild experience and the 24-hour rejoin wait.
// The tables are chat_guilds and chat_members, so guild chat, guild rankings and the knight card keep working.
// Keep these numbers in step with GUILD_* in web/game/economy-rules.js.
import {rankedAction} from './rank-simulation.js';
import {prohibitedChat,cleanText,normalName,nameProblem} from './text-rules.js';

export const GUILD_LEVEL_XP=[0,3000,8000,20000,35000,60000];
export const guildLevel=xp=>{let level=1;for(let i=1;i<GUILD_LEVEL_XP.length;i++)if((Number(xp)||0)>=GUILD_LEVEL_XP[i])level=i+1;return level};
export const guildCapacity=level=>level>=6?50:level>=3?40:30;
const DONATION={xp:10,contribution:10};
const MAX_OFFICERS=3,REJOIN_WAIT_MS=24*60*60*1000;
const ROLE_ORDER="CASE m.role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END";

const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(status,error)=>reply(status,{error});
const cleanName=normalName;
// The member who acts must still hold the role the check above read (a demotion or removal may land in between).
const STILL=`EXISTS(SELECT 1 FROM chat_members actor WHERE actor.owner=? AND actor.guild_key=? AND actor.role=?)`;

export const memberOf=(db,owner)=>db.prepare(`SELECT m.guild_key AS key,m.role,m.left_at AS "leftAt",g.name,g.xp,g.notice
 FROM chat_members m LEFT JOIN chat_guilds g ON g.guild_key=m.guild_key WHERE m.owner=?`).bind(owner).first();
const countOf=async(db,key)=>Number((await db.prepare('SELECT COUNT(*) AS c FROM chat_members WHERE guild_key=?').bind(key).first())?.c||0);
const refreshOrder=(db,key)=>db.prepare('INSERT OR REPLACE INTO guild_power_order(guild_key) VALUES(?)').bind(key);
function waitLeft(row,now){const until=Number(row?.leftAt||0)+REJOIN_WAIT_MS;return !row?.key&&row?.leftAt&&until>now?until:0}

function summary(row,members){
 const level=guildLevel(row.xp);
 return {key:row.key,name:row.name,level,xp:Number(row.xp)||0,levelXp:GUILD_LEVEL_XP[level-1],nextXp:GUILD_LEVEL_XP[level]??null,
  members,capacity:guildCapacity(level),notice:row.notice||''};
}

async function list(db,owner,now){
 const me=await memberOf(db,owner);
 const {results}=await db.prepare(`SELECT g.guild_key AS key,g.name,g.xp,
   (SELECT COUNT(*) FROM chat_members c WHERE c.guild_key=g.guild_key) AS members,
   (SELECT n.name FROM chat_members l JOIN nicknames n ON n.owner=l.owner WHERE l.guild_key=g.guild_key AND l.role='leader' LIMIT 1) AS leader
  FROM chat_guilds g WHERE EXISTS(SELECT 1 FROM chat_members e WHERE e.guild_key=g.guild_key)
  ORDER BY RANDOM() LIMIT 6`).bind().all();
 const guilds=results.map(g=>{const level=guildLevel(g.xp);return {key:g.key,name:g.name,level,members:Number(g.members)||0,capacity:guildCapacity(level),leader:g.leader||null}});
 return reply(200,{guilds,mine:me?.key||null,waitUntil:waitLeft(me,now)});
}

async function mine(db,owner,now){
 const me=await memberOf(db,owner);
 if(!me?.key)return reply(200,{guild:null,waitUntil:waitLeft(me,now)});
 const {results}=await db.prepare(`SELECT n.name,m.role,m.contribution,m.owner=? AS mine,p.level,p.job,p.outfit,p.portrait,k.current_power AS power
  FROM chat_members m JOIN nicknames n ON n.owner=m.owner LEFT JOIN raid_profiles p ON p.owner=m.owner
  LEFT JOIN ranked_progress k ON k.owner=m.owner WHERE m.guild_key=? ORDER BY ${ROLE_ORDER},m.contribution DESC,n.name`).bind(owner,me.key).all();
 const members=results.map(r=>({name:r.name,role:r.role,contribution:Number(r.contribution)||0,mine:!!Number(r.mine),level:r.level??null,job:r.job||null,
  outfit:r.outfit??null,portrait:r.portrait??null,power:Number(r.power)||0}));
 return reply(200,{guild:summary(me,members.length),role:me.role,members});
}

async function bodyOf(request){
 if(request.headers.get('Origin')&&request.headers.get('Origin')!==new URL(request.url).origin)return null;
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return null;
 return request.json().catch(()=>null);
}
const target=(db,key,name)=>db.prepare(`SELECT m.owner,m.role FROM chat_members m JOIN nicknames n ON n.owner=m.owner
 WHERE m.guild_key=? AND n.name_key=?`).bind(key,cleanName(name).toLowerCase()).first();

export async function joinGuild(db,owner,key,now,founding=false){
 const me=await memberOf(db,owner);
 if(me?.key)return me.key===key?{ok:true}:{status:409,error:'현재 길드에서 먼저 탈퇴해 주세요.'};
 const wait=waitLeft(me,now);if(wait)return {status:409,error:'탈퇴 후 24시간이 지나야 다른 길드에 가입할 수 있습니다.',waitUntil:wait};
 const guild=await db.prepare('SELECT guild_key AS key,xp FROM chat_guilds WHERE guild_key=?').bind(key).first();
 if(!guild)return {status:404,error:'해당 길드를 찾을 수 없습니다.'};
 const capacity=guildCapacity(guildLevel(guild.xp)),members=await countOf(db,key);
 // A guild everyone has left is gone. Its name can be founded again, which starts it over; nobody walks
 // into its old level and takes it over.
 if(!members&&!founding)return {status:404,error:'해당 길드를 찾을 수 없습니다.'};
 if(members>=capacity)return {status:409,error:'이 길드의 정원이 가득 찼습니다.'};
 await db.batch([
  // Holds the guild's row until this write ends: knights joining at the same moment are counted one after
  // the other, so the guild cannot pass its capacity or get two leaders.
  db.prepare('UPDATE chat_guilds SET xp=xp WHERE guild_key=?').bind(key),
  db.prepare(`INSERT INTO chat_members(owner,guild_key,role,contribution,joined_at,left_at)
   SELECT ?,?,CASE WHEN (SELECT COUNT(*) FROM chat_members WHERE guild_key=?)=0 THEN 'leader' ELSE 'member' END,0,?,0
   WHERE (SELECT COUNT(*) FROM chat_members WHERE guild_key=?)<? AND (?=1 OR (SELECT COUNT(*) FROM chat_members WHERE guild_key=?)>0)
   ON CONFLICT(owner) DO UPDATE SET guild_key=excluded.guild_key,role=excluded.role,contribution=0,joined_at=excluded.joined_at,left_at=0
   WHERE chat_members.guild_key IS NULL`).bind(owner,key,key,now,key,capacity,founding?1:0,key),
  refreshOrder(db,key)
 ]);
 const after=await memberOf(db,owner);
 return after?.key===key?{ok:true}:{status:409,error:'이 길드의 정원이 가득 찼습니다.'};
}
export async function createGuild(db,owner,name,now){
 const problem=nameProblem(name,1);
 if(problem==='format')return {status:400,error:'길드 이름은 1~12자의 한글·영문·숫자로 입력해 주세요.'};
 if(problem)return {status:400,error:'사용할 수 없는 길드 이름입니다.'};
 const me=await memberOf(db,owner),key=name.toLowerCase();
 if(me?.key)return {status:409,error:'현재 길드에서 먼저 탈퇴해 주세요.'};
 const wait=waitLeft(me,now);if(wait)return {status:409,error:'탈퇴 후 24시간이 지나야 새 길드를 만들 수 있습니다.',waitUntil:wait};
 const existing=await db.prepare('SELECT guild_key FROM chat_guilds WHERE guild_key=?').bind(key).first();
 if(existing&&await countOf(db,key))return {status:409,error:'이미 있는 길드 이름입니다.'};
 if(existing)await db.prepare('UPDATE chat_guilds SET name=?,founder=?,xp=0,notice=? WHERE guild_key=?').bind(name,owner,'',key).run();
 else await db.prepare('INSERT INTO chat_guilds(guild_key,name,founder,xp) VALUES(?,?,?,0)').bind(key,name,owner).run();
 return joinGuild(db,owner,key,now,true);
}
// The leader leaving hands the guild to the longest-serving 운영진, else the longest-serving member.
// The last member leaving leaves an empty guild that no longer appears in the list.
export async function leaveGuild(db,owner,now){
 const me=await memberOf(db,owner);if(!me?.key)return {ok:true};
 const statements=[db.prepare(`UPDATE chat_members SET guild_key=NULL,role='member',contribution=0,left_at=? WHERE owner=?`).bind(now,owner),refreshOrder(db,me.key)];
 if(me.role==='leader'){
  const heir=await db.prepare(`SELECT owner FROM chat_members m WHERE guild_key=? AND owner<>? ORDER BY ${ROLE_ORDER},joined_at,owner LIMIT 1`).bind(me.key,owner).first();
  if(heir)statements.push(db.prepare(`UPDATE chat_members SET role='leader' WHERE owner=? AND guild_key=?`).bind(heir.owner,me.key));
 }
 await db.batch(statements);return {ok:true};
}

async function manage(db,owner,data,now){
 const me=await memberOf(db,owner);
 if(!me?.key)return fail(403,'길드에 가입한 뒤 이용해 주세요.');
 const staff=me.role==='leader'||me.role==='officer';
 if(data.action==='notice'){
  if(!staff)return fail(403,'길드장과 운영진만 공지를 작성할 수 있습니다.');
  const text=cleanText(typeof data.notice==='string'?data.notice:'');
  if(text===null||Array.from(text).length>120||prohibitedChat(text))return fail(400,'공지를 120자 이내로 입력하고 금칙어를 확인해 주세요.');
  await db.prepare('UPDATE chat_guilds SET notice=? WHERE guild_key=? AND '+STILL).bind(text,me.key,owner,me.key,me.role).run();return reply(200,{ok:true});
 }
 const who=await target(db,me.key,data.name);
 if(!who)return fail(404,'길드원을 찾을 수 없습니다.');
 if(who.owner===owner)return fail(400,'자기 자신에게는 할 수 없습니다.');
 if(data.action==='kick'){
  if(!staff||me.role==='officer'&&who.role!=='member')return fail(403,'운영진은 길드원만, 길드장은 누구든 내보낼 수 있습니다.');
  // Removed members are not held by the 24-hour wait.
  await db.batch([db.prepare(`UPDATE chat_members SET guild_key=NULL,role='member',contribution=0,left_at=0 WHERE owner=? AND guild_key=?
   AND (?='leader' OR role='member') AND `+STILL).bind(who.owner,me.key,me.role,owner,me.key,me.role),refreshOrder(db,me.key)]);
  return reply(200,{ok:true});
 }
 if(me.role!=='leader')return fail(403,'길드장만 할 수 있습니다.');
 if(data.action==='promote'){
  if(who.role!=='member')return fail(409,'이미 운영진입니다.');
  const officers=Number((await db.prepare(`SELECT COUNT(*) AS c FROM chat_members WHERE guild_key=? AND role='officer'`).bind(me.key).first())?.c||0);
  if(officers>=MAX_OFFICERS)return fail(409,'운영진은 최대 '+MAX_OFFICERS+'명입니다.');
  // The limit is checked again inside the write, so two appointments at once cannot pass it.
  const done=await db.prepare(`UPDATE chat_members SET role='officer' WHERE owner=? AND guild_key=? AND role='member'
   AND (SELECT COUNT(*) FROM chat_members WHERE guild_key=? AND role='officer')<? AND `+STILL+' RETURNING owner')
   .bind(who.owner,me.key,me.key,MAX_OFFICERS,owner,me.key,'leader').first();
  return done?reply(200,{ok:true}):fail(409,'운영진은 최대 '+MAX_OFFICERS+'명입니다.');
 }
 if(data.action==='demote'){
  if(who.role!=='officer')return fail(409,'운영진이 아닙니다.');
  await db.prepare(`UPDATE chat_members SET role='member' WHERE owner=? AND guild_key=? AND role='officer' AND `+STILL).bind(who.owner,me.key,owner,me.key,'leader').run();return reply(200,{ok:true});
 }
 if(data.action==='transfer'){
  const officers=Number((await db.prepare(`SELECT COUNT(*) AS c FROM chat_members WHERE guild_key=? AND role='officer' AND owner<>?`).bind(me.key,who.owner).first())?.c||0);
  await db.batch([
   // Each step happens only if the one before it did: a member who left in the meantime is not made leader,
   // and the guild is never left without one.
   db.prepare(`UPDATE chat_members SET role='leader' WHERE owner=? AND guild_key=? AND `+STILL).bind(who.owner,me.key,owner,me.key,'leader'),
   db.prepare(`UPDATE chat_members SET role=? WHERE owner=? AND guild_key=? AND role='leader'
    AND EXISTS(SELECT 1 FROM chat_members heir WHERE heir.owner=? AND heir.guild_key=? AND heir.role='leader')`).bind(officers<MAX_OFFICERS?'officer':'member',owner,me.key,who.owner,me.key),
   db.prepare(`UPDATE chat_guilds SET founder=? WHERE guild_key=? AND EXISTS(SELECT 1 FROM chat_members heir WHERE heir.owner=? AND heir.guild_key=? AND heir.role='leader')`).bind(who.owner,me.key,who.owner,me.key)
  ]);
  return reply(200,{ok:true});
 }
 return fail(400,'길드 동작을 확인해 주세요.');
}

export async function guildRoute(request,env,path){
 const owner=request.headers.get('oai-authenticated-user-id'),db=env.DB,now=Date.now();
 if(!owner)return fail(401,'로그인이 필요합니다.');
 if(!await db.prepare('SELECT 1 FROM nicknames WHERE owner=?').bind(owner).first())return fail(403,'닉네임을 등록해 주세요.');
 if(request.method==='GET'){
  if(path==='/api/guild/list')return list(db,owner,now);
  if(path==='/api/guild/me')return mine(db,owner,now);
  return fail(404,'없는 요청입니다.');
 }
 if(request.method!=='POST'||path!=='/api/guild')return fail(405,'지원하지 않는 요청입니다.');
 const data=await bodyOf(request);
 if(!data||typeof data.action!=='string')return fail(400,'요청 형식을 확인해 주세요.');
 let out;
 if(data.action==='create')out=await createGuild(db,owner,cleanName(data.name),now);
 else if(data.action==='join')out=typeof data.key==='string'?await joinGuild(db,owner,cleanName(data.key).toLowerCase(),now):{status:400,error:'길드를 선택해 주세요.'};
 else if(data.action==='leave')out=await leaveGuild(db,owner,now);
 else return manage(db,owner,data,now);
 return out.ok?mine(db,owner,now):reply(out.status,{error:out.error,waitUntil:out.waitUntil||0});
}

// Donation: the save pays (gold out, guild coins and rewards in) through the server's reward rule, and the same
// write adds the guild's experience and the member's contribution. Only a member of a guild can donate.
export async function resolveGuildDonate(db,owner,state,input,now,meta){
 const me=await memberOf(db,owner);
 if(!me?.key)throw Error('길드에 가입한 뒤 기부할 수 있습니다.');
 const {state:updated,result}=rankedAction({state},{action:'economy',kind:'claim',input:{source:'guildDonate',id:input.id},meta},now);
 const statements=token=>[
  db.prepare(`UPDATE chat_guilds SET xp=xp+? WHERE guild_key=? AND EXISTS(SELECT 1 FROM player_action_receipts
   WHERE owner=? AND request_id=? AND revision=? AND operation_id=?)`).bind(DONATION.xp,me.key,owner,token.id,token.revision,token.nonce),
  db.prepare(`UPDATE chat_members SET contribution=contribution+? WHERE owner=? AND guild_key=? AND EXISTS(SELECT 1 FROM player_action_receipts
   WHERE owner=? AND request_id=? AND revision=? AND operation_id=?)`).bind(DONATION.contribution,owner,me.key,owner,token.id,token.revision,token.nonce)
 ];
 return {state:updated,result,statements};
}
