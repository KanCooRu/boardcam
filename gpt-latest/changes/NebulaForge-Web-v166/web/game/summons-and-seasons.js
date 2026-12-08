/* Permanent five-rank summons and a separate, fixed-date event wardrobe. */
'use strict';
const ROYAL_THEME='천공 불사조',ROYAL_SKIN_PITY=500,ROYAL_TITLE_PITY=300;
// Set this shared start timestamp when the official launch is announced, never on first login.
const PHOENIX_EVENT={id:'phoenix-202611',start:null,duration:30*86400000,get end(){return this.start===null?null:this.start+this.duration},get period(){return this.start===null?'정식 출시 후 30일 · 현재 기간 미진행':'정식 출시일부터 30일'}};
const SEASON_TWO_ID='eclipse-court', SEASON_TWO_THEME='월식의 궁정';
const SEASON_OUTFIT_NAMES={warrior:'월식의 검왕',shadow:'흑월의 밀사',paladin:'월륜의 수호자',mage:'일식의 점성술사',archer:'그믐의 별사수'};
function activeOutfitEventId(now=Date.now()){
 return PHOENIX_EVENT.end!==null && now>=PHOENIX_EVENT.end ? SEASON_TWO_ID : PHOENIX_EVENT.id;
}
function seasonTwoArt(job,kind){return './assets/season-outfits/'+job+'-'+kind+'.webp?v='+(job==='archer'?142:134)}
const ROYAL_SLOTS=[
 {id:'outfit',kind:'eventSkin',weight:10},
 {id:'forgeGuard',kind:'resource',name:'파괴 방지권',reward:{forgeGuards:1},weight:200},
 {id:'gems',kind:'resource',name:'다이아',reward:{gems:500},weight:1800},
 {id:'ore',kind:'resource',name:'성운석',reward:{ore:100},weight:1975},
 {id:'stones',kind:'resource',name:'강화석',reward:{stones:300},weight:1800},
 {id:'shards',kind:'resource',name:'스킬 조각',reward:{shards:100},weight:1400},
 {id:'fate',kind:'title',name:'운명의 별',title:'roulette-fate',weight:100},
 {id:'relicShards',kind:'resource',name:'유물 조각',reward:{relicShards:50},weight:1000},
 {id:'summonTickets',kind:'resource',name:'소환권',reward:{summonTickets:30},weight:800},
 {id:'gold',kind:'resource',name:'골드',reward:{gold:50000},weight:500},
 {id:'starIron',kind:'resource',name:'별철',reward:{starIron:30},weight:400}
];
// Remove basic outfits and retain the old non-basic relative weights.
COSTUME_RATES.splice(0,COSTUME_RATES.length,0,60,30,8,1.8,.2);
const HOLD_BASE=[.01,.015,.03,.05,.08,.20];
function royalEventActive(now=Date.now()){
 const start=PHOENIX_EVENT.start;
 return start===null||now>=start&&now<start+2*PHOENIX_EVENT.duration;
}
function royalEventState(a=s,id=activeOutfitEventId()){return a?.costumeEvents?.[id]}
function royalClassState(a=s,job=a?.classId,id=activeOutfitEventId()){return royalEventState(a,id)?.classes[job]}
function eventSkinOwned(a=s,job=a?.classId,id=activeOutfitEventId()){return royalClassState(a,job,id)?.owned===true}
function eventSkinEquipped(job=s?.classId){return !!wornEventId(job)}
function outfitRigRank(){const id=wornEventId();return id===SEASON_TWO_ID?'season2':id?'event':s.wear%OUTFIT_STRIDE}
function eventCostumeName(id=s.classId,season=activeOutfitEventId()){return season===SEASON_TWO_ID?SEASON_OUTFIT_NAMES[id]||SEASON_TWO_THEME:ROYAL_THEME+' · '+CLASSES[Math.max(0,classIndex(id))].name}
function eventCostumeSprite(id=s.classId,extra=''){
 const c=CLASSES[Math.max(0,classIndex(id))];
 return `<div class="class-sprite paperdoll costume-sprite event-costume-sprite ${extra}" data-event-profession="${c.id}" style="--class-atlas:var(--royal-${c.id});--atlas-size:400% 500%;--rank-y:100%;--sprite-scale:1;${displayFootStyle(c.id,6)}" role="img" aria-label="${eventCostumeName(c.id,PHOENIX_EVENT.id)} 이벤트 스킨"></div>`;
}
function wornCostumeSprite(extra=''){return eventSkinEquipped()?eventCostumeSprite(s.classId,extra,wornEventId()):costumeSprite(s.wear,extra)}
function wornCostumeName(){return eventSkinEquipped()?eventCostumeName(s.classId,wornEventId()):COSTUME_NAMES[s.wear]}
function oldCostumeEffect(a){
 let total=CLASSES.filter((_,i)=>[1,2,3].every(r=>a.costumes.includes(i*OUTFIT_STRIDE+r))).length*.01;
 for(const i of a.costumes){const r=i%OUTFIT_STRIDE,lv=a.costumeLevels[i]||1;total+=[.01,.03,.06,.12,.16,.2][r]+(lv-1)*[.005,.0125,.0225,.045,.06,.08][r]}
 return Math.min(.2,total);
}
function normalizeRoyalRoulette(a,raw={}){
 const modern=raw.rouletteVersion>=2,priorEvent=raw.rouletteVersion===1;
 const prev=recordMap(recordMap(raw.costumeEvents)[PHOENIX_EVENT.id]),levels=recordMap(prev.levels);
 const separate=Number(raw.rouletteVersion)>=4;
 const count=(n,cap=Number.MAX_SAFE_INTEGER)=>Math.floor(bounded(n,0,cap));
 const oldRolls=count(modern?prev.rolls:priorEvent?raw.rolls:0);
 const oldPity=count(modern?prev.pity:priorEvent?raw.rouletteSkinPity:0,ROYAL_SKIN_PITY-1);
 const oldOwner=modern&&prev.owned===true||CLASSES.some(c=>count(levels[c.id])>0||priorEvent&&a.costumes.includes(classIndex(c.id)*6+5));
 let legacyEventLevel=0;
 a.royalTitlePity=count(separate?raw.royalTitlePity:oldRolls,ROYAL_TITLE_PITY-1);
 a.eventWear={};a.costumeEvents={};
 for(const id of [PHOENIX_EVENT.id,SEASON_TWO_ID]){
  const prior=recordMap(raw.costumeEvents?.[id]),classes={};
  for(const c of CLASSES){
   const saved=recordMap(prior.classes?.[c.id]);
   const legacy=!separate&&id===PHOENIX_EVENT.id,carry=legacy&&c.id===a.classId;
   const owned=separate?saved.owned===true:legacy&&oldOwner;
   classes[c.id]={owned,rolls:count(separate?saved.rolls:carry?oldRolls:0),
    pity:count(separate?saved.pity:carry?oldPity:0,ROYAL_SKIN_PITY-1)};
   const regular=classIndex(c.id)*6+5;
   const woreLegacy=legacy&&priorEvent&&(raw.classLoadouts?.[c.id]?.wear===regular||raw.classId===c.id&&raw.wear===regular);
   if(owned&&(raw.eventWear?.[c.id]===id||woreLegacy))a.eventWear[c.id]=id;
   if(legacy)legacyEventLevel=Math.max(legacyEventLevel,count(levels[c.id],5),woreLegacy?1:0);
  }
  a.costumeEvents[id]={missions:normalizeWheelJournal(prior.missions),rolls:count(separate?prior.rolls:id===PHOENIX_EVENT.id?oldRolls:0),classes};
 }
 a.normalCostumeRolls=Math.floor(bounded(modern?raw.normalCostumeRolls:raw.rolls));
 a.costumeLegacyFloor=bounded(raw.costumeLegacyFloor,0,.6);
 if(raw.costumeStatsVersion!==1){
  // Freeze previously earned effects once; legacy levels never remain active or grow.
  const legacySteps=[0,.0025,.005,.0075,.01,.025];
  const ranks=CLASS_RANKS.map((_,rank)=>Math.max(rank===5?legacyEventLevel:0,...a.costumes.filter(i=>i%OUTFIT_STRIDE===rank).map(i=>a.costumeLevels?.[i]||1)));
  const previous=raw.rouletteVersion?ranks.reduce((sum,level,rank)=>sum+(level?HOLD_BASE[rank]+(level-1)*legacySteps[rank]:0),0)+(ranks.slice(1).every(Boolean)?.01:0):oldCostumeEffect(a);
  a.costumeLegacyFloor=Math.min(.6,Math.max(a.costumeLegacyFloor,previous));
 }
 a.costumeStatsVersion=1;a.rouletteVersion=4;delete a.costumeLevels;delete a.rouletteSkinPity;return a;
}
const royalStarter=starter,royalMigrate=migrate;
starter=function(){return normalizeRoyalRoulette(royalStarter(),{rouletteVersion:4,costumeStatsVersion:1,normalCostumeRolls:0,costumeLegacyFloor:0})};
migrate=function(data){return normalizeRoyalRoulette(royalMigrate(data),data||{})};
function royalDrawPool(state=s,season=activeOutfitEventId()){
 const job=state.classId;
 const slots=ROYAL_SLOTS.map(slot=>{
  if(slot.kind==='eventSkin'){
   const row={event:true,job,season},owned=eventSkinOwned(state,job,season);
   return {...slot,name:eventCostumeName(job,season),owned,closed:owned&&skinCopies(row,state)>=copiesToFinish(row,skinRowLevel(row,state))};
  }
  const owned=slot.kind==='title'&&titleOwned(slot.title,state);return {...slot,owned,closed:owned};
 });
 const resources=slots.reduce((sum,slot)=>sum+(slot.kind==='resource'?slot.weight:0),0);
 const closedWeight=slots.reduce((sum,slot)=>sum+(slot.closed?slot.weight:0),0);
 return slots.map(slot=>({...slot,drawWeight:slot.closed?0:slot.kind==='resource'?slot.weight*(1+closedWeight/resources):slot.weight}));
}
const ROYAL_LIMITS={eventSkin:ROYAL_SKIN_PITY,title:ROYAL_TITLE_PITY};
const ROYAL_LABELS={eventSkin:'한정 스킨',title:'전용 칭호'};
function royalPityFor(kind,progress=royalClassState(),state=s){
 if(kind==='eventSkin')return progress?.pity||0;
 return kind==='title'?state.royalTitlePity||0:0;
}
function royalDue(pool,state=s,progress=royalClassState(state)){
 return pool.filter(slot=>!slot.closed&&ROYAL_LIMITS[slot.kind]&&royalPityFor(slot.kind,progress,state)>=ROYAL_LIMITS[slot.kind]-1);
}
function royalDrawWeightTotal(pool){return pool.reduce((sum,slot)=>sum+slot.drawWeight,0)}
function royalPick(random,pool){
 const point=Math.max(0,Math.min(1,random))*royalDrawWeightTotal(pool);
 let total=0;
 return pool.find(slot=>{total+=slot.drawWeight;return point<total})||pool.filter(slot=>slot.drawWeight>0).at(-1);
}
function royalSlotArt(slot,job=s.classId){
 if(slot.kind==='eventSkin')return eventCostumeSprite(job,'royal-skin-icon',slot.season||activeOutfitEventId());
 if(slot.kind==='title')return titleEmblem();
 return art(RESOURCE_ART[Object.keys(slot.reward)[0]]);
}
function royalSlotDetail(slot){
 return ROYAL_LABELS[slot.kind]||num(Object.values(slot.reward)[0])+(slot.id==='forgeGuard'?'장':'개');
}
function addEventCostume(profession,state=s,season=activeOutfitEventId()){
 const progress=royalClassState(state,profession,season);
 if(!progress)return false;
 if(progress.owned)return addSkinCopy({event:true,job:profession,season},state);
 progress.owned=true;progress.pity=0;return CLASSES[classIndex(profession)].name+' 한정 스킨 획득';
}
function applyCostumeWear(update){if(!guardFeature('costume'))return false;const hpRatio=Math.max(0,Math.min(1,heroCurrentHp/health()));update();heroCurrentHp=health()*hpRatio;paint();save();return true}
function wearEventSkin(id=activeOutfitEventId()){
 if(!s.classId||![PHOENIX_EVENT.id,SEASON_TWO_ID].includes(id)||!eventSkinOwned(s,s.classId,id))return false;
 return applyCostumeWear(()=>{s.eventWear[s.classId]=id;selectedCostume='event:'+id});
}
wear=function(i){if(!s.classId||!s.costumes.includes(i)||!classOutfitIds().includes(i))return false;return applyCostumeWear(()=>{delete s.eventWear[s.classId];selectedCostume=i;s.wear=i;rememberClass()})};
const standardHeroPaint=paintHeroCostume;
paintHeroCostume=function(){standardHeroPaint();const hero=$('heroActor');if(!hero)return;if(!eventSkinEquipped()){delete hero.dataset.eventSkin;return}hero.dataset.eventSkin=wornEventId();hero.style.setProperty('--class-atlas','var(--royal-'+s.classId+')');hero.style.setProperty('--atlas-size','400% 500%');hero.style.setProperty('--rank-y','100%');hero.style.setProperty('--sprite-scale',1);$('battle').style.setProperty('--hero-health-height',({warrior:33.199,shadow:33.566,paladin:33.444,mage:34.3,archer:32.587}[s.classId])+'cqw');hero.setAttribute('aria-label',eventCostumeName(s.classId,wornEventId()))};
function rollRoyalEvent(n,useCoin=false){return executeGameDraw('eventCostume',n,useCoin)}
function spinRoyalEvent(n,useCoin=false){return beginResultAction({kind:'eventCostume',n,ticket:useCoin})}
costumeResult=function(){return atelierReceipt()};
EXTRA_POPUPS.costumeResult=['룰렛 결과',costumeResult];
function costumePercent(value){return Math.round(value*100)+'%'}
function skinFrame(grade){
 return `<i class="skin-frame" data-skin-grade="${grade}" aria-hidden="true"></i>`;
}
function skinRewardFrame(reward){
 if(reward.kind==='eventSkin')return skinFrame('event');
 return reward.kind==='skin'?skinFrame(COSTUME_TIERS[reward.i]):'';
}
selectCostume=function(key){if(!wardrobeRows().some(r=>r.key===key))return false;selectedCostume=key;renderScreen(false);return true};
changeCostume=function(d){if(d!==-1&&d!==1)return false;const rows=wardrobeRows(),i=rows.findIndex(r=>r.key===selectedCostume);return selectCostume(rows[(Math.max(0,i)+d+rows.length)%rows.length].key)};
const unifiedWardrobeNavigate=navigate;
navigate=function(page,sub){const result=unifiedWardrobeNavigate(page,sub);if(page==='character'&&sub==='costume'&&eventSkinEquipped()){selectedCostume='event:'+wornEventId();renderScreen(false)}return result};
costumeScreen=function(){
 const c=currentClass(),rows=wardrobeRows();let selected=rows.find(r=>r.key===selectedCostume);
 if(!selected){selected=rows.find(r=>r.worn)||rows[0];selectedCostume=selected.key}
 const ownedCount=s.costumes.length+CLASSES.reduce((n,c)=>n+[PHOENIX_EVENT.id,SEASON_TWO_ID].filter(e=>eventSkinOwned(s,c.id,e)).length,0);
 return `<div class="wardrobe-heading"><span>${c.name}의 스킨 목록 · ${rows.filter(r=>r.owned).length} / ${rows.length}</span><button onclick="navigate('character','class')">직업 정보 <ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></button></div><div class="wardrobe-stage tier-${selected.tier}">${skinFrame(selected.event?'event':selected.tier)}<div class="wardrobe-stars"></div><div class="wardrobe-pedestal"></div>${selected.image}<button class="wardrobe-prev" onclick="changeCostume(-1)" aria-label="이전 스킨"><ui-mark data-shape=chevron-left aria-hidden=true></ui-mark></button><button class="wardrobe-next" onclick="changeCostume(1)" aria-label="다음 스킨"><ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></button></div><div class="wardrobe-title"><span class="wardrobe-rarity">${selected.rank}${selected.upcoming?'':' · '+(selected.worn?'착용 중':selected.owned?'보유':'미보유 미리보기')}</span><h2>${selected.name}</h2>${skinStars(selected)}<p>${c.role}</p>${selected.event?'<small>시즌 한정 · 영구 보유</small>':''}</div><button class="costume-stat-link" onclick="openMenu('costumeDetail','${selected.key}')" aria-label="${selected.name} ${selected.owned?'강화 및 능력치':'상세 능력치'}"><span><small>${selected.owned?(skinCosts(selected).length?'강화 및 능력치':'능력치'):'착용 효과'}</small><b>${outfitEffectText(rowWearStats(selected))}</b></span>${skinReadyBadge(selected)}<strong aria-hidden="true"><ui-mark data-shape=info aria-hidden=true></ui-mark></strong></button><div class="action-row">${button(selected.worn?'<ui-mark data-shape=check aria-hidden=true></ui-mark> 착용 중':selected.owned?'이 스킨 착용':'미보유',selected.action,!selected.owned||selected.worn)}${selected.upcoming?'':button(selected.event?(selected.season===activeOutfitEventId()?'이벤트 룰렛':'지난 시즌'):'스킨 룰렛',selected.event?"openMenu('royalEvent')":"navigate('shop','costumes')",selected.event&&selected.season!==activeOutfitEventId(),true)}</div><div class="wardrobe-grid class-wardrobe unified-wardrobe">${rows.map(r=>`<button class="wardrobe-card ${r.key===selected.key?'selected':''} ${r.worn?'worn':''} ${r.owned?'owned':'unowned'} ${r.event?'wardrobe-event-card':''}" onclick="selectCostume(${typeof r.key==='number'?r.key:`'${r.key}'`})" aria-pressed="${r.key===selected.key}" aria-label="${r.name} · ${r.rank}${r.upcoming?'':' · '+(r.worn?'착용 중':r.owned?'보유':'미보유')}">${skinFrame(r.event?'event':r.tier)}${r.event?'<em class="wardrobe-event-tag">한정</em>':''}${r.image}<strong>${r.name}</strong><small>${r.rank}${r.upcoming||r.owned?'':' · 미보유'}</small>${skinStars(r)}${skinReadyBadge(r)}</button>`).join('')}</div><div class="wardrobe-collection"><span>모든 직업 스킨 <b>${ownedCount} / 40</b></span></div><p class="small">상시 스킨은 상시 룰렛, 이벤트 스킨은 한정 룰렛에서 획득합니다.</p>${costumeHoldingUI()}`;
};
