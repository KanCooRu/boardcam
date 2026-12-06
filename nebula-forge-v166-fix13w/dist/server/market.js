// Starlight Market: the listing rows (drizzle/0020_market.sql), what the market rules read from them, the
// writes that go with the player's record, and the read-only lists the market screen shows.
//
// Every write below is a statement of the record's own compare-and-swap transaction and runs only when that
// write won (this attempt's receipt, with its nonce, was stored). A write that must change one particular row says so: it
// names the state it expects ('open', not settled), and a guard row whose CHECK fails rolls the whole
// transaction back when the count differs. A sale therefore moves the buyer's gold, the item and the row
// together or not at all, and two buyers, or a buyer and the seller's cancel, cannot both win one listing.
const DAY=86400000,HOUR=3600000;
const MARKET_OPS=new Set(['mlist','mcancel','mbuy','mcollect']);
export const marketOp=body=>MARKET_OPS.has(body?.op);
const reply=(status,value)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
const koreaDay=(now,back=0)=>new Date((Math.floor((now+9*HOUR)/DAY)-back)*DAY).toISOString().slice(0,10);
const COLLECT=50,PAIR_DAYS=7,PAIR_FLAG=3;
function parseItem(text){try{const item=JSON.parse(text);return item&&typeof item==='object'&&!Array.isArray(item)?item:null}catch{return null}}
const listingRow=row=>row&&{id:row.id,seller:row.seller,item:parseItem(row.item),price:row.price,base:row.base,status:row.status,expires:row.expires_at};

// What the rules read: the server's own first day of the account, the seller's open rows, the listing asked for.
export async function marketFacts(db,owner,body,now){
 switch(body.op){
  case 'mlist':{
   const origin=await db.prepare('SELECT first_day AS day FROM player_visit_origin WHERE owner=?').bind(owner).first();
   const open=await db.prepare(`SELECT COUNT(*) AS n FROM market_listings WHERE seller=? AND status='open'`).bind(owner).first();
   return {market:{seasoned:typeof origin?.day==='string'&&origin.day<=koreaDay(now,7),open:Number(open?.n)||0}};
  }
  case 'mcancel':{
   const row=await db.prepare('SELECT * FROM market_listings WHERE id=? AND seller=?').bind(body.listing,owner).first();
   const listing=listingRow(row);
   return {market:{listing:listing?.item?listing:null}};
  }
  case 'mbuy':{
   const listing=listingRow(await db.prepare('SELECT * FROM market_listings WHERE id=?').bind(body.listing).first());
   if(!listing?.item)return {market:{listing:null}};
   const pair=listing.seller===owner?0:Number((await db.prepare(`SELECT COUNT(*) AS n FROM market_log WHERE event='buy' AND actor=? AND other=? AND at>?`)
    .bind(owner,listing.seller,now-PAIR_DAYS*DAY).first())?.n)||0;
   return {market:{listing:{...listing,own:listing.seller===owner,seller:undefined},seller:listing.seller,pair}};
  }
  case 'mcollect':{
   const sold=(await db.prepare(`SELECT id,price FROM market_listings WHERE seller=? AND status='sold' AND settled=0 ORDER BY sold_at LIMIT ?`)
    .bind(owner,COLLECT).all()).results||[];
   const expired=((await db.prepare(`SELECT id,item FROM market_listings WHERE seller=? AND status='open' AND expires_at<=? ORDER BY expires_at LIMIT ?`)
    .bind(owner,now,COLLECT).all()).results||[]).map(row=>({id:row.id,item:parseItem(row.item)})).filter(row=>row.item);
   return {market:{sold:sold.map(row=>({id:row.id,price:Number(row.price)})),expired}};
  }
  default:return {};
 }
}

