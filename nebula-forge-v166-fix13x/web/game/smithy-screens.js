// Screens for arsenal stage 2: the smithy (the anvil menu's weapon tab, with Bron) and the material dungeons
// (a section of the daily dungeon list). Requests go through arsenalSend like the other arsenal commands.
'use strict';

const SMITH_ART='./assets/arsenal/smithy/',MATERIAL_ART='./assets/arsenal/material/';
const SMITH_LINES={
 idle:['좋은 쇠를 가져왔군.','오늘은 뭘 두드려 볼까?','쇠는 거짓말을 안 하지.'],
 success:['이번엔 불꽃이 잘 붙었어!','허허, 이건 자랑해도 되겠군.'],
 fail:['허허, 쇠가 고집이 세구먼. 한 번 더 해 보지.'],
 inspect:['어디 보자… 성흔이 새로 자리 잡았군.'],
 ritual:['별빛이 응답했다… 각성이다!']
};
let smithMode='home',smithPose='idle',smithSay='',smithBusy=false;
SCREEN_GUIDES.forge.push(
 ['대장간','대장장이 브론에게 무기를 맡깁니다. 제작·강화·성흔 정제·각성·분해 다섯 가지 의뢰가 있습니다. 강화는 지금까지의 무기 강화와 같습니다.'],
 ['무기 제작','설계도 조각 40 · 운철 주괴 20 · 원소 결정 10 · 골드 5만으로 고른 종류의 무기를 만듭니다. 희귀 62% · 영웅 30% · 전설 7.5% · 신화 0.5%. 넣은 결정의 색이 성흔 첫 줄 색이 되고, 제작자 이름이 영구히 새겨집니다.'],
 ['성흔 정제','한 줄의 능력치를 다시 새깁니다. 정제할 때마다 낮은 확률로 성흔 등급이 오르고, 같은 등급에서 30/100/300번 정제하면 반드시 오릅니다. 원소 결정 10개로 한 줄의 색만 바꿀 수도 있습니다.'],
 ['각성','모루 무기 강화 +15에서 1차(특화 능력치 ×1.5), +20에서 2차(종류별 고유 효과). 같은 종류 무기 1개와 각성의 핵이 필요합니다.']);
SECTION_HELP['forge/smithy']=[['.smith-head','forge',['대장간','무기 제작','성흔 정제','각성']]];

function smithPick(kind){const list=SMITH_LINES[kind]||SMITH_LINES.idle;return list[Math.floor(Math.random()*list.length)]}
// Each count says what it is: the three weapon types the blueprint pieces make (for this character's class) and the
// colour of each element crystal, grouped under the material's name.
function smithMaterialsMarkup(book){
 const m=book.mats,job=ARSENAL_JOBS.includes(s.classId)?s.classId:'warrior',item=(file,name,n,color)=>`<span><img src="./assets/arsenal/items/${file}.webp" alt="">${name} <b${color?` style="color:${color}"`:''}>${num(n||0)}</b></span>`;
 const row=(label,items)=>`<div><small>${label}</small><p>${items.join('')}</p></div>`;
 return `<div class="smith-mats">${row('재료',[item('star-ingot','운철 주괴',m.ingot),item('refine-stone','정제석',m.stone),item('awaken-core','각성의 핵',m.core)])}
  ${row('설계도 조각',ARSENAL_TYPES[job].map((type,k)=>item('blueprint-'+'abc'[k],'ABC'[k]+' '+type[1],m.blueprint[k])))}
  ${row('원소 결정',STIGMA_COLORS.map(([k,name,color])=>item('crystal-'+k,name,m.crystal[k],color)))}</div>`;
}
function smithyScreen(){
 const book=arsenalOf();
 if(!smithSay)smithSay=smithPick('idle');
 const requests=[['craft','제작',"openMenu('smithCraft')"],['enhance','강화',"smithEnhance()"],['refine','정제',"openMenu('smithRefine')"],['awaken','각성',"openMenu('smithAwaken')"],['dismantle','분해',"openArsenalBag()"]];
 return `<div class="smithy">
 <div class="smith-scene"><img class="smith-room" src="${SMITH_ART}forge-room.webp" alt="" draggable="false">
  <img class="smith-bron pose-${smithPose}" src="${SMITH_ART}bron-${smithPose}.webp" alt="대장장이 브론" draggable="false">
  <div class="smith-head"><b>대장장이 브론</b>${sectionHelpButton('forge/smithy',0)}</div>
  <p class="smith-say">${smithSay}</p><div class="smith-fx" id="smithFx"></div></div>
 ${smithMaterialsMarkup(book)}
 <div class="smith-requests">${requests.map(([k,name,fn])=>`<button class="smith-request" ${smithBusy?'disabled':''} onclick="${fn}"><img src="./assets/arsenal/ui/${k}.webp" alt="">${name}</button>`).join('')}</div></div>`;
}
function smithEnhance(){smithMode='enhance';renderScreen()}
function smithHome(){smithMode='home';renderScreen()}
forgeScreen=actionLayer('forgeScreen','smithy-screens',forgeScreen,prev=>function(){
 gearPathFirstVisit();
 if(screenTab!=='weapon'){smithMode='home';return gearPathLink()+prev()}
 if(smithMode==='enhance')return `<button class="muted-button content-back" onclick="smithHome()"><ui-mark data-shape=chevron-left aria-hidden=true></ui-mark> 대장간으로</button>`+prev();
 return gearPathLink()+smithyScreen();
});

