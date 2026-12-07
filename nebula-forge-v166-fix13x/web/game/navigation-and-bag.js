'use strict';
let activeScreen='home',screenTab='equipment',popupStack=[],screenFilter='전체',selectedCostume=0,inventoryPart=-1;
const SCREEN_META={home:['모험','MOONLIT EXPEDITION','equipment'],character:['캐릭터','STARBOUND KNIGHT','growthEmblem'],forge:['모루','CELESTIAL FORGE','forgeIcon'],skills:['스킬','ARCANE ARTS','skills'],dungeon:['던전','ANCIENT SANCTUARIES','dungeon'],shop:['상점','STARLIGHT EXCHANGE','shop']};
// Every screen's tab row, in order. This is the only place tabs are listed: content files must not push, splice or rename
// entries (the final row used to depend on which file loaded last). A locked tab is still listed; featureForScreen() locks it.
// The world map is the home stage button's popup (openMenu('worldMap')), so the dungeon screen has no map tab.
const SCREEN_TABS={
 character:[['growth','능력'],['equipment','장비'],['class','직업'],['relics','유물'],['pets','동료'],['costume','스킨'],['collection','도감'],['constellation','성좌']],
 skills:[],
 // Forge tabs say what they make: the anvil and the masterwork recipes make armour, Bron makes weapons.
 forge:[['craft','방어구 제작'],['weapon','무기 대장간'],['masterwork','명장 방어구']],
 dungeon:[['challenges','던전'],['expedition','원정'],['content','도전'],['records','기록'],['minigames','미니게임']],
 shop:[['diamonds','다이아'],['exchange','교환'],['summon','소환'],['costumes','스킨'],['packages','패키지']],
 content:[]
};
Object.values(SCREEN_TABS).forEach(row=>{row.forEach(Object.freeze);Object.freeze(row)});Object.freeze(SCREEN_TABS);
const SHORTCUTS={growth:['character','growth'],equipment:['character','equipment'],relics:['character','relics'],costume:['character','costume'],collection:['character','collection'],forge:['forge','craft'],skills:['skills','library'],dungeon:['dungeon','challenges'],shop:['shop','exchange']};
function featureForDungeon(key){
 return ['mine','explore','rush','trial'].includes(key)?key:'material';
}
function featureForScreen(page,sub){
 if(page==='dungeon')return featureForDungeon(sub);
 if(page==='content')return 'haven';
 if(page==='character'&&['relics','pets','costume','collection'].includes(sub))return sub;
 if(page==='shop'&&sub==='costumes')return 'costume';
 if(page==='shop'&&sub==='pass')return 'pass';
 return '';
}
const MENU_FEATURES={
 attendance:'attendance',relicDetail:'relics',pass:'pass',passExchange:'pass',event:'event',
 petDetail:'pets',petRates:'pets',petSummonResult:'pets',costumeDetail:'costume',
 normalSkin:'costume',normalCostumeRates:'costume',collectionPart:'collection',collectionItem:'collection',
 mineExit:'mine',ranking:'ranking',guildMember:'guild',guildNotice:'guild',
 guildLeave:'guild',havenShop:'havenShop',wbRanks:'worldBoss',wbRewards:'worldBoss',
 raidComing:'partyRaid',partyRaidHelp:'partyRaid',royalEvent:'roulette',royalRates:'roulette',
 royalSlot:'roulette',wheelMissions:'roulette',dungeonResult:'material',
 arenaFoes:'arena',arenaLog:'arena',arenaPreset:'arena',arenaHelp:'arena'
};
function featureForMenu(kind,arg){
 if(kind==='trialRanking'||kind==='trialWeekReward')return 'trial';
 if(Object.hasOwn(SHORTCUTS,kind))return featureForScreen(...SHORTCUTS[kind]);
 if(kind==='online')return featureForHavenPlace(arg)||'guild';
 if(kind==='onlineResult')return featureForHavenPlace(s.onlineTest?.lastResult?.kind)||'haven';
 if(kind==='dungeonGuide')return featureForDungeon(arg);
 if(kind==='challengeResult')return featureForDungeon(challengeResult?.mode);
 if(kind==='summonRitual'){
  if(summonRitualKind==='eventCostume')return 'roulette';
  if(summonRitualKind==='costume')return 'costume';
  if(summonRitualKind==='pet')return 'pets';
 }
 if(kind==='costumeResult')return costumeResults[0]?.source==='event'?'roulette':'costume';
 return Object.hasOwn(MENU_FEATURES,kind)?MENU_FEATURES[kind]:'';
}
const SKILL_TYPES=['무속성','무속성','무속성','무속성','화염','화염','화염','냉기','냉기','신성','신성','암흑','암흑'];
function buildNavigation(){activeScreen='home';screenTab='equipment';popupStack=[];$('bottomNav').innerHTML=PRIMARY_NAV.map(k=>{const [label]=SCREEN_META[k];return `<button onclick="navTap('${k}')" data-screen="${k}" aria-label="${label}" ${k==='home'?'class="active" aria-current="page"':''}>${catalogIcon('small-'+k)}<strong>${label}</strong>${rewardDot('nav:'+k)}</button>`}).join('');
 const shortcuts=[['attendance','출석','attendance'],['notices','공지','quests'],['offline','오프라인 보상','offlineChest'],['royalEvent','이벤트 룰렛','rouletteCoin']];
 $('sideNav').innerHTML=shortcuts.map(([key,label,icon])=>{
  const attributes=key==='offline'?' id="offlineRewardButton" class="offline-shortcut"':key==='royalEvent'?' id="royalEventButton" class="event-wheel-shortcut" aria-label="이벤트 룰렛"':'';
  const action=key==='notices'?'openGameNotices()':`openMenu('${key}')`;
  const indicator=key==='attendance'?'<i class="dot" id="attendanceDot"></i>':key==='offline'?'<time id="offlineRewardTimer">00:00:00</time><i class="dot" id="offlineRewardDot" hidden></i>':key==='notices'||key==='royalEvent'?rewardDot(key):'';
  const face=key==='royalEvent'
   ? `<span class="roulette-medallion" aria-hidden="true"><img class="roulette-face" src="${catalogPath(icon)}" alt=""></span>`
   : art(icon);
  return `<button type="button"${attributes} onclick="${action}">${face}<small>${label}</small>${indicator}</button>`;
 }).join('');s.forgeBoosts=s.forgeBoosts||0;s.dungeonWins=s.dungeonWins||[0,0,0];selectedCostume=s.wear;hydrateArt()}