// The writes of a market command, bound to this attempt's receipt (token: request id, new revision, nonce).
export function marketStatements(db,owner,result,market,now){
 // The receipt of this very attempt (its nonce), not merely a record at the new revision: a competing write that
 // reached that revision first must not carry this command's market rows with it.
 const won='EXISTS(SELECT 1 FROM player_action_receipts WHERE owner=? AND request_id=? AND revision=? AND operation_id=?)';
 const guard=(token,want)=>db.prepare(`INSERT INTO market_checks(want,got) SELECT ?,changes() WHERE changes()<>? AND ${won}`).bind(want,want,owner,token.id,token.revision,token.nonce);
 switch(result.op){
  case 'mlist':{
   const l=result.listing;
   return token=>[
    db.prepare(`INSERT INTO market_listings(id,seller,item_id,item,kind,job,slot,grade,plus,tier,named,colors,base,price,listed_at,expires_at)
     SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${won}`).bind(l.id,owner,l.item.id,JSON.stringify(l.item),l.kind,l.job,l.slot,l.grade,l.plus,l.tier,l.named,l.colors,
     l.base,l.price,l.listed,l.expires,owner,token.id,token.revision,token.nonce),
    guard(token,1),
    db.prepare(`INSERT INTO market_log(listing,event,actor,price,base,at) SELECT ?,'list',?,?,?,? WHERE ${won}`).bind(l.id,owner,l.price,l.base,now,owner,token.id,token.revision,token.nonce)
   ];
  }
  case 'mcancel':
   return token=>[
    db.prepare(`UPDATE market_listings SET status='returned' WHERE id=? AND seller=? AND status='open' AND ${won}`).bind(result.listing,owner,owner,token.id,token.revision,token.nonce),
    guard(token,1),
    db.prepare(`INSERT INTO market_log(listing,event,actor,at) SELECT ?,'cancel',?,? WHERE ${won}`).bind(result.listing,owner,now,owner,token.id,token.revision,token.nonce)
   ];
  case 'mbuy':{
   const base=market.listing.base,price=result.price;
   // Prices are free; a sale far from the guide price is only marked for review.
   const flag=market.pair+1>=PAIR_FLAG?'pair':price<=base*.3||price>=base*5?'edge':null;
   if(flag)console.warn('[market] '+flag+' sale',result.listing,'price',price,'base',base);
   return token=>[
    db.prepare(`UPDATE market_listings SET status='sold',buyer=?,sold_at=? WHERE id=? AND status='open' AND expires_at>? AND seller<>? AND price=? AND ${won}`)
     .bind(owner,now,result.listing,now,owner,price,owner,token.id,token.revision,token.nonce),
    guard(token,1),
    db.prepare(`INSERT INTO market_log(listing,event,actor,other,price,base,flag,at) SELECT ?,'buy',?,?,?,?,?,? WHERE ${won}`)
     .bind(result.listing,owner,market.seller,price,base,flag,now,owner,token.id,token.revision,token.nonce)
   ];
  }
  case 'mcollect':{
   const marks=n=>Array(n).fill('?').join(',');
   const {settled,returned}=result;
   return token=>[
    ...(settled.length?[
     db.prepare(`UPDATE market_listings SET settled=1 WHERE seller=? AND status='sold' AND settled=0 AND id IN (${marks(settled.length)}) AND ${won}`)
      .bind(owner,...settled,owner,token.id,token.revision,token.nonce),
     guard(token,settled.length),
     db.prepare(`INSERT INTO market_log(listing,event,actor,other,price,base,at) SELECT id,'paid',seller,buyer,price,base,? FROM market_listings
      WHERE seller=? AND id IN (${marks(settled.length)}) AND ${won}`).bind(now,owner,...settled,owner,token.id,token.revision,token.nonce)
    ]:[]),
    ...(returned.length?[
     db.prepare(`UPDATE market_listings SET status='returned' WHERE seller=? AND status='open' AND expires_at<=? AND id IN (${marks(returned.length)}) AND ${won}`)
      .bind(owner,now,...returned,owner,token.id,token.revision,token.nonce),
     guard(token,returned.length),
     db.prepare(`INSERT INTO market_log(listing,event,actor,at) SELECT id,'expired',seller,? FROM market_listings WHERE seller=? AND id IN (${marks(returned.length)}) AND ${won}`)
      .bind(now,owner,...returned,owner,token.id,token.revision,token.nonce)
    ]:[])
   ];
  }
  default:return undefined;
 }
}
// A guard row's CHECK failed: the listing changed between the read and the write.
export const marketConflict=error=>/market_checks|CHECK constraint|check constraint|market_open_item|UNIQUE constraint|unique constraint/i.test(String(error?.message||''));