// Gear path: armour and weapons come from four places that open between the start and stage 90. One card lists them in
// the order they open, with where each item is worn, so the forge tabs read as steps rather than rivals. It opens by
// itself once, the first time the forge is visited after expeditions open (a per-device note, not a save field).
const GEAR_PATH_NOTE='nebula_gear_path_seen';
function gearPathLink(){return `<button class="realm-more gear-path-link" onclick="openMenu('gearPath')">장비 성장 순서 <span><ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></span></button>`}
function gearPathFirstVisit(){
 if(!s||view||!featureOpen('expedition'))return;
 try{if(localStorage.getItem(GEAR_PATH_NOTE))return;localStorage.setItem(GEAR_PATH_NOTE,'1')}catch(e){return}
 setTimeout(()=>{if(activeScreen==='forge'&&!view)openMenu('gearPath')},0);
}
function gearPathPopup(){
 const mat=m=>materialOpen(s,m,0),mw=MASTERWORKS[0];
 const steps=[
  {title:'모루 · 방어구',when:'처음부터',open:true,go:"navigate('forge','craft')",
   text:'성운석 1개로 투구·갑옷·하의·장갑·신발·장신구 중 하나를 무작위로 만듭니다. 모루 레벨이 오르면 높은 등급이 나옵니다.',
   wear:'성장 › 장비'},
  {title:'원정 · 무기와 네임드 방어구',when:'STAGE '+ARSENAL_DUNGEONS[0].stage+' 클리어',open:featureOpen('expedition'),go:"navigate('dungeon','expedition')",
   text:'행동력으로 원정에 들어가면 직업 무기(A·B·C 종류)와 네임드 세트 방어구가 떨어집니다.',
   wear:'가방 › 무기'},
  {title:'재료 던전 → 무기 대장간',when:'STAGE '+MATERIAL_DUNGEONS.map(x=>x.stage).join('·')+' 클리어',open:mat(0),go:"navigate('forge','weapon')",
   text:'용광 심연(운철 주괴)·원소 결정굴(원소 결정·정제석)·거인의 병기고(설계도 조각·각성의 핵). 설계도가 모이면 브론에게 무기 제작·성흔 정제·각성을 맡깁니다. 전용 무기 강화는 처음부터 브론의 강화로 합니다.',
   wear:'가방 › 무기'},
  {title:'명장 방어구',when:'STAGE '+mw.stage+' · Lv.'+mw.level+' · 모루 Lv.'+mw.forge,open:masterworkUnlocked(0),go:"navigate('forge','masterwork')",
   text:'원하는 부위를 골라 만드는 세트 방어구입니다. 모루로 맞춘 방어구를 바꿔 갈 다음 단계입니다.',
   wear:'성장 › 장비'}
 ];
 return `<ol class="gear-path">${steps.map((x,i)=>`<li class="${x.open?'open':'locked'}"><b class="gear-path-no">${i+1}</b><div><h3>${x.title}</h3><small>${x.open?'열림':x.when+' 시 열림'} · 끼우는 곳 ${x.wear}</small><p>${x.text}</p></div>${x.open?`<button class="gold-button" onclick="${x.go}">가 보기</button>`:''}</li>`).join('')}</ol>
 <p class="gear-path-note">성장 › 장비(전용 무기·방어구)와 가방 › 무기(원정·브론 무기·네임드)는 따로 끼우고, 둘 다 능력치에 더해집니다.</p>`;
}
EXTRA_POPUPS.gearPath=['장비 성장 순서',gearPathPopup];
// Bron's work: two hammer frames, then the result pose and its light.
function smithPerform(final,fx,run){
 if(smithBusy)return Promise.resolve(null);
 smithBusy=true;dismissPopup();
 const scene=()=>document.querySelector('#screenContent .smith-bron');
 if(activeScreen!=='forge'||screenTab!=='weapon'){navigate('forge','weapon')}
 smithMode='home';smithPose='hammer-up';smithSay='';renderScreen();
 let frame=0;
 const timer=setInterval(()=>{frame++;const img=scene();if(img){const pose=frame%2?'hammer-down':'hammer-up';img.src=SMITH_ART+'bron-'+pose+'.webp';img.className='smith-bron pose-'+pose}},260);
 const started=Date.now();
 return run().then(result=>new Promise(done=>setTimeout(()=>done(result),Math.max(0,1300-(Date.now()-started))))).then(result=>{
  clearInterval(timer);smithBusy=false;
  const outcome=result?final(result):{pose:'fail',fx:'fail',say:'음, 오늘은 손이 안 맞는군. 다시 말해 주게.'};
  smithPose=outcome.pose;smithSay=outcome.say||smithPick(outcome.pose);
  if(activeScreen==='forge')renderScreen();
  const layer=document.getElementById('smithFx');
  if(layer&&outcome.fx){layer.innerHTML=`<img src="${SMITH_ART}fx-${outcome.fx}.webp" alt="">`;setTimeout(()=>{if(layer.isConnected)layer.innerHTML=''},1600)}
  if(result&&outcome.pose!=='fail')playSound('victory');
  setTimeout(()=>{if(smithPose===outcome.pose&&!smithBusy){smithPose='idle';const img=scene();if(img){img.src=SMITH_ART+'bron-idle.webp';img.className='smith-bron pose-idle'}}},2600);
  return result;
 }).catch(error=>{clearInterval(timer);smithBusy=false;smithPose='idle';renderScreen();throw error});
}

