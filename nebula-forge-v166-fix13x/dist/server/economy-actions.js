import {readPlayerSave,compareAndSwapPlayerSave,validateSaveData,hashSaveData,accountTag} from './save-store.js';
import {limitedUpload,noteTrimmed,UNREADABLE} from './economy-protection.js';
import {readLimitMemory,commandAllowance,touchActivity,activityFacts} from './progress-limits.js';
import {adProof} from './ad-verification.js';
import {readVisits} from './attendance.js';
import {resolveTrialRun} from './trial-runs.js';
import {resolveTrialClaim} from './trial-ranking.js';
import {rankedAction} from './rank-simulation.js';
import {resolveGuildDonate,memberOf} from './guild.js';
import {resolveArenaDuel} from './community.js';
import {charge,tooMany} from './request-guard.js';
import {serverGuildLevel,worldDamageCeiling} from './growth-checks.js';
import {queueAdventureRecord} from './rank-records.js';
import {marketOp,marketFacts,marketStatements,marketConflict} from './market.js';

const routes=new Map([
 ['/api/forge/enhance','forge'],['/api/draw','draw'],['/api/shop/buy','shop'],['/api/reward/claim','claim'],
 ['/api/trial/start','trialStart'],['/api/trial/finish','trialFinish'],['/api/trial/claim','trialClaim'],['/api/guild/donate','guildDonate'],['/api/arena/duel','arenaDuel'],
 ['/api/forge/craft','craft'],['/api/arsenal','arsenal'],['/api/class/change','classChange']
]);
export const economyPath=path=>routes.has(path);
const reply=(status,value,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store',...headers}});
const invalid=()=>reply(400,{error:'요청 형식을 확인해 주세요.'});
const stringId=(id,limit)=>typeof id==='string'&&id.length>0&&id.length<=limit&&!/[\x00-\x1f\x7f]/.test(id);
const MAX_COMMAND_BYTES=6*512*1024+4096;
const CRAFT_RECEIPTS=20;
async function readCommand(request,gzip){
 if(Number(request.headers.get('Content-Length'))>MAX_COMMAND_BYTES)return {status:413};
 if(!request.body)return {status:400};
 let stream=request.body,compressedBytes=0,oversized=false;
 const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 try{
  if(gzip){
   const input=stream.getReader();
   const limited=new ReadableStream({
    async pull(controller){
     const {done,value}=await input.read();
     if(done){controller.close();return}
     compressedBytes+=value.byteLength;
     if(compressedBytes>MAX_COMMAND_BYTES){
      oversized=true;controller.error(new RangeError());await input.cancel();return;
     }
     controller.enqueue(value);
    },
    cancel:reason=>input.cancel(reason)
   });
   stream=limited.pipeThrough(new DecompressionStream('gzip'));
  }
  const reader=stream.getReader();
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>MAX_COMMAND_BYTES){await reader.cancel();return {status:413}}
   text+=decoder.decode(value,{stream:true});
  }
  return {input:JSON.parse(text+decoder.decode())};
 }catch{return {status:oversized?413:400}}
}
function parseCommand(kind,input,headers){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const rev=headers.get('If-Match'),id=headers.get('X-Nebula-Request-Id');
 if(id!==null&&!/^[A-Za-z0-9_-]{8,96}$/.test(id))return null;
 if(rev!==null&&!/^(?:[0-9]+|"[0-9]+")$/.test(rev))return null;
 const expected=rev===null?null:Number(rev.replaceAll('"',''));
 if(expected!==null&&!Number.isSafeInteger(expected))return null;
 const payment=headers.get('X-Nebula-Payment'),timing=headers.get('X-Nebula-Timing'),manual=headers.get('X-Nebula-Manual');
 if(payment!==null&&kind!=='draw'||(timing!==null||manual!==null)&&kind!=='forge')return null;
 const progress=input._progress;
 if(progress!==undefined){
  if(expected===null||!progress||typeof progress!=='object'||Array.isArray(progress)||
   Object.keys(progress).some(key=>!['data','previousHash'].includes(key))||typeof progress.data!=='string'||
   (Object.hasOwn(progress,'previousHash')&&(typeof progress.previousHash!=='string'||!/^[0-9a-f]{64}$/.test(progress.previousHash))))return null;
  delete input._progress;
 }
 const meta={};
 let body;
 switch(kind){
  case 'forge':
   if(typeof input.useGuard!=='boolean')return null;
   body={useGuard:input.useGuard};
   if(manual!==null&&!['true','false','1','0'].includes(manual))return null;
   meta.manual=manual==='true'||manual==='1';meta.timing=timing||'good';
   if(!['perfect','good','miss'].includes(meta.timing)||!meta.manual&&meta.timing!=='good')return null;
   break;
  case 'draw':
   if(!['skill','pet','costume','roulette'].includes(input.kind)||![1,10].includes(input.count))return null;
   body={kind:input.kind,count:input.count};
   if(payment!==null){
    if(!['daily','ticket','coin','gems','true','false'].includes(payment))return null;
    meta.payment=payment==='false'?'gems':payment==='true'?(['skill','pet'].includes(body.kind)?'ticket':'coin'):payment;
   }
   break;
  case 'craft':
   // Random gear by count, or one masterwork item of a chosen tier and part. The server rolls every item.
   if(Object.hasOwn(input,'masterwork')){
    if(!Number.isInteger(input.masterwork)||input.masterwork<0||input.masterwork>=32||!Number.isInteger(input.part)||input.part<1||input.part>6)return null;
    body={masterwork:input.masterwork,part:input.part};
   }else{
    if(!Number.isInteger(input.count)||input.count<1||input.count>100)return null;
    body={count:input.count};
   }
   break;
  case 'arsenal':{
   // Expedition runs and the weapon bag. The server rolls every drop; a request names only what to do.
   const id=value=>typeof value==='string'&&/^[a-z0-9]{1,40}$/.test(value),small=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max;
   switch(input.op){
    case 'start':
     if(!Number.isInteger(input.d)||input.d<0||input.d>7||!Number.isInteger(input.t)||input.t<0||input.t>4)return null;
     body={op:'start',d:input.d,t:input.t};break;
    case 'finish':
     if(!/^[0-9a-f]{16}$/.test(String(input.run))||typeof input.win!=='boolean')return null;
     body={op:'finish',run:input.run,win:input.win};break;
    case 'equip':if(!id(input.id))return null;body={op:'equip',id:input.id};break;
    case 'unequip':
     if(!(['warrior','shadow','paladin','mage','archer'].includes(input.slot)||Number.isInteger(input.slot)&&input.slot>=1&&input.slot<=6))return null;
     body={op:'unequip',slot:input.slot};break;
    case 'lock':if(!id(input.id)||typeof input.on!=='boolean')return null;body={op:'lock',id:input.id,on:input.on};break;
    case 'dismantle':
     if(!Array.isArray(input.ids)||input.ids.length<1||input.ids.length>50||!input.ids.every(id)||new Set(input.ids).size!==input.ids.length)return null;
     body={op:'dismantle',ids:[...input.ids]};break;
    // The blacksmith and the material dungeons (web/game/smithy.js). Only choices travel; the server rolls.
    case 'craft':
     if(!small(input.type,2)||!small(input.color,4))return null;
     body={op:'craft',type:input.type,color:input.color};break;
    case 'refine':
     if(!id(input.id)||!small(input.line,3))return null;
     body={op:'refine',id:input.id,line:input.line};break;
    case 'recolor':
     if(!id(input.id)||!small(input.line,3)||!small(input.color,4))return null;
     body={op:'recolor',id:input.id,line:input.line,color:input.color};break;
    case 'awaken':
     if(!id(input.id)||!id(input.fodder)||input.id===input.fodder)return null;
     body={op:'awaken',id:input.id,fodder:input.fodder};break;
    case 'mstart':case 'msweep':
     if(!small(input.m,2)||!small(input.lvl,9)||input.color!==undefined&&!small(input.color,4)||input.type!==undefined&&!small(input.type,2))return null;
     body={op:input.op,m:input.m,lvl:input.lvl,...(input.color!==undefined?{color:input.color}:{}),...(input.type!==undefined?{type:input.type}:{})};break;
    // The Starlight Market (web/game/market.js, ./market.js). The rows themselves are read on the server.
    case 'mlist':
     if(!id(input.id)||!Number.isSafeInteger(input.price)||input.price<1||input.price>1e12)return null;
     body={op:'mlist',id:input.id,price:input.price};break;
    case 'mcancel':
     if(!/^[0-9a-f]{16}$/.test(String(input.listing)))return null;
     body={op:'mcancel',listing:input.listing};break;
    case 'mbuy':
     if(!/^[0-9a-f]{16}$/.test(String(input.listing))||!Number.isSafeInteger(input.price)||input.price<1||input.price>1e12)return null;
     body={op:'mbuy',listing:input.listing,price:input.price};break;
    case 'mcollect':body={op:'mcollect'};break;
    case 'mfinish':
     if(!/^[0-9a-f]{16}$/.test(String(input.run))||typeof input.win!=='boolean')return null;
     body={op:'mfinish',run:input.run,win:input.win};break;
    default:return null;
   }
   break;
  }
  case 'shop':
   if(!stringId(input.itemId,70))return null;
   body={itemId:input.itemId};break;
  case 'trialStart':body={};break;
  case 'trialFinish':
   if(!stringId(input.runId,80)||!Number.isSafeInteger(input.score)||input.score<0||
    !Number.isSafeInteger(input.floors)||input.floors<0||Math.floor(input.score/1000)!==input.floors)return null;
   body={runId:input.runId,score:input.score,floors:input.floors};
   if(Object.hasOwn(input,'settle')){
    if(!['normal','forfeit'].includes(input.settle)||input.settle==='forfeit'&&input.score!==0)return null;
    body.settle=input.settle;
   }
   break;
  case 'trialClaim':
   if(!stringId(input.weekKey,10))return null;
   body={weekKey:input.weekKey};break;
  case 'guildDonate':
   if(!/^[123]$/.test(String(input.id)))return null;
   body={id:String(input.id)};break;
  case 'arenaDuel':{
   // The opponent's name and the player's arena skill picks. Everything the duel pays is decided on the server.
   const skills=input.skills??[],picked=Array.isArray(skills)?skills.filter(id=>id!==null&&id!==-1):null;
   if(typeof input.name!=='string'||!input.name||Array.from(input.name).length>12||!picked||skills.length>4||
    new Set(picked).size!==picked.length||picked.some(id=>!Number.isInteger(id)||id<0||id>=60))return null;
   // The companion of the arena preset; the replay wears it only when the sheet owns it.
   body={name:input.name,skills,...(Number.isInteger(input.pet)&&input.pet>=-1&&input.pet<64?{pet:input.pet}:{})};break;
  }
  case 'classChange':
   // Only the job asked for; the rule checks it and moves the skins on the server.
   if(typeof input.job!=='string'||input.job.length>16)return null;
   body={job:input.job};break;
  case 'claim':
   // These sources have their own routes (and checks, e.g. guild membership for donations).
   if(['trialEnter','trialFinish','trialForfeit','guildDonate'].includes(input.source))return null;
   if(!stringId(input.source,64)||!(stringId(input.id,400)||Number.isSafeInteger(input.id)&&input.id>=0))return null;
   body={source:input.source,id:input.id};break;
  default:return null;
 }
 if(Object.keys(input).length!==Object.keys(body).length)return null;
 return {body,meta,id,expected,progress,fingerprint:JSON.stringify([kind,body,meta])};
}
async function replayReceipt(db,owner,command){
 if(!command.id)return null;
 const receipt=await db.prepare('SELECT command,result FROM player_action_receipts WHERE owner=? AND request_id=?')
  .bind(owner,command.id).first();
 if(!receipt)return null;
 const save=await readPlayerSave(db,owner);
 if(receipt.command!==command.fingerprint)return reply(409,{...save,code:'request_id_reused',error:'다른 행동에 사용한 요청 번호입니다.'});
 return reply(200,{...save,result:JSON.parse(receipt.result)});
}
export async function economyRoute(request,db,path,options={}){
 const owner=request.headers.get('oai-authenticated-user-id');
 if(!owner)return reply(401,{error:'로그인이 필요합니다.'});
 if(request.method!=='POST')return reply(405,{error:'지원하지 않는 요청입니다.'},{Allow:'POST'});
 if(request.headers.get('Origin')!==new URL(request.url).origin)return reply(403,{error:'게임에서 다시 시도해 주세요.'});
 const tag=request.headers.get('X-Nebula-Account');
 if(tag!==null&&tag!==await accountTag(request,owner))
  return reply(403,{code:'account_changed',error:'로그인한 계정이 변경되었습니다.'});
 const type=request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
 const marker=request.headers.get('X-Nebula-Gzip'),gzip=marker==='1';
 if(request.headers.has('Content-Encoding')||!(marker===null&&type==='application/json'||gzip&&type==='application/octet-stream'))
  return reply(415,{error:'지원하지 않는 전송 형식입니다.'});
 const {input,status}=await readCommand(request,gzip);
 if(status)return reply(status,{error:status===413?'저장 요청이 너무 큽니다.':'요청 형식을 확인해 주세요.'});
 const kind=routes.get(path),command=parseCommand(kind,input,request.headers);
 if(!command)return invalid();
 // A boss rush or world boss claim makes the server replay the fight; it draws on the same budget as the other replays.
 if(kind==='claim'&&['rush','worldBoss'].includes(command.body.source)){const wait=charge(owner,'heavy');if(wait)return tooMany(wait)}
 if(command.progress){
  const status=validateSaveData(command.progress.data);
  if(status!==200)return reply(status,{error:status===413?'저장 파일은 512KB 이하만 가능합니다.':'정상적인 본 플레이 기록이 필요합니다.'});
  command.fingerprint+=':'+await hashSaveData(command.progress.data)+':'+(command.progress.previousHash||'');
 }
 if(!await db.prepare('SELECT 1 AS registered FROM nicknames WHERE owner=?').bind(owner).first())
  return reply(428,{code:'nickname_required',error:'기사 이름을 먼저 등록해 주세요.'});
 const save=await readPlayerSave(db,owner);
 if(!save&&!command.progress)return reply(404,{code:'save_not_found',error:'서버 저장이 없습니다.'});
 return settle(db,owner,kind,command,save,options);
}
// Facts only the server knows, passed to the reward rules: its own attendance days, the certified
// world boss damage, a replay of the boss rush, guild membership, an ad network's proof of a viewed ad,
// and (only where enabled) the test reward codes.
async function serverFacts(db,owner,kind,body,state,now,options){
 if(kind==='arsenal'&&marketOp(body))return marketFacts(db,owner,body,now);
 // A crafted weapon carries its maker's registered name for good.
 if(kind==='arsenal'&&body.op==='craft')return {maker:(await db.prepare('SELECT name FROM nicknames WHERE owner=?').bind(owner).first())?.name||''};
 if(kind!=='claim')return {};
 switch(body.source){
  case 'guildMission':return {guildMember:!!(await memberOf(db,owner))?.key};
  case 'shopAd':{
   const proof=await adProof(db,owner,state.economyClaims?.adStart,now);
   return proof===undefined?{}:{adProof:proof===true};
  }
  case 'offlineAd':{
   const proof=await adProof(db,owner,state.economyClaims?.offlineAdStart,now);
   return proof===undefined?{}:{adProof:proof===true};
  }
  case 'attendance':case 'monthlyAttendance':return {attendance:await readVisits(db,owner,now)};
  case 'worldBoss':{
   // The best certified run, or the server's own automatic fight with the verified character. The second
   // covers a reward claimed before its run is certified, and an account whose runs were never recorded.
   const best=await db.prepare('SELECT damage FROM world_boss_bests WHERE owner=?').bind(owner).first();
   const replayed=worldDamageCeiling(state,await serverGuildLevel(db,owner),now);
   return {worldDamage:Math.max(Number.isSafeInteger(best?.damage)?best.damage:0,replayed)};
  }
  case 'rush':return {rushBosses:rankedAction({state,seed:1},{action:'rushCeiling',guildLevel:await serverGuildLevel(db,owner)},now).bosses};
  default:return {};
 }
}
// A legend weapon or a named piece is announced in the world chat under the finder's name. The text is the
// server's own: the dungeon and item names come from the game rules, never from the request.
const ARSENAL_PLACES=['망각의 병기 묘역','잿불 제련소','서리왕의 무덤'];
function arsenalAnnouncements(db,owner,result,now){
 const found=(Array.isArray(result.announce)?result.announce:[]).filter(row=>typeof row?.id==='string'&&typeof row.name==='string').slice(0,2);
 if(!found.length)return undefined;
 const text=row=>result.op==='craft'?`[대장간] 대장장이 브론과 [${row.name}] 제작`:`[원정] ${ARSENAL_PLACES[result.d]||'원정'}에서 [${row.name}] 획득`;
 return ()=>found.map((row,i)=>db.prepare(`INSERT INTO chat_messages(channel,sender,recipient,guild_key,nonce,body,portrait,sent_at)
  VALUES('world',?,NULL,NULL,?,?,0,?) ON CONFLICT(sender,nonce) DO NOTHING`).bind(owner,'arsenal-'+row.id,text(row).slice(0,200),now+i));
}
async function matchesAutosave(db,owner,command,save){
 const previous=command.progress?.previousHash;
 if(!previous||!save||save.revision!==command.expected+1)return false;
 // Hash the submitted public snapshot, not its server-normalized copy which
 // can legitimately include a freshly initialized reward ledger.
 return !!await db.prepare('SELECT 1 FROM player_saves WHERE owner=? AND revision=? AND upload_hash=?')
  .bind(owner,save.revision,previous).first();
}
async function settle(db,owner,kind,command,save,options={}){
 const replay=await replayReceipt(db,owner,command);if(replay)return replay;
 const revision=save?.revision||0;
 if(command.expected!==null&&command.expected!==revision){
  // The customer's autosave may just have won the revision race. Accept only
  // the exact bytes the device had already submitted, at the very next revision.
  if(!await matchesAutosave(db,owner,command,save))
   return reply(409,save||{revision:0,updatedAt:0,data:null});
 }
 const now=Date.now();
 let checked={data:save?.data,memory:null};
 if(command.progress){
  const limits=await readLimitMemory(db,owner),allowance=commandAllowance(limits.memory,now);
  if(allowance.waitMs)return reply(429,{error:'잠시 후 다시 시도해 주세요.',retryAfterMs:allowance.waitMs},{'Retry-After':String(Math.ceil(allowance.waitMs/1000))});
  try{checked=limitedUpload(save,command.progress.data,now,limits)}
  catch(error){
   if(error?.code===UNREADABLE)return reply(400,{error:'정상적인 본 플레이 기록이 필요합니다.'});
   throw error;
  }
  if(checked){noteTrimmed(owner,checked.trimmed,now);checked.memory={...checked.memory,commands:allowance.next}}
 }
 if(checked===null)return save?reply(409,save):reply(400,{error:'정상적인 본 플레이 기록이 필요합니다.'});
 const {data}=checked;
 let limitMemory=checked.memory;
 const record={state:JSON.parse(data)};
 // Reward rules read the activity the server counted itself (and the mission tier it recorded for the period).
 let activity=null;
 if(kind==='claim'){
  if(!limitMemory){
   const stored=(await readLimitMemory(db,owner)).memory;
   limitMemory={...(stored||{}),activity:touchActivity(stored,record.state,null,now,0,!stored?.activity)};
  }
  activity=activityFacts(limitMemory.activity,now);
 }
 let resolved;
 try{
  if(kind==='trialClaim')resolved=await resolveTrialClaim(db,owner,record.state,command.body,now);
  else if(kind==='guildDonate')resolved=await resolveGuildDonate(db,owner,record.state,command.body,now,command.meta);
  else if(kind==='arenaDuel')resolved=await resolveArenaDuel(db,owner,record.state,command.body,now);
  else if(kind==='trialStart'||kind==='trialFinish')resolved=await resolveTrialRun(db,owner,record.state,kind,command.body,now);
  else{
   const facts=await serverFacts(db,owner,kind,command.body,record.state,now,options);
   resolved=rankedAction(record,{action:'economy',kind,input:command.body,meta:{...command.meta,...facts,server:true,...(activity?{activity}:{})}},now);
   // Automatic crafting sends a request every few seconds. Only its latest receipts can still be asked for again.
   if(kind==='arsenal'&&(resolved.result?.op==='finish'&&resolved.result.loot||resolved.result?.op==='craft'))resolved.statements=arsenalAnnouncements(db,owner,resolved.result,now);
   if(kind==='arsenal'&&marketOp(command.body))resolved.statements=marketStatements(db,owner,resolved.result,facts.market,now);
   // The ranking board shows the job the knight plays now.
   if(kind==='classChange')resolved.statements=()=>[db.prepare('UPDATE ranked_progress SET job=? WHERE owner=?').bind(resolved.state.classId,owner)];
   if(kind==='craft')resolved.statements=token=>[db.prepare(`DELETE FROM player_action_receipts WHERE owner=? AND revision<? AND command LIKE '["craft",%'`)
    .bind(owner,token.revision-CRAFT_RECEIPTS)];
  }
 }catch(error){
  if(error.status===409)return reply(409,{...save,code:error.code||'already_claimed',error:error.message});
  if(error.status===404)return reply(404,{code:error.code,error:error.message});
  if(error.constructor===Error&&/[가-힣]/.test(error.message))return reply(422,{error:error.message});
  throw error;
 }
 const {result,state}=resolved;
 const receipt=command.id||resolved.statements?{id:command.id||crypto.randomUUID(),command:command.fingerprint,result,
  nonce:resolved.statements?crypto.randomUUID():null}:null;
 let written;
 try{written=await compareAndSwapPlayerSave(db,owner,revision,JSON.stringify(state),{now,receipt,statements:resolved.statements,limitMemory})}
 catch(error){
  // A market row changed between the read and the write (another buyer, or the seller's cancel won):
  // the whole transaction rolled back, the record included.
  if(kind==='arsenal'&&marketOp(command.body)&&marketConflict(error))return reply(422,{code:'market_gone',error:'이미 팔렸거나 정리된 물건입니다. 목록을 새로 고쳐 주세요.'});
  throw error;
 }
 if(written.status===409){
  if(revision===command.expected&&await matchesAutosave(db,owner,command,written.save))
   return settle(db,owner,kind,command,written.save,options);
  return await replayReceipt(db,owner,command)||reply(409,written.save);
 }
 if(written.status!==200)return reply(written.status,{error:'서버 저장을 확인해 주세요.'});
 // A command that carried play is a save: rankings follow it as they follow an autosave.
 if(command.progress)try{queueAdventureRecord(db,owner,written.save.data,now)}catch(error){console.error('[rankings] adventure record skipped:',error?.message)}
 return reply(200,{...written.save,result});
}
