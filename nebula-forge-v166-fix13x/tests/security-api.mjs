import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {contentSecurityPolicy,pageHeaders,internalFile} from '../dist/server/web-headers.js';
import {prohibitedChat,cleanText,nameProblem} from '../dist/server/text-rules.js';
import {saveRequests} from './save-worker-fixture.mjs';
import {spend} from '../dist/server/request-guard.js';

// The server boundary (security audit 2026-12, part 2C): what a request may be before any game rule runs,
// and the limits on names, chat, guilds and stored records. Every check drives the real worker routes on
// SQLite with the production migrations.
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
const request=saveRequests(db),clock=Date.now;
const DAY=86400000;
let now=Date.UTC(2026,10,24,3);Date.now=()=>now;
const limited={env:{RATE_LIMIT:'on'}};
const post=(owner,path,body,opts={})=>request(owner,'POST',body,{path,...opts});
const get=(owner,path,opts={})=>request(owner,'GET',undefined,{path,...opts});
const name=(owner,action,value,opts)=>post(owner,'/api/nickname',{action,name:value},opts);
const say=(owner,text,extra={},opts)=>{now+=1100;return post(owner,'/api/chat',{channel:'world',text,nonce:crypto.randomUUID(),...extra},opts)};
const guild=(owner,body)=>post(owner,'/api/guild',body);
const register=(owner,nick=owner)=>db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,nick.toLowerCase(),nick);
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
function seed(owner){
 const state=rankedAction(null,{action:'register',job:'warrior'},now).state;
 Object.assign(state,{stage:61,maxStage:61,campaignCleared:60,gems:8000,gold:150000});
 register(owner);
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(state),now-10000);
}
let failures=0;
async function check(label,fn){
 try{await fn();console.log('PASS',label)}
 catch(error){failures++;console.log('FAIL',label,'-',String(error?.message||error).split('\n')[0].slice(0,240))}
}
const status=async(code,promise,label='')=>{const r=await promise;assert.equal(r.status,code,label+' expected '+code+', got '+r.status+' '+(r.body?.error||''));return r};
const U=(...points)=>String.fromCodePoint(...points);

