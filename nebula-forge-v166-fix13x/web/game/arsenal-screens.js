// Arsenal screens: the expedition tab of the dungeon menu, the weapon tab of the bag and their windows.
'use strict';

FEATURE_GATES.expedition={stage:60,name:'원정',go:()=>navigate('dungeon','expedition')};
featureForDungeon=actionLayer('featureForDungeon','arsenal-screens',featureForDungeon,prev=>function(key){return key==='expedition'?'expedition':prev(key)});
SCREEN_GUIDES.dungeon.push(
 ['원정','던전과 난이도를 고른 뒤 입장합니다. 웨이브 3번·정예·보스를 쓰러뜨리면 골드·재료를 받고, 12% 확률로 내 직업 무기가 나옵니다. 일반 장비는 모루에서 만듭니다. 행동력은 하루 300이며 매일 09:00에 다시 찹니다.'],
 ['반복 입장','누르면 바로 입장하고, 이기면 같은 던전·난이도로 다시 들어갑니다. 게임을 켜 둔 동안만 돌고, 행동력이 모자라거나 포기하면 멈춥니다.'],
 ['네임드','원정 던전마다 7부위 세트가 있습니다. 같은 던전에서 800판 동안 나오지 않으면 다음 판에 반드시 나옵니다.']);
SCREEN_GUIDES.character.push(
 ['무기 가방','원정에서 얻은 무기와 네임드 장비를 모아 둡니다. 최대 100개, 가득 차면 새로 얻은 무기는 자동으로 분해됩니다.'],
 ['성흔','무기마다 무작위 능력치 3줄이 붙습니다. 한 무기에 같은 색이 2줄이면 작은 보너스, 3줄이면 공명 효과가 켜집니다.']);
SECTION_HELP['dungeon/expedition']=[['.xp-head','dungeon',['원정','반복 입장','네임드']]];
SECTION_HELP['popup/arsenal']=[['','character',['무기 가방','성흔']]];

