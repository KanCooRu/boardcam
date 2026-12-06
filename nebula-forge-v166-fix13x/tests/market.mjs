import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {rankedAction} from '../dist/server/rank-simulation.js';
import {saveRequests} from './save-worker-fixture.mjs';

// The Starlight Market through the real worker routes and the production SQL: an item is either in one bag or
// on one stall, a sale is paid once, races between buyers (or a buyer and the seller) have one winner, and a
// device can neither forge nor undo a market change with an upload.
const dir=new URL('../drizzle/',import.meta.url);
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
// A competing write of the same record can be slipped in right before the next transaction starts.
let injectRace=null;
const execBeforeRace=db.exec.bind(db);
db.exec=sql=>{if(sql==='BEGIN'&&injectRace){const f=injectRace;injectRace=null;f()}return execBeforeRace(sql)};
const bump=owner=>()=>{const s=latest(owner);db.prepare('UPDATE player_saves SET revision=?,updated_at=? WHERE owner=?').run(s.revision+1,now,owner)};
const request=saveRequests(db);
const DAY=86400000,HOUR=3600000;
let now=Date.UTC(2026,11,10,3);Date.now=()=>now;
const latest=owner=>db.prepare('SELECT revision,data FROM player_saves WHERE owner=?').get(owner);
const stored=owner=>JSON.parse(latest(owner).data);
const bag=owner=>stored(owner).economyClaims.arsenal.items;
const send=(owner,input,id=crypto.randomUUID())=>request(owner,'POST',input,{path:'/api/arsenal',
 headers:{'X-Nebula-Request-Id':id,'If-Match':String(latest(owner)?.revision??0)}});
const get=(owner,path)=>request(owner,'GET',undefined,{path});
const upload=(owner,state)=>{now+=6000;return request(owner,'POST',{baseRevision:latest(owner).revision,data:JSON.stringify(state)})};
const ok=async(promise,label='')=>{const r=await promise;assert.equal(r.status,200,label+' '+r.status+' '+(r.body?.error||''));return r};
const refused=async(promise,label='',pattern)=>{
 const r=await promise;
 assert([400,409,422].includes(r.status),label+' expected a refusal, got '+r.status+' '+JSON.stringify(r.body?.result||''));
 if(pattern)assert.ok(String(r.body.error||'').includes(pattern),label+': '+r.body.error);
 return r;
};
let serial=0;
const W=(extra={})=>({id:'a'+(++serial).toString(36)+'f00d'+serial,job:'warrior',t:0,g:3,st:1,l:[[0,5,0],[1,6,0],[2,6,1]],plus:2,aw:0,tr:5,lk:false,at:now,...extra});
const N=(extra={})=>({id:'a'+(++serial).toString(36)+'beef'+serial,p:2,g:3,ns:'warden',st:0,l:[[6,4,3],[0,3,3]],plus:0,tr:5,lk:false,at:now,...extra});
async function seed(owner,{job='warrior',level=60,days=10,items=[],gold=5000000}={}){
 const state=rankedAction(null,{action:'register',job},now).state;
 Object.assign(state,{level,gold,stage:200,maxStage:200});
 db.prepare('INSERT INTO nicknames(owner,name_key,name) VALUES(?,?,?)').run(owner,owner,owner);
 const record=rankedAction({state},{action:'economyMigrate'},now);
 db.prepare('INSERT INTO player_saves(owner,revision,data,updated_at) VALUES(?,?,?,?)').run(owner,1,JSON.stringify(record),now-10000);
 // The first claim opens the reward ledger; an arsenal command opens the weapon ledger in it.
 await ok(request(owner,'POST',{source:'shopDaily',id:'gems'},{path:'/api/reward/claim',headers:{'X-Nebula-Request-Id':crypto.randomUUID(),'If-Match':'1'}}),'open '+owner);
 await ok(send(owner,{op:'unequip',slot:1}),'arsenal '+owner);
 setState(owner,s=>{Object.assign(s,{level,gold});for(const item of items)s.economyClaims.arsenal.items[item.id]=item});
 if(days!==null)db.prepare('INSERT INTO player_visit_origin(owner,first_day) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET first_day=excluded.first_day')
  .run(owner,new Date((Math.floor((now+9*HOUR)/DAY)-days)*DAY).toISOString().slice(0,10));
}
function setState(owner,change){
 const state=stored(owner);change(state);
 db.prepare('UPDATE player_saves SET data=? WHERE owner=?').run(JSON.stringify(state),owner);
}
const row=id=>db.prepare('SELECT * FROM market_listings WHERE id=?').get(id);
let failures=0;
async function check(name,fn){
 try{await fn();console.log('PASS',name)}
 catch(error){failures++;console.log('FAIL',name,'-',String(error?.stack||error).replace(/\s+/g,' ').slice(0,500))}
}
// arsenalBasePrice: grade base x (1+0.12 plus) x tier x awakening.
const BASES=[2000,8000,30000,120000,500000],base=item=>Math.round(BASES[item.g]*(1+.12*(item.plus||0))*[1,1.5,3,8][item.st]*[1,2,4][item.aw||0]);

