// Local preview for development on one machine. It is not a production server: a player here is whoever
// holds a browser cookie, with no sign-in. Production uses the verified identity supplied by the hosting
// platform or by server/host. It therefore listens on this computer only (NEBULA_PREVIEW_HOST=0.0.0.0 opens
// it to the local network on purpose) and refuses to start as a production process.
import http from 'node:http';
import {createGunzip} from 'node:zlib';
import {execFile} from 'node:child_process';
import {createReadStream,readFileSync,readdirSync,statSync,existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import worker from '../dist/server/index.js';
import {pageHeaders} from '../dist/server/web-headers.js';
if(process.env.NODE_ENV==='production'){console.error('tools/preview.mjs is a development preview without sign-in; it does not run with NODE_ENV=production. Use server/host.');process.exit(1)}
const MAX_BODY=4*1024*1024,secure=pageHeaders();
const root=path.resolve(process.env.NEBULA_PREVIEW_ROOT||fileURLToPath(new URL('../dist/client/',import.meta.url)));
const sqlite=new DatabaseSync(process.env.NEBULA_PREVIEW_DB||':memory:');
const migrations=new URL('../drizzle/',import.meta.url);
sqlite.exec('CREATE TABLE IF NOT EXISTS preview_migrations (name TEXT PRIMARY KEY)');
for(const file of readdirSync(migrations).filter(n=>n.endsWith('.sql')).sort()){
 if(sqlite.prepare('SELECT name FROM preview_migrations WHERE name=?').get(file))continue;
 sqlite.exec('BEGIN');
 try{sqlite.exec(readFileSync(new URL(file,migrations),'utf8'));sqlite.prepare('INSERT INTO preview_migrations VALUES (?)').run(file);sqlite.exec('COMMIT')}
 catch(error){sqlite.exec('ROLLBACK');throw error}
}
const DB={batch(statements){
 sqlite.exec('BEGIN');
 try{const results=statements.map(st=>st.all());sqlite.exec('COMMIT');return results}
 catch(error){sqlite.exec('ROLLBACK');throw error}
},prepare(query){const sql=sqlite.prepare(query);return {bind(...args){return {first:()=>sql.get(...args),all:()=>({results:sql.all(...args)}),run:()=>sql.run(...args)}}}}};
const types={wasm:'application/wasm',data:'application/octet-stream',html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',webp:'image/webp',avif:'image/avif',png:'image/png',mp3:'audio/mpeg',mp4:'video/mp4',ogg:'audio/ogg',woff2:'font/woff2',svg:'image/svg+xml'};
const args=process.argv.slice(2),portIndex=args.indexOf('--port');
const port=Number(portIndex>=0?args[portIndex+1]:process.env.PORT||4173);
http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://'+req.headers.host);
  const knownId=/\bpreview_id=([a-f0-9-]{36})/.exec(req.headers.cookie||'')?.[1];
  const id=knownId||randomUUID();
  if(!knownId&&(url.pathname==='/'||url.pathname.endsWith('.html')||url.pathname.startsWith('/api/'))){
   res.setHeader('Set-Cookie','preview_id='+id+'; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax');
  }
  if(url.pathname.startsWith('/api/')){
   // The identity is always this browser's cookie; an identity header sent by the client is replaced.
   const headers=new Headers(req.headers);headers.set('oai-authenticated-user-id',id);
   const body=[];let size=0;
   for await(const part of req){size+=part.length;if(size>MAX_BODY){res.writeHead(413,{'Content-Type':'application/json'}).end('{"error":"요청이 너무 큽니다."}');return}body.push(part)}
   const result=await worker.fetch(new Request(url,{method:req.method,headers,body:body.length?Buffer.concat(body):undefined}),{DB});
   res.writeHead(result.status,Object.fromEntries(result.headers));
   res.end(await result.text());return;
  }
  let file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(file!==path.resolve(root)&&!file.startsWith(root+path.sep)){res.writeHead(404).end();return}
  if(['/unity-battle/UnityPlayer.wasm','/unity-battle/UnityPlayer.data'].includes(url.pathname)&&!existsSync(file)){
   const code=url.pathname.endsWith('.wasm');
   const packed=path.join(root,'unity-battle',code?'player-code.bin':'player-data.bin');
   if(existsSync(packed)){
    res.writeHead(200,{'Content-Type':code?'application/wasm':'application/octet-stream'});
    if(req.method==='HEAD')res.end();else createReadStream(packed).pipe(createGunzip()).pipe(res);
    return;
   }
  }
  if(statSync(file).isDirectory())file=path.join(file,'index.html');
  const type=types[path.extname(file).slice(1)]||'application/octet-stream';
  // Pages carry the same security headers as production, so a blocked script or frame shows up here first.
  res.writeHead(200,{'Content-Type':type,'Content-Length':statSync(file).size,...(type.startsWith('text/html')?secure:{'X-Content-Type-Options':'nosniff'})});
  if(req.method==='HEAD')res.end();else createReadStream(file).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(404);res.end()}
}).listen(port,process.env.NEBULA_PREVIEW_HOST||'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+port+'/'+(process.argv.includes('--unity')?'?renderer=unity':'');console.log(url);
 if(process.argv.includes('--open')&&process.platform==='win32')execFile('rundll32.exe',['url.dll,FileProtocolHandler',url]);
});
