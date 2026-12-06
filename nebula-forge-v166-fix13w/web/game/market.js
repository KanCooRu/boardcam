// The Starlight Market (별빛 시장): weapons and named armour change hands for gold between players.
// Rules only. Every market command needs the account server: the listing rows live in its database and the
// server reads them (meta.market) before these rules run; the same write that stores the player's record
// moves the listing row, so an item can never be in a bag and on a stall at once, or be sold twice.
'use strict';

const MARKET={
 fee:.1,            // the seller's fee, burned
 daily:10,          // new listings per Korean day
 open:20,           // listings (selling or unsold, not yet collected) at once
 hours:48,          // how long a listing stays on sale
 level:30,          // account level to trade
 days:7,            // days since the server first saw the account
 maxPrice:1e12,      // the seller sets the price freely (1 ~ 1조); the guide price is only shown
 collect:50,        // rows settled by one collection
 pairWeek:5         // purchases from one seller in 7 days (limits moving gold between one's own accounts)
};
const MARKET_LISTING_ID=/^[0-9a-f]{16}$/;
// The guide price (적정가) shown beside every listing. Sellers set the real price; the market finds the going rate.
function marketGuidePrice(item){return arsenalBasePrice(item)}
function marketFee(price){return Math.ceil(price*MARKET.fee)}
function marketProceeds(price){return price-marketFee(price)}
function marketTradesLeft(item){return Number.isInteger(item?.tr)?item.tr:5}
// Every refusal is a plain message (422): the record did not change, so the device keeps playing as it was.
// The columns a listing is searched by.
function marketFields(item){
 const weapon=arsenalIsWeapon(item),colors=(item.l||[]).map(line=>STIGMA_COLORS[line[2]]?.[0]).filter(Boolean);
 return {kind:weapon?0:1,job:weapon?item.job:'',slot:weapon?item.t:item.p,grade:item.g,plus:item.plus||0,tier:item.st||0,named:item.ns||'',colors:colors.sort().join(',')};
}
// Why an item cannot go on sale, or ''.
function marketListBlock(book,item){
 if(arsenalWorn(book,item.id))return '장착 중인 장비는 등록할 수 없습니다';
 if(item.lk)return '잠긴 장비는 잠금을 푼 뒤 등록할 수 있습니다';
 if(marketTradesLeft(item)<=0)return '거래 횟수를 모두 쓴 귀속 장비입니다';
 return '';
}
function marketReceive(book,item,random){
 // Item ids are 60 random bits; a collision only renames the incoming one.
 if(Object.hasOwn(book.items,item.id))item.id=arsenalId(book,random);
 book.items[item.id]=item;
}
function marketCommand(state,book,input,random,now,meta){
 const m=meta.market;
 if(meta.server!==true||!m||typeof m!=='object')throw Error('별빛 시장은 서버에 연결된 뒤 이용할 수 있습니다');
 switch(input.op){
  case 'mlist':{
   if((state.level||1)<MARKET.level)throw Error('Lv.'+MARKET.level+'부터 시장에 등록할 수 있습니다');
   if(m.seasoned!==true)throw Error('처음 접속한 날부터 '+MARKET.days+'일이 지나야 시장에 등록할 수 있습니다');
   const item=arsenalItem(book,input.id),block=marketListBlock(book,item);
   if(block)throw Error(block);
   if(!Number.isSafeInteger(input.price)||input.price<1||input.price>MARKET.maxPrice)
    throw Error('가격은 1 ~ '+MARKET.maxPrice.toLocaleString('ko-KR')+' 골드 사이로 정해 주세요');
   const ledger=initializeEconomyClaims(state),daily=economyPeriod(ledger,'marketList',today());
   const used=Number.isSafeInteger(daily.count)?daily.count:0;
   if(used>=MARKET.daily)throw Error('오늘은 더 등록할 수 없습니다 (하루 '+MARKET.daily+'회)');
   if(!Number.isInteger(m.open)||m.open>=MARKET.open)throw Error('동시에 '+MARKET.open+'개까지 등록할 수 있습니다. 판매 대금이나 돌아온 장비를 먼저 정리해 주세요');
   daily.count=used+1;
   delete book.items[item.id];
   let id='';for(let i=0;i<4;i++)id+=Math.floor(random()*0x10000).toString(16).padStart(4,'0');
   const listing={id,item,price:input.price,base:marketGuidePrice(item),...marketFields(item),listed:now,expires:now+MARKET.hours*3600000};
   return {op:'mlist',listing,left:MARKET.daily-used-1};
  }
  case 'mcancel':{
   const row=m.listing;
   if(!row||row.id!==input.listing||row.status!=='open')throw Error('이미 팔렸거나 정리된 물건입니다');
   if(arsenalWeaponCount(book)>=ARSENAL_CAPACITY)throw Error('가방이 가득 찼습니다 ('+ARSENAL_CAPACITY+'칸)');
   marketReceive(book,row.item,random);
   return {op:'mcancel',listing:row.id,item:row.item};
  }
  case 'mbuy':{
   const row=m.listing;
   if(!row||row.id!==input.listing||row.status!=='open'||row.expires<=now)throw Error('이미 팔렸거나 판매가 끝난 물건입니다');
   if(row.own)throw Error('내가 등록한 물건은 살 수 없습니다');
   if(!Number.isInteger(m.pair)||m.pair>=MARKET.pairWeek)throw Error('같은 판매자의 물건은 7일에 '+MARKET.pairWeek+'번까지 살 수 있습니다');
   if(row.price!==input.price)throw Error('가격이 바뀌었습니다. 목록을 새로 고쳐 주세요');
   const item=row.item;
   if(arsenalIsWeapon(item)&&item.job!==state.classId)throw Error('무기는 같은 직업끼리만 거래할 수 있습니다');
   if(marketTradesLeft(item)<=0)throw Error('더 거래할 수 없는 장비입니다');
   if(arsenalWeaponCount(book)>=ARSENAL_CAPACITY)throw Error('가방이 가득 찼습니다 ('+ARSENAL_CAPACITY+'칸)');
   if(!(state.gold>=row.price))throw Error('골드가 부족합니다');
   state.gold-=row.price;
   item.tr=marketTradesLeft(item)-1;item.lk=false;
   marketReceive(book,item,random);
   return {op:'mbuy',listing:row.id,price:row.price,item};
  }
  case 'mcollect':{
   const sold=Array.isArray(m.sold)?m.sold.slice(0,MARKET.collect):[],expired=Array.isArray(m.expired)?m.expired.slice(0,MARKET.collect):[];
   let gold=0;const settled=[],returned=[],items=[];
   for(const row of sold){gold+=marketProceeds(row.price);settled.push(row.id)}
   for(const row of expired){
    if(arsenalWeaponCount(book)>=ARSENAL_CAPACITY)break;
    marketReceive(book,row.item,random);returned.push(row.id);items.push(row.item);
   }
   if(!settled.length&&!returned.length)throw Error('정리할 대금이나 물건이 없습니다');
   state.gold=(state.gold||0)+gold;
   return {op:'mcollect',gold,settled,returned,items,waiting:expired.length-returned.length};
  }
  default:throw Error('지원하지 않는 요청입니다');
 }
}
const arsenalCommandBeforeMarket=arsenalCommand;
arsenalCommand=function(state,book,input,random,now,meta={}){
 return ['mlist','mcancel','mbuy','mcollect'].includes(input?.op)?marketCommand(state,book,input,random,now,meta):arsenalCommandBeforeMarket(state,book,input,random,now,meta);
};
