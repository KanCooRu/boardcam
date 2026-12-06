// Starlight Market screens: the market square on the base map, Ella's stall (buy · sell · my stall), the price
// sheet for a new listing and the seal stamp of a purchase. Lists are read from GET /api/market*; every change
// goes through arsenalSend (the 'arsenal' command) so the server writes the record and the listing together.
'use strict';

const MARKET_ART='./assets/arsenal/market/';
// The sixth place of the base: the market square drawn at the foot of the map.
TOWN_PLACES.push({id:'market',name:'별빛 시장',group:'exchange',art:'shop',x:50,y:97,desc:'기사들끼리 무기와 네임드 장비를 골드로 사고파는 시장'});
FEATURE_GATES.market={stage:60,name:'별빛 시장',go:()=>openTownPlace('market')};
havenFeatures.market='market';HAVEN_UNLOCKS.market=[60,'별빛 시장'];
const openTownPlaceBeforeMarket=openTownPlace;
openTownPlace=function(id){
 if(id!=='market')return openTownPlaceBeforeMarket(id);
 if(!canOpenHaven('market'))return false;
 openMenu('market');return true;
};

const ELLA_LINES={
 hello:['어서 와요! 오늘은 뭘 찾으세요?','좋은 물건은 금방 팔려요. 서두르세요!','저울은 거짓말을 안 해요. 공정 거래!'],
 sell:['가격은 제가 정해 둔 범위 안에서만 받아요.','수수료 10%는 시장 운영비로 사라져요.'],
 sold:['도장 쾅! 거래 성립이에요.','좋은 물건 고르셨네요!']
};
let marketTab='buy',marketSay='',marketPose='idle';
let marketQuery={kind:0,grade:'',sort:'new',more:false,plusMin:'',plusMax:'',tier:'',color:'',res:''};
let marketRows=null,marketMore=false,marketMine=null,marketPrices={};
// Each list loads on its own: a newer request of the same list wins; a failed load waits for the player.
const marketLoads={buy:{seq:0,loading:false,error:''},mine:{seq:0,loading:false,error:''}};
let marketPick=null,marketPrice=0,marketBusy=false;
function ellaLine(kind){const list=ELLA_LINES[kind]||ELLA_LINES.hello;return list[Math.floor(Math.random()*list.length)]}
function marketOnline(){return !!saveGuard.usesServer?.()}
function marketJob(){return ARSENAL_JOBS.includes(s.classId)?s.classId:'warrior'}
function marketLeftToday(){const book=s.economyClaims?.marketList;return Math.max(0,MARKET.daily-(book?.period===today()?Number(book.claims?.count)||0:0))}
function marketTimeLeft(at){
 const ms=Math.max(0,at-Date.now()),h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000);
 return ms<=0?'판매 종료':h?h+'시간 '+m+'분':m+'분';
}
async function marketGet(path){
 const response=await fetch(path,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(10000)});
 const value=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(value.error||'시장 목록을 불러오지 못했습니다');
 return value;
}
function marketSearch(){
 const q=marketQuery,params=new URLSearchParams({kind:String(q.kind),sort:q.sort});
 if(q.kind===0)params.set('job',marketJob());
 for(const key of ['grade','plusMin','plusMax','tier','color','res'])if(q[key]!==''&&!(key==='res'&&!q.color))params.set(key,String(q[key]));
 return params.toString();
}
function marketLoad(kind='buy'){
 if(!marketOnline())return;
 const load=marketLoads[kind],seq=++load.seq;load.loading=true;load.error='';
 const path=kind==='mine'?'/api/market/mine':'/api/market?'+marketSearch();
 marketGet(path).then(value=>{
  if(seq!==load.seq)return;
  if(kind==='mine')marketMine=value.rows||[];else{marketRows=value.rows||[];marketMore=!!value.more}
 }).catch(error=>{if(seq===load.seq)load.error=error.message}).finally(()=>{
  if(seq!==load.seq)return;load.loading=false;if(view==='market')render();
 });
}
function marketPriceHistory(item){
 const f=marketFields(item),key=[f.kind,f.job,f.slot,f.grade,f.named].join('/');
 if(marketPrices[key]===undefined&&marketOnline()){
  marketPrices[key]=null;
  marketGet('/api/market/prices?'+new URLSearchParams({kind:f.kind,job:f.job,slot:f.slot,grade:f.grade,named:f.named})).then(value=>{
   marketPrices[key]=value.rows||[];if(['market','marketBuy','marketSell'].includes(view))render();
  }).catch(()=>{marketPrices[key]=[]});
 }
 const rows=marketPrices[key];
 if(!rows)return '<p class="mk-history small">최근 거래가를 불러오는 중…</p>';
 if(!rows.length)return '<p class="mk-history small">같은 종류·등급의 최근 거래가 없습니다.</p>';
 const avg=Math.round(rows.reduce((n,r)=>n+r.price,0)/rows.length);
 return `<div class="mk-history"><b>최근 거래 ${rows.length}건 · 평균 ${compact(avg)}</b><span>${rows.slice(0,6).map(r=>`<i>${compact(r.price)}${r.plus?' · +'+r.plus:''}</i>`).join('')}</span></div>`;
}

