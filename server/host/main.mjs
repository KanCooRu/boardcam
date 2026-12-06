// Production host for the Nebula Forge game server.
// It answers /health, serves the built game files, and hands /api requests to the game's own server
// module (dist/server/index.js) with a database handle and the player's verified identity.
// One process per CPU; a process that dies is started again.
import cluster from 'node:cluster';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {createGunzip} from 'node:zlib';
import {createReadStream,existsSync,readFileSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {isIP} from 'node:net';
import {firebaseUser,guestFromCookie,newGuestCookie,OWNER_HEADER} from './auth.mjs';
import {serveBudgets,askBudgets,createQueues} from './limits.mjs';

const env=process.env;
const GAME_DIR=path.resolve(env.GAME_DIR||'/app/game');
const PORT=Number(env.PORT||3000);
const WORKERS=Math.max(1,Number(env.WORKERS||os.availableParallelism?.()||os.cpus().length));
const AUTH_MODE=env.AUTH_MODE||'guest';                 // 'firebase' or 'guest'
const PUBLIC_ORIGIN=(env.PUBLIC_ORIGIN||'').replace(/\/$/,'');
const MAX_BODY=Number(env.MAX_BODY_BYTES||1048576);
// Budgets, each "per second" with a burst. One player: RATE_*. One address (many players can share one, e.g. a
// mobile carrier): RATE_IP_*. New guest accounts from one address: GUEST_PER_HOUR.
const RATE_PER_SECOND=Number(env.RATE_PER_SECOND||8),RATE_BURST=Number(env.RATE_BURST||40);
const RATE_IP_PER_SECOND=Number(env.RATE_IP_PER_SECOND||60),RATE_IP_BURST=Number(env.RATE_IP_BURST||300);
const GUEST_PER_HOUR=Number(env.GUEST_PER_HOUR||30);
// Development files in dist/client (test pages, review sheets, the Unity project download) are not served
// unless INTERNAL_FILES=serve. CSP_MODE: enforce (default), report (only report what would be blocked) or off.
const SERVE_INTERNAL=env.INTERNAL_FILES==='serve';
const CSP_MODE=['enforce','report','off'].includes(env.CSP_MODE)?env.CSP_MODE:'enforce';
const log=(...parts)=>console.log(new Date().toISOString(),...parts);

// 'remote', 'local' or '' : whether DATABASE_URL carries the example password, and for which kind of database.
function defaultPassword(){
 if(!/change-me/.test(env.DATABASE_URL||''))return '';
 return /@(postgres|localhost|127\.0\.0\.1)(:\d+)?\//.test(env.DATABASE_URL)?'local':'remote';
}
function checkSettings(){
 const problems=[];
 if(!existsSync(path.join(GAME_DIR,'dist/server/index.js')))problems.push('GAME_DIR has no dist/server/index.js: '+GAME_DIR);
 if(!['firebase','guest'].includes(AUTH_MODE))problems.push('AUTH_MODE must be firebase or guest.');
 if(AUTH_MODE==='firebase'&&!env.FIREBASE_PROJECT_ID)problems.push('FIREBASE_PROJECT_ID is required when AUTH_MODE=firebase.');
 if(AUTH_MODE==='guest'&&!(env.GUEST_SECRET&&env.GUEST_SECRET.length>=24))problems.push('GUEST_SECRET (24+ characters) is required when AUTH_MODE=guest.');
 if(AUTH_MODE==='guest'&&/^(change-?me|secret|password|test)/i.test(env.GUEST_SECRET||''))problems.push('GUEST_SECRET is a placeholder. Make one with: openssl rand -base64 32');
 // With sign-in, the address players use must be fixed and encrypted: it is what a write is checked against.
 if(AUTH_MODE==='firebase'&&!/^https:\/\/[^/]+$/.test(PUBLIC_ORIGIN))problems.push('PUBLIC_ORIGIN (https://your-domain, no path) is required when AUTH_MODE=firebase.');
 if(PUBLIC_ORIGIN&&!/^https?:\/\/[^/]+$/.test(PUBLIC_ORIGIN))problems.push('PUBLIC_ORIGIN must look like https://game.example.com');
 // The example password is refused for a database other machines can reach. For the database inside this
 // server's own compose network it is only warned about (see defaultPassword below).
 if(defaultPassword()==='remote'&&env.ALLOW_DEFAULT_PASSWORDS!=='1')problems.push('DATABASE_URL still has the example password "change-me". Set a real one.');
 for(const [name,value] of [['RATE_PER_SECOND',RATE_PER_SECOND],['RATE_BURST',RATE_BURST],['RATE_IP_PER_SECOND',RATE_IP_PER_SECOND],['RATE_IP_BURST',RATE_IP_BURST],['GUEST_PER_HOUR',GUEST_PER_HOUR],['MAX_BODY_BYTES',MAX_BODY]])
  if(!(value>0))problems.push(name+' must be a number above 0.');
 if(!env.DATABASE_URL&&!env.SQLITE_PATH)problems.push('Set DATABASE_URL (PostgreSQL) or SQLITE_PATH (one machine only).');
 if(env.SQLITE_PATH&&WORKERS>1&&!env.DATABASE_URL)problems.push('SQLITE_PATH works with WORKERS=1 only.');
 return problems;
}

if(cluster.isPrimary){
 const problems=checkSettings();
 if(problems.length){for(const p of problems)console.error('[config] '+p);process.exit(1)}
 // The schema is brought up to date once, before any worker takes a request.
 if(env.DATABASE_URL&&env.SKIP_MIGRATIONS!=='1'){
  const {createPool}=await import('./d1-postgres.mjs'),{migrate}=await import('./migrate.mjs');
  // (Schema changes may take longer than a request is allowed to.)
  const pool=createPool(env.DATABASE_URL,{max:1,statement_timeout:0});
  // A database that is still starting is waited for (about a minute) instead of failing at once.
  try{
   for(let attempt=1;;attempt++){
    try{const applied=await migrate(pool);if(applied.length)log('[db] applied',applied.join(', '));break}
    catch(error){
     const waiting=/ECONNREFUSED|ENOTFOUND|EAI_AGAIN|starting up|timeout/i.test(error.message)&&attempt<30;
     if(!waiting)throw error;
     if(attempt===1)log('[db] not reachable yet, waiting:',error.message);
     await new Promise(resolve=>setTimeout(resolve,2000));
    }
   }
  }catch(error){console.error('[db] '+error.message);process.exit(1)}
  finally{await pool.end()}
 }
 log(`[host] starting ${WORKERS} worker(s) on port ${PORT}, auth=${AUTH_MODE}, db=${env.DATABASE_URL?'postgres':'sqlite'}`);
 if(AUTH_MODE==='guest')log('[host] WARNING: AUTH_MODE=guest is for testing. Anyone who opens the address gets an account without signing in. Use AUTH_MODE=firebase for the public game.');
 if(defaultPassword()==='local')log('[host] WARNING: the database still uses the example password "change-me". Change it before this server is opened to players (README, "한 대로 먼저 시험하기").');
 if(SERVE_INTERNAL)log('[host] WARNING: INTERNAL_FILES=serve - development pages and downloads in dist/client are public.');
 if(CSP_MODE!=='enforce')log('[host] WARNING: CSP_MODE='+CSP_MODE+' - the page content policy is not enforced.');
 serveBudgets();
 let stopping=false;
 for(let i=0;i<WORKERS;i++)cluster.fork();
 cluster.on('exit',(worker,code)=>{
  if(stopping)return;
  log(`[host] worker ${worker.process.pid} exited (${code}); starting another`);
  setTimeout(()=>cluster.fork(),1000);
 });
 for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{
  stopping=true;
  for(const worker of Object.values(cluster.workers))worker.process.kill('SIGTERM');
  setTimeout(()=>process.exit(0),10000).unref();
 });
}else{
 await serve();
}