try{
 const sword=W(),spare=W({g:1,st:0,plus:0}),locked=W({lk:true}),worn=W(),helm=N(),bound=W({tr:0});
 await seed('seller',{items:[sword,spare,locked,worn,helm,bound]});
 setState('seller',s=>{s.economyClaims.arsenal.equip.warrior=worn.id});
 for(const [o,opt] of [['buyer',{}],['rival',{}],['mage',{job:'mage'}],['young',{days:3,items:[W()]}],['novice',{level:20,items:[W()]}],['poor',{gold:10}]])await seed(o,opt);

 let swordListing;
 await check('M1 listing: free price (1 ~ 1조), worn/locked/bound items, level and account age are checked; the item leaves the bag',async()=>{
  const b=base(sword);assert.equal(b,Math.round(120000*1.24*1.5));
  // The seller sets any whole price from 1 to 1조; the guide price is stored only for display and review.
  for(const price of [0,-5,1e12+1,1.5])await refused(send('seller',{op:'mlist',id:sword.id,price}),'price '+price);
  await refused(send('seller',{op:'mlist',id:locked.id,price:b}),'locked','잠긴');
  await refused(send('seller',{op:'mlist',id:worn.id,price:b}),'worn','장착');
  await refused(send('seller',{op:'mlist',id:bound.id,price:base(bound)}),'bound','귀속');
  await refused(send('young',{op:'mlist',id:Object.keys(bag('young'))[0],price:base(sword)}),'new account','7일');
  await refused(send('novice',{op:'mlist',id:Object.keys(bag('novice'))[0],price:base(sword)}),'low level','Lv.30');
  await refused(send('seller',{op:'mlist',id:'nothere',price:b}),'unknown item');
  const r=await ok(send('seller',{op:'mlist',id:sword.id,price:b*2}));
  assert.equal(r.body.result.listing.base,b,'the guide price is kept beside the listing');
  swordListing=r.body.result.listing.id;
  assert.equal(bag('seller')[sword.id],undefined,'the item left the bag');
  const listed=row(swordListing);
  assert.equal(listed.status,'open');assert.equal(listed.price,b*2);assert.equal(listed.expires_at,now+48*HOUR);
  assert.equal(JSON.parse(listed.item).id,sword.id);
  await refused(send('seller',{op:'mlist',id:sword.id,price:b}),'listed twice');
  // Far from the guide price in either direction is allowed (the market sets the going rate).
  const cheap=W(),dear=W();setState('seller',s=>{s.economyClaims.arsenal.items[cheap.id]=cheap;s.economyClaims.arsenal.items[dear.id]=dear});
  const low=(await ok(send('seller',{op:'mlist',id:cheap.id,price:1}),'1 gold')).body.result.listing.id;
  const high=(await ok(send('seller',{op:'mlist',id:dear.id,price:base(dear)*50}),'fifty times the guide')).body.result.listing.id;
  await ok(send('seller',{op:'mcancel',listing:low}));await ok(send('seller',{op:'mcancel',listing:high}));
 });

 await check('M2 the market lists show open rows with filters, my stall and recent prices; bad queries are refused',async()=>{
  const list=await ok(get('buyer','/api/market?kind=0&job=warrior&grade=3'));
  assert.equal(list.body.rows.length,1);assert.equal(list.body.rows[0].id,swordListing);assert.equal(list.body.rows[0].name,'seller');
  assert.equal((await ok(get('buyer','/api/market?kind=0&job=warrior&grade=4'))).body.rows.length,0);
  assert.equal((await ok(get('buyer','/api/market?color=fire&res=2'))).body.rows.length,1,'two fire lines');
  assert.equal((await ok(get('buyer','/api/market?color=fire&res=3'))).body.rows.length,0,'not three');
  assert.equal((await ok(get('seller','/api/market'))).body.rows.length,0,'my own rows are on my stall, not in the list');
  // usable=<class>: that class's weapons and all named armour; another class sees no warrior weapon.
  const usable=job=>get('buyer','/api/market?usable='+job).then(r=>r.body.rows.map(row=>row.item));
  assert.ok((await usable('warrior')).some(item=>item.job==='warrior'),'warrior weapons for a warrior');
  assert.ok((await usable('mage')).every(item=>item.job!=='warrior'),'no warrior weapon for a mage');
  await refused(get('buyer','/api/market?usable=knight'),'unknown class');
  assert.equal((await ok(get('seller','/api/market/mine'))).body.rows.length,1);
  for(const q of ['kind=5','job=dragon','grade=x','color=pink','res=2','sort=random','offset=9999','plusMin=-1'])
   await refused(get('buyer','/api/market?'+q),q);
  assert.equal((await request(null,'GET',undefined,{path:'/api/market'})).status,401);
 });

 await check('M3 buying: gold, job, price and own rows are checked; the item arrives with one trade fewer',async()=>{
  const b=base(sword);
  await refused(send('seller',{op:'mbuy',listing:swordListing,price:b*2}),'own listing','내가 등록한');
  await refused(send('mage',{op:'mbuy',listing:swordListing,price:b*2}),'other class','같은 직업');
  await refused(send('poor',{op:'mbuy',listing:swordListing,price:b*2}),'no gold','골드');
  await refused(send('buyer',{op:'mbuy',listing:swordListing,price:b}),'quoted price differs','가격');
  const gold=stored('buyer').gold;
  const r=await ok(send('buyer',{op:'mbuy',listing:swordListing,price:b*2}));
  assert.equal(stored('buyer').gold,gold-b*2);
  const got=bag('buyer')[r.body.result.item.id];
  assert.ok(got,'the item arrived');assert.equal(got.tr,4);assert.equal(got.plus,2);assert.deepEqual(got.l,sword.l);
  assert.equal(row(swordListing).status,'sold');assert.equal(row(swordListing).buyer,'buyer');
  await refused(send('rival',{op:'mbuy',listing:swordListing,price:b*2}),'sold twice','팔렸');
 });

 await check('M4 two buyers at once: one wins, the other keeps their gold and gets nothing',async()=>{
  const b=base(helm);
  const listing=(await ok(send('seller',{op:'mlist',id:helm.id,price:b}))).body.result.listing.id;
  const gold={buyer:stored('buyer').gold,rival:stored('rival').gold};
  const [a,c]=await Promise.all([send('buyer',{op:'mbuy',listing,price:b}),send('rival',{op:'mbuy',listing,price:b})]);
  const winners=[a,c].filter(r=>r.status===200);
  assert.equal(winners.length,1,'statuses '+a.status+' '+c.status);
  // Both read the open row before either wrote: the loser is stopped by the guarded write, which rolls back its whole record.
  assert.equal([a,c].find(r=>r.status!==200).body.code,'market_gone','the transaction guard decided the race');
  const loser=a.status===200?'rival':'buyer',winner=a.status===200?'buyer':'rival';
  assert.equal(stored(loser).gold,gold[loser],'the loser paid nothing');
  assert.equal(stored(winner).gold,gold[winner]-b);
  const copies=['seller','buyer','rival'].map(o=>Object.values(bag(o)).filter(item=>item.ns==='warden'&&item.p===2).length).reduce((n,x)=>n+x,0);
  assert.equal(copies,1,'exactly one helm exists');
 });

 await check('M5 the seller cancels: the item returns once; a sold row cannot be cancelled',async()=>{
  const b=base(spare);
  const listing=(await ok(send('seller',{op:'mlist',id:spare.id,price:b}))).body.result.listing.id;
  await ok(send('seller',{op:'mcancel',listing}));
  assert.ok(bag('seller')[spare.id],'back in the bag');assert.equal(row(listing).status,'returned');
  await refused(send('seller',{op:'mcancel',listing}),'cancelled twice');
  await refused(send('buyer',{op:'mcancel',listing:swordListing}),'someone else\'s listing');
  await refused(send('seller',{op:'mcancel',listing:swordListing}),'already sold');
 });

 await check('M6 a cancel racing a purchase: never both',async()=>{
  const item=W({g:2,plus:0,st:0});setState('seller',s=>{s.economyClaims.arsenal.items[item.id]=item});
  const b=base(item),listing=(await ok(send('seller',{op:'mlist',id:item.id,price:b}))).body.result.listing.id;
  const [buy,cancel]=await Promise.all([send('rival',{op:'mbuy',listing,price:b}),send('seller',{op:'mcancel',listing})]);
  assert.equal([buy,cancel].filter(r=>r.status===200).length,1,'statuses '+buy.status+' '+cancel.status);
  const copies=['seller','rival'].map(o=>Object.values(bag(o)).filter(x=>x.at===item.at&&x.g===2&&x.plus===0&&x.st===0&&x.job==='warrior'&&JSON.stringify(x.l)===JSON.stringify(item.l)).length);
  assert.equal(copies[0]+copies[1],1,'one copy: '+copies);
 });

 await check('M7 proceeds: 90% once (the fee is burned); a second collection finds nothing',async()=>{
  const sold=db.prepare(`SELECT price FROM market_listings WHERE seller='seller' AND status='sold' AND settled=0`).all();
  const expect=sold.reduce((n,r)=>n+r.price-Math.ceil(r.price*.1),0);
  const gold=stored('seller').gold;
  const r=await ok(send('seller',{op:'mcollect'}));
  assert.equal(r.body.result.gold,expect);assert.equal(stored('seller').gold,gold+expect);
  await refused(send('seller',{op:'mcollect'}),'collected twice','정리할');
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM market_listings WHERE seller='seller' AND status='sold' AND settled=0`).get().n,0);
 });

 await check('M8 an unsold item comes back after 48 hours, only by collection, and only while the bag has room',async()=>{
  const item=W({g:0,st:0,plus:0});setState('seller',s=>{s.economyClaims.arsenal.items[item.id]=item});
  const listing=(await ok(send('seller',{op:'mlist',id:item.id,price:base(item)}))).body.result.listing.id;
  now+=47*HOUR;
  await refused(send('seller',{op:'mcollect'}),'not yet expired');
  now+=2*HOUR;
  assert.equal((await ok(get('buyer','/api/market?grade=0'))).body.rows.length,0,'an expired row is not on sale');
  await refused(send('buyer',{op:'mbuy',listing,price:base(item)}),'expired','판매가 끝난');
  // A full bag keeps it on the stall.
  const fill={};for(let i=0;i<100;i++){const x=W({g:0});fill[x.id]=x}
  const keep=bag('seller');setState('seller',s=>{s.economyClaims.arsenal.items=fill});
  await refused(send('seller',{op:'mcollect'}),'full bag');
  setState('seller',s=>{s.economyClaims.arsenal.items=keep});
  const r=await ok(send('seller',{op:'mcollect'}));
  assert.deepEqual(r.body.result.returned,[listing]);assert.ok(bag('seller')[item.id]);assert.equal(row(listing).status,'returned');
 });

 await check('M9 an upload cannot bring a listed item back, forge a listing count or a bag item',async()=>{
  const item=W({g:1,st:0,plus:0});setState('seller',s=>{s.economyClaims.arsenal.items[item.id]=item});
  await ok(send('seller',{op:'mlist',id:item.id,price:base(item)}));
  const state=stored('seller');state.economyClaims.arsenal.items[item.id]=item;state.economyClaims.marketList={period:'2026-12-10',claims:{count:0}};
  const r=await upload('seller',state);
  assert.ok(r.status!==200||!bag('seller')[item.id],'the listed item came back by upload');
  assert.notEqual(stored('seller').economyClaims.marketList?.claims?.count,0,'the daily count was reset by upload');
 });

 await check('M10 ten listings a Korean day, twenty open at once; a replayed request is answered from its receipt',async()=>{
  now=Date.UTC(2026,11,20,3);
  const items=Array.from({length:12},()=>W({g:0,st:0,plus:0}));
  setState('seller',s=>{for(const x of items)s.economyClaims.arsenal.items[x.id]=x});
  const id=crypto.randomUUID();
  const first=await ok(send('seller',{op:'mlist',id:items[0].id,price:base(items[0])},id));
  const again=await ok(request('seller','POST',{op:'mlist',id:items[0].id,price:base(items[0])},{path:'/api/arsenal',
   headers:{'X-Nebula-Request-Id':id,'If-Match':String(latest('seller').revision-1)}}));
  assert.equal(again.body.result.listing.id,first.body.result.listing.id,'the replay is the same listing');
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM market_listings WHERE item_id=?`).get(items[0].id).n,1);
  const used=Number(stored('seller').economyClaims.marketList?.claims?.count)||0;
  for(let i=1;i<10-used+1&&i<items.length;i++)await ok(send('seller',{op:'mlist',id:items[i].id,price:base(items[i])}),'listing '+i);
  await refused(send('seller',{op:'mlist',id:items[11].id,price:base(items[11])}),'eleventh today','하루');
  // Next day: the open limit (20) still holds.
  now+=DAY;
  const open=db.prepare(`SELECT COUNT(*) AS n FROM market_listings WHERE seller='seller' AND status='open'`).get().n;
  for(let i=open;i<20;i++)db.prepare(`INSERT INTO market_listings(id,seller,item_id,item,kind,job,slot,grade,plus,tier,named,colors,base,price,listed_at,expires_at)
   VALUES(?,?,?,?,0,'warrior',0,0,0,0,'','',2000,2000,?,?)`).run('f'.repeat(8)+String(i).padStart(8,'0'),'seller','x'+i,JSON.stringify(W({g:0})),now,now+48*HOUR);
  await refused(send('seller',{op:'mlist',id:items[11].id,price:base(items[11])}),'twenty open','동시에');
 });

 await check('M11 a weapon is bound after its fifth trade; named armour crosses classes',async()=>{
  const last=W({g:1,st:0,plus:0,tr:1});setState('rival',s=>{s.economyClaims.arsenal.items[last.id]=last});
  const listing=(await ok(send('rival',{op:'mlist',id:last.id,price:base(last)}))).body.result.listing.id;
  const got=(await ok(send('buyer',{op:'mbuy',listing,price:base(last)}))).body.result.item;
  assert.equal(bag('buyer')[got.id].tr,0);
  await refused(send('buyer',{op:'mlist',id:got.id,price:base(last)}),'bound','귀속');
  const cloak=N({p:4});setState('rival',s=>{s.economyClaims.arsenal.items[cloak.id]=cloak});
  const l2=(await ok(send('rival',{op:'mlist',id:cloak.id,price:base(cloak)}))).body.result.listing.id;
  await ok(send('mage',{op:'mbuy',listing:l2,price:base(cloak)}),'a mage buys named armour');
 });

 await check('M12 every sale is logged; the same pair trading again is flagged, and a sixth purchase in 7 days is refused',async()=>{
  for(let i=0;i<3;i++){
   const x=W({g:0,st:0,plus:0});setState('rival',s=>{s.economyClaims.arsenal.items[x.id]=x});
   const listing=(await ok(send('rival',{op:'mlist',id:x.id,price:base(x)}))).body.result.listing.id;
   await ok(send('buyer',{op:'mbuy',listing,price:base(x)}));
  }
  const flagged=db.prepare(`SELECT COUNT(*) AS n FROM market_log WHERE event='buy' AND actor='buyer' AND other='rival' AND flag='pair'`).get().n;
  assert.ok(flagged>=1,'pair flag');
  // Five purchases from one seller in seven days, then the pair is refused (gold between one's own accounts).
  const pairs=()=>db.prepare(`SELECT COUNT(*) AS n FROM market_log WHERE event='buy' AND actor='buyer' AND other='rival'`).get().n;
  let refusal=null;
  for(let i=0;i<8&&!refusal;i++){
   const x=W({g:0,st:0,plus:0});setState('rival',s=>{s.economyClaims.arsenal.items[x.id]=x});
   const listing=(await ok(send('rival',{op:'mlist',id:x.id,price:base(x)}))).body.result.listing.id;
   const r=await send('buyer',{op:'mbuy',listing,price:base(x)});
   if(r.status!==200)refusal=r;
  }
  assert.ok(refusal&&String(refusal.body.error).includes('7일에 5번'),'the sixth purchase was not refused');
  assert.equal(pairs(),5);
  now+=8*DAY;
  assert.ok(db.prepare(`SELECT COUNT(*) AS n FROM market_log WHERE event='list'`).get().n>=10);
 });

 await check('M13 malformed market requests are refused before any rule runs',async()=>{
  for(const body of [{op:'mlist',id:'X',price:1},{op:'mlist',id:'abc',price:0},{op:'mlist',id:'abc',price:1.5},{op:'mbuy',listing:'zz',price:1},
   {op:'mbuy',listing:'0123456789abcdef'},{op:'mcancel'},{op:'mcollect',extra:1}])
   assert.equal((await send('buyer',body)).status,400,JSON.stringify(body));
 });

 await check('M14 a market command whose record lost the race writes no market row',async()=>{
  const sword=W(),junk=W(),spare=W();
  await seed('racer',{items:[sword,junk,spare]});await seed('racebuyer',{});
  const lists=()=>db.prepare(`SELECT COUNT(*) AS n FROM market_listings WHERE seller='racer'`).get().n;
  // Listing: another write moved the record first, so the item stays in the bag and no listing exists.
  injectRace=bump('racer');
  await refused(send('racer',{op:'mlist',id:sword.id,price:base(sword)*2}),'mlist that lost');
  assert.equal(lists(),0,'a listing was stored by a lost write');assert.ok(bag('racer')[sword.id],'the item left the bag');
  // Buying: the buyer's record lost, so the listing stays open and the buyer pays nothing.
  const listed=(await ok(send('racer',{op:'mlist',id:junk.id,price:base(junk)*5}))).body.result.listing.id;
  const gold=stored('racebuyer').gold;
  injectRace=bump('racebuyer');
  await refused(send('racebuyer',{op:'mbuy',listing:listed,price:base(junk)*5}),'mbuy that lost');
  assert.equal(row(listed).status,'open','a lost purchase sold the listing');assert.equal(stored('racebuyer').gold,gold);
  // Cancel and collect that lose leave the row as it was for the next attempt.
  injectRace=bump('racer');
  await refused(send('racer',{op:'mcancel',listing:listed}),'mcancel that lost');
  assert.equal(row(listed).status,'open','a lost cancel returned the listing');
  await ok(send('racebuyer',{op:'mbuy',listing:listed,price:base(junk)*5}));
  const sellerGold=stored('racer').gold;
  injectRace=bump('racer');
  await refused(send('racer',{op:'mcollect'}),'mcollect that lost');
  assert.equal(row(listed).settled,0,'a lost collection settled the sale');
  await ok(send('racer',{op:'mcollect'}));
  assert.equal(stored('racer').gold-sellerGold,base(junk)*5-Math.ceil(base(junk)*5*.1),'proceeds paid once');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM market_checks').get().n,0);
 });
}finally{
 if(failures){console.log(failures+' failed');process.exitCode=1}else console.log('all market checks passed');
}
