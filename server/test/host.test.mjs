// Checks of the host as a player's browser (or an attacker) meets it: a real host process on a local port,
// guest sign-in, a throw-away SQLite file.
//   node host.test.mjs <game folder>          (the folder that holds dist/ and drizzle/)
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {newGuestCookie} from '../host/auth.mjs';
import {createBuckets,createQueues} from '../host/limits.mjs';
import {tlsSettings} from '../host/d1-postgres.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const GAME=path.resolve(process.argv[2]||process.env.GAME_DIR||'');
if(!existsSync(path.join(GAME,'dist/server/index.js'))){console.error('Usage: node host.test.mjs <game folder>');process.exit(2)}
const passed=[];
const check=async(name,work)=>{await work();passed.push(name)};

// ---- Pieces that need no server.
await check('budgets are refilled over time and shared by key',()=>{
 const buckets=createBuckets();let now=1000;
 for(let i=0;i<5;i++)assert.equal(buckets.take([['a',1,5]],now),0);
 assert.ok(buckets.take([['a',1,5]],now)>=1,'the sixth request in the same moment waits');
 assert.equal(buckets.take([['b',1,5]],now),0,'another key has its own budget');
 now+=2000;assert.equal(buckets.take([['a',1,5]],now),0,'two seconds later there is room again');
 // A request that needs two budgets takes from neither when one is empty.
 for(let i=0;i<3;i++)buckets.take([['c',1,3]],now);
 assert.ok(buckets.take([['d',1,3],['c',1,3]],now)>=1);
 for(let i=0;i<3;i++)assert.equal(buckets.take([['d',1,3]],now),0,'d was not charged for the refused request');
});
await check('one player may keep only a few writes waiting',async()=>{
 const inOrder=createQueues(3);let release;const gate=new Promise(resolve=>{release=resolve});const order=[];
 const first=inOrder('p',async()=>{await gate;order.push(1)}),second=inOrder('p',async()=>{order.push(2)}),third=inOrder('p',async()=>{order.push(3)});
 await assert.rejects(inOrder('p',async()=>{}),error=>error.status===429,'the fourth is refused');
 await inOrder('q',async()=>{order.push('q')});
 release();await Promise.all([first,second,third]);
 assert.deepEqual(order,['q',1,2,3],'another player is not held up, and one player\'s writes keep their order');
 await inOrder('p',async()=>{});
});
await check('database encryption settings',()=>{
 assert.equal(tlsSettings('postgres://u:p@h/db',''),undefined);
 assert.equal(tlsSettings('postgres://u:p@h/db?sslmode=require','').rejectUnauthorized,false);
 const full=tlsSettings('postgres://u:p@h/db?sslmode=verify-full','');
 assert.equal(full.rejectUnauthorized,true,'verify-full verifies even without DB_CA_FILE');
 assert.equal(full.checkServerIdentity,undefined,'and checks the host name');
 const ca=tlsSettings('postgres://u:p@h/db?sslmode=verify-ca','');
 assert.equal(ca.rejectUnauthorized,true);assert.equal(typeof ca.checkServerIdentity,'function');
 assert.throws(()=>tlsSettings('postgres://u:p@h/db?sslmode=verify','') ,/unknown sslmode/);
});