// Expedition tab -------------------------------------------------------------------------------------------
function expeditionRefill(now=Date.now()){
 const next=new Date(now);next.setUTCHours(24,0,0,0);
 const left=Math.max(0,Math.ceil((next-now)/60000));
 return Math.floor(left/60)+'시간 '+left%60+'분';
}
function arsenalGradeOdds(t){
 return EXPEDITION_TIERS[t][2].slice(0,4).map((n,g)=>`<span style="color:${ARSENAL_GRADES[g].color}">${ARSENAL_GRADES[g].name} ${n}%</span>`).join('');
}
// The world map: ten regions on one painted continent. The first three are the live dungeons (indexes of
// ARSENAL_DUNGEONS); the rest are future regions shown as locked names. x/y are percent of the map art.
const EXPEDITION_MAP=[
 {d:0,x:41,y:84},{d:1,x:17,y:62},{d:2,x:88,y:82},
 {name:'독안개 늪',x:13,y:41},{name:'가라앉은 신전',x:88,y:47},{name:'모래 왕의 유적',x:46,y:52},
 {name:'자수정 숲',x:15,y:18},{name:'폭풍 첨탑',x:88,y:12},{name:'떠도는 섬',x:48,y:16},{name:'성운 균열',x:38,y:6}
];
let expeditionMapScroll=null,expeditionFocus=null;
// A tapped live region shows an enter button under its label; the enter button opens the entry window.
function expeditionMapPins(pick){
 return EXPEDITION_MAP.map(spot=>{
  const row=ARSENAL_DUNGEONS[spot.d],at=`left:${spot.x}%;top:${spot.y}%`;
  if(!row)return `<div class="xp-spot" style="${at}"><span class="xp-pin future" aria-label="${spot.name} 준비 중">${lockMark()}<b>${spot.name}</b><small>COMING SOON</small></span></div>`;
  const open=expeditionOpen(s,spot.d,0),on=open&&spot.d===expeditionFocus,cleared=arsenalOf().cleared[row.key]||0;
  return `<div class="xp-spot ${on?'on':''}" style="${at}"><button class="xp-pin ${on?'on':''} ${open?'':'locked'}" onclick="focusExpedition(${spot.d})" aria-expanded="${on}">${open?'':lockMark()}<b>${row.name}</b><small>${open?EXPEDITION_TIERS[Math.min(cleared,EXPEDITION_TIERS.length-1)][0]+' · '+NAMED_SETS[row.set].name:'STAGE '+row.stage}</small></button>
  ${on?`<button class="xp-go" onclick="openExpeditionEntry(${spot.d})">입장</button>`:''}</div>`;
 }).join('');
}
function expeditionScreenMarkup(){
 const book=arsenalOf(),stamina=arsenalStamina(book);
 return `<div class="xp-map">
 <div class="xp-view" onscroll="expeditionMapScroll=this.scrollTop" onclick="if(event.target.closest('.xp-spot'))return;expeditionFocus=null;renderScreen()"><div class="xp-stage"><img class="xp-art" src="./assets/arsenal/expedition/world-map.webp" alt="원정 세계 지도" draggable="false">${expeditionMapPins(expeditionPick)}</div></div>
 <div class="xp-head"><span class="xp-stamina"><img src="./assets/arsenal/expedition/stamina.webp" alt="">행동력 <b>${stamina}</b>/${EXPEDITION_STAMINA}</span><small>충전 ${expeditionRefill()}</small>${sectionHelpButton('dungeon/expedition',0)}
  <span class="xp-side">${expeditionAuto?`<button class="xp-auto-chip" onclick="toggleExpeditionAuto()" aria-label="반복 입장 끄기">반복 중</button>`:''}<button onclick="openMenu('expeditionLog')" aria-label="원정 기록"><img src="./assets/arsenal/expedition/log.webp" alt=""><small aria-hidden="true">기록</small></button><button onclick="openArsenalBag()" aria-label="무기 가방"><img src="./assets/arsenal/ui/bag-weapons.webp" alt=""><small aria-hidden="true">가방</small><em>${arsenalWeaponCount(book)}</em></button></span></div>
 </div>`;
}
// Keep the map where the player left it; the first visit opens at the bottom, where the live dungeons are.
function placeExpeditionMap(){
 const view=document.querySelector('#screenContent .xp-view');
 if(view)view.scrollTop=expeditionMapScroll??view.scrollHeight;
}
function focusExpedition(d){
 if(!Number.isInteger(d)||!ARSENAL_DUNGEONS[d])return;
 if(!expeditionOpen(s,d,0)){notice('STAGE '+ARSENAL_DUNGEONS[d].stage+' 클리어 시 열립니다');return}
 expeditionFocus=expeditionFocus===d?null:d;renderScreen();
}
function openExpeditionEntry(d){
 if(!expeditionOpen(s,d,0))return;
 if(expeditionPick.d!==d)expeditionPick={d,t:Math.min(EXPEDITION_TIERS.length-1,arsenalOf().cleared[ARSENAL_DUNGEONS[d].key]||0)};
 openMenu('expeditionEntry');
}
function pickExpedition(d,t){
 if(!Number.isInteger(d)||!ARSENAL_DUNGEONS[d])return;
 if(!expeditionOpen(s,d,0)){notice('STAGE '+ARSENAL_DUNGEONS[d].stage+' 클리어 시 열립니다');return}
 expeditionPick={d,t:t<0?Math.min(expeditionPick.t,arsenalOf().cleared[ARSENAL_DUNGEONS[d].key]||0):t};
 render();
}
function toggleExpeditionAuto(){
 expeditionAuto=!expeditionAuto;
 if(expeditionAuto&&!dungeonRun){dismissPopup();startExpedition()}
 if(view)render();
 if(activeScreen==='dungeon')renderScreen();
}
// One row like the other entry windows: label, needed power, current power.
function expeditionPowerStrip(needed){
 const factors=combatPowerFactors(),current=combatPower(power(),factors),required=combatPower(needed,factors);
 return `<div class="summary-strip dg-power xp-power ${Math.round(current)>=Math.round(required)?'power-ready':'power-low'}"><span>추천 전투력</span><b>${ratingText(required)}</b><span>현재 ${ratingText(current)}</span></div>`;
}
// The entry window, laid out like the other dungeon entry windows: name, scene, one line, facts, one wide button.
function expeditionEntryPopup(){
 const book=arsenalOf(),pick=expeditionPick;
 if(!expeditionOpen(s,pick.d,0))return '<p>입장할 원정지를 지도에서 골라 주세요.</p>';
 if(!expeditionOpen(s,pick.d,pick.t))pick.t=Math.min(pick.t,book.cleared[ARSENAL_DUNGEONS[pick.d].key]||0);
 const x=ARSENAL_DUNGEONS[pick.d],tier=EXPEDITION_TIERS[pick.t],pity=book.pity[x.key]||0,running=dungeonRun?.mode==='expedition';
 // The pictures of the run are fetched while the player reads this window (see materialEntryPopup).
 if(!running&&typeof actorMotion!=='undefined')actorMotion.warmEncounter({mode:'expedition',d:pick.d,t:pick.t,phases:[0,0,0,0,0]});
 const tiers=EXPEDITION_TIERS.map((row,t)=>{
  const open=expeditionOpen(s,pick.d,t);
  return `<button class="${t===pick.t?'active':''}" ${open?'':'disabled'} onclick="pickExpedition(${pick.d},${t})">${open?'':lockMark()}${row[0]}</button>`;
 }).join('');
 const block=running?'원정 중':expeditionBlock(pick.d,pick.t);
 const rewards=[[art('coin'),'골드'],['<img src="./assets/arsenal/ui/bag-weapons.webp" alt="">','무기 12%'],['<img src="./assets/arsenal/items/star-ingot.webp" alt="">','운철'],['<img src="./assets/arsenal/items/refine-stone.webp" alt="">','정제석'],['<img src="./assets/arsenal/items/crystal-fire.webp" alt="">','성흔 결정']]
  .map(([icon,name])=>`<span>${icon}<small>${name}</small></span>`).join('');
 return `<section class="mine-room dg-entry-popup xp-entry">
  <header><div><h2>${x.name}</h2><b>${NAMED_SETS[x.set].name} 세트</b></div></header>
  <div class="dg-scene xp-scene" style="--realm-preview:url('./assets/arsenal/expedition/${x.key}-card.webp')" aria-hidden="true"></div>
  <div class="mine-foot"><p>웨이브 3번·${x.elite}·${x.boss}를 쓰러뜨리면 보상을 받습니다.</p>
   <div class="filter-chips xp-tiers">${tiers}</div>
   ${expeditionPowerStrip(expeditionRecommended(pick.d,pick.t))}
   <div class="xp-facts"><span>무기 <b>${Math.round(EXPEDITION_WEAPON_CHANCE*100)}%</b></span><span>네임드 <b>${tier[3]}%</b></span><span>천장 <b>${pity}</b>/${EXPEDITION_PITY}</span></div>
   <div class="xp-odds">${arsenalGradeOdds(pick.t)}</div>
   <div class="action-row xp-actions">
    <button class="gold-button dg-go" ${block?'disabled':''} onclick="dismissPopup();startExpedition()">${block||'입장 · 행동력 '+tier[1]}</button>
    <button class="xp-auto ${expeditionAuto?'on':''}" aria-pressed="${expeditionAuto}" onclick="toggleExpeditionAuto()"><img src="./assets/arsenal/expedition/auto.webp" alt="">${expeditionAuto?'반복 끄기':'반복 입장'}</button>
   </div>
   <div class="dg-reward-notice"><strong>주요 보상</strong><div class="notice-items">${rewards}</div></div>
   <div class="dg-links"><button type="button" onclick="openMenu('expeditionLog')">원정 기록</button><button type="button" onclick="dismissPopup();openArsenalBag()">무기 가방</button></div>
  </div>
 </section>`;
}
EXTRA_POPUPS.expeditionEntry=['원정',expeditionEntryPopup];
dungeonScreen=actionLayer('dungeonScreen','arsenal-screens',dungeonScreen,prev=>function(){if(screenTab!=='expedition')return prev();requestAnimationFrame(placeExpeditionMap);return expeditionScreenMarkup()});