// Craft ----------------------------------------------------------------------------------------------------
let smithCraftPick={type:0,color:0};
function smithCraftPopup(){
 const book=arsenalOf(),m=book.mats,job=ARSENAL_JOBS.includes(s.classId)?s.classId:'warrior',pick=smithCraftPick;
 const types=ARSENAL_TYPES[job].map((row,t)=>`<button class="smith-choice ${pick.type===t?'on':''}" onclick="smithCraftPick.type=${t};render()"><img src="./assets/arsenal/weapons/${job}-${row[0]}-hero.webp" alt=""><b>${'ABC'[t]} · ${row[1]}</b><small>설계도 ${num(m.blueprint[t]||0)}/${SMITH_CRAFT.blueprint}</small></button>`).join('');
 const colors=STIGMA_COLORS.map(([k,name,color],c)=>`<button class="smith-color ${pick.color===c?'on':''}" style="--c:${color}" onclick="smithCraftPick.color=${c};render()"><img src="./assets/arsenal/items/crystal-${k}.webp" alt="">${name}<small>${num(m.crystal[k]||0)}</small></button>`).join('');
 const key=STIGMA_COLORS[pick.color][0];
 const ok=(m.blueprint[pick.type]||0)>=SMITH_CRAFT.blueprint&&m.ingot>=SMITH_CRAFT.ingot&&(m.crystal[key]||0)>=SMITH_CRAFT.crystal&&s.gold>=SMITH_CRAFT.gold&&arsenalWeaponCount(book)<ARSENAL_CAPACITY;
 return `<div class="smith-section"><b>무기 종류</b><div class="smith-choices">${types}</div></div>
 <div class="smith-section"><b>원소 결정 (성흔 첫 줄 색)</b><div class="smith-colors">${colors}</div></div>
 <div class="smith-cost"><span>설계도 ${'ABC'[pick.type]} ${SMITH_CRAFT.blueprint}</span><span>운철 ${SMITH_CRAFT.ingot} <small>(${num(m.ingot)})</small></span><span>결정 ${SMITH_CRAFT.crystal}</span><span>${art('coin')}${compact(SMITH_CRAFT.gold)}</span></div>
 <p class="xp-odds">${SMITH_CRAFT.odds.map((n,g)=>n?`<span style="color:${ARSENAL_GRADES[g].color}">${ARSENAL_GRADES[g].name} ${n}%</span>`:'').join('')}</p>
 <p class="small">설계도 조각은 거인의 병기고, 결정은 원소 결정굴·원정, 운철은 용광 심연·원정·분해에서 얻습니다.</p>
 <div class="action-row"><button class="gold-button" ${ok?'':'disabled'} onclick="smithCraft()">제작 의뢰</button></div>`;
}
function smithCraft(){
 const {type,color}=smithCraftPick;
 smithPerform(result=>{
  smithLast=result.item;
  setTimeout(()=>openMenu('smithResult'),900);
  return {pose:'success',fx:result.item.g>=3?'craft-chest':'success',say:result.item.g>=3?'허허, 이건 자랑해도 되겠군.':'이번엔 불꽃이 잘 붙었어!'};
 },'craft',()=>arsenalSend({op:'craft',type,color}));
}
let smithLast=null;
function smithResultPopup(){
 const item=smithLast&&arsenalOf().items[smithLast.id]||smithLast;
 if(!item)return '<p>결과가 없습니다.</p>';
 return `<div class="xp-result-head win"><b>${arsenalName(item)}</b><small>${ARSENAL_GRADES[item.g].name}${item.mk?' · 제작 '+item.mk:''}</small></div><div class="ar-grid smith-one">${arsenalTile(item)}</div>
 <div class="action-row"><button class="muted-button" onclick="dismissPopup()">닫기</button><button class="gold-button" onclick="openMenu('arsenalItem','${item.id}')">자세히</button></div>`;
}