function navTap(page){if(dungeonRun||mineScene.focused())return;if(activeScreen===page&&page!=='home'){navigate('home');return}navigate(page)}
function forgeHammerLocked(){return typeof forgeStrikeLocked==='function'&&forgeStrikeLocked()}
function navigate(page,sub){if(forgeHammerLocked())return;if(dungeonRun&&page!=='home'||mineScene.focused()&&(page!=='dungeon'||sub!=='mine'))return;if(page==='skills'&&sub==='summon')return openShopSummons('skill');if(!SCREEN_META[page])return;if(page==='forge'&&sub==='records')sub='craft';if(page==='content'&&!['town','online'].includes(sub))sub='town';if(page==='dungeon'&&['rebirth','tower'].includes(sub))sub='content';dismissPopup();activeScreen=page;screenTab=sub||SCREEN_TABS[page]?.[0]?.[0]||'';screenFilter='전체';inventoryPart=-1;$('featureScreen').hidden=page==='home';$('screenBackdrop').hidden=page==='home';setPopupInert(false);updateNav();if(page!=='home'){renderScreen(false);$('screenContent').scrollTop=0;}hydrateArt()}
function updateNav(){document.querySelectorAll('#bottomNav button').forEach(b=>{const on=b.dataset.screen===activeScreen;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})}
function switchScreenTab(t){if(mineScene.focused()&&t!=='mine')return;if(activeScreen==='skills'&&t==='summon')return openShopSummons('skill');if(activeScreen==='forge'&&t==='records')t='craft';if(activeScreen==='content'&&!['town','online'].includes(t))t='town';if(activeScreen==='dungeon'&&['rebirth','tower'].includes(t))t='content';screenTab=t;screenFilter='전체';renderScreen(false);$('screenContent').scrollTop=0}
function openMenu(kind,arg){
 if(forgeHammerLocked()&&kind!==view)return false;
 if(kind==='towerRanking'||kind==='dungeonGuide'&&arg==='tower')return false;
 if(dungeonRun?.mode==='trial'&&dungeonRun.choosing&&!['trialChoice','dungeonExit'].includes(kind))return false;
 if(kind==='trialChoice'&&(!dungeonRun?.choosing||dungeonRun.mode!=='trial'))return false;
 const place=kind==='online'?(arg||'guild'):kind==='raidComing'?'raidComing':null;
 if(place&&!canOpenHaven(place))return false;
 if(!TEST_TOOLS_ENABLED && ['gm','testSounds','testDiagnostics'].includes(kind))return false;delete $('content').dataset.disclosureView;if(SHORTCUTS[kind]){navigate(...SHORTCUTS[kind]);return}if(view&&$('overlay').classList.contains('show'))popupStack.push({view,tab,scroll:$('content').scrollTop});if(kind==='ranking')rankBoard.invalidate();lastFocused=document.activeElement;view=kind;tab=arg===undefined?'':String(arg);$('overlay').classList.add('show');$('content').scrollTop=0;setPopupInert(true);setTrialChoiceHeader(kind==='trialChoice');render();setTimeout(()=>focusPopupControl(kind),10)}
