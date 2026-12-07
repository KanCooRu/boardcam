'use strict';
// Shop shelves. Each tab is a few labelled shelves of small cells: the item's picture with its amount, a short name
// and the price on the button. Nothing else stays on screen; detail opens on tap (diamond products) or lives in the
// screen's help.
//
// Packages come in series (beginner I-III, ore I-II, growth I-V). Only the next step of each series is on the shelf;
// buying it puts the following step in the same place. What has been bought is read from economyClaims.packages,
// the ledger only the server writes (a save that changes it is refused), so the payment hook fills it once payments
// are connected and a device cannot skip a step.
const PACKAGE_SERIES=[
 // Beginner packages are priced for the first days: each step is a clear treat next to the plain diamond rate
 // (1,200원 = 100 다이아, about 12원 per diamond; shop exchange puts a skill ticket at 90, a companion ticket or a
 // skin coin at about 120, ore at 4 and a relic shard at 30 diamonds). Step I is the hook (about 16x the plain rate:
 // one full 10-draw of skills), II about 9x (a 10-draw of companions plus forging stock), III about 7x (both 10-draws,
 // five skin draws and relic shards). Growth packages stay near 2-3x, so the beginner line is the best value and runs out.
 {key:'starter',name:'초보자 패키지',steps:[
  {id:'starter-1',price:1200,art:'starter',items:[['summonTickets',10],['gems',300],['ore',100],['gold',50000]]},
  {id:'starter-2',price:4900,art:'starter',items:[['petTickets',10],['gems',800],['ore',300],['stones',300],['gold',150000]]},
  {id:'starter-3',price:9900,art:'starter',items:[['summonTickets',10],['petTickets',10],['rouletteCoins',5],['relicShards',50],['gems',1500]]}]},
 {key:'daily',name:'일일 패키지',daily:true,steps:[
  {id:'daily',price:1200,art:'daily',items:[['gems',100],['ore',100],['minePass',2]]}]},
 {key:'ore',name:'광석 패키지',steps:[
  {id:'ore-1',price:5900,art:'ore-1',items:[['ore',300],['starIron',30],['gems',300]]},
  {id:'ore-2',price:19000,art:'ore-2',items:[['ore',600],['starIron',100],['minePass',5],['gems',1500]]}]},
 {key:'growth',name:'성장 패키지',steps:[
  {id:'growth-1',price:5900,art:'growth-1',items:[['gems',300],['starIron',50],['stones',300],['gold',30000]]},
  {id:'growth-2',price:12000,art:'growth-2',items:[['gems',700],['shards',100],['relicShards',30],['summonTickets',10]]},
  {id:'growth-3',price:33000,art:'growth-3',items:[['gems',3000],['starIron',200],['stones',1500],['ore',500],['gold',150000]]},
  {id:'growth-4',price:55000,art:'growth-4',items:[['gems',5000],['starIron',350],['stones',2500],['ore',900],['gold',250000]]},
  {id:'growth-5',price:89000,art:'growth-5',items:[['gems',8500],['starIron',600],['stones',4500],['ore',1500],['gold',450000]]}]}
];
const ROMAN=['I','II','III','IV','V','VI'];
function packageBought(id){return Math.max(0,Math.floor(Number(s.economyClaims?.packages?.[id])||0))>0}
// The step a series shows now, or null once every step is bought. A daily package never runs out.
function packageStep(series){
 if(series.daily)return {series,step:series.steps[0],index:0};
 const index=series.steps.findIndex(step=>!packageBought(step.id));
 return index<0?null:{series,step:series.steps[index],index};
}
function packageTitle({series,index}){return series.name+(series.steps.length>1?' '+ROMAN[index]:'')}
function packagePurchase(id){
 if(!PACKAGE_SERIES.some(series=>series.steps.some(step=>step.id===id)))return false;
 notice('결제 연결 후 구매할 수 있습니다');return false;
}
const shopShelf=(()=>{
 const won=n=>num(n)+'원';
 const gemPrice=n=>art('gem','shelf-gem')+num(n);
 function shelf(title,side,cells,cls=''){
  return '<section class="shelf"><header class="shelf-head"><h3>'+title+'</h3>'+(side?'<span>'+side+'</span>':'')+'</header>'+
   '<div class="shelf-grid'+(cls?' '+cls:'')+'">'+cells.join('')+'</div></section>';
 }
 // One cell: picture with the amount on it, the name, an optional corner badge and the action.
 function cell({picture,count,name,badge,action}){
  return '<div class="shelf-cell">'+(badge?'<i class="shelf-badge">'+badge+'</i>':'')+
   '<span class="shelf-icon">'+art(picture)+(count?'<b>'+count+'</b>':'')+'</span><strong>'+name+'</strong>'+action+'</div>';
 }
 function diamonds(){
  const cells=DIAMOND_PRODUCTS.map((p,i)=>'<button type="button" class="shelf-cell shelf-gems" onclick="openMenu(\'diamondProduct\','+i+')">'+
   '<i class="shelf-badge first-buy">첫 구매 2배</i><span class="shelf-icon">'+art(p.art)+'</span><b class="shelf-amount">'+num(p.gems)+'</b><strong>'+p.name+'</strong>'+
   '<span class="shelf-price">'+won(p.price)+'</span></button>');
  return shelf('다이아','결제 연결 전',cells,'three');
 }
 function gifts(){
  return Object.entries(dailyGifts).map(([kind,g])=>{
   const free=!!s.daily[g.flag],n=giftAds(kind),action=free?"startGiftAd('"+kind+"')":"claimFreeGift('"+kind+"')";
   return cell({picture:g.art,count:compact(g.amount()),name:g.label,badge:'무료',
    action:button(!free?'무료 수령':n<2?'광고 '+(2-n)+'회':'수령 완료',action,n>=2)});
  });
 }
 function exchange(){
  return SHOP_EXCHANGE_OFFERS.map(([key,amount,price,unit=''])=>{
   const label=RESOURCE_NAMES[key]+' '+amount;
   const purchase=`askDiamondUse('${label}${unit||'개'}',${price},()=>buyItem('${key}',${amount},${price}))`;
   return cell({picture:RESOURCE_ART[key],count:num(amount),name:RESOURCE_NAMES[key],action:purchaseButton(gemPrice(price),purchase,s.gems<price,true)});
  });
 }
 function passes(){
  const shop=onlineState();
  return Object.entries(ENTRY_PASSES).map(([id,entry])=>{
   const left=ENTRY_PASS_DAILY_LIMIT-shop.daily.diamondPassPurchases[entry.shopId];
   return cell({picture:entry.resource,count:num(s[entry.resource]),name:entry.name,badge:left+'/'+ENTRY_PASS_DAILY_LIMIT,
    action:purchaseButton(left?gemPrice(ENTRY_PASS_PRICE):'구매 완료',`askDiamondUse('${entry.name} 입장권 1장',${ENTRY_PASS_PRICE},()=>buyAdmissionPass('${id}'))`,!left||s.gems<ENTRY_PASS_PRICE,true)});
  });
 }
 function goldBoxes(){
  return SHOP_GOLD_BOXES.map(([h,c,b])=>cell({picture:'coin',count:compact(goldBoxAmount(h,b)),name:h+'시간',badge:b>1?'+'+Math.round((b-1)*100)+'%':'',
   action:purchaseButton(gemPrice(c),`askDiamondUse('골드 상자 ${h}시간',${c},()=>buyGoldBox(${h},${c},${b}))`,s.gems<c,true)}));
 }
 function exchangeTab(){
  const shop=onlineState();
  return shelf('일일 선물','',gifts(),'four')+
   shelf('재화 교환','<button type="button" class="shelf-link" onclick="openMenu(\'passExchange\')">패스 코인 '+num(s.passCoins)+' <ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></button>',exchange(),'four')+
   '<div data-pass-shop-day="'+shop.day+'">'+shelf('추가 입장권','하루 3회 · <time data-reset-clock="online">'+resetCountdown('online')+'</time>',passes(),'four')+'</div>'+
   shelf('골드 상자','',goldBoxes(),'four');
 }
 function packageCard(current){
  const {step,index,series}=current;
  const items=step.items.map(([key,amount])=>'<li><span class="shelf-icon">'+art(RESOURCE_ART[key])+'<b>'+compact(amount)+'</b></span><small>'+RESOURCE_NAMES[key]+'</small></li>').join('');
  return '<article class="shelf-pack" data-package="'+step.id+'"><header><h3>'+packageTitle(current)+'</h3>'+
   (series.daily?'<small>매일 1회</small>':series.steps.length>1?'<small>'+(index+1)+' / '+series.steps.length+'단계</small>':'')+'</header>'+
   '<ul class="shelf-pack-items">'+items+'</ul>'+
   '<div class="shelf-pack-buy"><img src="./assets/package-loot/'+step.art+'.webp" width="64" height="64" alt="" loading="lazy" decoding="async">'+
   '<button type="button" class="gold-button shelf-price" onclick="packagePurchase(\''+step.id+'\')">'+won(step.price)+'</button></div></article>';
 }
 function packages(){
  const cards=PACKAGE_SERIES.map(packageStep).filter(Boolean).map(packageCard).join('');
  return '<section class="shelf"><header class="shelf-head"><h3>패키지</h3><span>결제 연결 전</span></header>'+
   (cards||'<p class="shelf-empty">모든 패키지를 구매했습니다.</p>')+'</section>';
 }
 return {diamonds,exchange:exchangeTab,packages,shelf,cell};
})();
shopScreen=actionLayer('shopScreen','shop-shelf',shopScreen,prev=>function(){
 if(screenTab==='diamonds')return shopShelf.diamonds();
 if(screenTab==='exchange')return shopShelf.exchange();
 if(screenTab==='packages')return shopShelf.packages();
 return prev();
});