// Results and records --------------------------------------------------------------------------------------
function arsenalTile(item,action){
 const g=ARSENAL_GRADES[item.g],book=arsenalOf(),worn=arsenalWorn(book,item.id);
 const dots=(item.l||[]).map(([, ,c])=>`<i style="background:${STIGMA_COLORS[c][2]}"></i>`).join('');
 return `<button class="ar-tile ${item.ns?'named':''}" style="--grade:${g.color}" onclick="${action||`openMenu('arsenalItem','${item.id}')`}">
  <img src="${arsenalArt(item)}" alt="" loading="lazy"><b>${arsenalName(item)}</b><span class="ar-dots">${dots}</span>
  ${worn?'<em class="ar-worn">장착</em>':''}${item.lk?'<em class="ar-lock">'+lockMark()+'</em>':''}${item.plus?'<em class="ar-plus">+'+item.plus+'</em>':''}</button>`;
}
function expeditionResultPopup(){
 const r=expeditionLast;
 if(!r)return '<p>원정 기록이 없습니다.</p>';
 const x=ARSENAL_DUNGEONS[r.d],head=`<div class="xp-result-head ${r.win?'win':'lose'}"><b>${r.win?'원정 성공':'원정 실패'}</b><small>${x?.name||''} · ${EXPEDITION_TIERS[r.t]?.[0]||''}</small></div>`;
 if(!r.win||!r.loot)return head+'<p class="small">전투력을 올리거나 낮은 난이도로 다시 도전해 보세요.</p><div class="action-row"><button class="gold-button" onclick="dismissPopup()">확인</button></div>';
 const l=r.loot,items=l.items||[];
 const best=items.some(item=>item.ns)?'named':items.some(item=>item.g>=3)?'legend':'';
 return head+(best?`<div class="xp-flash ${best}"><img src="./assets/arsenal/fx/${best}-drop.webp" alt=""></div>`:'')+
  `<div class="xp-loot"><span>${art('coin')}골드 ${compact(l.gold)}</span><span>경험치 ${compact(l.xp)}</span><span><img src="./assets/arsenal/items/star-ingot.webp" alt="">운철 ${l.mats.ingot}</span><span><img src="./assets/arsenal/items/refine-stone.webp" alt="">정제석 ${l.mats.stone}</span><span><img src="./assets/arsenal/items/crystal-${l.mats.crystal}.webp" alt="">결정 1</span>${l.gear?`<span>${gearArt(l.gear)}${PARTS[l.gear.p]} ${RAR[l.gear.r]}</span>`:''}</div>`+
  (items.length?`<div class="ar-grid">${items.map(item=>arsenalTile(item)).join('')}</div>`:'<p class="small">이번 판에는 무기가 나오지 않았습니다.</p>')+
  (l.overflow?.length?`<p class="small">무기 가방이 가득 차 ${l.overflow.length}개를 자동 분해했습니다.</p>`:'')+
  `<div class="action-row"><button class="muted-button" onclick="dismissPopup()">닫기</button><button class="gold-button" onclick="dismissPopup();startExpedition(${r.d},${r.t})">다시 입장</button></div>`;
}
function expeditionLogPopup(){
 const book=arsenalOf();
 if(!book.log.length)return '<div class="empty-state">아직 원정 기록이 없습니다.</div>';
 return `<div class="xp-log">${book.log.map(e=>{
  const x=ARSENAL_DUNGEONS[e.d],names=(e.items||[]).map(id=>book.items[id]).filter(Boolean);
  return `<div class="${e.win?'win':'lose'}"><b>${x?.name||''} · ${EXPEDITION_TIERS[e.t]?.[0]||''}</b><span>${e.win?'성공 · 골드 '+compact(e.gold||0):'실패'}</span>${names.length?`<small>${names.map(item=>`<em style="color:${ARSENAL_GRADES[item.g].color}">${arsenalName(item)}</em>`).join(' ')}</small>`:''}</div>`;
 }).join('')}</div>`;
}