function setPopupInert(on){
 for(const [el,hidden] of [[$('testRibbon'),on],[$('bottomNav'),on],[document.querySelector('.top'),on],[$('featureScreen'),on||activeScreen==='home'],[$('homeScreen'),on||activeScreen!=='home']]){
  el.inert=hidden;
  if(hidden)el.setAttribute('aria-hidden','true');else el.removeAttribute('aria-hidden');
 }
}
function setTrialChoiceHeader(choosing){
 const overlay=$('overlay');
 if(!choosing&&overlay.dataset.trialChoice!=='true')return;
 if(choosing)overlay.dataset.trialChoice='true';else delete overlay.dataset.trialChoice;
 overlay.querySelectorAll('.dialoghead > button').forEach(control=>{control.disabled=choosing});
}
function focusPopupControl(kind){
 if(view!==kind)return;
 if(kind==='trialChoice')$('trialBuffFirst')?.focus();
 else document.querySelector('.close-button')?.focus();
}
function keepTrialDialog(){
 if(dungeonRun?.mode!=='trial')return false;
 if(view==='dungeonExit'&&dungeonExitTarget===dungeonRun){cancelTrialExit();return true}
 return view==='trialChoice'&&dungeonRun.choosing;
}
function forgeHoldsPopup(){return typeof refuseForgeClose==='function'&&refuseForgeClose()}
function dismissPopup(){if(keepTrialDialog()||forgeHoldsPopup())return false;setTrialChoiceHeader(false);const wasOpen=$('overlay').classList.contains('show');view='';tab='';popupStack=[];$('overlay').classList.remove('show');setPopupInert(false);if(wasOpen&&activeScreen!=='home'){// Recreate the scroll layer after inert: Chromium can retain its old hit-test state after a modal repaint.
const old=$('screenContent'),scroll=old.scrollTop,fresh=old.cloneNode(false);old.getAnimations?.().forEach(a=>a.cancel());old.replaceWith(fresh);renderScreen(false);fresh.scrollTop=scroll}}
// A popup opened on top of another one (a record, a term, a rate table, an item): X puts the reader back on the
// popup underneath, the same as tapping outside; only the last one closes everything. This holds for every popup,
// so a new one cannot forget to be listed. (NOTE_POPUPS stays as an empty set for older callers that add to it.)
const NOTE_POPUPS=new Set();
function closeFromX(){return popupStack.length?closeMenu():dismissPopup()}
function closeMenu(){
 if(keepTrialDialog()||forgeHoldsPopup())return false;
 while(view&&popupStack.length){
  const prev=popupStack.pop();
  if(!featureOpen(featureForMenu(prev.view,prev.tab)))continue;
  view=prev.view;tab=prev.tab;render();$('content').scrollTop=prev.scroll;return;
 }
 if(view){
  dismissPopup();
  if(!featureOpen(featureForScreen(activeScreen,screenTab)))navigate('home');
  else if(lastFocused?.isConnected)lastFocused.focus();
  return;
 }
 if(activeScreen!=='home')navigate('home');
}
function paint(){if(!s)return;for(const k of ['gold','gems','ore'])$(k).textContent=compact(s[k]);$('level').textContent='Lv.'+s.level+' '+(s.nickname||'성운기사');$('power').textContent='전투력 '+ratingText(combatPower());$('xpFill').style.width=Math.min(100,s.xp/(playerXpGoal())*100)+'%';$('vipLabel').textContent='VIP '+vipLevel();$('mailDot').hidden=!!s.mailClaimed;$('auto').classList.toggle('off',!s.auto);paintBattleSwitch('auto','자동 전투',s.auto);$('autoBoss').classList.toggle('off',!s.autoBoss);paintBattleSwitch('autoBoss','보스 도전',s.autoBoss);$('speed').textContent='×'+s.speed;$('battle').classList.toggle('off',!s.auto);document.body.classList.toggle('low-motion',!s.effects);paintHeroCostume();paintBattle();paintSkillButtons();paintDashboard();if(activeScreen!=='home')renderScreen();if(view)render();hydrateArt()}
function paintDashboard(){updateAdventureUnlocks();const q=Q[s.quest],[v,max]=questProgress(s.quest),ready=!!q&&q[1]();$('homeQuest').innerHTML=art('quests','quest-medal')+`<div class="quest-label"><span>${q?q[0]:'모든 메인 퀘스트 완료'} ${q?'('+Math.min(v,max)+'/'+max+')':''}</span><div class="quest-line"><i style="width:${Math.min(100,v/max*100)}%"></i></div></div><button class="gold-button ${ready?'':'purple'}" onclick="${ready?'claimQuest('+s.quest+')':"openMissions('main')"}">${ready?'보상 받기':'임무'}</button>`;$('homeForgeLevel').textContent='모루 Lv.'+s.forgeLevel;$('homeForgeXP').style.width=(s.forgeLevel>=FORGE_MAX_LEVEL?100:s.forgeExp/NEED[s.forgeLevel-1]*100)+'%';$('questDot').hidden=!ready;$('attendanceDot').hidden=!rewardReady('attendance')}
function renderScreen(keepScroll=true){if(activeScreen==='home')return;const [title,eyebrow]=SCREEN_META[activeScreen],el=$('screenContent'),scroll=keepScroll?el.scrollTop:0;el.dataset.surface=activeScreen==='skills'||activeScreen==='shop'&&screenTab==='summon'?'skills':'interface';$('screenHeading').textContent=activeScreen==='character'?(SCREEN_TABS.character.find(([key])=>key===screenTab)?.[1]||title):title;$('screenEyebrow').textContent=eyebrow;const tabs=SCREEN_TABS[activeScreen]||[],tabBar=$('screenTabs');tabBar.hidden=tabs.length===0;setMarkup(tabBar,tabs.map(([k,n])=>`<button data-guide="tab-${k}" onclick="switchScreenTab('${k}')" class="${screenTab===k?'active':''}" aria-pressed="${screenTab===k}">${n}${rewardDot('tab:'+k)}</button>`).join(''));const page=activeScreen+'/'+screenTab;if(setMarkup(el,({character:characterScreen,forge:forgeScreen,skills:skillsScreen,dungeon:dungeonScreen,shop:shopScreen,content:townScreen}[activeScreen])(),!keepScroll||el.dataset.page!==page)){el.dataset.page=page;hydrateArt(el);if(scroll||el.scrollTop)el.scrollTop=scroll}if(!keepScroll&&typeof el.animate==='function'&&typeof motionAllowed==='function'&&motionAllowed()){el.getAnimations?.().forEach(a=>a.cancel());el.animate([{opacity:0,transform:'translate3d(0,6px,0)'},{opacity:1,transform:'none'}],{duration:200,easing:'cubic-bezier(.22,1,.36,1)'});}}
function screenInfo(){openMenu('info',activeScreen)}
// Rebuilding identical markup throws the panel's layout away and makes a phone lay it all out again
// (about 0.2-0.4s each time on a mid-range phone). Replace the markup only when it actually changed.
function sameMarkup(el,html){return el._markup===html&&el._markupFirst===el.firstChild&&el._markupCount===el.childNodes.length}
function setMarkup(el,html,force=false){
 if(!force&&sameMarkup(el,html))return false;
 el.innerHTML=html;el._markup=html;el._markupFirst=el.firstChild;el._markupCount=el.childNodes.length;return true;
}
function render(){if(!view)return;const titles={more:'성운의 기록',info:'도움말',attendance:'별빛 출석',event:'모험의 선물',quests:'임무',pass:'성장 패스',ranking:'랭킹',settings:'설정',mail:'우편함',vip:'모험 VIP',loot:'제작 결과',skillDetail:'스킬',slot:'장착 슬롯',gearDetail:'장비 상세',inventory:'장비 가방',relicDetail:'유물 강화',forgeRates:'모루 성장',dungeonResult:'던전 결과',collection:'장비 도감'};$('heading').textContent=titles[view]||'성운의 모루';const el=$('content'),scroll=el.scrollTop;const pages={more:morePopup,info:infoPopup,attendance:attendancePopup,event:eventPopup,quests:questsPopup,pass:passPopup,ranking:rankingPopup,settings:settingsUI,mail:mailUI,vip:vipUI,loot:lootUI,skillDetail:skillPopup,slot:slotPopup,gearDetail:gearPopup,inventory:inventoryPopup,relicDetail:relicPopup,forgeRates:forgeRatesPopup,dungeonResult:dungeonResultUI,collection:collectionUI};if(setMarkup(el,pages[view]?pages[view]():`<div class="empty-state">메뉴를 다시 선택해 주세요.</div>`,el.dataset.view!==view)){el.dataset.view=view;hydrateArt(el);if(scroll||el.scrollTop)el.scrollTop=scroll}setPopupInert(true)}
function characterScreen(){switch(screenTab){case 'growth':return growthScreen();case 'relics':return relicsScreen();case 'costume':return costumeScreen();case 'collection':return collectionScreen();default:return equipmentScreen()}}
function equipmentScreen(){
 const tiles=PARTS.map((part,i)=>{
  const g=equippedItem(i);
  if(g?.signature)return weaponTile();
  if(g)return equipmentTile(g,g,null,true);
  if(i>0)return equippedTileButton({title:part,label:part+' 빈 슬롯 +'+s.gearSlotLevels[i],grade:0,icon:gearArt({p:i,r:0}),level:'+'+s.gearSlotLevels[i],action:"openMenu('gearSlot',"+i+")"});
  return collectionTile({name:part,icon:gearArt({p:i,r:0}),empty:true,action:i===0?"navigate('forge','weapon')":"openMenu('gearSlot',"+i+")"});
 });
 return gearMaterialHUD()+`<section class="codex-block"><div class="codex-heading"><h3>장착 장비</h3><span>전투력 ${ratingText(combatPower())}</span></div><div class="collection-grid4">${tiles.join('')}</div><div class="action-row">${button('장비 가방 '+s.gear.length+'/'+GEAR_CAPACITY,"openMenu('inventory')",false,true)}${button('최고 장비 장착','equipBest()')}</div></section><div class="stat-chips"><div><small>공격력</small><b>${compact(power())}</b></div><div><small>방어력</small><b>${compact(armor())}</b></div><div><small>체력</small><b>${compact(health())}</b></div></div>`;
}
const COSTUME_NAMES=['성운기사','서리 기사','붉은 망토','밤의 수호자','황금 기사','별의 사도','심연의 기사','천상의 용사'];
function forgeScreen(){return `<div class="forge-showcase"><button class="muted-button" onclick="openMenu('forgeRates')">등급 확률 <ui-mark data-shape=info aria-hidden=true></ui-mark></button>${art('forge')}<strong>천공의 모루 Lv.${s.forgeLevel}</strong><small>${s.forgeLevel===FORGE_MAX_LEVEL?'모든 등급이 해금되었습니다':RAR[unlockedR()]+' 등급까지 제작 가능'}</small></div><div class="forge-experience"><div class="between"><span>모루 경험치</span><b>${s.forgeLevel===FORGE_MAX_LEVEL?'MAX':num(s.forgeExp)+' / '+num(NEED[s.forgeLevel-1])}</b></div><div class="bar"><i style="width:${s.forgeLevel===FORGE_MAX_LEVEL?100:s.forgeExp/NEED[s.forgeLevel-1]*100}%"></i></div></div><div class="resource-note">${art('ore')}보유 성운석 <b>${num(s.ore)}</b></div><div class="forge-actions">${[1,10,100].map(n=>`<button class="gold-button ${n===1?'purple':''}" onclick="make(${n})" ${s.ore<1?'disabled':''}>${n}회 제작<span>${art('ore')}${n}</span></button>`).join('')}</div><div class="action-row"><button class="muted-button" onclick="openMenu('forgeRates')">모루 성장 · 확률 보기</button><button class="muted-button" onclick="openMenu('inventory')">장비 가방</button></div><div class="toggle-list"><label>더 강한 장비 자동 장착<input type="checkbox" ${s.autoEquip?'checked':''} onchange="s.autoEquip=this.checked;save()"></label><label>일반 · 매직 자동 분해<input type="checkbox" ${s.autoSalvage?'checked':''} onchange="s.autoSalvage=this.checked;save()"></label></div><p class="small">모루 레벨이 오르면 상위 등급 장비를 제작할 수 있습니다.</p>`}
function claimShopDaily(){resetDay();if(s.daily.shopGift){notice('오늘의 선물을 이미 받았습니다');return}if(saveGuard.usesServer())return claimAccountReward('shopDaily','gems');s.daily.shopGift=true;s.gems+=30;paint();save();notice('오늘의 선물 · 다이아 +30');playSound('reward')}
function skillDetail(k){openMenu('skillDetail',k)}
function inventoryFilter(i){inventoryPart=i;refreshBagFilter()}
function questDestination(){const text=Q[s.quest]?.[0]||'';if(text.includes('제작')||text.includes('모루'))navigate('forge');else if(text.includes('공격'))navigate('character','growth');else navigate('home')}
function rankingPopup(){return rankBoard.panel()}
render=actionLayer('render','navigation-and-bag',render,prev=>function(){if(view==='collectionPart'){const i=Number(tab),scroll=$('content').scrollTop;$('heading').textContent=PARTS[i]+' 도감';$('content').innerHTML=`<div class="collection-grid">${RAR.map((r,j)=>`<div class="collection-cell ${s.unlocked[i+'_'+j]?'':'locked'}">${gearArt({p:i,r:j})}<b class="collection-name">${GEAR_NAMES[i][j]}</b><div class="rar${j}">${r}</div><div>${s.unlocked[i+'_'+j]?'발견':'미발견'}</div></div>`).join('')}</div><div class="action-row"><button class="gold-button" onclick="claimCollection(${i})">새 발견 보상 수령</button></div><p class="small" style="text-align:center">새로 발견한 등급당 다이아 20</p>`;hydrateArt($('content'));$('content').scrollTop=scroll;setPopupInert(true);return}prev()});
