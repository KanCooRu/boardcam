// The checks every /api request passes before its route runs: allowed methods, a same-site origin for
// writes, a size limit on small JSON bodies and a per-account request budget.
// The budgets live in this process's memory. They bound what one account can cost one process; limits
// shared by every process and limits per address belong to the host in front (see server/README.md).
const OWNER_HEADER='oai-authenticated-user-id';
const SMALL_BODY_BYTES=16*1024;
// Sent with every API answer.
export const API_HEADERS={'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'same-origin'};
const answer=(status,body,headers={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store',...headers}});

// name: [burst, refill per second]. Honest play stays far below these (the game sends a few requests a second
// at its busiest); they stop one account from keeping a process busy.
const BUDGETS={
 read:[80,15],      // any GET
 board:[30,3],      // rankings, rosters and lists (each sorts or scans)
 card:[12,1],       // another knight's card (may replay a saved character)
 command:[60,10],   // forge, craft, draw, shop and reward commands (automatic crafting sends one every nine seconds)
 upload:[8,.5],     // a save (the game saves every 5 seconds at most)
 progress:[20,2],   // a command carrying unsaved play; the route's own allowance (10, then 1 a second) is the stricter rule
 fight:[60,5],      // stage fights and ability upgrades on the ranked record (the route itself spaces fights 1.5 seconds apart)
 heavy:[6,.34],     // routes that replay a fight on the server
 name:[10,.34],     // nickname checks and changes
 chat:[10,1],       // chat writes (the database also holds each sender to one message a second)
 social:[20,1]      // guild, raid, moderation and other small writes
};
const buckets=new Map();
// Takes one request from an account's budget. Returns 0 when allowed, else the seconds to wait.
export function spend(owner,kind,now=Date.now()){
 const [burst,rate]=BUDGETS[kind],key=kind+'\n'+owner;
 const bucket=buckets.get(key)||{tokens:burst,at:now};
 bucket.tokens=Math.min(burst,bucket.tokens+Math.max(0,now-bucket.at)/1000*rate);bucket.at=now;
 if(buckets.size>200000&&!buckets.has(key))for(const [name,old] of buckets)if(now-old.at>120000)buckets.delete(name);
 buckets.set(key,bucket);
 if(bucket.tokens<1)return Math.max(1,Math.ceil((1-bucket.tokens)/rate));
 bucket.tokens-=1;return 0;
}
// The same, for a route that learns what a request costs only after reading it.
let budgetsOff=false;
export const charge=(owner,kind)=>budgetsOff?0:spend(owner,kind);
export const tooMany=wait=>answer(429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',retryAfterMs:wait*1000},{'Retry-After':String(wait)});
const HEAVY=new Set(['/api/arena/duel','/api/trial/finish','/api/community/worldboss']);
const BOARDS=new Set(['/api/rankings','/api/guild/list','/api/guild/me','/api/trial/ranking','/api/community/roster','/api/community/arena','/api/community/worldboss','/api/market','/api/market/mine','/api/market/prices']);
const COMMANDS=new Set(['/api/forge/enhance','/api/forge/craft','/api/draw','/api/shop/buy','/api/reward/claim','/api/trial/start','/api/trial/claim','/api/guild/donate','/api/arsenal','/api/class/change']);
// Save and command bodies are read (and limited) by their own routes.
const STREAMED=new Set(['/api/save',...COMMANDS,...HEAVY].filter(path=>path!=='/api/community/worldboss'));
function budgetOf(path,method,request){
 if(method==='GET'||method==='HEAD')return path==='/api/rankings/player'?['card']:BOARDS.has(path)?['read','board']:['read'];
 if(path==='/api/save')return ['upload'];
 if(HEAVY.has(path))return ['heavy'];
 if(COMMANDS.has(path))return Number(request.headers.get('Content-Length'))>SMALL_BODY_BYTES||request.headers.get('X-Nebula-Gzip')==='1'?['command','progress']:['command'];
 if(path==='/api/ranked-progress')return ['fight'];
 if(path==='/api/nickname')return ['name'];
 if(path==='/api/chat')return ['chat'];
 return ['social'];
}
async function boundedBody(request){
 if(Number(request.headers.get('Content-Length'))>SMALL_BODY_BYTES)return null;
 const reader=request.body?.getReader();
 if(!reader)return new Uint8Array();
 const parts=[];let size=0;
 for(;;){
  const {done,value}=await reader.read();if(done)break;
  size+=value.byteLength;
  if(size>SMALL_BODY_BYTES){await reader.cancel().catch(()=>{});return null}
  parts.push(value);
 }
 const body=new Uint8Array(size);let at=0;
 for(const part of parts){body.set(part,at);at+=part.byteLength}
 return body;
}
// Returns {response} when the request stops here, else {request} for the route (its small body already read).
export async function guardRequest(request,env,path){
 const method=request.method,owner=request.headers.get(OWNER_HEADER);
 if(!['GET','HEAD','POST'].includes(method))return {response:answer(405,{error:'지원하지 않는 요청입니다.'},{Allow:'GET, POST'})};
 // The identity is whatever the platform or the host verified; a value no verifier would write is refused.
 if(owner!==null&&(owner.length<1||owner.length>200||/[\u0000-\u0020\u007F]/.test(owner)))return {response:answer(401,{error:'로그인이 필요합니다.'})};
 if(method==='POST'){
  // A write comes from the game's own page. Browsers name the sending site in these headers and a page
  // cannot change them, so another site cannot write with a player's sign-in.
  const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
  if(origin!==null&&origin!==new URL(request.url).origin||site!==null&&site!=='same-origin'&&site!=='none')
   return {response:answer(403,{error:'게임에서 다시 시도해 주세요.'})};
 }
 budgetsOff=env?.RATE_LIMIT==='off';
 if(owner&&!budgetsOff){
  for(const kind of budgetOf(path,method,request)){const wait=spend(owner,kind);if(wait)return {response:tooMany(wait)}}
 }
 if(method==='POST'&&!STREAMED.has(path)){
  const body=await boundedBody(request).catch(()=>null);
  if(!body)return {response:answer(413,{error:'요청이 너무 큽니다.'})};
  // The same request with its body in memory; route code reads it as before.
  request=new Request(request.url,{method,headers:request.headers,body:body.byteLength?body:undefined});
 }
 return {request};
}
export function withApiHeaders(response){
 try{for(const [name,value] of Object.entries(API_HEADERS))if(!response.headers.has(name))response.headers.set(name,value);return response}
 catch{
  // A response whose headers cannot be changed is copied.
  const headers=new Headers(response.headers);
  for(const [name,value] of Object.entries(API_HEADERS))if(!headers.has(name))headers.set(name,value);
  return new Response(response.body,{status:response.status,headers});
 }
}
