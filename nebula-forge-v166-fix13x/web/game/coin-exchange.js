/* Haven coin shop. Existing guild coin and daily shop records remain compatible. */
'use strict';
const HAVEN_COINS={
 guild:{key:'guildCoins',name:'길드 코인',source:'길드 기부·일일 임무로 획득'},
 arena:{key:'arenaCoins',name:'아레나 코인',source:'아레나 승리 20 · 패배 10 획득'},
 worldBoss:{key:'worldBossCoins',name:'월드보스 코인',source:'월드보스 도전·소탕 피해량과 회차에 따라 획득'},
 raid:{key:'raidCoins',name:'레이드 코인',source:'월식 레이드 완료 보상'}
};
const TOWN_SHOP_ITEMS=[
 {id:'guild-ore',kind:'guild',name:'성운석 보급 상자',art:'ore',reward:{ore:20},quantity:20,cost:40,limit:1},
 {id:'guild-stones',kind:'guild',name:'강화석 묶음',art:'stone',reward:{stones:30},quantity:30,cost:30,limit:2},
 {id:'arena-stones',kind:'arena',name:'투사의 강화석',art:'stone',reward:{stones:25},quantity:25,cost:30,limit:3},
 {id:'arena-shards',kind:'arena',name:'투사의 스킬 조각',art:'shard',reward:{shards:15},quantity:15,cost:40,limit:2},
 {id:'boss-ore',kind:'worldBoss',name:'토벌 성운석 상자',art:'ore',reward:{ore:30},quantity:30,cost:30,limit:2},
 {id:'boss-shards',kind:'worldBoss',name:'토벌 스킬 조각',art:'shard',reward:{shards:30},quantity:30,cost:45,limit:1},
 {id:'raid-ore',kind:'raid',name:'레이드 성운석 상자',art:'ore',reward:{ore:100},quantity:100,cost:60,limit:1},
 {id:'raid-shards',kind:'raid',name:'레이드 스킬 조각',art:'shard',reward:{shards:80},quantity:80,cost:60,limit:1}
];
function normalizeHavenCoins(o){
 for(const {key} of Object.values(HAVEN_COINS))o[key]=Number.isSafeInteger(o[key])&&o[key]>=0?o[key]:0;
 if(!o.daily.shopPurchases||typeof o.daily.shopPurchases!=='object'||Array.isArray(o.daily.shopPurchases))o.daily.shopPurchases={};
 // Old pass counts combined both shops and did not identify the payment currency.
 const splitPassLimits=!Object.hasOwn(o.daily,'diamondPassPurchases');
 const diamondPassPurchases=o.daily.diamondPassPurchases=recordMap(o.daily.diamondPassPurchases);
 for(const item of TOWN_SHOP_ITEMS){
  if(item.id.startsWith('pass-')){
   if(splitPassLimits)o.daily.shopPurchases[item.id]=0;
   diamondPassPurchases[item.id]=Math.min(item.limit,entryCount(diamondPassPurchases[item.id]));
  }
  const n=o.daily.shopPurchases[item.id];
  o.daily.shopPurchases[item.id]=Number.isSafeInteger(n)&&n>=0?Math.min(item.limit,n):0;
 }
 if(o.daily.shop)o.daily.shopPurchases['guild-ore']=1;
 return o;
}
function havenCoin(kind){const c=HAVEN_COINS[kind];return `<img class="haven-coin coin-${kind}" src="${catalogPath('haven-'+kind)}" alt="" width="32" height="32" decoding="async">`}
function havenCoinRewards(rewards={}){return `<div class="haven-coin-rewards">${Object.entries(rewards).filter(([k,n])=>HAVEN_COINS[k]&&n>0).map(([k,n])=>`<span>${havenCoin(k)}${HAVEN_COINS[k].name} <b>+${num(n)}</b></span>`).join('')}</div>`}
function returnToHaven(){navigate('content','town')}
function havenBack(){return '<button class="haven-return" onclick="returnToHaven()"><ui-mark data-shape=chevron-left aria-hidden=true></ui-mark> 성운의 거점</button>'}
function selectHavenShop(kind){if(!Object.hasOwn(HAVEN_COINS,kind))return;tab=kind;render();$('content').scrollTop=0}
function havenShopPopup(){
 const o=OnlineService.snapshot(),kind=Object.hasOwn(HAVEN_COINS,tab)?tab:'guild',c=HAVEN_COINS[kind];
 return havenBack()+`<div class="nebula-wallet" aria-label="보유 전용 코인">${Object.entries(HAVEN_COINS).map(([id,c])=>`<div>${havenCoin(id)}<small>${c.name}</small><b>${num(o[c.key])}</b></div>`).join('')}</div><nav class="nebula-shop-tabs" aria-label="교환 코인">${[['guild','길드'],['arena','아레나'],['worldBoss','월드보스'],['raid','레이드']].map(([id,n])=>`<button class="${kind===id?'active':''}" onclick="selectHavenShop('${id}')" aria-pressed="${kind===id}">${n}</button>`).join('')}</nav><p class="nebula-shop-note">${c.source}<br>전용 코인으로 교환 · 일일 한도는 오전 9시 초기화</p><div class="nebula-shop-items">${TOWN_SHOP_ITEMS.filter(i=>i.kind===kind).map(item=>{
 const count=o.daily.shopPurchases[item.id],sold=count>=item.limit,short=o[c.key]<item.cost;
 return `<article class="nebula-shop-item">${art(item.art)}<div><h3>${item.name} ×${item.quantity}</h3><small>하루 ${item.limit}회 · 오늘 ${Math.max(0,item.limit-count)}회 남음</small></div><button class="gold-button purple" onclick="exchangeHavenItem('${item.id}')" ${sold||short?'disabled':''}>${sold?'오늘 교환 완료':havenCoin(kind)+c.name+' '+item.cost+' · '+(short?'코인 부족':'교환')}</button></article>`;
 }).join('')}</div>`;
}
// The haven coin shops are settled by the shop rule ('town-' items): on the server with a server save.
function exchangeHavenItem(id){
 const item=TOWN_SHOP_ITEMS.find(row=>row.id===id);
 if(!item||!guardFeature('havenShop')||dungeonRun||forgeBusy)return false;
 const done=ok=>{if(ok)playSound('reward');return ok};
 const result=buyListedShopItem('town-'+id);
 return result&&typeof result.then==='function'?result.then(done):done(result);
}
function raidComingPopup(){return partyRaid.lobby()}
EXTRA_POPUPS.havenShop=['성운의 상점',havenShopPopup];
EXTRA_POPUPS.raidComing=['레이드',raidComingPopup];