async function serve(){
 const game=(await import(pathToFileURL(path.join(GAME_DIR,'dist/server/index.js')).href)).default;
 const root=path.join(GAME_DIR,'dist/client');
 let DB,pool=null,locks=null,rankings=null;
 if(env.DATABASE_URL){
  const pgdb=await import('./d1-postgres.mjs');
  pool=pgdb.createPool(env.DATABASE_URL);DB=pgdb.createDatabase(pool);
  // Player locks wait on connections of their own. If they shared the query pool, requests holding a lock
  // could take every connection and leave none for the queries they are waiting to run.
  locks=pgdb.createPool(env.DATABASE_URL,{max:Number(env.DB_LOCK_POOL||8)});
  rankings=(await import('./rankings.mjs')).createRankings(pool,Number(env.RANK_CACHE_SECONDS??30),log);
 }else{
  DB=(await import('./d1-sqlite.mjs')).createDatabase(env.SQLITE_PATH,path.join(GAME_DIR,'drizzle'));
 }
 const notFound=()=>new Response('Not found',{status:404});
 // With Firebase sign-in, the page gets one extra script that signs the player in and adds the ID token to
 // every /api request. The game's files stay untouched; the page is rewritten on its way out.
 const hostDir=path.dirname(fileURLToPath(import.meta.url));
 const signInScript=AUTH_MODE==='firebase'?readFileSync(path.join(hostDir,'sign-in.client.js')):null;
 let page=null;
 function gamePage(){
  const file=path.join(root,'index.html'),info=statSync(file);
  if(!page||page.mtime!==info.mtimeMs){
   const html=readFileSync(file,'utf8');
   if(!/<head[^>]*>/i.test(html))throw Error('index.html has no <head>');
   page={mtime:info.mtimeMs,body:Buffer.from(html.replace(/<head[^>]*>/i,match=>match+'<script src="/host/sign-in.js"></script>'))};
  }
  return page.body;
 }
 const gameEnv={DB,ASSETS:{fetch:async()=>notFound()}};
 // Page headers and the list of development files come with the game (dist/server/web-headers.js). An older
 // game without that file gets the same basics from here.
 let web;
 try{web=await import(pathToFileURL(path.join(GAME_DIR,'dist/server/web-headers.js')).href)}
 catch{
  web={pageHeaders:({https})=>({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin',
    ...(CSP_MODE==='off'?{}:{[CSP_MODE==='report'?'Content-Security-Policy-Report-Only':'Content-Security-Policy']:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'"}),
    ...(https?{'Strict-Transport-Security':'max-age=31536000'}:{})}),
   internalFile:pathname=>pathname.split('/').some(part=>part.startsWith('.')||part.startsWith('_'))||pathname.startsWith('/unity-download/')||/\.(map|sqlite|sql|env|bak|zip|csv|md|sh|log)$/i.test(pathname)};
  log('[host] this game version has no dist/server/web-headers.js; using the built-in page headers');
 }
 const firebasePublic=AUTH_MODE==='firebase'?{projectId:env.FIREBASE_PROJECT_ID,apiKey:env.FIREBASE_WEB_API_KEY||'',authDomain:env.FIREBASE_AUTH_DOMAIN||env.FIREBASE_PROJECT_ID+'.firebaseapp.com'}:null;
 const httpsSite=PUBLIC_ORIGIN.startsWith('https://');
 const pageSecurity=web.pageHeaders({firebase:firebasePublic,https:httpsSite,policy:CSP_MODE});
 const fileSecurity={'X-Content-Type-Options':'nosniff',...(httpsSite?{'Strict-Transport-Security':'max-age=31536000'}:{})};
 // The address a request came from. The proxy in front (Caddy) writes it in X-Real-IP; that header is believed
 // only when the connection itself comes from a private address, i.e. from the proxy and not from the internet.
 const privateAddress=address=>/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd][0-9a-f]{2}:|fe80:)/i.test(address);
 function clientAddress(req){
  const peer=(req.socket.remoteAddress||'').replace(/^::ffff:/,'');
  const told=String(req.headers['x-real-ip']||'').trim();
  return privateAddress(peer)&&told&&isIP(told)?told:peer||'unknown';
 }
 const take=askBudgets(),inOrder=createQueues();
 // Budgets per address need the player's own address. When the proxy in front does not pass it on (every
 // request then seems to come from the proxy or the balancer), counting by address would slow down everybody
 // at once, so it is skipped and said once in the log. Budgets per player always apply.
 let saidNoAddress=false;const saidOver=new Map();
 function addressKnown(address){
  if(!privateAddress(address)&&address!=='unknown')return true;
  if(!saidNoAddress&&env.NODE_ENV==='production'){saidNoAddress=true;log('[limit] requests arrive without the player\'s address ('+address+'). Limits per address are off until the proxy passes it on: see TRUSTED_PROXIES in server/README.md.')}
  return false;
 }
 // An address or player that keeps running into its budget is written down once a minute.
 function over(kind,key){
  const now=Date.now();if(now-(saidOver.get(kind+key)||0)<60000)return;
  if(saidOver.size>5000)saidOver.clear();
  saidOver.set(kind+key,now);log('[limit]',kind,'budget used up:',key);
 }
 // Accounts the operator has closed (table host_bans, see README). Looked up at most once a minute per player.
 const banChecks=new Map();
 async function banned(owner){
  const known=banChecks.get(owner),now=Date.now();
  if(known&&now-known.at<60000)return known.banned;
  let result=false;
  try{result=!!await DB.prepare('SELECT 1 AS banned FROM host_bans WHERE owner=?').bind(owner).first()}
  catch(error){if(!banned.warned){banned.warned=true;log('[host] ban list not readable:',error.message)}}
  if(banChecks.size>50000)banChecks.clear();
  banChecks.set(owner,{at:now,banned:result});
  return result;
 }

 // Health: the load balancer asks every few seconds; the database is asked at most once a second.
 let health={at:0,ok:false};
 async function healthy(){
  if(Date.now()-health.at<1000)return health.ok;
  try{await Promise.race([DB.ping(),new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),2000))]);health={at:Date.now(),ok:true}}
  catch{health={at:Date.now(),ok:false}}
  return health.ok;
 }

 // Two requests from the same player are answered one after the other: inside this process by a queue
 // (so one player holds one lock connection at most), and across processes and servers by a database lock.
 // SQLite did this by itself; PostgreSQL needs to be asked.
 function oneAtATime(owner,work){
  return inOrder(owner,async()=>{
   if(!locks)return work();
   const key=createHash('sha256').update(owner).digest().readBigInt64BE(0).toString();
   const client=await locks.connect();
   try{
    await client.query('SELECT pg_advisory_lock($1)',[key]);
    try{return await work()}finally{await client.query('SELECT pg_advisory_unlock($1)',[key]).catch(()=>{})}
   }finally{client.release()}
  });
 }

 const types={wasm:'application/wasm',data:'application/octet-stream',html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',
  mjs:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',webmanifest:'application/manifest+json',
  webp:'image/webp',avif:'image/avif',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',ico:'image/x-icon',mp3:'audio/mpeg',
  ogg:'audio/ogg',wav:'audio/wav',mp4:'video/mp4',webm:'video/webm',woff2:'font/woff2',txt:'text/plain; charset=utf-8'};
 function staticFile(req,res,url){
  let file;
  try{file=path.resolve(root,'.'+decodeURIComponent(url.pathname))}catch{res.writeHead(400).end();return}
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(404).end();return}
  // Development files are answered as if they were not there.
  if(!SERVE_INTERNAL&&web.internalFile('/'+path.relative(root,file).split(path.sep).join('/'))){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8',...fileSecurity}).end('Not found');return}
  // A file that cannot be read to its end closes the connection instead of stopping the process.
  const send=stream=>{stream.on('error',error=>{log('[static]',url.pathname,error.message);res.destroy()});return stream};
  // The Unity player is stored packed; it is unpacked on the way out.
  if(['/unity-battle/UnityPlayer.wasm','/unity-battle/UnityPlayer.data'].includes(url.pathname)&&!existsSync(file)){
   const code=url.pathname.endsWith('.wasm'),packed=path.join(root,'unity-battle',code?'player-code.bin':'player-data.bin');
   if(existsSync(packed)){
    res.writeHead(200,{'Content-Type':code?'application/wasm':'application/octet-stream','Cache-Control':'public, max-age=86400',...fileSecurity});
    if(req.method==='HEAD')res.end();else send(send(createReadStream(packed)).pipe(createGunzip())).pipe(res);
    return;
   }
  }
  let info;
  try{info=statSync(file);if(info.isDirectory()){file=path.join(file,'index.html');info=statSync(file)}}
  catch{res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'}).end('Not found');return}
  const name=path.basename(file),ext=path.extname(name).slice(1).toLowerCase();
  // Files whose name carries a hash never change; the page itself is always asked for again.
  const cache=ext==='html'||name==='sw.js'?'no-cache':/-[0-9a-f]{16,}\.|^[0-9a-f]{20}\./.test(name)?'public, max-age=31536000, immutable':'public, max-age=3600';
  const etag='"'+info.size.toString(16)+'-'+Math.floor(info.mtimeMs).toString(16)+'"';
  const headers={'Content-Type':types[ext]||'application/octet-stream','Cache-Control':cache,'ETag':etag,'Accept-Ranges':'bytes',...(ext==='html'?pageSecurity:fileSecurity)};
  if(req.headers['if-none-match']===etag){res.writeHead(304,headers).end();return}
  // Audio and video players ask for a part of the file.
  const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');
  if(range&&(range[1]||range[2])){
   let start=range[1]?Number(range[1]):Math.max(0,info.size-Number(range[2])),end=range[1]&&range[2]?Math.min(Number(range[2]),info.size-1):info.size-1;
   if(start>end||start>=info.size){res.writeHead(416,{'Content-Range':'bytes */'+info.size}).end();return}
   res.writeHead(206,{...headers,'Content-Range':`bytes ${start}-${end}/${info.size}`,'Content-Length':end-start+1});
   if(req.method==='HEAD')res.end();else send(createReadStream(file,{start,end})).pipe(res);
   return;
  }
  res.writeHead(200,{...headers,'Content-Length':info.size});
  if(req.method==='HEAD')res.end();else send(createReadStream(file)).pipe(res);
 }

 async function readBody(req){
  // A body that announces itself as too large is refused before any of it is read.
  if(Number(req.headers['content-length'])>MAX_BODY)throw Object.assign(Error('too large'),{status:413});
  const parts=[];let size=0;
  for await(const part of req){size+=part.length;if(size>MAX_BODY)throw Object.assign(Error('too large'),{status:413});parts.push(part)}
  return parts.length?Buffer.concat(parts):undefined;
 }
 const json=(res,status,body,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(body))};

 async function api(req,res,url){
  let secure=(PUBLIC_ORIGIN||'').startsWith('https://')||req.headers['x-forwarded-proto']==='https';
  let origin=PUBLIC_ORIGIN||((secure?'https://':'http://')+req.headers.host);
  // Without PUBLIC_ORIGIN (testing by IP, or behind a balancer that holds the certificate) the scheme is not
  // known here. A browser's Origin naming this same host tells it; another site's Origin never matches the host.
  if(!PUBLIC_ORIGIN&&req.headers.origin){
   try{const from=new URL(req.headers.origin);if(from.host===req.headers.host&&/^https?:$/.test(from.protocol)){origin=from.origin;secure=secure||from.protocol==='https:'}}catch{}
  }
  const busy=(wait=2)=>json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.'},{'Retry-After':String(Math.min(60,Math.max(1,wait)))});
  // The address is counted first, before any sign-in work: a flood of made-up tokens costs nothing more.
  const address=clientAddress(req),counted=addressKnown(address);
  const wait=counted?await take([['ip:'+address,RATE_IP_PER_SECOND,RATE_IP_BURST]]):0;
  if(wait){over('address',address);busy(wait);return}
  // Identity. Whatever the client sent in the identity header is thrown away.
  let owner=null,setCookie=null;
  if(AUTH_MODE==='firebase'){
   const token=/^Bearer ([A-Za-z0-9._-]{1,4096})$/.exec(req.headers.authorization||'')?.[1];
   if(token){
    try{const uid=await firebaseUser(token,env.FIREBASE_PROJECT_ID);if(uid)owner='fb:'+uid}
    catch(error){log('[auth] key service unavailable:',error.message);json(res,503,{error:'로그인 확인 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'},{'Retry-After':'5'});return}
   }
   if(!owner){json(res,401,{error:'로그인이 필요합니다.',code:'sign-in'});return}
  }else{
   owner=guestFromCookie(req.headers.cookie,env.GUEST_SECRET);
   if(!owner){
    // A new guest is a new account. One address may start only so many in an hour.
    const full=counted?await take([['guest:'+address,GUEST_PER_HOUR/3600,GUEST_PER_HOUR]]):0;
    if(full){over('new guest',address);busy(60);return}
    const guest=newGuestCookie(env.GUEST_SECRET,secure);owner=guest.id;setCookie=guest.cookie;
   }
   owner='guest:'+owner;
  }
  const tooFast=await take([['owner:'+owner,RATE_PER_SECOND,RATE_BURST]]);
  if(tooFast){over('player',owner);busy(tooFast);return}
  if(await banned(owner)){json(res,403,{error:'이용이 제한된 계정입니다. 운영 안내의 문의처로 연락해 주세요.',code:'account_closed'});return}
  let body;
  try{body=req.method==='GET'||req.method==='HEAD'?undefined:await readBody(req)}
  catch(error){json(res,error.status===413?413:400,{error:error.status===413?'요청이 너무 큽니다.':'요청을 읽지 못했습니다.'});return}
  // Rankings by power and stage come from the host's snapshot.
  if(rankings&&req.method==='GET'&&url.pathname==='/api/rankings'){
   const rows=await rankings.rows(url.searchParams.get('board'),owner);
   if(rows){json(res,200,{rows},setCookie?{'Set-Cookie':setCookie}:{});return}
  }
  const headers=new Headers();
  for(const [name,value] of Object.entries(req.headers)){
   if(name===OWNER_HEADER||name==='host'||name==='connection'||name==='content-length'||name==='authorization'||name==='cookie')continue;
   headers.set(name,Array.isArray(value)?value.join(', '):value);
  }
  headers.set(OWNER_HEADER,owner);
  const request=new Request(origin+url.pathname+url.search,{method:req.method,headers,body});
  let answer;
  try{answer=req.method==='GET'||req.method==='HEAD'?await game.fetch(request,gameEnv):await oneAtATime(owner,()=>game.fetch(request,gameEnv))}
  catch(error){if(error.status===429){busy(2);return}throw error}
  const out=Object.fromEntries(answer.headers);
  if(!out['cache-control'])out['cache-control']='no-store';
  if(!out['x-content-type-options'])out['x-content-type-options']='nosniff';
  if(setCookie)out['set-cookie']=setCookie;
  res.writeHead(answer.status,out);
  res.end(Buffer.from(await answer.arrayBuffer()));
 }

 let active=0,closing=false,errors=0;
 const server=http.createServer(async(req,res)=>{
  active++;res.on('close',()=>{active--});
  try{
   let url;
   // A request line or Host header that is not an address is answered 400, not treated as a server fault.
   try{url=new URL(req.url.startsWith('/')?req.url.replace(/^\/+/,'/'):'/-','http://host')}catch{res.writeHead(400,{'Content-Type':'text/plain'}).end('Bad request');return}
   if(!PUBLIC_ORIGIN&&!/^(?:[A-Za-z0-9.-]{1,253}|\[[0-9A-Fa-f:.]{2,45}\])(?::\d{1,5})?$/.test(req.headers.host||'')){res.writeHead(400,{'Content-Type':'text/plain'}).end('Bad request');return}
   if(url.pathname==='/health'){
    // Only what the balancer needs: nothing about the setup.
    const ok=!closing&&await healthy();
    json(res,ok?200:503,{ok});return;
   }
   if(url.pathname==='/api/host'){json(res,200,{auth:AUTH_MODE,firebase:firebasePublic},{'X-Content-Type-Options':'nosniff'});return}
   if(url.pathname.startsWith('/api/')){await api(req,res,url);return}
   if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{Allow:'GET, HEAD'}).end();return}
   if(signInScript){
    if(url.pathname==='/host/sign-in.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache','Content-Length':signInScript.length,...fileSecurity});res.end(req.method==='HEAD'?undefined:signInScript);return}
    if(url.pathname==='/'||url.pathname==='/index.html'){const body=gamePage();res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','Content-Length':body.length,...pageSecurity});res.end(req.method==='HEAD'?undefined:body);return}
   }
   staticFile(req,res,url);
  }catch(error){
   errors++;log('[error]',req.method,req.url,error.stack||error.message);
   if(!res.headersSent)json(res,500,{error:'서버에 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.'});else res.destroy();
  }
 });
 // Slow or oversized requests are cut off: 15 s for the headers, 30 s for the whole request, 16 KB of headers.
 server.requestTimeout=30000;server.headersTimeout=15000;server.keepAliveTimeout=65000;server.maxHeadersCount=80;
 server.on('clientError',(error,socket)=>{if(socket.writable)socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');else socket.destroy()});
 // A fault outside any request is written down before the process stops; the first process starts another worker.
 process.on('unhandledRejection',reason=>{errors++;log('[error] unhandled rejection:',reason?.stack||reason)});
 process.on('uncaughtException',error=>{log('[error] uncaught exception:',error?.stack||error);process.exit(1)});
 server.listen(PORT,env.HOST||'0.0.0.0');
 setInterval(()=>{if(errors){log(`[host] ${errors} request error(s) in the last minute (pid ${process.pid})`);errors=0}},60000).unref();
 // Stop: fail the health check first so the load balancer looks elsewhere, then finish what is in flight.
 process.on('SIGTERM',()=>{
  closing=true;
  setTimeout(()=>{server.close(async()=>{await pool?.end().catch(()=>{});await locks?.end().catch(()=>{});process.exit(0)});server.closeIdleConnections?.()},Number(env.DRAIN_MS||4000));
  setTimeout(()=>process.exit(0),9000).unref();
 });
}
