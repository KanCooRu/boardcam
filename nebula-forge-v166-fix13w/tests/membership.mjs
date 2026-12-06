import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';

// Monthly membership and the doubled offline chest, through the real worker routes. The membership ledger is written
// only by the payment hook (here: directly in the database); a device can claim, never grant.
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db);
const DAY=86400000,HOUR=3600000;
let now=Date.UTC(2026,11,7,3);Date.now=()=>now;   // 12:00 in Korea
const kst=(t=now)=>new Date(Math.floor((t+9*HOUR)/DAY)*DAY).toISOString().slice(0,10);
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const stored=owner=>JSON.parse(latest(owner).data);
const claim=(owner,source,id)=>request(owner,'POST',{source,id},{path:'/api/reward/claim',
 headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':String(latest(owner)?.revision??0)}});
const upload=(owner,state)=>{now+=6000;return request(owner,'POST',{baseRevision:latest(owner).revision,data:JSON.stringify(state)})};
const ok=async(promise,label='')=>{const r=await promise;assert.equal(r.status,200,label+' '+r.status+' '+(r.body?.error||''));return r};
const refused=async(promise,label='')=>{const r=await promise;assert([400,409,422].includes(r.status),label+' expected a refusal, got '+r.status+' '+JSON.stringify(r.body?.result||''));return r};
async function join(owner){
 db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner);
 await ok(request(owner,'POST',{baseRevision:0,data:JSON.stringify(rankedAction(null,{action:'register',job:'warrior'},now).state)}),'first record');
}
function held(owner,change){const state=stored(owner);change(state);db.prepare('UPDATE player_saves SET data=? WHERE owner=?').run(JSON.stringify(state),owner);return state}
const member=(owner,days=30)=>held(owner,s=>{s.economyClaims.membership={until:now+days*DAY,bought:1}});
let failures=0;
async function check(name,fn){
 try{await fn();console.log('PASS',name)}
 catch(error){failures++;console.log('FAIL',name,'-',String(error?.message||error).split('\n')[0].slice(0,300))}
}
try{
 await join('plain');await join('paid');await join('forger');
 // Any first claim opens the ledger.
 for(const owner of ['plain','paid','forger'])await ok(claim(owner,'shopDaily','gems'),'open '+owner);

 await check('B1 the daily membership reward needs the server ledger, pays once a Korean day and ends with the term',async()=>{
  await refused(claim('plain','membership',kst()),'not a member');
  member('paid');
  const before=stored('paid');
  await refused(claim('paid','membership','2026-12-01'),'another day');
  const r=await ok(claim('paid','membership',kst()));
  const after=stored('paid');
  assert.equal(after.gems,before.gems+150);assert.equal(after.summonTickets,before.summonTickets+1);assert.equal(after.starIron,before.starIron+10);
  assert.equal(r.body.result.daysLeft,30);
  await refused(claim('paid','membership',kst()),'twice a day');
  now+=DAY;await ok(claim('paid','membership',kst()),'next day');
  now+=30*DAY;await refused(claim('paid','membership',kst()),'after the term');
 });

 await check('B2 an upload cannot grant membership, extend it or reopen today\'s reward',async()=>{
  const state=stored('forger');state.economyClaims.membership={until:now+365*DAY,bought:9};
  const r=await upload('forger',state);
  assert.ok(r.status!==200||!stored('forger').economyClaims.membership,'the forged membership was stored');
  await refused(claim('forger','membership',kst()),'forged membership');
 });

 await check('B3 a doubled chest needs a server-started ad that has run, pays at most the time since the last one',async()=>{
  await refused(claim('plain','offlineAd','3600'),'no ad was started');
  const started=await ok(claim('plain','offlineAdStart','3600'));
  assert.match(started.body.result.ad.nonce,/^[0-9a-f]{32}$/);
  await refused(claim('plain','offlineAd','3600'),'the ad has not run');
  now+=3000;
  await refused(claim('plain','offlineAd','7200'),'a different chest than the one started');
  const gold=stored('plain').gold,r=await ok(claim('plain','offlineAd','3600'));
  assert.equal(r.body.result.seconds,3600);assert.ok(stored('plain').gold>gold,'gold paid');
  // Right away again: the server's clock has moved seconds, not an hour.
  await ok(claim('plain','offlineAdStart','3600'));now+=3000;
  await refused(claim('plain','offlineAd','3600'),'no time has passed');
  now+=2*HOUR;await ok(claim('plain','offlineAdStart','86400'));now+=3000;
  const later=await ok(claim('plain','offlineAd','86400'));
  assert.ok(later.body.result.seconds<=2*HOUR/1000+10,'paid '+later.body.result.seconds+' seconds');
 });

 await check('B4 a member doubles the chest and takes gift ads without an ad; the daily cap still holds',async()=>{
  member('paid');now+=10*HOUR;
  await ok(claim('paid','offlineAd','3600'),'no ad for a member');
  await ok(claim('paid','shopDaily','gems'),'free gift');await ok(claim('paid','shopAd','gems:1'),'gift ad without an ad');
  // Eight chests a day (the first of an hour, then 20 minutes: three hours in all), never a ninth.
  for(let n=2;n<=7;n++){now+=2*HOUR;await ok(claim('paid','offlineAd','1200'),'chest '+n)}
  now+=2*HOUR;await ok(claim('paid','offlineAd','60'),'chest 8');
  now+=2*HOUR;await refused(claim('paid','offlineAd','60'),'ninth chest in a day');
 });

 await check('B6 at most 4 hours a day are doubled',async()=>{
  await join('capped');await ok(claim('capped','shopDaily','gems'),'open capped');
  // Start of a Korean day plus 9 hours, so both chests fall on the same day.
  now=(Math.floor((now+9*HOUR)/DAY)+1)*DAY-9*HOUR+9*HOUR;member('capped');
  const first=await ok(claim('capped','offlineAd','10800'));
  assert.equal(first.body.result.seconds,10800,'a 3 hour chest is doubled whole');
  now+=3*HOUR;const rest=await ok(claim('capped','offlineAd','10800'));
  assert.equal(rest.body.result.seconds,3600,'only the day\'s last hour is doubled');
  now+=3*HOUR;await refused(claim('capped','offlineAd','10800'),'the day\'s 4 hours are used');
  await refused(claim('capped','offlineAdStart','3600'),'no ad starts once the hours are used');
  assert.equal(stored('capped').economyClaims.offlineAd.claims.seconds,14400);
 });

 await check('B5 malformed chest requests are refused',async()=>{
  for(const id of ['59','86401','abc','1e3','-60','3600.5',''])await refused(claim('plain','offlineAdStart',id),'id '+id);
 });
}finally{
 if(failures){console.log(failures+' failed');process.exitCode=1}else console.log('all membership checks passed');
}