// Read-only lists: GET /api/market (on sale), /api/market/mine (my stall), /api/market/prices (recent sales).
const JOBS=new Set(['warrior','shadow','paladin','mage','archer']),COLORS=new Set(['fire','frost','storm','light','dark']),SETS=new Set(['warden','ember','frost']);
function intParam(params,key,lo,hi){
 if(!params.has(key)||params.get(key)==='')return undefined;
 const raw=params.get(key),n=Number(raw);
 return /^[0-9]{1,3}$/.test(raw)&&n>=lo&&n<=hi?n:null;
}
const shown=row=>({id:row.id,name:row.name||'',item:parseItem(row.item),price:Number(row.price),base:Number(row.base),expires:Number(row.expires_at)});
export async function marketRoute(request,db,path){
 const owner=request.headers.get('oai-authenticated-user-id');
 if(!owner)return reply(401,{error:'로그인이 필요합니다.'});
 if(request.method!=='GET')return reply(405,{error:'지원하지 않는 요청입니다.'});
 const params=new URL(request.url).searchParams,now=Date.now();
 if(path==='/api/market/mine'){
  const rows=(await db.prepare(`SELECT id,item,price,base,status,expires_at,sold_at FROM market_listings
   WHERE seller=? AND (status='open' OR status='sold' AND settled=0) ORDER BY listed_at DESC LIMIT 40`).bind(owner).all()).results||[];
  return reply(200,{rows:rows.map(row=>({...shown(row),status:row.status,soldAt:row.sold_at===null?null:Number(row.sold_at)}))});
 }
 const kind=intParam(params,'kind',0,1),slot=intParam(params,'slot',0,6),grade=intParam(params,'grade',0,4);
 const job=params.get('job')||'',named=params.get('named')||'',usable=params.get('usable')||'';
 if(kind===null||slot===null||grade===null||job&&!JOBS.has(job)||usable&&!JOBS.has(usable)||named&&!SETS.has(named))return reply(400,{error:'검색 조건을 확인해 주세요.'});
 if(path==='/api/market/prices'){
  if(kind===undefined||slot===undefined||grade===undefined)return reply(400,{error:'검색 조건을 확인해 주세요.'});
  const rows=(await db.prepare(`SELECT price,plus,tier,sold_at FROM market_listings WHERE kind=? AND job=? AND slot=? AND grade=? AND named=? AND status='sold'
   ORDER BY sold_at DESC LIMIT 10`).bind(kind,job,slot,grade,named).all()).results||[];
  return reply(200,{rows:rows.map(row=>({price:Number(row.price),plus:Number(row.plus),tier:Number(row.tier),at:Number(row.sold_at)}))});
 }
 if(path!=='/api/market')return reply(404,{error:'요청을 찾을 수 없습니다.'});
 const plusMin=intParam(params,'plusMin',0,99),plusMax=intParam(params,'plusMax',0,99),tier=intParam(params,'tier',0,3),res=intParam(params,'res',1,3),offset=intParam(params,'offset',0,300);
 const color=params.get('color')||'',sort=params.get('sort')||'new';
 if([plusMin,plusMax,tier,res,offset].includes(null)||color&&!COLORS.has(color)||res&&!color||!['new','price','priceDesc'].includes(sort))
  return reply(400,{error:'검색 조건을 확인해 주세요.'});
 const where=[`l.status='open'`,'l.expires_at>?','l.seller<>?'],args=[now,owner];
 const add=(sql,value)=>{if(value!==undefined&&value!==''){where.push(sql);args.push(value)}};
 add('l.kind=?',kind);add('l.job=?',job);
 // usable=<class>: that class's weapons and every named armour.
 if(usable){where.push('(l.kind=1 OR l.job=?)');args.push(usable)}add('l.slot=?',slot);add('l.grade=?',grade);add('l.named=?',named);
 add('l.plus>=?',plusMin);add('l.plus<=?',plusMax);add('l.tier=?',tier);
 if(color)add('l.colors LIKE ?','%'+Array(res||1).fill(color).join(',')+'%');
 const order=sort==='price'?'l.price ASC,l.listed_at DESC':sort==='priceDesc'?'l.price DESC,l.listed_at DESC':'l.listed_at DESC';
 const rows=(await db.prepare(`SELECT l.id,l.item,l.price,l.base,l.expires_at,n.name FROM market_listings AS l LEFT JOIN nicknames AS n ON n.owner=l.seller
  WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 31 OFFSET ?`).bind(...args,offset||0).all()).results||[];
 return reply(200,{rows:rows.slice(0,30).map(shown),more:rows.length>30});
}
export const marketPath=path=>path==='/api/market'||path==='/api/market/mine'||path==='/api/market/prices';