// Refine and recolour --------------------------------------------------------------------------------------
let smithRefineId='',smithRefineLine=0;
function smithOwnWeapons(filter=()=>true){
 const book=arsenalOf();
 return arsenalList(book).filter(item=>(item.l||[]).length&&filter(item)).sort((a,b)=>(arsenalWorn(book,b.id)?1:0)-(arsenalWorn(book,a.id)?1:0)||b.g-a.g||b.st-a.st);
}
function smithPicker(list,current,action){
 if(!list.length)return '<div class="empty-state">맡길 무기가 없습니다. 원정이나 제작으로 무기를 얻으세요.</div>';
 return `<div class="ar-grid smith-picker">${list.slice(0,30).map(item=>`<div class="${item.id===current?'smith-picked':''}">${arsenalTile(item,`${action}('${item.id}')`)}</div>`).join('')}</div>`;
}
function smithRefineSelect(id){smithRefineId=id;smithRefineLine=0;render()}
function smithRefinePopup(){
 const book=arsenalOf(),item=book.items[smithRefineId];
 if(!item)return `<p class="small">정제할 무기나 네임드 장비를 고르세요.</p>`+smithPicker(smithOwnWeapons(),'','smithRefineSelect');
 const st=item.st,lines=item.l.map((line,i)=>{const t=stigmaLineText(line);return `<li class="${i===smithRefineLine?'on':''}" onclick="smithRefineLine=${i};render()"><img src="./assets/arsenal/stigma/stigma-${t.color[0]}.webp" alt=""><span>${t.label}</span><small style="color:${t.color[2]}">${t.color[1]}</small></li>`}).join('');
 const line=item.l[smithRefineLine]||item.l[0],range=STIGMA_STATS[line[0]][3][st];
 const colors=STIGMA_COLORS.map(([k,name,color],c)=>`<button class="smith-color ${line[2]===c?'on':''}" style="--c:${color}" ${line[2]===c||(book.mats.crystal[k]||0)<SMITH_RECOLOR?'disabled':''} onclick="smithRecolor(${c})"><img src="./assets/arsenal/items/crystal-${k}.webp" alt="">${name}<small>${num(book.mats.crystal[k]||0)}</small></button>`).join('');
 const can=book.mats.stone>=SMITH_REFINE_STONE[st]&&s.gold>=SMITH_REFINE_GOLD[st];
 return `<div class="ar-hero" style="--grade:${ARSENAL_GRADES[item.g].color}"><img src="${arsenalArt(item)}" alt=""><div><b>${arsenalName(item)}</b><small><img class="ar-ring" src="./assets/arsenal/stigma/ring-${STIGMA_TIERS[st][1]}.webp" alt="">성흔 ${STIGMA_TIERS[st][0]}${st<3?` · 다음 등급 ${SMITH_TIER_UP[st]}% · 확정까지 ${SMITH_TIER_PITY[st]-(item.rp||0)}회`:' · 최고 등급'}</small></div></div>
 <ul class="ar-lines smith-lines">${lines}</ul>
 <p class="small">고른 줄을 다시 새깁니다 (${STIGMA_TIERS[st][0]} 범위). 지금 ${STIGMA_STATS[line[0]][1]} 범위 ${range[0]}~${range[1]}${STIGMA_STATS[line[0]][2]}.</p>
 <div class="smith-cost"><span><img src="./assets/arsenal/items/refine-stone.webp" alt="">정제석 ${SMITH_REFINE_STONE[st]} <small>(${num(book.mats.stone)})</small></span><span>${art('coin')}${compact(SMITH_REFINE_GOLD[st])}</span></div>
 <div class="action-row"><button class="muted-button" onclick="smithRefineId='';render()">다른 무기</button><button class="gold-button" ${can?'':'disabled'} onclick="smithRefine()">정제 의뢰</button></div>
 <div class="smith-section"><b>색 바꾸기 · 결정 ${SMITH_RECOLOR}개</b><div class="smith-colors">${colors}</div></div>`;
}
function smithRefine(){
 const id=smithRefineId,line=smithRefineLine;
 smithPerform(result=>{
  setTimeout(()=>openMenu('smithRefine'),900);
  return result.up?{pose:'ritual',fx:'awaken-halo',say:'성흔이 한 단계 밝아졌어! '+STIGMA_TIERS[result.item.st][0]+'이다.'}:{pose:'inspect',fx:'refine-gem'};
 },'refine',()=>arsenalSend({op:'refine',id,line}));
}
function smithRecolor(color){
 arsenalAct({op:'recolor',id:smithRefineId,line:smithRefineLine,color}).then(result=>{if(result)notice('성흔 색을 '+STIGMA_COLORS[color][1]+'(으)로 바꿨습니다')});
}