// Nebula Shop: the four coin markets as tabs, the chosen coin and the reset time on the shelf, items as cells. The
// coin's source doubles as the way to it, so the old wallet of four coins, the source note, the reset banner and the
// separate "go earn" button fold into the shelf header and one link.
function havenShopPopup(){
 const o=OnlineService.snapshot(),kind=Object.hasOwn(HAVEN_COINS,tab)?tab:'guild',c=HAVEN_COINS[kind];
 const tabs='<nav class="nebula-shop-tabs" aria-label="교환 코인">'+[['guild','길드'],['arena','아레나'],['worldBoss','월드보스'],['raid','레이드']].map(([id,n])=>
  '<button class="'+(kind===id?'active':'')+'" onclick="selectHavenShop(\''+id+'\')" aria-pressed="'+(kind===id)+'">'+n+'</button>').join('')+'</nav>';
 const cells=TOWN_SHOP_ITEMS.filter(i=>i.kind===kind).map(item=>{
  const count=o.daily.shopPurchases[item.id],sold=count>=item.limit,missing=Math.max(0,item.cost-o[c.key]);
  return shopShelf.cell({picture:item.art,count:'×'+num(item.quantity),name:item.name,badge:Math.max(0,item.limit-count)+'/'+item.limit,
   action:'<button class="gold-button purple" onclick="exchangeHavenItem(\''+item.id+'\')" '+transactionAttrs(sold||missing)+'>'+(sold?'교환 완료':havenCoin(kind)+num(item.cost))+'</button>'});
 });
 return tabs+'<div data-pass-shop-day="'+o.day+'">'+shopShelf.shelf(havenCoin(kind)+' '+c.name+' <b>'+num(o[c.key])+'</b>'+sectionHelpButton('popup/havenShop',0),'초기화 <time data-reset-clock="online">'+resetCountdown('online')+'</time>',cells,'three')+'</div>'+
  '<button type="button" class="shelf-source" onclick="acquireHavenCoin(\''+kind+'\')">'+c.source+' <ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></button>';
}
EXTRA_POPUPS.havenShop=['성운의 상점',havenShopPopup];