try{
 // ---- 1. What a request may be
 await check('B1 only GET and POST reach a route; an unknown API path is a plain 404',async()=>{
  register('edge');
  for(const method of ['PUT','DELETE','PATCH'])await status(405,request('edge',method,{x:1},{path:'/api/save'}),method);
  const missing=await status(404,get('edge','/api/admin/players'));
  assert.equal(typeof missing.body.error,'string');
  assert.equal(missing.headers.get('X-Content-Type-Options'),'nosniff');
  assert.equal(missing.headers.get('Cache-Control'),'no-store');
 });
 await check('B2 a write from another site is refused, with or without an Origin header',async()=>{
  await status(403,name('edge','check','다른사이트',{origin:'https://evil.example'}));
  await status(403,name('edge','check','다른사이트',{origin:null,headers:{'Sec-Fetch-Site':'cross-site'}}));
  await status(403,post('edge','/api/chat',{channel:'world',text:'x',nonce:'n'.repeat(16)},{headers:{'Sec-Fetch-Site':'same-site'},origin:null}));
  await status(403,post('edge','/api/guild',{action:'leave'},{origin:'null'}));
  await status(200,name('edge','check','같은사이트',{headers:{'Sec-Fetch-Site':'same-origin'}}));
 });
 await check('B3 small JSON routes stop reading at 16 KB',async()=>{
  const big='가'.repeat(9000);   // 27 KB of UTF-8
  for(const path of ['/api/nickname','/api/chat','/api/guild','/api/raid/profile','/api/chat/moderation','/api/community/worldboss','/api/ranked-progress'])
   await status(413,post('edge',path,{action:'check',name:big}),path);
  // A body that hides its size (no Content-Length) is cut off while it is read.
  const stream=new ReadableStream({pull(c){c.enqueue(new TextEncoder().encode('x'.repeat(4096)));}});
  const worker=(await import('../dist/server/index.js')).default;
  const res=await worker.fetch(new Request('https://save.test/api/nickname',{method:'POST',body:stream,duplex:'half',
   headers:{'oai-authenticated-user-id':'edge','Content-Type':'application/json',Origin:'https://save.test'}}),{DB:{prepare(){throw Error('not reached')}}});
  assert.equal(res.status,413);
 });
 await check('B4 an identity no verifier would write is not accepted',async()=>{
  await status(401,get('x'.repeat(201),'/api/nickname'));
  await status(401,get('two words','/api/nickname'));
  await status(401,get(null,'/api/save'));
 });
 await check('B5 a database failure answers with a plain message and no internals',async()=>{
  const broken={prepare(){throw Error('SQLITE_CORRUPT at /var/lib/secret/path.sqlite: token=abc')},batch(){throw Error('boom')}};
  for(const path of ['/api/nickname','/api/save','/api/rankings?board=power','/api/guild/me','/api/chat?channel=world','/api/trial/today','/api/rankings/player?name=ab']){
   const r=await get('edge',path,{env:{DB:broken}});
   assert.equal(r.status,503,path+' '+r.status);
   assert(!/SQLITE|secret|token|stack|at \//i.test(JSON.stringify(r.body)),path+' leaked '+JSON.stringify(r.body));
  }
 });
 await check('B6 each account has a request budget; one account using it up does not slow another',async()=>{
  register('flood');register('calm');
  let refused=0;
  for(let i=0;i<30;i++)if((await name('flood','check','이름확인'+i,limited)).status===429)refused++;
  assert(refused>=15,'nickname checks refused: '+refused);
  await status(200,name('calm','check','차분한기사',limited));
  refused=0;
  for(let i=0;i<40;i++)if((await get('flood','/api/rankings/player?name=calm',limited)).status===429)refused++;
  assert(refused>=20,'knight cards refused: '+refused);
  const wait=await get('flood','/api/rankings/player?name=calm',limited);
  assert.equal(wait.status,429);assert(Number(wait.headers.get('Retry-After'))>=1);
  // The budget refills with time.
  now+=60000;await status(200,get('flood','/api/rankings/player?name=calm',limited));
  // Uploads: a save sent again and again is stopped before it is parsed.
  seed('uploader');refused=0;
  for(let i=0;i<20;i++)if((await post('uploader','/api/save',{baseRevision:99,data:'{}'},limited)).status===429)refused++;
  assert(refused>=10,'uploads refused: '+refused);
  // Honest play stays inside the budgets: a run of fights and upgrades on the ranked record, and a run of
  // commands that carry unsaved play (the route's own allowance is the rule a fast player meets, not this one).
  register('brisk');refused=0;
  for(let i=0;i<50;i++)if((await post('brisk','/api/ranked-progress',{action:'register',job:'warrior'},limited)).status===429)refused++;
  assert.equal(refused,0,'ranked record requests refused: '+refused);
  for(let i=0;i<15;i++)assert.equal(spend('brisk','progress',now),0,'command with progress '+i);
  for(let i=0;i<200;i++)spend('brisk','fight',now);
  assert(spend('brisk','fight',now)>=1,'the ranked record has a budget all the same');
 });

 // ---- 2. Names
 await check('N1 invisible, look-alike and reserved names cannot be registered',async()=>{
  const refused=[U(0x3164,0x3164,0x3164),U(0x115F,0x1160),'가'+U(0x200B)+U(0x200B),'Аdmin'.replace('А',U(0x410)),'аbс'.replace('а',U(0x430)).replace('с',U(0x441)),
   '운영자','GM','g m','G_M','Admin','ad-min','공식','성운의 모루','아르데온','별의 계승자','Ardeon_1','관리자1','시스템','씨발','개 새 끼','__','- -','a_',U(0x202E)+'evil','<b>x</b>','a'.repeat(13)];
  for(const value of refused)for(const action of ['check','claim'])
   await status(400,name('namer',action,value),JSON.stringify(value)+' '+action);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM nicknames WHERE owner=?').get('namer').n,0);
  for(const [i,value] of ['별빛 기사','Star_Knight7','ㅋㅋ기사','銀の騎士','한글English12'].entries())await status(200,name('namer-'+i,'claim',value),value);
 });
 await check('N2 a name that differs only by capitals, spaces, _ or - is the same name',async()=>{
  for(const value of ['별빛기사','별빛_기사','별빛-기사','별 빛 기 사','star knight7','STAR-KNIGHT7','StarKnight7']){
   await status(409,name('copycat','check',value),value);await status(409,name('copycat','claim',value),value);
  }
  await status(200,name('copycat','claim','별빛기사단'));
  // The owner of a name may respell it.
  await status(200,name('namer-0','rename','별빛_기사'));
 });
 await check('N3 a name changes at most three times in 24 hours; a returning account keeps an older name',async()=>{
  register('renamer','처음이름');
  for(const value of ['둘째이름','셋째이름','넷째이름'])await status(200,name('renamer','rename',value),value);
  const stop=await status(429,name('renamer','rename','다섯째이름'));
  assert.match(stop.body.error,/3번/);
  assert.equal(db.prepare('SELECT name FROM nicknames WHERE owner=?').get('renamer').name,'넷째이름');
  now+=DAY+1000;await status(200,name('renamer','rename','다섯째이름'));
  // Registered before these rules: the account still resumes it, but nobody can newly take such a name.
  register('old-timer','Ωmega');
  assert.equal((await status(200,name('old-timer','claim','Ωmega'))).body.name,'Ωmega');
  await status(400,name('newcomer','claim','Ωmega2'));
 });

 // ---- 3. Chat
 await check('C1 hidden and text-reordering characters never reach the chat record',async()=>{
  register('talker','말하는기사');
  await status(200,say('talker','안녕'+U(0x202E)+'하세요'+U(0x200B)+U(0x2066)+'!'+U(0xFEFF)));
  assert.equal(db.prepare('SELECT body FROM chat_messages WHERE sender=? ORDER BY id DESC').get('talker').body,'안녕하세요!');
  await status(200,say('talker','z'+U(0x301).repeat(40)+'algo'));
  assert.equal(Array.from(db.prepare('SELECT body FROM chat_messages WHERE sender=? ORDER BY id DESC').get('talker').body).length,7);
  for(const empty of [U(0x200B,0x200B),U(0x3164),U(0x2800,0x2800),' '+U(0x202E)+' '])await status(400,say('talker',empty),'invisible only');
  await status(400,say('talker','줄\n바꿈'));
  // A family emoji keeps its joiners.
  const family=U(0x1F468,0x200D,0x1F469,0x200D,0x1F467);
  await status(200,say('talker',family));
  assert.equal(db.prepare('SELECT body FROM chat_messages WHERE sender=? ORDER BY id DESC').get('talker').body,family);
  // Markup is stored as the text it is; the screens escape it (chat.js safeText).
  await status(200,say('talker','<img src=x onerror=alert(1)>'));
 });
 await check('C2 the word filter is not passed by symbols, accents or fillers between syllables',async()=>{
  for(const text of ['씨★발','씨'+U(0x301)+'발','씨'+U(0x3164)+'발','씨~~발','개^새^끼','씨 . 발','씨'+U(0x200D)+'발'])assert(prohibitedChat(text),text);
  for(const text of ['안녕하세요','시발점','개새 소식'])assert(!prohibitedChat(text),text);
  await status(422,say('talker','씨★발'));
 });
 await check('C3 one sender: 30 messages a minute, and the same line three times a minute',async()=>{
  register('spammer','도배기사');
  const send=async(text,step=1100)=>{now+=step;return post('spammer','/api/chat',{channel:'world',text,nonce:crypto.randomUUID()})};
  for(let i=0;i<3;i++)await status(200,send('같은 말'),'repeat '+i);
  await status(429,send('같은 말'));
  now+=61000;
  let sent=0,stopped=0;
  for(let i=0;i<45;i++){const r=await send('메시지 '+i);if(r.status===200)sent++;else if(r.status===429)stopped++}
  assert.equal(sent,30,'sent in the first minute: '+sent);assert(stopped>=10,'stopped: '+stopped);
  now+=61000;await status(200,send('다시 가능'));
 });
 await check('C4 reports and blocks are counted per account',async()=>{
  register('victim','피해기사');register('reporter','신고기사');
  const ids=[];
  for(let i=0;i<45;i++){now+=3000;db.prepare('INSERT INTO chat_messages(channel,sender,nonce,body,portrait,sent_at) VALUES(?,?,?,?,0,?)').run('world','victim','seed-nonce-'+i,'m'+i,now);ids.push(Number(db.prepare('SELECT MAX(id) AS id FROM chat_messages').get().id))}
  let accepted=0,stopped=0;
  for(const id of ids){const r=await post('reporter','/api/chat/moderation',{action:'report',id,reason:'광고·도배'});if(r.status===200)accepted++;else if(r.status===429)stopped++}
  assert.equal(accepted,40);assert.equal(stopped,5);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM chat_reports WHERE reporter=?').get('reporter').n,40);
  for(let i=0;i<200;i++){register('blocked'+i,'차단'+i);db.prepare('INSERT INTO chat_blocks(owner,blocked) VALUES(?,?)').run('reporter','blocked'+i)}
  await status(409,post('reporter','/api/chat/moderation',{action:'block',id:ids[0]}));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM chat_blocks WHERE owner=?').get('reporter').n,200);
 });
 await check('C5 chat older than 30 days is removed; a reported message stays',async()=>{
  const old=now-31*DAY;
  db.prepare('INSERT INTO chat_messages(channel,sender,nonce,body,portrait,sent_at) VALUES(?,?,?,?,0,?)').run('world','victim','old-plain-nonce','오래된 말',old);
  db.prepare('INSERT INTO chat_messages(channel,sender,nonce,body,portrait,sent_at) VALUES(?,?,?,?,0,?)').run('world','victim','old-reported-1','신고된 옛말',old);
  const reported=Number(db.prepare("SELECT id FROM chat_messages WHERE nonce='old-reported-1'").get().id);
  db.prepare('INSERT INTO chat_reports(message_id,reporter,reason,created_at) VALUES(?,?,?,?)').run(reported,'talker','기타',old);
  now+=11*60000;await status(200,say('talker','청소 시작'));
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE nonce='old-plain-nonce'").get().n,0,'old message removed');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE nonce='old-reported-1'").get().n,1,'reported message kept');
  assert(db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE sender=?').get('talker').n>0,'recent chat kept');
 });

 // ---- 4. Guilds
 await check('G1 an emptied guild cannot be walked into with its old level; founding it again starts it over',async()=>{
  for(const who of ['founder','drifter','second'])register(who,who+'기사');
  assert.equal((await status(200,guild('founder',{action:'create',name:'옛길드'}))).body.role,'leader');
  db.prepare("UPDATE chat_guilds SET xp=60000,notice='옛 공지' WHERE guild_key='옛길드'").run();
  await status(200,guild('founder',{action:'leave'}));
  await status(404,guild('drifter',{action:'join',key:'옛길드'}));
  await status(404,post('drifter','/api/chat/guild',{action:'join',name:'옛길드'}));
  const again=await status(200,guild('drifter',{action:'create',name:'옛길드'}));
  assert.equal(again.body.guild.level,1);assert.equal(again.body.guild.notice,'');assert.equal(again.body.role,'leader');
  assert.equal((await status(200,guild('second',{action:'join',key:'옛길드'}))).body.role,'member');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM chat_members WHERE guild_key='옛길드' AND role='leader'").get().n,1);
 });
 await check('G2 guild names follow the name rules; notices are stored without hidden characters',async()=>{
  register('namer2','이름짓는기사');
  for(const value of ['운영자','GM',U(0x3164,0x3164),'씨발단','Аdmins'.replace('А',U(0x410))])await status(400,guild('namer2',{action:'create',name:value}),JSON.stringify(value));
  await status(200,guild('drifter',{action:'notice',notice:'오늘 '+U(0x202E)+'레이드'+U(0x200B)+' 9시 <script>alert(1)</script>'}));
  assert.equal(db.prepare("SELECT notice FROM chat_guilds WHERE guild_key='옛길드'").get().notice,'오늘 레이드 9시 <script>alert(1)</script>');
  await status(400,guild('drifter',{action:'notice',notice:'줄\u0000바꿈'}));
  await status(400,post('drifter','/api/community/guild-notice',{notice:U(0x200B,0x200B)}));
 });
 await check('G3 roles are checked again inside each write',async()=>{
  for(let i=0;i<5;i++){register('m'+i,'길드원'+i);await status(200,guild('m'+i,{action:'join',key:'옛길드'}))}
  for(let i=0;i<3;i++)await status(200,guild('drifter',{action:'promote',name:'길드원'+i}));
  await status(409,guild('drifter',{action:'promote',name:'길드원3'}));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM chat_members WHERE guild_key='옛길드' AND role='officer'").get().n,3);
  // An officer cannot remove another officer or the leader, and a member cannot manage at all.
  await status(403,guild('m0',{action:'kick',name:'길드원1'}));await status(403,guild('m0',{action:'kick',name:'drifter기사'}));
  await status(403,guild('m3',{action:'kick',name:'길드원4'}));await status(403,guild('m3',{action:'notice',notice:'가짜 공지'}));
  await status(403,guild('m0',{action:'transfer',name:'길드원3'}));
  // Another guild's leader has no say here.
  register('outsider','바깥기사');await status(200,guild('outsider',{action:'create',name:'바깥길드'}));
  await status(404,guild('outsider',{action:'kick',name:'길드원3'}));
  assert.equal(db.prepare("SELECT guild_key FROM chat_members WHERE owner='m3'").get().guild_key,'옛길드');
  // Handing over keeps exactly one leader.
  await status(200,guild('drifter',{action:'transfer',name:'길드원3'}));
  assert.deepEqual(db.prepare("SELECT owner FROM chat_members WHERE guild_key='옛길드' AND role='leader'").all().map(r=>r.owner),['m3']);
 });

 // ---- 5. Stored records
 await check('S1 a save sent before the autosave interval is refused before it is examined',async()=>{
  seed('saver');now+=6000;
  const state=JSON.parse(latest('saver').data);
  await status(200,post('saver','/api/save',{baseRevision:1,data:JSON.stringify(state)}));
  const limits=db.prepare('SELECT state FROM player_limits WHERE owner=?').get('saver').state;
  now+=1000;
  const early=await status(429,post('saver','/api/save',{baseRevision:2,data:JSON.stringify({...state,gems:999999})}));
  assert(early.body.retryAfterMs>0&&Number(early.headers.get('Retry-After'))>=1);
  assert.equal(db.prepare('SELECT state FROM player_limits WHERE owner=?').get('saver').state,limits);
  assert.equal(latest('saver').revision,2);
 });
 await check('S2 the last record of each of the three most recent days is kept beside the newest five',async()=>{
  seed('keeper');
  const save=async()=>{now+=6000;const row=latest('keeper');return status(200,post('keeper','/api/save',{baseRevision:row.revision,data:row.data}))};
  const dayEnds=[];
  for(let day=0;day<5;day++){
   for(let i=0;i<8;i++)await save();
   dayEnds.push(latest('keeper').revision);
   now=(Math.floor(now/DAY)+1)*DAY+3600000;
  }
  for(let i=0;i<8;i++)await save();
  const kept=db.prepare('SELECT revision FROM player_save_history WHERE owner=? ORDER BY revision').all('keeper').map(r=>r.revision);
  const newest=latest('keeper').revision;
  for(let r=newest-4;r<=newest;r++)assert(kept.includes(r),'newest five keep '+r);
  assert(kept.includes(dayEnds[4])&&kept.includes(dayEnds[3]),'the two days before today are kept: '+kept.join(','));
  assert(!kept.includes(dayEnds[0])&&!kept.includes(dayEnds[1]),'older days are let go: '+kept.join(','));
  assert(kept.length<=8,'kept '+kept.length);
 });
 await check('S3 old receipts are removed as new ones arrive; a recent request is still answered from its receipt',async()=>{
  seed('buyer');
  db.prepare('UPDATE player_saves SET revision=1500 WHERE owner=?').run('buyer');
  db.prepare('INSERT INTO player_action_receipts(owner,request_id,command,revision,result) VALUES(?,?,?,?,?)').run('buyer','ancient-request-1','x',12,'{}');
  db.prepare('INSERT INTO player_action_receipts(owner,request_id,command,revision,result) VALUES(?,?,?,?,?)').run('buyer','recent-request-1','x',1400,'{}');
  const id=crypto.randomUUID(),headers={'X-Nebula-Request-Id':id,'If-Match':'1500'};
  const first=await status(200,post('buyer','/api/reward/claim',{source:'coupon',id:'folzun-first-gift'},{headers}));
  const again=await status(200,post('buyer','/api/reward/claim',{source:'coupon',id:'folzun-first-gift'},{headers}));
  assert.deepEqual(again.body.result,first.body.result);assert.equal(latest('buyer').revision,1501);
  const left=db.prepare('SELECT request_id FROM player_action_receipts WHERE owner=? ORDER BY revision').all('buyer').map(r=>r.request_id);
  assert.deepEqual(left,['recent-request-1',id]);
 });
 await check('S4 the listed raid level is read from the stored record without database-specific functions',async()=>{
  seed('raider');
  const state=JSON.parse(latest('raider').data);state.level=77;
  db.prepare('UPDATE player_saves SET data=? WHERE owner=?').run(JSON.stringify(state),'raider');
  await status(200,post('raider','/api/raid/profile',{level:999999,job:'warrior',outfit:'0',weapon:0,portrait:1}));
  assert.equal(db.prepare('SELECT level FROM raid_profiles WHERE owner=?').get('raider').level,77);
  for(const file of readdirSync(new URL('../dist/server/',import.meta.url)).filter(f=>f.endsWith('.js')&&f!=='rank-simulation.js'))
   assert(!/json_extract|json_each|\bGLOB\b|strftime\(|datetime\(/i.test(readFileSync(new URL('../dist/server/'+file,import.meta.url),'utf8')),file+' uses an SQLite-only function');
 });

 // ---- 6. Pages
 await check('P1 the page policy allows only the game itself (and the sign-in service when it is used)',async()=>{
  const plain=contentSecurityPolicy(),signIn=contentSecurityPolicy({firebase:{authDomain:'my-game.firebaseapp.com'}});
  for(const part of ["default-src 'self'","frame-ancestors 'none'","object-src 'none'","base-uri 'self'","form-action 'self'","frame-src 'none'"])assert(plain.includes(part),part);
  assert(!/https?:/.test(plain),'no other site without sign-in: '+plain);assert(!plain.includes("'unsafe-eval'"));
  assert(signIn.includes('https://www.gstatic.com')&&signIn.includes('https://my-game.firebaseapp.com')&&signIn.includes('https://identitytoolkit.googleapis.com'));
  assert(!contentSecurityPolicy({firebase:{authDomain:"x.example; script-src *"}}).includes('script-src *'));
  const headers=pageHeaders({https:true});
  assert.equal(headers['X-Frame-Options'],'DENY');assert.equal(headers['X-Content-Type-Options'],'nosniff');
  assert.match(headers['Strict-Transport-Security'],/max-age=31536000/);assert(!('Strict-Transport-Security' in pageHeaders()));
  assert('Content-Security-Policy-Report-Only' in pageHeaders({policy:'report'})&&!('Content-Security-Policy' in pageHeaders({policy:'report'})));
 });
 await check('P2 development files are told apart from the files players need',async()=>{
  for(const path of ['/_balance-game.html','/_tactics-qa.html','/.env','/.git/config','/unity-download/project-1.bin','/NebulaCombat-Unity.zip','/campaign-stage-days.csv',
   '/campaign-review.html','/ui-style-guide.html','/game.sqlite','/x/backup.sql','/index.html.bak','/game-bundle.js.map','/assets/ui-kit/note.txt','/battle-motion.mp4'])assert(internalFile(path),path);
  for(const path of ['/','/index.html','/operating-info.html','/skin-preview.html','/manifest.webmanifest','/app-icon-192.png','/chat.js','/assets/skill-casts/a.s36.avif',
   '/unity-battle/UnityPlayer.loader.js','/unity-battle/player-code.bin','/assets/minigames/sfx/board-win.mp3','/robots.txt','/assets/intro/clip.mp4'])assert(!internalFile(path),path);
 });
 await check('P3 the local preview does not start as a production server and listens on this computer only',async()=>{
  const file=fileURLToPath(new URL('../tools/preview.mjs',import.meta.url)),source=readFileSync(file,'utf8');
  const run=spawnSync(process.execPath,[file,'--port','0'],{env:{...process.env,NODE_ENV:'production'},encoding:'utf8',timeout:20000});
  assert.equal(run.status,1,'exit '+run.status);assert.match(run.stderr,/production/);
  assert(source.includes("process.env.NEBULA_PREVIEW_HOST||'127.0.0.1'"));
 });
 await check('P4 a name placed in a tap handler of the guild screen cannot leave its quotes',async()=>{
  const source=readFileSync(new URL('../web/client/guild-hall.js',import.meta.url),'utf8');
  const jsq=/const jsq=(.+);/.exec(source)[1];
  const safeText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const esc=v=>safeText(String(v??''));
  const quote=new Function('esc','return '+jsq)(esc);
  const decode=html=>html.replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
  for(const value of ["a');alert(1);('","\\');alert(1);//",'"><img src=x onerror=alert(1)>',"&#39;);alert(1);(&#39;",'줄\n바꿈','plain 이름']){
   const attribute=quote(value);
   assert(!/['"<>]/.test(attribute),'attribute text: '+attribute);
   // What the browser hands to the script after decoding the attribute is one string literal with the same value.
   assert.equal(new Function("return '"+decode(attribute)+"'")(),value);
  }
 });
 await check('P5 text rules',async()=>{
  assert.equal(cleanText('  a'+U(0x200B)+'b  '),'ab');assert.equal(cleanText('a\u0007b'),null);assert.equal(cleanText(12),null);
  assert.equal(nameProblem('별빛'),null);assert.equal(nameProblem('별'),'format');assert.equal(nameProblem('운영자님'),'reserved');assert.equal(nameProblem('별',1),null);
 });
}finally{Date.now=clock;db.close()}
if(failures){console.log(failures+' check(s) failed');process.exit(1)}
console.log('PASS security API regressions');