// Awaken ---------------------------------------------------------------------------------------------------
let smithAwakenId='',smithAwakenFodder='';
function smithAwakenSelect(id){smithAwakenId=id;smithAwakenFodder='';render()}
function smithAwakenFodderSelect(id){smithAwakenFodder=id;render()}
function smithAwakenPopup(){
 const book=arsenalOf(),item=book.items[smithAwakenId];
 if(!item||!arsenalIsWeapon(item))return `<p class="small">각성할 무기를 고르세요 (내 직업 무기).</p>`+smithPicker(smithOwnWeapons(x=>arsenalIsWeapon(x)&&x.job===s.classId&&(x.aw||0)<2),'','smithAwakenSelect');
 const step=item.aw||0,need=SMITH_AWAKEN[step];
 if(!need)return `<p>${arsenalName(item)}은(는) 2차 각성을 마쳤습니다.</p><div class="action-row"><button class="muted-button" onclick="smithAwakenId='';render()">다른 무기</button></div>`;
 const plus=s.weapons?.[item.job]?.plus||0,key=ARSENAL_TYPES[item.job][item.t][2];
 const fodders=smithOwnWeapons(x=>arsenalIsWeapon(x)&&x.id!==item.id&&x.job===item.job&&x.t===item.t&&x.g>=need.grade&&!x.lk&&!arsenalWorn(book,x.id));
 const ok=plus>=need.plus&&!!book.items[smithAwakenFodder]&&(book.mats.core||0)>=need.core&&s.gold>=need.gold;
 return `<div class="ar-hero" style="--grade:${ARSENAL_GRADES[item.g].color}"><img src="${arsenalArt(item)}" alt=""><div><b>${arsenalName(item)}</b><small>${step+1}차 각성 · ${step===0?ARSENAL_SPECIALTY[key][0]+' ×1.5':SMITH_AWAKEN_TWO[key]}</small></div></div>
 <div class="smith-checks"><p class="${plus>=need.plus?'on':''}">모루 무기 강화 +${need.plus} <small>(지금 +${plus})</small></p><p class="${(book.mats.core||0)>=need.core?'on':''}">각성의 핵 ${need.core} <small>(${book.mats.core||0})</small></p><p class="${s.gold>=need.gold?'on':''}">골드 ${compact(need.gold)}</p></div>
 <div class="smith-section"><b>재료 무기 · 같은 종류 ${ARSENAL_GRADES[need.grade].name} 이상 (사라집니다)</b>${fodders.length?smithPicker(fodders,smithAwakenFodder,'smithAwakenFodderSelect'):'<p class="small">조건에 맞는 무기가 없습니다.</p>'}</div>
 <div class="action-row"><button class="muted-button" onclick="smithAwakenId='';render()">다른 무기</button><button class="gold-button" ${ok?'':'disabled'} onclick="smithAwaken()">각성 의식</button></div>`;
}
function smithAwaken(){
 const id=smithAwakenId,fodder=smithAwakenFodder,item=arsenalOf().items[fodder];
 if(item&&(item.g>=3)&&!confirm(arsenalName(item)+'이(가) 재료로 사라집니다. 진행할까요?'))return;
 smithPerform(result=>{smithLast=result.item;smithAwakenFodder='';setTimeout(()=>openMenu('smithResult'),1100);return {pose:'ritual',fx:'awaken-halo'}},'awaken',()=>arsenalSend({op:'awaken',id,fodder}));
}
EXTRA_POPUPS.smithCraft=['무기 제작 의뢰',smithCraftPopup];
EXTRA_POPUPS.smithRefine=['성흔 정제',smithRefinePopup];
EXTRA_POPUPS.smithAwaken=['각성 의식',smithAwakenPopup];
EXTRA_POPUPS.smithResult=['대장간',smithResultPopup];