// Bag: weapons and named pieces ----------------------------------------------------------------------------
let bagArsenal=false,bagArsenalNext=false,arsenalFilter='all';
function openArsenalBag(){bagArsenalNext=true;openMenu('inventory')}
function arsenalBagKind(on){bagArsenal=!!on;render()}
function arsenalFilterSet(kind){if(['all','weapon','named'].includes(kind)){arsenalFilter=kind;render()}}
function arsenalMaterials(book){
 const m=book.mats,crystals=Object.values(m.crystal).reduce((n,x)=>n+x,0);
 return `<div class="ar-mats"><span><img src="./assets/arsenal/items/star-ingot.webp" alt="">운철 ${num(m.ingot)}</span><span><img src="./assets/arsenal/items/refine-stone.webp" alt="">정제석 ${num(m.stone)}</span><span><img src="./assets/arsenal/items/crystal-light.webp" alt="">결정 ${num(crystals)}</span><span><img src="./assets/arsenal/items/named-essence.webp" alt="">정수 ${num(m.essence)}</span></div>`;
}
function arsenalBagMarkup(){
 const book=arsenalOf(),{weapon,named}=arsenalEquipped(),order=(a,b)=>(b.ns?1:0)-(a.ns?1:0)||b.g-a.g||b.st-a.st||(b.at||0)-(a.at||0);
 const list=arsenalList(book).filter(item=>arsenalFilter==='all'||(arsenalFilter==='named'?!!item.ns:arsenalIsWeapon(item))).sort(order);
 const slots=[weapon,...[1,2,3,4,5,6].map(p=>named.find(item=>item.p===p))].map((item,p)=>item?arsenalTile(item):
  `<span class="ar-tile empty"><b>${ARSENAL_PARTS[p]}</b></span>`).join('');
 const spare=arsenalList(book).filter(item=>!item.lk&&!item.ns&&item.g<=1&&!arsenalWorn(book,item.id)).length;
 return `<div class="ar-head"><b>장착 중</b>${sectionHelpButton('popup/arsenal',0)}<small>${arsenalWeaponCount(book)} / ${ARSENAL_CAPACITY}</small></div><div class="ar-worn-row">${slots}</div>${arsenalMaterials(book)}
 <div class="filter-chips">${[['all','전체'],['weapon','무기'],['named','네임드']].map(([k,n])=>`<button class="${arsenalFilter===k?'active':''}" onclick="arsenalFilterSet('${k}')">${n}</button>`).join('')}</div>
 ${list.length?`<div class="ar-grid">${list.map(item=>arsenalTile(item)).join('')}</div>`:'<div class="empty-state">원정에서 얻은 무기가 여기에 모입니다.</div>'}
 ${spare?`<div class="action-row"><button class="muted-button" onclick="dismantleSpareArsenal()"><img src="./assets/arsenal/ui/dismantle.webp" alt="">일반·희귀 일괄 분해 (${spare})</button></div>`:''}`;
}
inventoryPopup=actionLayer('inventoryPopup','arsenal-screens',inventoryPopup,prev=>function(){
 const kinds=`<div class="bag-kinds" role="tablist"><button role="tab" class="${bagArsenal?'':'active'}" aria-selected="${!bagArsenal}" onclick="arsenalBagKind(false)">장비</button><button role="tab" class="${bagArsenal?'active':''}" aria-selected="${bagArsenal}" onclick="arsenalBagKind(true)">무기·네임드</button></div>`;
 return kinds+(bagArsenal?arsenalBagMarkup():prev());
});
openMenu=actionLayer('openMenu','arsenal-screens',openMenu,prev=>function(kind,arg){
 if(kind==='inventory'&&view!=='inventory'){bagArsenal=bagArsenalNext;bagArsenalNext=false}
 return prev(kind,arg);
});
function arsenalItemPopup(){
 const book=arsenalOf(),item=book.items[tab];
 if(!item)return '<div class="empty-state">분해되었거나 가방에 없는 무기입니다.</div>';
 const worn=arsenalWorn(book,item.id);
 const usable=!arsenalIsWeapon(item)||item.job===s.classId;
 const equipButton=worn?`<button class="muted-button" onclick="arsenalAct({op:'unequip',slot:${arsenalIsWeapon(item)?`'${item.job}'`:item.p}})">장착 해제</button>`:
  `<button class="gold-button" ${usable?'':'disabled'} onclick="arsenalAct({op:'equip',id:'${item.id}'})">${usable?'장착':'다른 직업 무기'}</button>`;
 return arsenalItemSheet(item)+`
 <p class="small">${item.mk?'제작 · '+item.mk+' · ':''}남은 거래 ${item.tr??5}회 · 분해 시 운철 ${ARSENAL_DISMANTLE[item.g][0]+(item.plus||0)} · 정제석 ${ARSENAL_DISMANTLE[item.g][1]}${item.ns?' · 정수 '+NAMED_ESSENCE_PER_DUPLICATE:''}</p>
 <div class="action-row">${equipButton}<button class="muted-button" onclick="arsenalAct({op:'lock',id:'${item.id}',on:${!item.lk}})">${item.lk?'잠금 해제':'잠금'}</button>
 <button class="muted-button" ${item.lk||worn?'disabled':''} onclick="dismantleArsenalItem('${item.id}')">분해</button></div>`;
}
// The item's face: picture, grade, stigma lines, resonance and set. Also shown for another player's item in the market.
function arsenalItemSheet(item){
 const g=ARSENAL_GRADES[item.g],spec=arsenalSpecialty(item),counts=stigmaColorCounts(item);
 const lines=(item.l||[]).map(line=>{const t=stigmaLineText(line);return `<li><img src="./assets/arsenal/stigma/stigma-${t.color[0]}.webp" alt="${t.color[1]}"><span>${t.label}</span><small style="color:${t.color[2]}">${t.color[1]}</small></li>`}).join('');
 const resonance=Object.entries(counts).filter(([,n])=>n>=2).map(([c,n])=>{const r=STIGMA_RESONANCE[c],name=STIGMA_COLORS.find(x=>x[0]===c)[1];
  return `<p class="ar-res"><img src="./assets/arsenal/stigma/resonance-${c}.webp" alt="">${name} ${n}줄 · ${r.two[2]}${n>=3?' · <b>공명</b> '+r.three:''}</p>`}).join('');
 let named='';
 if(item.ns){
  const set=NAMED_SETS[item.ns],own=arsenalIsWeapon(item)?set.weapons[item.job]:set.parts[item.p],count=arsenalEffects().sets[item.ns]||0;
  named=`<div class="ar-named"><b>${set.name} 세트 ${count}/7</b><p>${own[2]}</p>${set.bonus.map(([, ,text],i)=>`<p class="${count>=[2,4,7][i]?'on':''}">${[2,4,7][i]}부위 · ${text}</p>`).join('')}</div>`;
 }
 return `<div class="ar-hero" style="--grade:${g.color}"><img src="${arsenalArt(item)}" alt=""><div><b>${arsenalName(item)}</b><small>${item.ns?'네임드 · ':''}${g.name} · ${ARSENAL_PARTS[arsenalIsWeapon(item)?0:item.p]}${item.plus?' · +'+item.plus:''}</small>
  <small><img class="ar-ring" src="./assets/arsenal/stigma/ring-${STIGMA_TIERS[item.st][1]}.webp" alt="">성흔 ${STIGMA_TIERS[item.st][0]}</small></div></div>
 ${spec?`<p class="ar-spec">${ARSENAL_SPECIALTY[spec.key][0]} <b>+${spec.value}${ARSENAL_SPECIALTY[spec.key][1]}</b>${arsenalIsWeapon(item)?' · 무기 공격력 ×'+g.mult:''}</p>`:''}
 <ul class="ar-lines">${lines}</ul>${resonance}${named}`;
}
function arsenalAct(input){
 return arsenalSend(input).then(result=>{if(result){render();paint()}return result});
}
function dismantleArsenalItem(id){
 const item=arsenalOf().items[id];if(!item)return;
 if((item.g>=3||item.ns)&&!confirm(arsenalName(item)+'을(를) 분해할까요?'))return;
 arsenalAct({op:'dismantle',ids:[id]}).then(result=>{if(result){notice('분해 완료 · 운철 '+result.gained.ingot+' · 정제석 '+result.gained.stone);if(view==='arsenalItem')dismissPopup()}});
}
function dismantleSpareArsenal(){
 const book=arsenalOf(),ids=arsenalList(book).filter(item=>!item.lk&&!item.ns&&item.g<=1&&!arsenalWorn(book,item.id)).map(item=>item.id).slice(0,50);
 if(!ids.length)return;
 arsenalAct({op:'dismantle',ids}).then(result=>{if(result)notice(result.count+'개 분해 · 운철 '+result.gained.ingot+' · 정제석 '+result.gained.stone)});
}
EXTRA_POPUPS.expeditionResult=['원정 결과',expeditionResultPopup];
EXTRA_POPUPS.expeditionLog=['원정 기록',expeditionLogPopup];
// market-screens.js adds the market buttons as a layer, so call the current arsenalItemPopup at open time.
EXTRA_POPUPS.arsenalItem=['무기 상세',()=>arsenalItemPopup()];
