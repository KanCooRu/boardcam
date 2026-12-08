import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import fixture from './save-protection.cjs';
import {saveRequests,expectStatus} from './save-worker-fixture.mjs';
import {rankedAction} from '../dist/server/rank-simulation.js';

const db=new DatabaseSync(':memory:'),dir=new URL('../drizzle/',import.meta.url);
db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db),route='/api/shop/buy',itemId='exchange-ore-30';
const head=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const accountTag=owner=>createHash('sha256').update('nebula-economy:https://save.test:'+owner).digest('hex');
const maxWire=6*512*1024+4096;
// The server issues every item, so the large bag is part of the stored record; the device adds unsaved play to it.
function seed(owner,items=null){
 const state=rankedAction(null,{action:'register',job:'warrior'},Date.now()).state;
 state.gems=2000;if(items){state.gear=items;state.equipped={}}
 const raw=JSON.stringify(state);
 db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner);
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,1,?,?)').run(owner,raw,Date.now()-10000);
 db.prepare('INSERT INTO player_save_history(owner,revision,data,saved_at) VALUES(?,1,?,?)').run(owner,raw,Date.now()-10000);
}
function bag(entropy=false){
 return Array.from({length:500},(_,i)=>{
  const unique=j=>createHash('sha512').update(i+'-'+j).digest('base64');
  return {id:'gear-'+i,p:i%6+1,r:4,set:2,plus:0,locked:false,
   name:entropy?unique(1)+unique(2)+unique(3):'은월 원정대 장비',options:[{type:'attack',value:64},{type:'speed',value:3}]};
 });
}
function phone(owner,map,compression,interrupt=false){
 let enter;const captured=new Promise(resolve=>{enter=resolve}),sent=[];
 const server={async fetch(path,opts){
  if(path===route){sent.push(opts);enter();
   if(interrupt)return new Promise(()=>{}); // A page termination cannot deliver this outgoing request.
  }
  const wire=await request(owner,opts.method,opts.body,{path,headers:opts.headers,type:opts.headers?.['Content-Type'],raw:true});
  return Response.json(wire.body,{status:wire.status,headers:wire.headers});
 }};
 const device=fixture.session(map,{server});
 Object.assign(device.ctx,{TextEncoder,Blob,Response,CompressionStream:compression?CompressionStream:undefined});
 return {device,sent,captured};
}
async function paidLarge(owner,compression,entropy){
 seed(owner,bag(entropy));const map=new Map(),a=phone(owner,map,compression);
 await a.device.start();a.device.state().kills+=7;
 const receipt=await a.device.guard.command('shop',{itemId});assert.equal(receipt?.itemId,itemId);
 const msg=a.sent[0],encoded=msg.headers['X-Nebula-Gzip']==='1',bytes=encoded?Buffer.from(msg.body):Buffer.from(msg.body,'utf8');
 assert.equal(encoded,compression);assert.equal(msg.keepalive,bytes.length<=60000);
 if(compression){assert.equal(msg.headers['Content-Type'],'application/octet-stream');assert.equal(msg.headers['Content-Encoding'],undefined)}
 const envelope=JSON.parse(encoded?gunzipSync(bytes).toString('utf8'):bytes.toString());
 assert(Buffer.byteLength(envelope._progress.data)>60000);assert.equal(JSON.parse(envelope._progress.data).gear.length,500);
 assert.equal(msg.keepalive,compression&&!entropy);assert.equal(head(owner).revision,2);assert.equal(JSON.parse(head(owner).data).gear.length,500);
 assert.equal(a.device.state().gems,1850);assert.equal([...map.keys()].some(k=>k.includes('pending_economy')),false);
}
function rawPurchase(owner,payload,type,headers={}){
 return request(owner,'POST',payload,{path:route,raw:true,type,headers});
}
try{
 const absent=await expectStatus(404,request('first-visit'));assert.equal(absent.headers.get('X-Nebula-Account'),accountTag('first-visit'));
 await paidLarge('compressible',true,false);await paidLarge('compressed-over-limit',true,true);await paidLarge('no-compression',false,false);
 const existing=await expectStatus(200,request('compressible'));assert.equal(existing.headers.get('X-Nebula-Account'),accountTag('compressible'));
 console.log('PASS 500-item bag real Worker gzip, both sides of keepalive threshold and compression fallback');

 for(const [owner,canceledBy,compression] of [['reopen','reload',false],['lost-response','committed',true],['stale','revision',false],['switch','account',false]]){
  seed(owner,bag(canceledBy==='committed'));const map=new Map(),old=phone(owner,map,compression,true);await old.device.start();
  const played=old.device.state().kills+=7;void old.device.guard.command('shop',{itemId});await old.captured;
  const key=[...map.keys()].find(k=>k.includes('pending_economy'));assert(key);
  const staleId=old.sent[0].headers['X-Nebula-Request-Id'];assert(map.get(key).includes(staleId));
  if(canceledBy==='account'){
   const nextOwner='switched-to';seed(nextOwner);const other=phone(nextOwner,map,compression);await other.device.start();
   assert.equal(other.sent.length,0);assert.equal(head(nextOwner).revision,1);assert.equal(other.device.state().gear.length<500,true);
  }else if(canceledBy==='revision'){
   const current=JSON.parse(head(owner).data);current.kills+=3;
   await expectStatus(200,request(owner,'POST',{baseRevision:1,data:JSON.stringify(current)}));
  }else if(canceledBy==='committed'){
   const m=old.sent[0];await expectStatus(200,rawPurchase(owner,m.body,m.headers['Content-Type'],m.headers));
  }
  const reopened=phone(owner,map,compression);await reopened.device.start();
  assert(reopened.device.started());assert.equal(reopened.sent[0].headers['X-Nebula-Request-Id'],staleId);
  assert.equal(map.has(key),false);assert.equal(head(owner).revision,2);
  assert.equal(reopened.device.state().gems,canceledBy==='revision'?2000:1850);
  assert.equal(reopened.device.state().gear.length,500);assert.equal(reopened.device.state().kills===played,canceledBy!=='revision');
 }
 console.log('PASS cancellation before send or after server commit replays at most once; cross-account and stale-base requests never debit');
 const owner='compressible',before=head(owner),payload=gzipSync(JSON.stringify({itemId})),encoded={'X-Nebula-Gzip':'1'};
 await expectStatus(403,rawPurchase(owner,payload,'application/octet-stream',{...encoded,'X-Nebula-Account':accountTag('other')}));
 assert.deepEqual(head(owner),before);
 for(const [data,type,headers] of [[payload,'text/plain',encoded],[payload,'application/octet-stream',{}],[payload,'application/octet-stream',{'X-Nebula-Gzip':'br'}],[payload,'application/octet-stream',{...encoded,'Content-Encoding':'gzip'}]]){
  await expectStatus(415,rawPurchase(owner,data,type,headers));
 }
 for(const data of [Buffer.alloc(maxWire+1),gzipSync(' '.repeat(maxWire+1))]){
  const r=await rawPurchase(owner,data,'application/octet-stream',encoded);assert([400,413].includes(r.status),r.status);
 }
 assert.deepEqual(head(owner),before);
 console.log('PASS opaque account binding, unsupported wire encodings and compressed/decoded transport limits');
}finally{db.close()}
