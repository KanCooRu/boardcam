import {rankedAction} from './rank-simulation.js';
import {worldTrial} from './world-trial.js';
import {serverGuildLevel} from './growth-checks.js';
import {leanRules,leanAnswer} from './rule-cache.js';
function reply(status, data) {
 return Response.json(data, {status, headers: {'Cache-Control':'private, no-store'}});
}
import {prohibitedChat,cleanText,normalName} from './text-rules.js';
export {prohibitedChat};
const reasons=new Set(['욕설·괴롭힘','광고·도배','개인정보 노출','기타']);
const normalize=value=>normalName(value).toLowerCase();
// One account can block BLOCK_LIMIT knights and send REPORTS_A_DAY reports in 24 hours.
const BLOCK_LIMIT=200,REPORTS_A_DAY=40;
// Arena duel, settled through the economy route (/api/arena/duel). Both knights fight with the verified character
// of their stored saves (the opponent with its own saved arena skills); the rule then spends the entry and pays
// from this replay. A resent request id returns its first receipt, so one duel settles once.
const arenaJobs=new Set(['warrior','shadow','paladin','mage','archer']);
// The stage whose clearing opens the arena (the game's FEATURE_GATES.arena; tests/security-low.mjs holds the two together).
export const ARENA_OPEN_STAGE=40;
// The board shows this many knights; a knight keeps this many of their own latest duels; a knight not yet rated shows the starting rating.
export const ARENA_BOARD_ROWS=50,ARENA_LOG_ROWS=20,ARENA_START_RATING=1000;
async function arenaPairKey(owner,rival){
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('arena-pair\n'+owner+'\n'+rival)));
 return Array.from(bytes.slice(0,8),byte=>byte.toString(16).padStart(2,'0')).join('');
}
export async function resolveArenaDuel(db,owner,state,input,now){
 const fail=(message,status=422,code='arena_invalid')=>{throw Object.assign(Error(message),{status,code})};
 const mine=await db.prepare('SELECT 1 AS listed FROM ranked_progress WHERE owner=?').bind(owner).first();
 const target=await db.prepare(`SELECT n.owner,n.name,s.data,COALESCE(p.job,r.job) AS job,p.outfit,p.weapon FROM nicknames n JOIN ranked_progress r ON n.owner=r.owner
  JOIN player_saves s ON s.owner=n.owner LEFT JOIN raid_profiles p ON p.owner=n.owner WHERE n.name_key=? AND n.owner<>?`).bind(normalize(input.name),owner).first();
 let rival=null;
 try{rival=JSON.parse(target?.data)}catch{}
 if(!mine||!target||!arenaJobs.has(state?.classId)||!rival||rival.testOnly||!arenaJobs.has(rival.classId))fail('인증된 대결 기록을 찾을 수 없습니다.',404,'arena_not_found');
 const rivalGuild=await serverGuildLevel(db,target.owner);
 const read=leanAnswer('arena opponent',()=>{
  const sheet=rankedAction({state:rival},{action:'socialFighter',verify:true,guildLevel:rivalGuild,...(leanRules()?{lean:true,only:'arena'}:{})},now);
  return {arena:sheet.arena,open:sheet.arenaOpen===true};
 });
 // An opponent is a knight who has reached the arena (the list offers no other): an account made a minute ago is
 // not a prize to farm. The same knight pays the winner's prize twice a day (economyArenaRule), counted under a key
 // only this pair of accounts has, so the ledger the device reads names no account.
 if(!read.open)fail('아직 아레나가 열리지 않은 기사와는 대결할 수 없습니다. 다른 상대를 골라 주세요.',422,'arena_rival_locked');
 const enemy=read.arena,key=await arenaPairKey(owner,target.owner);
 const seed=crypto.getRandomValues(new Uint32Array(1))[0];
 const {sheets,...duel}=rankedAction({state},{action:'socialDuel',verify:true,guildLevel:await serverGuildLevel(db,owner),enemy,skills:input.skills,pet:input.pet,seed},now);
 const opponent={name:target.name,job:target.job||'',outfit:target.outfit??'0',weapon:Number(target.weapon)||0,key};
 const {state:updated,result}=rankedAction({state},{action:'economy',kind:'arena',input:{opponent,duel}},now);
 // The board row and the duel log are written with the save itself (one batch), so a resent request adds nothing.
 const entry=JSON.stringify({won:result.won===true,change:Number.isSafeInteger(result.change)?result.change:0,rating:result.rating,...(result.limited?{limited:true}:{})});
 // The receipt nonce belongs only to this attempt at the save: a competing revision writes neither row.
 const settled='EXISTS(SELECT 1 FROM player_action_receipts WHERE owner=? AND request_id=? AND revision=? AND operation_id=?)';
 const statements=token=>[
  db.prepare(`INSERT INTO arena_ratings(owner,rating,wins,losses,reached_at) SELECT ?,?,?,?,? WHERE ${settled}
   ON CONFLICT(owner) DO UPDATE SET reached_at=CASE WHEN arena_ratings.rating=excluded.rating THEN arena_ratings.reached_at ELSE excluded.reached_at END,
    rating=excluded.rating,wins=excluded.wins,losses=excluded.losses`).bind(owner,result.rating,result.wins,result.losses,now,owner,token.id,token.revision,token.nonce),
  db.prepare(`INSERT INTO arena_results(owner,id,opponent,at,result) SELECT ?,?,?,?,? WHERE ${settled}`).bind(owner,token.id,target.owner,now,entry,owner,token.id,token.revision,token.nonce),
  db.prepare(`DELETE FROM arena_results WHERE owner=? AND at<(SELECT at FROM arena_results WHERE owner=? ORDER BY at DESC LIMIT 1 OFFSET ?)`).bind(owner,owner,ARENA_LOG_ROWS-1)
 ];
 // The receipt keeps the seed and both sheets, so the timeline can be replayed and checked anywhere.
 return {state:updated,result:{...result,name:target.name,seed:duel.seed,sheets},statements};
}
// The arena screen in one answer: the board (top ARENA_BOARD_ROWS by rating), the asker's own place, five opponents
// near the asker's power and the asker's latest duels. A knight is on the board once the server has settled a duel
// for them; one who fought before the board existed is entered from the ledger of their stored save on first sight.
async function arenaScreen(db,owner,page){
 let mine=await db.prepare('SELECT rating,wins,losses,reached_at FROM arena_ratings WHERE owner=?').bind(owner).first();
 if(!mine){
  const stored=await db.prepare('SELECT data FROM player_saves WHERE owner=?').bind(owner).first();
  let record=null;
  try{record=JSON.parse(stored?.data)?.economyClaims?.arenaRecord}catch{}
  const count=value=>Number.isSafeInteger(value)&&value>=0&&value<=1e9?value:null;
  const rating=count(record?.rating),wins=count(record?.wins),losses=count(record?.losses);
  if(rating!==null&&wins!==null&&losses!==null&&wins+losses>0){
   await db.prepare('INSERT INTO arena_ratings(owner,rating,wins,losses,reached_at) VALUES(?,?,?,?,?) ON CONFLICT(owner) DO NOTHING').bind(owner,rating,wins,losses,Date.now()).run();
   mine=await db.prepare('SELECT rating,wins,losses,reached_at FROM arena_ratings WHERE owner=?').bind(owner).first();
  }
 }
 const profile=`COALESCE(p.job,r.job) AS job,p.level,p.outfit,p.weapon,p.portrait`;
 const [board,above,total,foes,log,self]=await Promise.all([
  db.prepare(`SELECT n.name,a.rating,a.owner=? AS mine,${profile} FROM arena_ratings a JOIN nicknames n ON n.owner=a.owner
    LEFT JOIN ranked_progress r ON r.owner=a.owner LEFT JOIN raid_profiles p ON p.owner=a.owner
    ORDER BY a.rating DESC,a.reached_at,n.name LIMIT ?`).bind(owner,ARENA_BOARD_ROWS).all(),
  mine?db.prepare('SELECT COUNT(*) AS n FROM arena_ratings WHERE rating>? OR (rating=? AND reached_at<?)').bind(mine.rating,mine.rating,mine.reached_at).first():null,
  db.prepare('SELECT COUNT(*) AS n FROM arena_ratings WHERE rating>=?').bind(0).first(),
  db.prepare(`SELECT n.name,r.current_power AS power,COALESCE(a.rating,?) AS rating,${profile} FROM ranked_progress r JOIN nicknames n ON n.owner=r.owner
    LEFT JOIN raid_profiles p ON p.owner=r.owner LEFT JOIN arena_ratings a ON a.owner=r.owner WHERE r.owner<>? AND r.current_power>0 AND r.stage>=?
    ORDER BY ABS(r.current_power-COALESCE((SELECT current_power FROM ranked_progress WHERE owner=?),0)),n.name LIMIT 5 OFFSET ?`).bind(ARENA_START_RATING,owner,ARENA_OPEN_STAGE,owner,page*5).all(),
  db.prepare(`SELECT n.name,x.at,x.result FROM arena_results x JOIN nicknames n ON n.owner=x.opponent WHERE x.owner=? ORDER BY x.at DESC LIMIT ?`).bind(owner,ARENA_LOG_ROWS).all(),
  db.prepare(`SELECT r.current_power AS power,${profile} FROM ranked_progress r LEFT JOIN raid_profiles p ON p.owner=r.owner WHERE r.owner=?`).bind(owner).first()
 ]);
 const duels=log.results.map(row=>{
  let entry=null;try{entry=JSON.parse(row.result)}catch{}
  return entry&&typeof entry==='object'?{name:row.name,at:row.at,won:entry.won===true,change:Number(entry.change)||0,rating:Number(entry.rating)||0,...(entry.limited?{limited:true}:{})}:null;
 }).filter(Boolean);
 return {rows:foes.results,page,board:board.results.map((row,i)=>({...row,place:i+1})),
  me:{place:mine?above.n+1:null,rating:mine?mine.rating:ARENA_START_RATING,wins:mine?mine.wins:0,losses:mine?mine.losses:0,power:self?.power??null},
  total:total.n,log:duels};
}
export async function community(request,env,path) {
 const owner=request.headers.get('oai-authenticated-user-id'),db=env.DB;
 if(!owner)return reply(401,{error:'로그인이 필요합니다.'});
 const url=new URL(request.url);
 if(!await db.prepare('SELECT 1 FROM nicknames WHERE owner=?').bind(owner).first())return reply(403,{error:'닉네임을 등록해 주세요.'});
 if(path==='/api/community/worldboss')return worldTrial(request,db,owner,reply);
 if(path==='/api/community/roster' && request.method==='GET'){
  const guild=await db.prepare('SELECT m.guild_key,g.notice FROM chat_members m LEFT JOIN chat_guilds g ON g.guild_key=m.guild_key WHERE m.owner=?').bind(owner).first();
  if(!guild?.guild_key)return reply(200,{guild:null,rows:[]});
  const {results}=await db.prepare(`SELECT n.name, n.owner=? AS mine, m.role,
    p.level,p.job,p.outfit,k.current_power AS power FROM chat_members m JOIN nicknames n ON n.owner=m.owner
    JOIN chat_guilds g ON g.guild_key=m.guild_key LEFT JOIN raid_profiles p ON p.owner=m.owner
    LEFT JOIN ranked_progress k ON k.owner=m.owner WHERE m.guild_key=? ORDER BY mine DESC,CASE m.role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END,n.name`).bind(owner,guild.guild_key).all();
  return reply(200,{guild:guild.guild_key,notice:guild.notice,rows:results});
 }
 if(path==='/api/community/guild-notice'&&request.method==='POST'){
  if(request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return reply(403,{error:'게임에서 다시 시도해 주세요.'});
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply(415,{error:'JSON 요청이 필요합니다.'});
  const body=await request.json().catch(()=>null),notice=cleanText(body?.notice)||'';
  if(!notice||Array.from(notice).length>120||prohibitedChat(notice))return reply(400,{error:'공지를 1~120자로 입력하고 금칙어를 확인해 주세요.'});
  const updated=await db.prepare(`UPDATE chat_guilds SET notice=? WHERE guild_key=(SELECT guild_key FROM chat_members WHERE owner=? AND role IN ('leader','officer')) RETURNING guild_key`).bind(notice,owner).first();
  return updated?reply(200,{ok:true}):reply(403,{error:'길드장과 운영진만 공지를 작성할 수 있습니다.'});
 }
 if(path==='/api/community/arena' && request.method==='GET'){
  // page: the next five nearest opponents ("다른 상대"), a handful of pages at most.
  const asked=url.searchParams.get('page'),page=/^[0-3]$/.test(asked||'')?Number(asked):0;
  return reply(200,await arenaScreen(db,owner,page));
 }
 if(path!=='/api/chat/moderation')return reply(404,{error:'요청을 찾을 수 없습니다.'});
 if(request.method==='GET'){
  const {results}=await db.prepare('SELECT n.name FROM chat_blocks b JOIN nicknames n ON n.owner=b.blocked WHERE b.owner=? ORDER BY n.name').bind(owner).all();
  return reply(200,{names:results.map(r=>r.name)});
 }
 if(request.method!=='POST')return reply(405,{error:'지원하지 않는 요청입니다.'});
 if(request.headers.get('Origin') && request.headers.get('Origin')!==url.origin)return reply(403,{error:'게임에서 다시 시도해 주세요.'});
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply(415,{error:'JSON 요청이 필요합니다.'});
 const body=await request.json().catch(()=>null);
 if(body?.action==='unblock' && typeof body.name==='string'){
  await db.prepare('DELETE FROM chat_blocks WHERE owner=? AND blocked=(SELECT owner FROM nicknames WHERE name_key=?)').bind(owner,normalize(body.name)).run();
  return reply(200,{ok:true});
 }
 if(!Number.isSafeInteger(body?.id)||body.id<1||!['block','report'].includes(body.action))return reply(400,{error:'메시지를 선택해 주세요.'});
 const msg=await db.prepare(`SELECT sender FROM chat_messages WHERE id=? AND sender<>? AND
   (channel='world' OR (channel='guild' AND guild_key=(SELECT guild_key FROM chat_members WHERE owner=?))
   OR (channel='whisper' AND recipient=?))`).bind(body.id,owner,owner,owner).first();
 if(!msg)return reply(404,{error:'해당 메시지를 확인할 수 없습니다.'});
 if(body.action==='block'){
  await db.prepare(`INSERT OR IGNORE INTO chat_blocks(owner,blocked) SELECT ?,?
   WHERE (SELECT COUNT(*) FROM chat_blocks WHERE owner=?)<?`).bind(owner,msg.sender,owner,BLOCK_LIMIT).run();
  if(!await db.prepare('SELECT 1 AS found FROM chat_blocks WHERE owner=? AND blocked=?').bind(owner,msg.sender).first())
   return reply(409,{error:'차단 목록이 가득 찼습니다. 차단 관리에서 정리해 주세요.'});
 }else{
  if(!reasons.has(body.reason))return reply(400,{error:'신고 사유를 선택해 주세요.'});
  const now=Date.now();
  await db.prepare(`INSERT OR IGNORE INTO chat_reports(message_id,reporter,reason,created_at) SELECT ?,?,?,?
   WHERE (SELECT COUNT(*) FROM chat_reports WHERE reporter=? AND created_at>?)<?`).bind(body.id,owner,body.reason,now,owner,now-86400000,REPORTS_A_DAY).run();
  if(!await db.prepare('SELECT 1 AS found FROM chat_reports WHERE message_id=? AND reporter=?').bind(body.id,owner).first())
   return reply(429,{error:'오늘 신고할 수 있는 횟수를 모두 사용했습니다.'});
 }
 return reply(200,{ok:true});
}
