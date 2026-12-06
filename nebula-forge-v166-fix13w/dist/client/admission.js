'use strict';

const MATERIAL_ENTRIES=['gold','armory','library'];
const ENTRY_PASSES={
 gold:{name:'황금 광산',resource:'goldPass',market:'guild'},
 armory:{name:'고대 무기고',resource:'armoryPass',market:'guild'},
 library:{name:'마법 도서관',resource:'libraryPass',market:'guild'},
 mine:{name:'별의 광산',resource:'minePass',market:'guild'},
 rush:{name:'보스 러시',resource:'rushPass',market:'worldBoss'},
 arena:{name:'아레나',resource:'arenaPass',market:'arena'}
};
const ENTRY_PASS_PRICE=50;
const ENTRY_COIN_PRICE=40;
const ENTRY_PASS_DAILY_LIMIT=3;
const entryArtKeys=new Set(['passBundle']);
for(const entry of Object.values(ENTRY_PASSES)){
 const key=entry.resource;
 entryArtKeys.add(key);
 RESOURCE_NAMES[key]=entry.name+' 입장권';
 RESOURCE_ART[key]=key;
 entry.shopId='pass-'+key;
 TOWN_SHOP_ITEMS.push({id:entry.shopId,kind:entry.market,name:RESOURCE_NAMES[key],art:key,reward:{[key]:1},quantity:1,cost:ENTRY_COIN_PRICE,limit:ENTRY_PASS_DAILY_LIMIT});
}
RESOURCE_NAMES.tickets='입장권 '+Object.keys(ENTRY_PASSES).length+'종 묶음';
RESOURCE_ART.tickets='passBundle';

const artBeforeAdmissions=art;
art=function(key,cls=''){
 if(!entryArtKeys.has(key))return artBeforeAdmissions(key,cls);
 return catalogIcon(key,cls);
};

function entryCount(value){
 return Number.isFinite(value)?Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.floor(value))):0;
}
function initializeAdmission(save,raw){
 const legacy=raw&&raw.admissionVersion!==1;
 for(const [key,entry] of Object.entries(ENTRY_PASSES)){
  const material=MATERIAL_ENTRIES.indexOf(key);
  let oldStock=0;
  if(legacy&&material>=0)oldStock=entryCount(raw.tickets?.[material]);
  if(legacy&&key==='mine')oldStock=entryCount(raw.mineTickets);
  save[entry.resource]=oldStock+entryCount(raw?.[entry.resource]);
 }
 save.admissionVersion=1;
 // Older dashboard code expects an array. All transferable inventory is now typed.
 save.tickets=[0,0,0];
 delete save.mineTickets;
 const usage=raw?.daily?.admissions;
 save.daily.admissions={};
 for(const key of Object.keys(ENTRY_PASSES)){
  if(key==='arena')continue;
  const used=key==='rush'?usage?.rush??raw?.daily?.rush:usage?.[key];
  save.daily.admissions[key]=Math.min(3,entryCount(used));
 }
 return save;
}
const beforeAdmissionStarter=starter,beforeAdmissionMigrate=migrate;
starter=function(){return initializeAdmission(beforeAdmissionStarter(),null)};
migrate=function(raw){return initializeAdmission(beforeAdmissionMigrate(raw),raw)};

function entryAvailability(key,arenaDaily){
 if(!Object.hasOwn(ENTRY_PASSES,key))return {limit:0,free:0,stock:0,can:false};
 const def=ENTRY_PASSES[key],limit=key==='arena'?ONLINE_LIMITS.arena:3;
 const used=key==='arena'?arenaDaily.arena:s.daily.admissions?.[key];
 const free=Math.max(0,limit-entryCount(used));
 const stock=entryCount(s[def.resource]);
 return {limit,free,stock,can:free>0||stock>0};
}
function admissionFeature(key){return MATERIAL_ENTRIES.includes(key)?'material':key}
function allowDungeonEntry(key){
 if(dungeonAdmissionPending||!Object.hasOwn(ENTRY_PASSES,key))return false;
 if(!guardFeature(admissionFeature(key)))return false;
 resetDay();
 if(entryAvailability(key).can)return true;
 notice(ENTRY_PASSES[key].name+' 입장권이 부족합니다');return false;
}
function spendEntry(key,arenaDaily){
 if(!guardFeature(admissionFeature(key)))return false;
 if(key!=='arena')resetDay();
 return chargeEntry(key,arenaDaily);
}
// Cleared and abandoned runs settle under the admission already made on entry.
function chargeEntry(key,arenaDaily){
 if(!Object.hasOwn(ENTRY_PASSES,key))return false;
 const {free,stock}=entryAvailability(key,arenaDaily);
 if(!free&&!stock){notice(ENTRY_PASSES[key].name+' 입장권이 부족합니다');return false}
 if(!free){s[ENTRY_PASSES[key].resource]=stock-1;return true}
 if(key==='arena')arenaDaily.arena++;
 else {
  const usage=s.daily.admissions||(s.daily.admissions={});
  usage[key]=entryCount(usage[key])+1;
  if(key==='rush')s.daily.rush=usage.rush;
 }
 return true;
}
function entryStatus(key,arenaDaily){
 const {limit,free}=entryAvailability(key,arenaDaily);
 return (key==='arena'?'무료 ':'일일 입장권 ')+free+' / '+limit;
}
function entryButton(key,action,arenaDaily){
 const {free,can}=entryAvailability(key,arenaDaily);
 if(!can)return '입장권 부족';
 if(key!=='arena')return '입장';
 return free?action:action+' · 입장권 1장';
}
function entrySummary(key,arenaDaily){
 if(!Object.hasOwn(ENTRY_PASSES,key))return '';
 const def=ENTRY_PASSES[key],{stock}=entryAvailability(key,arenaDaily);
 return '<div class="summary-strip">'+art(def.resource)+'<b>'+entryStatus(key,arenaDaily)+'</b><span>입장권 '+num(stock)+'장</span></div>';
}

function admissionShopCards(){
 const shop=onlineState();
 return head('추가 입장권','종류별 하루 3회 · 오전 9시 초기화')+`<div class="offer-grid" data-pass-shop-day="${shop.day}">`+
  Object.entries(ENTRY_PASSES).map(([id,entry])=>{
   const left=ENTRY_PASS_DAILY_LIMIT-shop.daily.diamondPassPurchases[entry.shopId];
   return `<div class="offer-card"><small>보유 ${num(s[entry.resource])}장</small><strong>${entry.name}</strong>`+
    art(entry.resource)+`<small>오늘 ${left}/${ENTRY_PASS_DAILY_LIMIT}회 남음</small>`+
    purchaseButton(left?'다이아 '+ENTRY_PASS_PRICE:'오늘 구매 완료',`askDiamondUse('${entry.name} 입장권 1장',${ENTRY_PASS_PRICE},()=>buyAdmissionPass('${id}'))`,!left||s.gems<ENTRY_PASS_PRICE,true)+'</div>';
  }).join('')+'</div>';
}
function buyAdmissionPass(key){
 if(!Object.hasOwn(ENTRY_PASSES,key))return false;
 return buyListedShopItem(ENTRY_PASSES[key].shopId);
}
function enterArenaOpponent(id){
 if(!(view==='online'&&tab==='arena'||view==='arenaFoes')||arenaDuel.busy())return false;
 // With the server connected it settles the duel; the local rules run only without one (offline or test play).
 return saveGuard.usesServer?.()?communityRecords.duel(id):onlineAct('arena',{id});
}