// Material dungeons ----------------------------------------------------------------------------------------
// materialSettling: a finished run whose result the server has not answered yet. The server keeps one open run per
// player, so a new start before that answer would replace the run being settled and its clear would be lost.
let materialPick={m:0,lvl:0,color:0,type:0},materialBusy=false,materialLast=null,materialSettling=false;
// The same row as the daily dungeons above (picture, name, reward, 입장 on the right): one list, one way to read it.
function materialSection(){
 const book=arsenalOf();
 return `<div class="realm-section-title"><b>재료 던전</b><span>하루 ${MATERIAL_DAILY}회 · 09:00 충전</span></div>${MATERIAL_DUNGEONS.map((x,m)=>{
  const open=materialOpen(s,m,0),left=materialEntries(book,m);
  return `<article class="dg-row md-row ${open?'':'locked'}" data-material="${x.key}">
  <div class="dg-thumb md-thumb" aria-hidden="true"><img src="${MATERIAL_ART}${x.key}-card.webp" alt="" loading="lazy"></div>
  <div class="dg-row-text"><span>재료 던전${open?` · 남은 횟수 ${left}/${MATERIAL_DAILY}`:''}</span><h3>${x.name}</h3><small>${x.reward}</small></div>
  <div class="dg-row-actions"><button class="realm-enter dg-row-go ${open?'':'md-go-locked'}" onclick="openMaterial(${m})" ${open?'':`aria-disabled="true" aria-description="STAGE ${x.stage} 클리어 시 열립니다"`}>${open?'입장':`<span class="feature-lock-badge" aria-hidden="true">${lockMark()}STAGE ${x.stage}</span>`}</button></div>
 </article>`;
 }).join('')}`;
}
function openMaterial(m){
 if(!materialOpen(s,m,0)){notice('STAGE '+MATERIAL_DUNGEONS[m].stage+' 클리어 시 열립니다');return}
 const cleared=arsenalOf().md?.cleared?.[MATERIAL_DUNGEONS[m].key]||0;
 materialPick={...materialPick,m,lvl:Math.min(cleared,MATERIAL_LEVELS-1)};
 openMenu('materialEntry');
}
function materialEntryPopup(){
 const book=arsenalOf(),p=materialPick,x=MATERIAL_DUNGEONS[p.m],stars=book.md?.stars?.[x.key]||[],left=materialEntries(book,p.m);
 // The pictures of the run are fetched while the player reads this window, so the fight starts on a painted field.
 if(typeof actorMotion!=='undefined')actorMotion.warmEncounter({mode:'material',m:p.m,lvl:p.lvl,phases:x.phases});
 const levels=Array.from({length:MATERIAL_LEVELS},(_,l)=>{const open=materialOpen(s,p.m,l);
  return `<button class="${l===p.lvl?'active':''}" ${open?'':'disabled'} onclick="materialPick.lvl=${l};render()">${open?'':lockMark()}${l+1}<small>${'★'.repeat(stars[l]||0)}</small></button>`}).join('');
 const fixed=MATERIAL_DAY_COLOR[new Date().getUTCDay()];
 let choice='';
 if(p.m===1){
  const color=fixed??p.color,weak=STIGMA_COLORS[MATERIAL_WEAK[color]];
  choice=fixed===null?`<div class="smith-colors">${STIGMA_COLORS.map(([k,name,c],i)=>`<button class="smith-color ${p.color===i?'on':''}" style="--c:${c}" onclick="materialPick.color=${i};render()"><img src="./assets/arsenal/items/crystal-${k}.webp" alt="">${name}</button>`).join('')}</div>`:'';
  choice+=`<p class="small">오늘의 골렘 · <b style="color:${STIGMA_COLORS[color][2]}">${STIGMA_COLORS[color][1]}</b> · 장착 무기에 <b style="color:${weak[2]}">${weak[1]}</b> 성흔이 2줄 이상이면 결정 2배</p>`;
 }
 if(p.m===2){
  const job=ARSENAL_JOBS.includes(s.classId)?s.classId:'warrior';
  choice=`<div class="filter-chips">${ARSENAL_TYPES[job].map((row,t)=>`<button class="${p.type===t?'active':''}" onclick="materialPick.type=${t};render()">설계도 ${'ABC'[t]} · ${row[1]}</button>`).join('')}</div>`;
 }
 const f=p.lvl/(MATERIAL_LEVELS-1);
 const reward=p.m===0?`운철 주괴 ${Math.round(8+32*f)}~${Math.round(8+32*f)+2}`:p.m===1?`원소 결정 ${Math.round(6+24*f)} · 정제석 ${Math.round(3+12*f)}`:`설계도 조각 ${Math.round(2+6*f)} · 각성의 핵 10%`;
 const block=materialSettling?'결과 정산 중':dungeonRun?'다른 전투가 끝난 뒤 입장할 수 있습니다':left<=0?'오늘 입장 횟수를 모두 썼습니다':'';
 const sweep=(stars[p.lvl]||0)>=3;
 return `<div class="md-hero"><img src="${MATERIAL_ART}${x.key}-card.webp" alt=""><div><b>${x.name}</b><small>${x.note}</small></div><img class="md-boss" src="${MATERIAL_ART}${x.key}-boss.webp" alt=""></div>
 <div class="filter-chips md-levels">${levels}</div>${choice}
 ${recommendedPowerHTML(materialRecommended(p.m,p.lvl))}
 <div class="smith-cost"><span>보상 · ${reward}</span><span>남은 입장 ${left}/${MATERIAL_DAILY}</span></div>
 <p class="small">별 3개 = 전투력이 넉넉할 때. 별 3개로 깬 단계는 소탕으로 바로 보상을 받습니다.</p>
 <div class="action-row"><button class="muted-button" ${sweep&&left>0&&!materialSettling?'':'disabled'} onclick="sweepMaterial()"><img src="${MATERIAL_ART}sweep.webp" alt="">소탕</button><button class="gold-button" ${block?'disabled':''} onclick="startMaterial()">${block||'입장'}</button></div>`;
}
function materialLootText(loot){
 if(!loot)return '';
 if(loot.m===0)return '운철 주괴 '+loot.ingot;
 if(loot.m===1)return STIGMA_COLORS[loot.color][1]+' 결정 '+loot.crystal+(loot.double?' (약점 2배)':'')+' · 정제석 '+loot.stone;
 return '설계도 '+'ABC'[loot.type]+' '+loot.blueprint+(loot.core?' · 각성의 핵 1':'');
}
function sweepMaterial(){
 if(materialBusy||materialSettling)return;
 const {m,lvl,color,type}=materialPick;
 arsenalSend({op:'msweep',m,lvl,color,type}).then(result=>{if(result){notice('소탕 완료 · '+materialLootText(result.loot));render();paint()}});
}
function startMaterial(){
 if(materialBusy||materialSettling||dungeonRun)return;
 const {m,lvl,color,type}=materialPick;
 materialBusy=true;
 arsenalSend({op:'mstart',m,lvl,color,type}).then(result=>{
  if(!result?.run||dungeonRun)return;
  dismissPopup();
  const phases=materialPhases(m,lvl),x=MATERIAL_DUNGEONS[m];
  challengeResult=null;
  dungeonRun={mode:'material',m,lvl,runId:result.run,phase:0,phases,hp:phases[0],maxHp:phases[0],time:x.time,damage:0,startPower:power(),startedAt:Date.now(),i:0,n:x.region*10+1};
  Object.assign(arsenalFight,{hits:0,burn:0,frozen:0,stunned:0,haste:0,rage:0,guard:0});
  heroCurrentHp=health();navigate('home');paint();save();
  banner(x.name+' · '+(lvl+1)+'단계');
 }).finally(()=>{materialBusy=false});
}
encounterFor=actionLayer('encounterFor','smithy-screens',encounterFor,prev=>function(stage,run=null){
 if(run?.mode!=='material')return prev(stage,run);
 const x=MATERIAL_DUNGEONS[run.m],phase=run.phase||0,last=phase===x.phases.length-1;
 return {region:x.region,variant:last?3:phase%3,boss:last,name:x.mobs[Math.min(phase,x.mobs.length-1)],art:'creature_'+x.region+'_'+(last?3:phase%3),background:'region_'+x.region,cycle:1+run.lvl};
});
finishDungeon=actionLayer('finishDungeon','smithy-screens',finishDungeon,prev=>function(win){
 const run=dungeonRun;
 if(run?.mode!=='material')return prev(win);
 if(win&&!run.abandoned&&run.phase<run.phases.length-1){
  run.phase++;run.maxHp=run.phases[run.phase];run.hp=run.maxHp;
  banner(MATERIAL_DUNGEONS[run.m].mobs[Math.min(run.phase,MATERIAL_DUNGEONS[run.m].mobs.length-1)]);paintBattle();return true;
 }
 dungeonRun=null;heroCurrentHp=health();paint();
 const won=!!win&&!run.abandoned,wait=Math.max(0,MATERIAL_MIN_MS+400-(Date.now()-run.startedAt));
 materialSettling=true;
 setTimeout(()=>{
  const owner=s;
  arsenalSend({op:'mfinish',run:run.runId,win:won}).then(result=>{
   if(owner!==s)return;
   materialLast=result||{win:false,m:run.m,lvl:run.lvl,unsettled:won};paint();openMenu('materialResult');
  }).finally(()=>{materialSettling=false});
 },won?wait:0);
 return true;
});
function materialResultPopup(){
 const r=materialLast;
 if(!r)return '<p>기록이 없습니다.</p>';
 const x=MATERIAL_DUNGEONS[r.m];
 return `<div class="xp-result-head ${r.win?'win':'lose'}"><b>${r.win?'재료 던전 완료':'재료 던전 실패'}</b><small>${x?.name||''} · ${(r.lvl||0)+1}단계${r.win?' · '+'★'.repeat(r.stars||0):''}</small></div>
 ${r.win?`<p class="md-loot">${materialLootText(r.loot)}</p>`:r.unsettled?'<p class="small">서버에 결과를 보내지 못했습니다. 연결을 확인한 뒤 다시 도전해 주세요.</p>':'<p class="small">입장 횟수는 돌려받았습니다. 전투력을 올리거나 낮은 단계로 도전해 보세요.</p>'}
 <div class="action-row"><button class="gold-button" onclick="dismissPopup()">확인</button></div>`;
}
EXTRA_POPUPS.materialEntry=['재료 던전',materialEntryPopup];
EXTRA_POPUPS.materialResult=['재료 던전 결과',materialResultPopup];
dungeonScreen=actionLayer('dungeonScreen','smithy-screens',dungeonScreen,prev=>function(){const html=prev();return screenTab==='challenges'?html+materialSection():html});