// The stall ------------------------------------------------------------------------------------------------
function marketScene(){
 if(!marketSay)marketSay=ellaLine('hello');
 const open=(marketMine||[]).filter(r=>r.status==='open').length,ready=marketCollectable();
 return `<div class="mk-scene"><img class="mk-street" src="${MARKET_ART}street.webp" alt="" draggable="false">
  <img class="mk-ella pose-${marketPose}" src="${MARKET_ART}ella-${marketPose==='stamp'?'stamp':'idle'}.webp" alt="상인 엘라" draggable="false">
  <div class="mk-head"><b>상인 엘라</b><small>별빛 시장</small></div><p class="mk-say">${marketSay}</p><div class="mk-fx" id="marketFx"></div>
  <div class="mk-wallet"><span>${art('coin')}${compact(s.gold)}</span><span>오늘 등록 ${marketLeftToday()}/${MARKET.daily}</span>${marketMine?`<span>판매대 ${open}/${MARKET.open}</span>`:''}</div></div>
 <div class="bag-kinds mk-tabs" role="tablist">${[['buy','구매'],['sell','판매'],['mine','내 판매대']].map(([k,n])=>
  `<button role="tab" class="${marketTab===k?'active':''}" aria-selected="${marketTab===k}" onclick="marketTabSet('${k}')">${n}${k==='mine'&&ready?'<i class="notice-pip"></i>':''}</button>`).join('')}</div>`;
}
function marketTabSet(k){
 if(!['buy','sell','mine'].includes(k))return;
 marketTab=k;marketSay=ellaLine(k==='sell'?'sell':'hello');
 if(k==='buy'&&!marketRows)marketLoad('buy');
 if(k==='mine')marketLoad('mine');
 render();
}
function marketCollectable(){return (marketMine||[]).some(r=>r.status==='sold'||r.status==='open'&&r.expires<=Date.now())}
function marketPopup(){
 if(!marketOnline())return marketScene()+'<div class="empty-state">별빛 시장은 서버에 연결된 계정으로 이용할 수 있습니다.</div>';
 const idle=kind=>!marketLoads[kind].loading&&!marketLoads[kind].error;
 if(marketTab==='buy'&&!marketRows&&idle('buy'))marketLoad('buy');
 if(!marketMine&&idle('mine'))marketLoad('mine');
 const body=marketTab==='sell'?marketSellList():marketTab==='mine'?marketMineList():marketBuyList();
 return marketScene()+body;
}
function marketFilterSet(key,value){
 if(!Object.hasOwn(marketQuery,key))return;
 marketQuery[key]=key==='kind'?Number(value):key==='more'?!marketQuery.more:value;
 if(key!=='more'){marketRows=null;marketLoad('buy')}
 render();
}
function marketBuyList(){
 const q=marketQuery,grades=[['','전체'],...ARSENAL_GRADES.map((g,i)=>[String(i),g.name])];
 const select=(key,options)=>`<select onchange="marketFilterSet('${key}',this.value)">${options.map(([v,n])=>`<option value="${v}" ${String(q[key])===v?'selected':''}>${n}</option>`).join('')}</select>`;
 const more=q.more?`<div class="mk-more">
  <label>강화 ${select('plusMin',[['','하한'],...[0,5,10,15,20].map(n=>[String(n),'+'+n+' 이상'])])}</label>
  <label>${select('plusMax',[['','상한'],...[5,10,15,20,25].map(n=>[String(n),'+'+n+' 이하'])])}</label>
  <label>성흔 ${select('tier',[['','전체'],...STIGMA_TIERS.map((t,i)=>[String(i),t[0]])])}</label>
  <label>색 ${select('color',[['','전체'],...STIGMA_COLORS.map(c=>[c[0],c[1]])])}</label>
  <label>공명 ${select('res',[['','전체'],['2','같은 색 2줄'],['3','같은 색 3줄']])}</label></div>`:'';
 const rows=marketRows||[];
 const error=marketLoads.buy.error;
 const list=error?`<div class="empty-state">${escapeHtml(error)}</div>`:!marketRows?'<div class="empty-state">물건을 불러오는 중…</div>':
  rows.length?`<div class="mk-list">${rows.map(marketRow).join('')}</div>`:'<div class="empty-state">조건에 맞는 물건이 없습니다.</div>';
 return `<div class="filter-chips mk-kinds">${[[0,'내 직업 무기'],[1,'네임드 방어구']].map(([k,n])=>`<button class="${q.kind===k?'active':''}" onclick="marketFilterSet('kind',${k})">${n}</button>`).join('')}</div>
 <div class="mk-filters">${select('grade',grades)}${select('sort',[['new','최신순'],['price','낮은 가격'],['priceDesc','높은 가격']])}
  <button class="muted-button ${q.more?'active':''}" onclick="marketFilterSet('more')">상세 조건</button><button class="muted-button" onclick="marketRows=null;marketLoad('buy');render()" aria-label="새로 고침">↻</button></div>
 ${more}${list}`;
}
function escapeHtml(text){return String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function marketItemValid(item){
 return !!item&&Number.isInteger(item.g)&&ARSENAL_GRADES[item.g]&&Number.isInteger(item.st)&&STIGMA_TIERS[item.st]&&Array.isArray(item.l)&&
  item.l.every(l=>Array.isArray(l)&&STIGMA_STATS[l[0]]&&STIGMA_COLORS[l[2]])&&
  (arsenalIsWeapon(item)?!!ARSENAL_TYPES[item.job]?.[item.t]:Number.isInteger(item.p)&&item.p>=1&&item.p<=6&&!!NAMED_SETS[item.ns]);
}
function marketRow(row){
 const item=row.item;if(!marketItemValid(item))return '';
 const g=ARSENAL_GRADES[item.g],ratio=row.price/row.base;
 return `<button class="mk-row" style="--grade:${g.color}" onclick="openMarketBuy('${row.id}')"><img src="${arsenalArt(item)}" alt="" loading="lazy">
  <span><b>${arsenalName(item)}${item.plus?' +'+item.plus:''}</b><small>${g.name} · 성흔 ${STIGMA_TIERS[item.st][0]}${item.aw?' · 각성 '+item.aw:''} · ${escapeHtml(row.name||'')}</small>
  <span class="ar-dots">${item.l.map(([, ,c])=>`<i style="background:${STIGMA_COLORS[c][2]}"></i>`).join('')}</span></span>
  <em><b>${art('coin')}${compact(row.price)}</b><small>적정가 ×${ratio<10?ratio.toFixed(1):compact(Math.round(ratio))} · ${marketTimeLeft(row.expires)}</small></em></button>`;
}

// Buying ---------------------------------------------------------------------------------------------------
function openMarketBuy(id){const row=(marketRows||[]).find(r=>r.id===id);if(!row)return;marketPick=row;openMenu('marketBuy')}
function marketBuyPopup(){
 const row=marketPick;if(!row||!marketItemValid(row.item))return '<div class="empty-state">물건 정보를 찾을 수 없습니다.</div>';
 const item=row.item,book=arsenalOf();
 const block=arsenalIsWeapon(item)&&item.job!==s.classId?'다른 직업의 무기입니다':arsenalWeaponCount(book)>=ARSENAL_CAPACITY?'가방이 가득 찼습니다':
  s.gold<row.price?'골드가 부족합니다':row.expires<=Date.now()?'판매가 끝났습니다':'';
 return arsenalItemSheet(item)+`<p class="small">판매자 ${escapeHtml(row.name||'')} · 남은 거래 ${marketTradesLeft(item)}회 → 구매 후 ${Math.max(0,marketTradesLeft(item)-1)}회${item.mk?' · 제작 '+escapeHtml(item.mk):''}</p>
 ${marketPriceHistory(item)}
 <div class="mk-price-line"><span>가격</span><b>${art('coin')}${num(row.price)}</b><small>적정가 ${num(row.base)} · 남은 시간 ${marketTimeLeft(row.expires)}</small></div>
 ${block?`<p class="mk-block">${block}</p>`:''}
 <div class="action-row"><button class="muted-button" onclick="closeMenu()">닫기</button><button class="gold-button" ${block||marketBusy?'disabled':''} onclick="marketBuy()">${marketBusy?'거래 중…':'구매하기'}</button></div>`;
}
function marketBuy(){
 const row=marketPick;if(!row||marketBusy)return false;
 const over=row.base>0&&row.price>=row.base*2?' (적정가의 '+(row.price/row.base).toFixed(1)+'배)':'';
 if((row.item.g>=3||row.price>=100000||over)&&!confirm(arsenalName(row.item)+'을(를) '+num(row.price)+' 골드'+over+'에 살까요?'))return false;
 marketBusy=true;render();
 return arsenalSend({op:'mbuy',listing:row.id,price:row.price}).then(result=>{
  marketBusy=false;
  marketRows=(marketRows||[]).filter(r=>r.id!==row.id);
  if(!result){if(view==='marketBuy')render();marketLoad('buy');return null}
  marketPick=null;if(view==='marketBuy')closeMenu();
  marketStamp(arsenalName(result.item)+' 구매 완료');paint();
  return result;
 });
}
// The purchase seal: Ella stamps the deed.
function marketStamp(text){
 marketPose='stamp';marketSay=ellaLine('sold');
 if(view==='market')render();
 const layer=document.getElementById('marketFx');
 if(layer){layer.innerHTML=`<img class="mk-seal" src="${MARKET_ART}seal.webp" alt=""><b>${escapeHtml(text)}</b>`;setTimeout(()=>{if(layer.isConnected)layer.innerHTML=''},1800)}
 else notice(text);
 playSound('victory');
 setTimeout(()=>{if(marketPose==='stamp'){marketPose='idle';if(view==='market')render()}},2200);
}

// Selling --------------------------------------------------------------------------------------------------
function marketSellList(){
 const book=arsenalOf(),order=(a,b)=>b.g-a.g||b.st-a.st||(b.plus||0)-(a.plus||0);
 const items=arsenalList(book).filter(item=>!marketListBlock(book,item)).sort(order);
 const gate=(s.level||1)<MARKET.level?`Lv.${MARKET.level}부터 등록할 수 있습니다 (지금 Lv.${s.level})`:'';
 return `<p class="small mk-rules">등록 하루 ${MARKET.daily}회 · 동시에 ${MARKET.open}개 · ${MARKET.hours}시간 판매 · 수수료 10% · 가격은 판매자가 정함(적정가는 참고) · 장착·잠금·귀속 장비 제외 · 처음 접속 후 ${MARKET.days}일부터</p>
 ${gate?`<p class="mk-block">${gate}</p>`:''}
 ${items.length?`<div class="ar-grid">${items.map(item=>arsenalTile(item,`openMarketSell('${item.id}')`)).join('')}</div>`:'<div class="empty-state">등록할 수 있는 무기·네임드 장비가 없습니다.</div>'}`;
}
function openMarketSell(id){
 const item=arsenalOf().items[id];if(!item)return false;
 marketPick={id};marketPrice=marketGuidePrice(item);openMenu('marketSell');return true;
}
function marketPriceSet(value){
 const item=arsenalOf().items[marketPick?.id];if(!item)return;
 marketPrice=Math.min(MARKET.maxPrice,Math.max(1,Math.round(Number(value)||0)));render();
}
function marketSellPopup(){
 const book=arsenalOf(),item=book.items[marketPick?.id];
 if(!item)return '<div class="empty-state">가방에 없는 장비입니다.</div>';
 const guide=marketGuidePrice(item),block=marketListBlock(book,item)||((s.level||1)<MARKET.level?'Lv.'+MARKET.level+'부터 등록할 수 있습니다':'')||(!marketLeftToday()?'오늘 등록 횟수를 모두 썼습니다':'');
 // Shortcuts around the guide price; any price can be typed.
 const steps=[.5,1,1.5,2,3,5].map(x=>`<button class="${marketPrice===Math.max(1,Math.round(guide*x))?'active':''}" onclick="marketPriceSet(${Math.max(1,Math.round(guide*x))})">${x===1?'적정가':'×'+x}</button>`).join('');
 const far=marketPrice<guide*.5?'<p class="mk-warn">적정가의 절반보다 낮은 가격입니다</p>':marketPrice>guide*5?'<p class="mk-warn">적정가의 5배보다 높은 가격입니다</p>':'';
 return arsenalItemSheet(item)+marketPriceHistory(item)+`
 <div class="mk-sell"><div class="mk-price-line"><span>판매가</span><input type="number" inputmode="numeric" min="1" max="${MARKET.maxPrice}" step="1" value="${marketPrice}" onchange="marketPriceSet(this.value)" aria-label="판매가"><small>적정가 ${num(guide)} (참고)</small></div>
 <div class="filter-chips mk-steps">${steps}</div>${far}
 <p class="mk-proceeds">수수료 ${num(marketFee(marketPrice))} (10%, 소멸) · 받을 골드 <b>${num(marketProceeds(marketPrice))}</b></p></div>
 ${block?`<p class="mk-block">${block}</p>`:''}
 <div class="action-row"><button class="muted-button" onclick="closeMenu()">닫기</button><button class="gold-button" ${block||marketBusy?'disabled':''} onclick="marketList()">${marketBusy?'등록 중…':'시장에 등록'}</button></div>`;
}
function marketList(){
 const id=marketPick?.id;if(!id||marketBusy)return false;
 marketBusy=true;render();
 return arsenalSend({op:'mlist',id,price:marketPrice}).then(result=>{
  marketBusy=false;
  if(!result){if(view==='marketSell')render();return null}
  marketPick=null;marketMine=null;
  if(view==='marketSell')closeMenu();
  // Listed from the bag: the item's own sheet has nothing left to show.
  if(view==='arsenalItem'&&!arsenalOf().items[tab])closeMenu();
  notice('시장에 등록했습니다 · 오늘 남은 등록 '+result.left+'회');
  marketTab='mine';marketLoad('mine');if(view==='market')render();
  return result;
 });
}

// My stall -------------------------------------------------------------------------------------------------
function marketMineList(){
 if(!marketMine)return marketLoads.mine.error?`<div class="empty-state">${escapeHtml(marketLoads.mine.error)}</div>`:'<div class="empty-state">판매대를 불러오는 중…</div>';
 const ready=marketCollectable(),sold=marketMine.filter(r=>r.status==='sold'),proceeds=sold.reduce((n,r)=>n+marketProceeds(r.price),0);
 const rows=marketMine.filter(r=>marketItemValid(r.item)).map(row=>{
  const item=row.item,g=ARSENAL_GRADES[item.g],expired=row.status==='open'&&row.expires<=Date.now();
  const state=row.status==='sold'?`<em class="sold"><b>판매 완료</b><small>받을 골드 ${compact(marketProceeds(row.price))}</small></em>`:
   expired?`<em class="expired"><b>기간 만료</b><small>정리하면 가방으로</small></em>`:
   `<em><b>${art('coin')}${compact(row.price)}</b><small>${marketTimeLeft(row.expires)}</small></em><button class="muted-button" onclick="marketCancel('${row.id}')" ${marketBusy?'disabled':''}>회수</button>`;
  return `<div class="mk-row mine" style="--grade:${g.color}"><img src="${arsenalArt(item)}" alt="" loading="lazy"><span><b>${arsenalName(item)}${item.plus?' +'+item.plus:''}</b><small>${g.name} · 성흔 ${STIGMA_TIERS[item.st][0]}</small></span>${state}</div>`;
 }).join('');
 return `${ready?`<div class="summary-strip mk-collect"><span>판매 대금 <b>${num(proceeds)}</b>${marketMine.some(r=>r.status==='open'&&r.expires<=Date.now())?' · 돌아올 물건 있음':''}</span><button class="gold-button" ${marketBusy?'disabled':''} onclick="marketCollect()">정리하기</button></div>`:''}
 ${rows?`<div class="mk-list">${rows}</div>`:'<div class="empty-state">판매 중인 물건이 없습니다. 판매 탭에서 등록해 보세요.</div>'}`;
}
function marketCancel(listing){
 if(marketBusy)return false;
 marketBusy=true;render();
 return arsenalSend({op:'mcancel',listing}).then(result=>{
  marketBusy=false;marketLoad('mine');
  if(result)notice(arsenalName(result.item)+'을(를) 가방으로 돌려받았습니다');
  render();return result;
 });
}
function marketCollect(){
 if(marketBusy)return false;
 marketBusy=true;render();
 return arsenalSend({op:'mcollect'}).then(result=>{
  marketBusy=false;marketLoad('mine');
  if(result){
   const parts=[];if(result.gold)parts.push('골드 '+num(result.gold));if(result.returned.length)parts.push('돌아온 물건 '+result.returned.length+'개');
   marketStamp(parts.join(' · ')+' 정리 완료');
   if(result.waiting)notice('가방이 가득 차 '+result.waiting+'개는 판매대에 남았습니다');
   paint();
  }
  render();return result;
 });
}
// From the bag: list an item straight from its detail popup.
const arsenalItemPopupBeforeMarket=arsenalItemPopup;
arsenalItemPopup=function(){
 const html=arsenalItemPopupBeforeMarket(),book=arsenalOf(),item=book.items[tab];
 if(!item||!marketOnline()||marketListBlock(book,item)||!featureOpen('market'))return html;
 return html+`<div class="action-row mk-from-bag"><button class="muted-button" onclick="openMarketSell('${item.id}')"><img src="${MARKET_ART}tag.webp" alt="">별빛 시장에 등록</button></div>`;
};
EXTRA_POPUPS.arsenalItem=['무기 상세',arsenalItemPopup];
EXTRA_POPUPS.market=['별빛 시장',marketPopup];
// The buy and sell sheets sit on the stall (or on the bag): closing one returns there.
NOTE_POPUPS.add('marketBuy');NOTE_POPUPS.add('marketSell');
EXTRA_POPUPS.marketBuy=['구매',marketBuyPopup];
EXTRA_POPUPS.marketSell=['시장에 등록',marketSellPopup];
SCREEN_GUIDES.content?.push(['별빛 시장','기사들끼리 무기와 네임드 장비를 골드로 사고팝니다. 무기는 같은 직업끼리, 네임드 방어구는 모든 직업이 거래할 수 있습니다. 강화·성흔·각성·제작자 이름은 그대로 옮겨 가고, 한 장비는 5번까지 거래할 수 있습니다. 판매 대금은 수수료 10%를 뺀 금액을 내 판매대에서 정리해 받습니다.']);