// ---- A host process.
const dir=mkdtempSync(path.join(os.tmpdir(),'host-test-'));
const SECRET='host-test-secret-host-test-secret-0123';
const freePort=()=>new Promise(resolve=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>resolve(port))})});
async function startHost(extra={},{expectExit=false}={}){
 const port=await freePort();
 const child=spawn(process.execPath,[path.join(here,'../host/main.mjs')],{env:{PATH:process.env.PATH,GAME_DIR:GAME,PORT:String(port),HOST:'127.0.0.1',WORKERS:'1',
  AUTH_MODE:'guest',GUEST_SECRET:SECRET,SQLITE_PATH:path.join(dir,'game-'+port+'.sqlite'),...extra},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',d=>{output+=d});child.stderr.on('data',d=>{output+=d});
 const exited=new Promise(resolve=>child.on('exit',code=>resolve(code)));
 if(expectExit)return {code:await exited,output:()=>output};
 for(let i=0;i<100;i++){
  try{const r=await fetch(`http://127.0.0.1:${port}/health`);if(r.ok)break}catch{}
  if(child.exitCode!==null)throw Error('host stopped: '+output);
  await new Promise(r=>setTimeout(r,100));
 }
 return {port,base:`http://127.0.0.1:${port}`,output:()=>output,db:path.join(dir,'game-'+port+'.sqlite'),stop:async()=>{child.kill('SIGKILL');await exited}};
}
// Requests go out with the headers given and nothing else (fetch would add and forbid some).
function send(host,{method='GET',path:target='/',headers={},body,raw=false}={}){
 return new Promise((resolve,reject)=>{
  const req=http.request({host:'127.0.0.1',port:host.port,method,path:target,headers:{...(body?{'Content-Length':Buffer.byteLength(body)}:{}),...headers}},res=>{
   const parts=[];res.on('data',d=>parts.push(d));res.on('end',()=>{
    const text=Buffer.concat(parts).toString('utf8');let data=null;try{data=JSON.parse(text)}catch{}
    resolve({status:res.statusCode,headers:res.headers,text,data});
   });
  });
  req.on('error',raw?()=>resolve({status:0,headers:{},text:'',data:null}):reject);
  if(body)req.write(body);req.end();
 });
}
const rawRequest=(host,text)=>new Promise(resolve=>{
 const socket=net.connect(host.port,'127.0.0.1',()=>socket.write(text));let got='';
 socket.on('data',d=>{got+=d});socket.on('close',()=>resolve(got));socket.on('error',()=>resolve(got));
 setTimeout(()=>socket.destroy(),3000);
});
const cookieOf=response=>String(response.headers['set-cookie']?.[0]||'').split(';')[0];
// Each group of checks comes from its own address (the host believes X-Real-IP from the local proxy).
let addressCount=0;
const visitor=()=>{const ip='203.0.113.'+(++addressCount);return {'X-Real-IP':ip}};

const host=await startHost({RATE_PER_SECOND:'5',RATE_BURST:'25',GUEST_PER_HOUR:'6'});
try{
 await check('/health says only whether the server is well',async()=>{
  const r=await send(host,{path:'/health'});
  assert.equal(r.status,200);assert.deepEqual(r.data,{ok:true});
 });
 await check('/api/host shows the sign-in mode and nothing private',async()=>{
  const r=await send(host,{path:'/api/host'});
  assert.deepEqual(r.data,{auth:'guest',firebase:null});
  assert.ok(!r.text.includes(SECRET));
 });
 let alice,aliceCookie;
 await check('the identity header a client sends is ignored',async()=>{
  const from=visitor();
  const first=await send(host,{path:'/api/nickname',headers:from});
  assert.equal(first.status,200);aliceCookie=cookieOf(first);
  assert.match(aliceCookie,/^nebula_guest=[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/);
  assert.match(first.headers['set-cookie'][0],/HttpOnly/);assert.match(first.headers['set-cookie'][0],/SameSite=Lax/);
  alice='guest:'+aliceCookie.slice('nebula_guest='.length,'nebula_guest='.length+36);
  const named=await send(host,{method:'POST',path:'/api/nickname',headers:{...from,Cookie:aliceCookie,'Content-Type':'application/json'},body:JSON.stringify({name:'호스트검사',action:'claim'})});
  assert.equal(named.status,200,named.text);
  const mine=await send(host,{path:'/api/nickname',headers:{...from,Cookie:aliceCookie}});
  assert.equal(mine.data.name,'호스트검사');
  // Somebody else names Alice in the header the game trusts: the host throws it away and sees a new guest.
  const spoof=await send(host,{path:'/api/nickname',headers:{...visitor(),'oai-authenticated-user-id':alice}});
  assert.equal(spoof.status,200);assert.notEqual(spoof.data.name,'호스트검사');assert.ok(cookieOf(spoof),'the spoofer is a new guest');
  // A cookie with Alice's id and a made-up signature is a new guest as well.
  const forged=await send(host,{path:'/api/nickname',headers:{...visitor(),Cookie:aliceCookie.slice(0,-43)+'A'.repeat(43)}});
  assert.notEqual(forged.data.name,'호스트검사');
 });
 await check('a write from another site is refused',async()=>{
  const from=visitor(),headers={...from,Cookie:aliceCookie,'Content-Type':'application/json',Host:'game.test'};
  const body=JSON.stringify({name:'다른사이트',action:'check'});
  const cross=await send(host,{method:'POST',path:'/api/nickname',headers:{...headers,Origin:'https://evil.example'},body});
  assert.equal(cross.status,403);
  const fetchSite=await send(host,{method:'POST',path:'/api/nickname',headers:{...headers,'Sec-Fetch-Site':'cross-site'},body});
  assert.equal(fetchSite.status,403);
  // The game's own page, also when a balancer in front holds the certificate (the host sees plain http).
  const own=await send(host,{method:'POST',path:'/api/nickname',headers:{...headers,Origin:'https://game.test','Sec-Fetch-Site':'same-origin'},body});
  assert.equal(own.status,200,own.text);
  const plain=await send(host,{method:'POST',path:'/api/nickname',headers:{...headers,Origin:'http://game.test'},body});
  assert.equal(plain.status,200,plain.text);
 });
 await check('pages carry the security headers',async()=>{
  const page=await send(host,{path:'/'});
  assert.equal(page.status,200);
  const policy=page.headers['content-security-policy'];
  assert.ok(policy,'the page has a content policy');
  for(const part of ["default-src 'self'","frame-ancestors 'none'","object-src 'none'","base-uri 'self'","form-action 'self'"])assert.ok(policy.includes(part),part);
  assert.ok(!/script-src[^;]*(\*|https?:|'unsafe-eval')/.test(policy),'no other site may supply script, and eval stays off');
  assert.equal(page.headers['x-content-type-options'],'nosniff');
  assert.equal(page.headers['x-frame-options'],'DENY');
  assert.ok(page.headers['referrer-policy']);assert.ok(page.headers['permissions-policy']);
  assert.equal(page.headers['strict-transport-security'],undefined,'no HSTS on a plain http test address');
  const api=await send(host,{path:'/api/nickname',headers:{...visitor(),Cookie:aliceCookie}});
  assert.equal(api.headers['x-content-type-options'],'nosniff');assert.match(api.headers['cache-control'],/no-store/);
 });
 await check('development files are not served',async()=>{
  for(const target of ['/_qa.html','/_anything/else.js','/unity-download/NebulaCombat-Unity.zip','/campaign-stage-days.csv','/campaign-review.html','/.env','/.git/config','/notes.md','/dump.sql','/x.sqlite','/bundle.js.map']){
   const r=await send(host,{path:target});assert.equal(r.status,404,target);
  }
  // Out of the game folder.
  for(const target of ['/../package.json','/..%2f..%2fpackage.json','/%2e%2e/%2e%2e/drizzle/0000_nicknames.sql','/..%5c..%5cpackage.json','/%00','/%ZZ'])
   assert.ok([400,404].includes((await send(host,{path:target})).status),target);
  // What players need is still there.
  for(const target of ['/operating-info.html','/robots.txt']){
   if(existsSync(path.join(GAME,'dist/client',target)))assert.equal((await send(host,{path:target})).status,200,target);
  }
  assert.equal((await send(host,{method:'DELETE',path:'/index.html'})).status,405);
  assert.equal((await send(host,{method:'POST',path:'/index.html',body:'x'})).status,405);
 });
 await check('requests that are not requests get 400 and the server stays up',async()=>{
  assert.match(await rawRequest(host,'GET /api/nickname HTTP/1.1\r\nHost: bad host\r\n\r\n'),/^HTTP\/1\.1 400/);
  assert.match(await rawRequest(host,'GET /api/nickname HTTP/1.1\r\nHost: evil.example/path?x\r\n\r\n'),/^HTTP\/1\.1 400/);
  assert.match(await rawRequest(host,'NOT A REQUEST\r\n\r\n'),/^HTTP\/1\.1 400/);
  // A request line that names another site is read as a path on this one.
  const other=await rawRequest(host,'GET //evil.example/api/nickname HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n');
  assert.match(other,/^HTTP\/1\.1 404/);
  assert.equal((await send(host,{path:'/health'})).status,200);
 });
 await check('methods and sizes',async()=>{
  const from=visitor(),headers={...from,Cookie:aliceCookie,'Content-Type':'application/json'};
  assert.equal((await send(host,{method:'PUT',path:'/api/save',headers,body:'{}'})).status,405);
  assert.equal((await send(host,{method:'DELETE',path:'/api/chat',headers})).status,405);
  // Over the host's limit: refused from the announced length, before the body is read.
  const big=await send(host,{method:'POST',path:'/api/save',headers,body:'x'.repeat(1048577),raw:true});
  assert.ok(big.status===413||big.status===0,'a body over 1 MB is refused');
  // Over the limit of a small route.
  const chat=await send(host,{method:'POST',path:'/api/chat',headers,body:JSON.stringify({text:'가'.repeat(9000)})});
  assert.equal(chat.status,413);
  assert.equal((await send(host,{path:'/api/no-such-route',headers})).status,404);
  const broken=await send(host,{method:'POST',path:'/api/nickname',headers,body:'{"name":'});
  assert.equal(broken.status,400);assert.ok(!/SyntaxError|at |\.js/.test(broken.text),'no error details in the answer');
 });
 await check('a closed account is refused',async()=>{
  const guest=newGuestCookie(SECRET,false),db=new DatabaseSync(host.db);
  db.prepare('INSERT INTO host_bans VALUES (?,?,?)').run('guest:'+guest.id,'test',Date.now());db.close();
  const r=await send(host,{path:'/api/nickname',headers:{...visitor(),Cookie:guest.cookie.split(';')[0]}});
  assert.equal(r.status,403);assert.equal(r.data.code,'account_closed');
 });
 await check('one address may start only a few guest accounts',async()=>{
  const from=visitor();let made=0,refused=0;
  for(let i=0;i<10;i++){const r=await send(host,{path:'/api/nickname',headers:from});if(r.status===200&&cookieOf(r))made++;else if(r.status===429)refused++}
  assert.equal(made,6);assert.equal(refused,4);
  // A guest who already has a cookie is not affected.
  assert.equal((await send(host,{path:'/api/nickname',headers:{...from,Cookie:aliceCookie}})).status,200);
 });
 await check('one player\'s request budget',async()=>{
  const from=visitor(),guest=newGuestCookie(SECRET,false).cookie.split(';')[0];
  const answers=await Promise.all(Array.from({length:60},()=>send(host,{path:'/api/nickname',headers:{...from,Cookie:guest}})));
  const ok=answers.filter(r=>r.status===200).length,limited=answers.filter(r=>r.status===429);
  assert.ok(ok>=25&&ok<=30,'about the burst is answered: '+ok);
  assert.equal(ok+limited.length,60);
  assert.ok(Number(limited[0].headers['retry-after'])>=1);
  // Another player at the same address still plays.
  assert.equal((await send(host,{path:'/api/nickname',headers:{...from,Cookie:aliceCookie}})).status,200);
 });
}finally{await host.stop()}

// ---- Settings that must not start.
await check('unsafe settings stop the host at start',async()=>{
 const weak=await startHost({GUEST_SECRET:'short'},{expectExit:true});
 assert.equal(weak.code,1);assert.match(weak.output(),/GUEST_SECRET/);
 const placeholder=await startHost({GUEST_SECRET:'change-me-change-me-change-me-change-me'},{expectExit:true});
 assert.equal(placeholder.code,1);
 const password=await startHost({DATABASE_URL:'postgres://game_app:change-me@db.example.com:5432/game',SQLITE_PATH:''},{expectExit:true});
 assert.equal(password.code,1);assert.match(password.output(),/change-me/);
 const firebase=await startHost({AUTH_MODE:'firebase',FIREBASE_PROJECT_ID:'p',PUBLIC_ORIGIN:''},{expectExit:true});
 assert.equal(firebase.code,1);assert.match(firebase.output(),/PUBLIC_ORIGIN/);
 const certs=await startHost({AUTH_MODE:'firebase',FIREBASE_PROJECT_ID:'p',PUBLIC_ORIGIN:'https://game.test',NODE_ENV:'production',FIREBASE_CERTS_URL:'http://127.0.0.1:9/'},{expectExit:true});
 assert.notEqual(certs.code,0);assert.match(certs.output(),/FIREBASE_CERTS_URL/);
});

// ---- A public https address with Firebase sign-in.
const secure=await startHost({AUTH_MODE:'firebase',FIREBASE_PROJECT_ID:'demo-project',PUBLIC_ORIGIN:'https://game.test',GUEST_SECRET:''});
try{
 await check('with sign-in: no token, no game; pages tell browsers to stay on https',async()=>{
  const from=visitor();
  assert.equal((await send(secure,{path:'/api/nickname',headers:from})).status,401);
  assert.equal((await send(secure,{path:'/api/nickname',headers:{...from,Authorization:'Bearer '+'a'.repeat(5000)}})).status,401,'an oversized token is not parsed');
  assert.equal((await send(secure,{path:'/api/nickname',headers:{...from,Authorization:'Bearer a.b.c','oai-authenticated-user-id':'fb:someone'}})).status,401);
  const page=await send(secure,{path:'/'});
  assert.match(page.headers['strict-transport-security'],/max-age=31536000/);
  assert.ok(page.text.includes('/host/sign-in.js'));
  const policy=page.headers['content-security-policy'];
  assert.ok(policy.includes('https://www.gstatic.com')&&policy.includes('https://demo-project.firebaseapp.com'),'the sign-in provider is allowed, by name');
  const script=await send(secure,{path:'/host/sign-in.js'});
  assert.equal(script.headers['x-content-type-options'],'nosniff');
  assert.equal((script.text.match(/sha384-[A-Za-z0-9+/=]{64}/g)||[]).length,2,'the sign-in SDK files are pinned by their contents');
 });
}finally{await secure.stop()}
rmSync(dir,{recursive:true,force:true});
console.log('PASS host: '+passed.length+' checks\n - '+passed.join('\n - '));
