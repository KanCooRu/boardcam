'use strict';
const GEAR_CAPACITY=500, FORGE_MAX_LEVEL=30;
// The marker both migrate() (extendSave in progression.js) and save() write. They must agree: the server stores an
// upload only in the form migrate() leaves alone, and reads any '*Version' the migration would change as an old record.
const SAVE_VERSION=10;
function koreaDayNumber(now=Date.now()){return Math.floor((now+9*3600000)/86400000)}
function attendanceDay(number=koreaDayNumber()){return new Date(number*86400000).toISOString().slice(0,10)}
function koreaWeekday(day){return (day+3)%7} // Monday is zero.
function nextGameReset(kind,now=Date.now()){
 const day=koreaDayNumber(now),days=kind==='weekly'?7-koreaWeekday(day):1;
 return (day+days)*86400000-9*3600000;
}
const KEY='nebula_forge_complete_v7',PARTS=['무기','투구','갑옷','하의','장갑','신발','장신구'],RAR=['일반','매직','정교','레어','탁월','에픽','레전드','신화','태고','천상','창세'],REG=['초원','어둠숲','바위협곡','안개늪','용암동굴','설원','폐허성','마왕성'],SK=[['강타',''],['연격',''],['회전베기',''],['일섬',''],['화염구',''],['불기둥',''],['메테오',''],['얼음화살',''],['빙결폭발',''],['심판',''],['성스러운 빛',''],['그림자 베기',''],['공허','']],REL=[['자연의 검','',5],['수호의 방패','',20],['고대의 지팡이','',50],['왕의 반지','',100]],NEED=[110,165,248,371,557,835,1253,1879,2819,4229,6343,9515,14272,21408,32112,48168,72252,108379,162568,175000,190000,205000,220000,235000,250000,270000,290000,310000,330000];const $=id=>document.getElementById(id),num=n=>Math.floor(n||0).toLocaleString('ko-KR'),today=()=>attendanceDay();let s,view='',tab='',tick=0,toastTimer;function fresh(){return{gold:900,gems:1000,ore:150,stones:150,shards:50,level:1,xp:0,stage:1,kills:0,enemyHp:0,forgeLevel:1,forgeExp:0,crafted:0,gear:[],equipped:{},stats:[1,1,1],skills:{0:1},slots:[0,-1,-1,-1],relics:[0,0,0,0],quest:0,claimed:{},daily:{},day:today(),attendance:0,lastAttendance:'',tickets:[2,2,2],costumes:[0],wear:0,rolls:0,auto:true,speed:1,last:Date.now(),maxStage:1,passClaimed:{},dungeonLevel:[1,1,1],autoEquip:true,autoSalvage:false,unlocked:{},vip:0}}










function actionButton(label,code,cls=''){return `<button class="action ${cls}" onclick="${code}">${label}</button>`}function panel(t,body){return `<div class="card"><h3>${t}</h3>${body}</div>`}

function unlockedR(){return s.forgeLevel>=FORGE_UNLOCK[10]?10:s.forgeLevel>=18?9:s.forgeLevel>=15?8:s.forgeLevel>=12?7:s.forgeLevel>=9?6:s.forgeLevel>=7?5:s.forgeLevel>=5?4:s.forgeLevel>=3?3:s.forgeLevel>=2?2:1}

function equippedItem(p){return s.gear.find(g=>g.id===s.equipped[p])}function equip(id){let g=s.gear.find(x=>x.id===id);if(!g||g.p===0)return;s.equipped[g.p]=g.id;paint();save()}










const Q=[['몬스터 10마리 처치',()=>s.kills>=10],['장비 10회 제작',()=>s.crafted>=10],['공격력 Lv.10 달성',()=>s.stats[0]>=10],['STAGE 5 도달',()=>s.maxStage>=5],['장비 30회 제작',()=>s.crafted>=30],['몬스터 50마리 처치',()=>s.kills>=50],['STAGE 10 도달',()=>s.maxStage>=10],['공격속도 Lv.10 달성',()=>s.stats[1]>=10],['장비 100회 제작',()=>s.crafted>=100],['STAGE 20 도달',()=>s.maxStage>=20],['모루 Lv.3 달성',()=>s.forgeLevel>=3],['몬스터 200마리 처치',()=>s.kills>=200],['STAGE 30 도달',()=>s.maxStage>=30],['공격력 Lv.30 달성',()=>s.stats[0]>=30],['모루 Lv.5 달성',()=>s.forgeLevel>=5],['STAGE 50 도달',()=>s.maxStage>=50],['장비 500회 제작',()=>s.crafted>=500],['몬스터 1,000마리 처치',()=>s.kills>=1000],['STAGE 75 도달',()=>s.maxStage>=75],['모루 Lv.8 달성',()=>s.forgeLevel>=8],['STAGE 100 도달',()=>s.maxStage>=100],['모루 Lv.10 달성',()=>s.forgeLevel>=10]];

function growthQuestReward(index){
 const step=index+1;
 return step%3===0?{gold:1000*step/3,starIron:6+2*(step/3)}:{gems:100};
}
const pendingRewardClaims=new Set();
function claimServerReward(source,id,onPaid,quiet=false,returnReceipt=false){
 const key=source+'|'+id,owner=s;
 if(pendingRewardClaims.has(key))return returnReceipt?Promise.resolve(null):false;
 pendingRewardClaims.add(key);
 const button=document.activeElement,disable=button?.tagName==='BUTTON'&&!button.disabled;
 // The press shows at once; the server's answer only fills in the result.
 if(disable){button.disabled=true;button.classList.add('is-claiming')}
 return saveGuard.command('claim',{source,id}).then(result=>{
  if(!result||s!==owner)return returnReceipt?null:false;
  if(!quiet){
   if(onPaid)onPaid(result);
   else if(result.rewards)rewardNotice(result.rewards);
   playSound('reward');paint();if(view)render();
  }
  return returnReceipt?result:true;
 }).finally(()=>{
  pendingRewardClaims.delete(key);
  if(disable&&button.isConnected){button.disabled=false;button.classList.remove('is-claiming')}
 });
}
function claimAccountReward(source,id,quiet=false){return claimServerReward(source,String(id),null,quiet,true)}
function claimQuest(index=s.quest){
 if(index!==s.quest)return false;
 const q=Q[index];
 if(!q||!q[1]()){notice('조건을 달성하세요');return false}
 if(saveGuard.usesServer?.())return claimServerReward('quest',index);
 grant(growthQuestReward(index));s.quest++;
 paint();save();return true;
}

function buy(kind,n,cost){return askDiamondUse((RESOURCE_NAMES[kind]||'재료')+' '+n+'개',cost,()=>{s.gems-=cost;s[kind]+=n;paint();saveTransaction()})}

function rollCostume(n,useCoin=false){return executeGameDraw('costume',n,useCoin)}



// The source game's progression, inventory, quests and save identity are retained.
const ART={logo:[8,0,211,84],portrait:[229,5,88,88],coin:[670,12,34,35],gem:[830,10,38,37],ore:[1000,10,35,37],mail:[1414,11,45,34],settings:[1571,296,53,49],growth:[1195,76,56,47],equipment:[1317,74,64,49],skills:[1446,73,59,52],relics:[1570,73,56,52],forgeIcon:[1188,184,68,45],dungeon:[1318,180,61,51],quests:[1444,185,59,44],pass:[1572,183,55,49],costume:[1197,294,57,48],collection:[1314,296,67,47],ranking:[1447,294,52,48],event:[30,99,50,31],attendance:[32,172,48,29],mission:[32,236,48,31],crown:[30,303,48,31],shop:[31,364,46,28],vip:[32,421,48,29],chest:[1011,364,117,65],forge:[369,507,270,116],relicCore:[1094,509,129,174],relic0:[1047,519,60,48],relic1:[1224,518,58,48],relic2:[1049,614,57,49],relic3:[1221,615,61,47],dungeon0:[1350,549,91,110],dungeon1:[1459,548,88,112],dungeon2:[1565,547,87,113],passPortrait:[727,763,138,91],ticket:[259,848,43,50],shard:[319,848,43,50],key:[668,875,34,42],stone:[802,397,40,42],gear0:[27,527,61,47],gear1:[266,527,52,47],gear2:[26,590,61,48],gear3:[267,590,51,49],gear4:[26,656,60,44],gear5:[266,652,52,47],gear6:[1221,615,61,47],s0:[685,555,45,47],s1:[746,556,44,46],s2:[809,556,44,46],s3:[867,556,42,46],s4:[927,556,44,46],s5:[685,625,45,43],s6:[746,624,44,44],s7:[807,624,45,43],s8:[867,624,44,44],s9:[928,624,43,43],cast0:[492,396,61,60],cast1:[570,395,60,60],cast2:[647,396,61,60],cast3:[726,396,59,59]};
const CATALOG_ART={
 coin:'small-coin',gem:'small-gem',ore:'small-ore',collection:'codex',forge:'anvil-hd',forgeIcon:'anvil-hd',
 gear0:'stat-attack',gear1:'small-slot-1',gear2:'small-slot-2',gear3:'small-slot-3',
 gear4:'small-slot-4',gear5:'small-slot-5',gear6:'small-slot-6',
 shard:'shard',relicShard:'relicShard',petShard:'petShard',costumeShard:'costumeShard',
 stone:'stone',passCoin:'passCoin',summonTicket:'summonTicket',rouletteCoin:'rouletteCoin',starIron:'starIron'
};
function catalogPath(name){return './assets/ui-regalia/'+name+'.webp'}
function catalogIcon(name,cls='',key=name){
 return `<img class="art catalog-icon ${cls}" data-icon="${key}" src="${catalogPath(name)}" width="40" height="40" alt="">`;
}
function art(name,cls=''){
 if(name==='portrait')return profileFace(cls);
 if(name==='growthEmblem')return '<img class="art growth-emblem '+cls+'" src="./assets/ui-masks/growth-emblem.webp" alt="">';
 if(Object.hasOwn(CATALOG_ART,name))return catalogIcon(CATALOG_ART[name],cls,name);
 return `<span class="art ${cls}" data-art="${name}" aria-hidden="true"></span>`}
const originalFresh=fresh;
let cooldowns=[0,0,0,0],lastLoot=[],dungeonRun=null,currentSkillTab='전체',lastFocused=null,frameTime=0,particles=[],effectRaf=0,fxContext=null,fxSize={w:1,h:1},soundContext=null,storageOK=true,combatTimer=0;
function starter(){let a=originalFresh();a.autoBoss=true;a.autoSkills=true;a.effects=true;a.sound=false;a.rankPower=0;a.mailClaimed=false;a.battleCount=0;a.collectionClaimed={};a.vipClaimed={};a.daily={kills:0,crafted:0,upgrades:0,claimed:{}};a.bossKills=0;a.saveVersion=8;a.forgeBoosts=0;a.dungeonWins=[0,0,0];for(let p=0;p<7;p++){let g={id:'starter_'+p,p,r:0,plus:0,set:-1};a.gear.push(g);a.equipped[p]=g.id}a.skills={0:1,4:1,5:1,12:1};a.slots=[0,4,5,12];return a}
function migrate(data){let a=Object.assign(starter(),data||{});for(const k of ['gold','gems','ore','stones','shards','xp','kills','crafted','forgeExp','attendance','rolls','quest','bossKills','battleCount','forgeBoosts'])a[k]=Number.isFinite(a[k])?Math.max(0,Math.floor(a[k])):0;a.stage=Math.max(1,Math.min(300,Math.floor(a.stage)||1));a.maxStage=Math.max(a.stage,Math.min(300,Math.floor(a.maxStage)||1));a.level=Math.max(1,Math.min(9999,Math.floor(a.level)||1));a.forgeLevel=Math.max(1,Math.min(FORGE_MAX_LEVEL,Math.floor(a.forgeLevel)||1));a.stats=Array.from({length:3},(_,i)=>Math.max(1,Math.min(300,Number(a.stats?.[i])||1)));a.relics=Array.from({length:4},(_,i)=>Math.max(0,Math.min(50,Number(a.relics?.[i])||0)));a.tickets=Array.from({length:3},(_,i)=>Math.max(0,Math.min(99,Math.floor(a.tickets?.[i])||0)));a.dungeonLevel=Array.from({length:3},(_,i)=>materialTier(a.dungeonLevel?.[i]));a.dungeonWins=Array.from({length:3},(_,i)=>Math.max(0,Math.min(1e9,Math.floor(Number(a.dungeonWins?.[i]))||0)));a.skills=Object.fromEntries(Object.entries(a.skills||{}).filter(([k,v])=>Number.isInteger(+k)&&+k>=0&&+k<SK.length&&Number.isFinite(v)&&v>0).map(([k,v])=>[k,Math.min(100,Math.floor(v))]));a.slots=Array.from({length:4},(_,i)=>Number.isInteger(a.slots?.[i])&&a.skills[a.slots[i]]?a.slots[i]:-1);a.gear=Array.isArray(a.gear)?a.gear.filter(g=>g&&typeof g.id==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(g.id)&&Number.isInteger(g.p)&&g.p>=0&&g.p<7&&Number.isInteger(g.r)&&g.r>=0&&g.r<11&&Number.isInteger(g.plus)&&g.plus>=0&&g.plus<=15).slice(0,GEAR_CAPACITY):[];a.equipped=Object.fromEntries(Object.entries(a.equipped||{}).filter(([p,id])=>a.gear.some(g=>g.id===id&&g.p===+p)));a.costumes=(Array.isArray(a.costumes)?a.costumes:[0]).filter(x=>Number.isInteger(x)&&x>=0&&x<8);if(!a.costumes.includes(0))a.costumes.unshift(0);a.wear=a.costumes.includes(a.wear)?a.wear:0;delete a.records;delete a.previousCombatRanks;delete a.previousAttackRanks;delete a.classPowerBests;delete a.combatRatingVersion;a.rankPower=Number.isSafeInteger(a.rankPower)&&a.rankPower>0?a.rankPower:0;a.daily=typeof a.daily==='object'&&a.daily?a.daily:{};a.daily.claimed=a.daily.claimed||{};a.collectionClaimed=a.collectionClaimed||{};a.vipClaimed=a.vipClaimed||{};a.passClaimed=a.passClaimed||{};a.unlocked=a.unlocked||{};return a}
// Function layers. Many content files add behaviour to a function another file owns (navigate, render, power, cast...).
// Each does it with NAME=actionLayer('NAME','file',NAME,prev=>function(...){... prev(...) ...}): the layer receives the function
// it extends and returns the new one. ACTION_LAYERS keeps every chain in order (outermost last), and actionLayersBroken()
// (checked at boot) names a chain whose newest layer is no longer the live function, i.e. one a later file silently replaced.
const ACTION_LAYERS={};
function actionLayer(name,owner,previous,make){
 if(typeof previous!=='function')throw Error('layer '+name+'/'+owner+': nothing to extend');
 const list=ACTION_LAYERS[name]||(ACTION_LAYERS[name]=[]);
 if(list.some(entry=>entry.owner===owner))throw Error('layer '+name+'/'+owner+' added twice');
 const fn=make(previous);
 if(typeof fn!=='function')throw Error('layer '+name+'/'+owner+' must return a function');
 list.push({owner,fn,previous});return fn;
}
// The function as it was just before one file's layer, e.g. layerBefore('power','professions') is power without the class bonus.
function layerBefore(name,owner){
 const entry=(ACTION_LAYERS[name]||[]).find(e=>e.owner===owner);
 if(!entry)throw Error('no layer '+name+'/'+owner);
 return entry.previous;
}
// Names of chains whose newest layer is not the live global function (replaced without actionLayer()).
function actionLayersBroken(){
 return Object.keys(ACTION_LAYERS).filter(name=>ACTION_LAYERS[name][ACTION_LAYERS[name].length-1].fn!==globalThis[name]);
}

// Save steps. A content file that adds save fields registers one named step with addSaveStep() instead of wrapping
// starter()/migrate() again. start(prior) finishes a new save; load(prior,raw) finishes a stored one (raw is the data as
// stored). Steps run in the order the files load, after the base starter/migrate above, and each returns the save.
// SAVE_STEPS.map(step=>step.name) lists them; tests/save-steps.cjs pins that order.
const SAVE_STEPS=[];
function addSaveStep(name,step){
 if(typeof name!=='string'||!name||SAVE_STEPS.some(entry=>entry.name===name))throw Error('save step name: '+name);
 if(typeof step?.start!=='function'||typeof step.load!=='function')throw Error('save step '+name+' needs start and load');
 SAVE_STEPS.push({name,start:step.start,load:step.load});
}
starter=actionLayer('starter','game-core',starter,prev=>function(){let a=prev();for(const step of SAVE_STEPS)a=step.start(a);return a});
migrate=actionLayer('migrate','game-core',migrate,prev=>function(data){let a=prev(data);for(const step of SAVE_STEPS)a=step.load(a,data);return a});
function resetDay(){if(s.day!==today()){s.day=today();s.daily={kills:0,crafted:0,upgrades:0,claimed:{}};s.lastDailyReset=Date.now()}}
const TRANSACTION_OFFLINE_MESSAGE='서버와 연결되면 다시 할 수 있습니다';
function saveTransaction(){
 save();
 if(storageOK&&!saveGuard.locked())void saveGuard.sync(true);
}
function save(){if(saveGuard.locked())return;s.last=Date.now();s.saveVersion=SAVE_VERSION;try{storageOK=saveGuard.write(saveTarget(),JSON.stringify(s))}catch{storageOK=false;notice('저장하지 못했습니다')}}
function compact(n){n=Math.max(0,Number(n)||0);if(n>=1e12)return(n/1e12).toFixed(1)+'T';if(n>=1e9)return(n/1e9).toFixed(1)+'B';if(n>=1e6)return(n/1e6).toFixed(1)+'M';if(n>=1e4)return(n/1e3).toFixed(1)+'K';return Math.floor(n).toLocaleString('ko-KR')}
function toggleAuto(){s.auto=!s.auto;paint();save()}function toggleBoss(){s.autoBoss=!s.autoBoss;paint();save()}
function damageText(d,crit=false,index=0){let el=document.createElement('div');el.className='hit'+(crit?' critical':'');el.textContent='−'+compact(d);el.style.left=(54+index*12+Math.random()*5)+'%';el.style.top=(35+index*11)+'%';$('fx').append(el);setTimeout(()=>el.remove(),1000)}
function banner(t,time=1500){$('combatBanner').textContent=t;clearTimeout(banner.timer);banner.timer=setTimeout(()=>$('combatBanner').textContent='',time)}
function emitEffect(type,x,y){if(!s.effects||s.powerSaving)return;const colors={slash:'#ffd591',fire:'#ff8238',ice:'#a2efff',void:'#c767ff',holy:'#fff3a5',gold:'#ffdd70'},c=colors[type]||colors.fire;particles.push({kind:type==='slash'?'arc':'ring',x,y,t:0,born:performance.now(),life:type==='slash'?.32:.65,c});for(let i=0;i<(type==='slash'?12:28);i++){let a=Math.random()*Math.PI*2,v=.03+Math.random()*.18;particles.push({kind:'spark',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:0,born:performance.now(),life:.35+Math.random()*.5,c,size:2+Math.random()*3})}if(particles.length>180)particles=particles.slice(-180);if(!effectRaf){frameTime=performance.now();effectRaf=requestAnimationFrame(drawEffects)}}
function resizeEffects(){let r=$('battle').getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1);fxSize={w:r.width,h:r.height};$('battle').style.setProperty('--tower-mini-size',Math.round(Math.min(r.width*(Number($('battle').dataset.miniScale)||.46),r.height*.53))+'px');let cv=$('effects'),w=Math.round(r.width*d),h=Math.round(r.height*d);
 // Setting a canvas size, even to the same value, empties and reallocates it; only a real change does that.
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}fxContext=cv.getContext('2d');fxContext.setTransform(d,0,0,d,0,0)}
function drawEffects(now){const dt=Math.min(.04,(now-frameTime)/1000);frameTime=now;const ctx=fxContext;if(!ctx){effectRaf=0;return}ctx.clearRect(0,0,fxSize.w,fxSize.h);ctx.globalCompositeOperation='lighter';particles=particles.filter(p=>p.t<p.life);particles.forEach(p=>{p.t=Math.max(0,(now-p.born)/1000);if(p.t>=p.life)return;const f=p.t/p.life,alpha=Math.max(0,1-f);ctx.globalAlpha=alpha;ctx.strokeStyle=p.c;ctx.fillStyle=p.c;ctx.shadowColor=p.c;ctx.shadowBlur=7;let x=p.x*fxSize.w,y=p.y*fxSize.h;if(p.kind==='spark'){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=.12*dt;ctx.beginPath();ctx.arc(x,y,p.size*alpha,0,Math.PI*2);ctx.fill()}else if(p.kind==='arc'){ctx.lineWidth=(1-f)*7+2;ctx.beginPath();ctx.ellipse(x,y,fxSize.w*(.09+f*.1),fxSize.h*(.04+f*.10),-.18,-Math.PI*.7,Math.PI*.5);ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle='#fff8ce';ctx.stroke()}else{ctx.lineWidth=3*(1-f)+1;ctx.beginPath();ctx.ellipse(x,y,(20+f*95)*fxSize.w/900,(10+f*55)*fxSize.h/380,0,0,Math.PI*2);ctx.stroke()}});ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';effectRaf=particles.length?requestAnimationFrame(drawEffects):0}
function summon(n,useTicket=false,freeDay=null){return executeGameDraw('skill',n,useTicket,freeDay)}
function recordPower(){
 if(!s?.classId||testSession||s.testOnly||dungeonRun?.mode==='trial')return;
 const score=Math.round(combatPower());
 if(Number.isSafeInteger(score)&&score>0)s.rankPower=Math.max(s.rankPower||0,score);
}

function setSkillTab(t){currentSkillTab=t;paintSkillPreview();hydrateArt()}
function paintSkillPreview(){const tabs=['전체','무속성','화염','냉기','신성','암흑'];$('skillTabs').innerHTML=tabs.map(t=>`<button class="${currentSkillTab===t?'active':''}" onclick="setSkillTab('${t}')">${t}</button>`).join('');const types=['무속성','무속성','무속성','무속성','화염','화염','화염','냉기','냉기','신성','신성','암흑','암흑'];let list=SK.map((_,i)=>i).filter(i=>currentSkillTab==='전체'||types[i]===currentSkillTab).slice(0,10);$('skillPreview').innerHTML=list.map(i=>`<button class="skill-tile ${s.skills[i]?'':'unlearned'}" onclick="skillDetail(${i})" title="${SK[i][0]}">${art('s'+(i%10))}<small>${s.skills[i]?'Lv.'+s.skills[i]:'미습득'}</small></button>`).join('')}
function questProgress(index){const values=[s.kills,s.crafted,s.stats[0],s.maxStage,s.crafted,s.kills,s.maxStage,s.stats[1],s.crafted,s.maxStage,s.forgeLevel,s.kills,s.maxStage,s.stats[0],s.forgeLevel,s.maxStage,s.crafted,s.kills,s.maxStage,s.forgeLevel,s.maxStage,s.forgeLevel],goals=[10,10,10,5,30,50,10,10,100,20,3,200,30,30,5,50,500,1000,75,8,100,10];return [values[index]||0,goals[index]||1]}
function lootUI(items=lastLoot,action=currentResultAction('loot'),selected=new Set()){
 const sorted=[...items].sort((a,b)=>b.r-a.r),owned=new Map(s.gear.map(g=>[g.id,g]));
 return forgeBatchHighlight(sorted[0],items.length)+`<div class="summary-strip">${items.length}회 제작 완료 <b class="rar${sorted[0]?.r||0}">최고 ${RAR[sorted[0]?.r]||'일반'}</b></div>${items.length>12?resultFooter(action):''}${salvageBar(selected)}<div class="collection-grid4">${sorted.map(g=>equipmentTile(g,owned.get(g.id),selected)).join('')}</div>${items.length<=12?resultFooter(action):''}<button class="muted-button profile-wide" onclick="openMenu('inventory')">장비 가방</button>`;
}
function dungeonResultUI(){const r=window.lastDungeonResult;return panel(r.win?'DUNGEON CLEAR':'도전 종료',`<div style="text-align:center">${art('dungeon'+r.i,'large-relic')}<h3>${['황금 광산','고대 무기고','마법 도서관'][r.i]} ${r.n}단계</h3><p>${r.win?['골드','성운석','스킬 조각'][r.i]+' +'+num(r.reward):'제한 시간이 종료되었거나 도전을 포기했습니다.'}</p>${actionButton('확인','closeMenu()')}${actionButton('던전 목록',"openMenu('dungeon')",'alt')}</div>`)}
function collectionUI(){return panel('장비 도감',`발견한 장비 등급마다 다이아 20개를 받을 수 있습니다. 같은 등급을 다시 제작해도 보상은 중복 지급되지 않습니다.`)+PARTS.map((p,i)=>panel(p,`<div class="collection-grid">${RAR.map((r,j)=>`<div class="collection-cell ${s.unlocked[i+'_'+j]?'':'locked'}">${gearArt({p:i,r:j})}<b class="collection-name">${GEAR_NAMES[i][j]}</b><div class="rar${j}">${r}</div><div>${s.unlocked[i+'_'+j]?'발견':'미발견'}</div></div>`).join('')}</div>${actionButton('도감 보상 수령','claimCollection('+i+')')}`)).join('')}
// Opened from a link in a phone browser: the first tap enters fullscreen. Browsers allow it only after a tap,
// and the home-screen app (manifest display "fullscreen") already starts without browser bars.
(function autoFullscreen(){
 if(typeof matchMedia!=='function'||typeof document==='undefined')return;
 const el=document.documentElement,request=el&&(el.requestFullscreen||el.webkitRequestFullscreen);
 if(!request||navigator.standalone||matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches)return;
 if(!matchMedia('(pointer: coarse)').matches)return;
 const enter=()=>{
  if(document.fullscreenElement||document.webkitFullscreenElement)return;
  try{const done=request.call(el,{navigationUI:'hide'});done?.catch?.(()=>{})}catch(e){}
 };
 addEventListener('pointerup',enter,{once:true,capture:true});
})();
// Only the adventure stages run at ×2. Dungeons, the tower, boss rush, world boss and raids always run at ×1;
// the chosen speed (speedPref) comes back on its own when the player returns to the stages.
function battleSpeedLimited(){return !!dungeonRun||typeof worldBoss!=='undefined'&&!!worldBoss.inBattle?.()||typeof partyRaid!=='undefined'&&!!partyRaid.inBattle?.()}
function syncBattleSpeed(){
 if(!s)return;
 if(s.speedPref!==1&&s.speedPref!==2)s.speedPref=s.speed===2?2:1;
 const want=battleSpeedLimited()?1:s.speedPref;
 if(s.speed!==want){s.speed=want;const b=$('speed');if(b)b.textContent='×'+want}
}
function toggleBattleSpeed(){
 if(s.speedPref!==1&&s.speedPref!==2)s.speedPref=s.speed===2?2:1;
 s.speedPref=s.speedPref===1?2:1;syncBattleSpeed();
 if(battleSpeedLimited())notice('던전·도전 전투는 1배속으로 진행됩니다. 스테이지에서 ×'+s.speedPref+'로 돌아갑니다.');
 paint();save();if(view==='settings')render();
}
function toggleFullscreen(){if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>notice('이 브라우저는 전체 화면 전환을 지원하지 않습니다'))}
function resetSave(){if(!confirm('장비와 모든 진행 기록을 초기화할까요? 내보낸 저장 파일은 유지됩니다.'))return;dungeonRun=null;cooldowns=[0,0,0,0];s=starter();s.enemyHp=maxHp();heroCurrentHp=health();battleElapsed=0;pendingOffline=null;navigate('home');paint();save();notice('새 모험을 시작합니다')}
function validateImport(o){if(o?.testOnly)throw new Error('테스트 저장본은 본 플레이에 가져올 수 없습니다');if(!o||typeof o!=='object'||Array.isArray(o)||!Array.isArray(o.gear)||!Array.isArray(o.stats)||!Number.isFinite(o.stage)||!Number.isFinite(o.gold)||!Number.isFinite(o.level))throw new Error('올바른 게임 저장 파일이 아닙니다');return migrate(o)}
function init(){load();if(s.onlineTest)onlineState();s.vipClaimed=s.vipClaimed||{};s.collectionClaimed=s.collectionClaimed||{};s.daily.claimed=s.daily.claimed||{};buildNavigation();recordPower();paint();resizeEffects();new ResizeObserver(resizeEffects).observe($('battle'));let last=performance.now(),saveTime=0,uiTime=0;setInterval(()=>{syncBattleSpeed();if(document.hidden||(worldBoss.inBattle()||partyRaid.inBattle())){last=performance.now();return}let now=performance.now(),dt=Math.min(.3,(now-last)/1000);last=now;resetDay();if(tickTrialFloorTransition(dungeonRun,dt)||trialCombatPaused())return;cooldowns=cooldowns.map(x=>Math.max(0,x-dt*s.speed));combatTimer+=dt*s.speed;saveTime+=dt;uiTime+=dt;if(dungeonRun){dungeonRun.time-=dt;const clock=$('dungeonClock'),remaining='남은 시간 '+Math.max(0,Math.ceil(dungeonRun.time))+'초';if(clock.textContent!==remaining)clock.textContent=remaining;if(dungeonRun.time<=0){const trial=dungeonRun.mode==='trial';finishDungeon(false);if(trial)return}}if((s.auto||dungeonRun)&&combatTimer>=1.15/attackSpeed()){const ready=(dungeonRun||s.autoSkills)?cooldowns.findIndex((c,i)=>c<=0&&slotOpen(i)&&s.slots[i]>=0&&autoSkillUsable(s.slots[i])):-1;if((ready>=0&&cast(ready,true))||hit())combatTimer=0}if(uiTime>.25){uiTime=0;paintCooldowns();if(dungeonRun)paintBattle()}if(saveTime>8){saveTime=0;save()}},100);document.addEventListener('visibilitychange',()=>{if(document.hidden){s.awaySince=Date.now();save();last=performance.now()}else{let elapsed=Math.max(0,(Date.now()-(s.awaySince||s.last))/1000);s.awaySince=0;if(elapsed>=60&&!dungeonRun){accrueOffline(elapsed)}if(dungeonRun&&elapsed>0&&!trialCombatPaused())dungeonRun.time-=elapsed;last=performance.now();save();paint()}});window.addEventListener('beforeunload',save);$('importFile').addEventListener('change',previewImportFile);document.addEventListener('keydown',e=>{if($('diamondConfirm').open||e.target.matches('input,textarea,select'))return;if(e.key==='Escape'){closeMenu();return}if(e.key==='Tab'&&view){const items=[...document.querySelectorAll('.dialog button,.dialog input,.dialog [tabindex="0"]')].filter(x=>!x.disabled);const first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}return}if(view||activeScreen!=='home')return;if(['1','2','3','4'].includes(e.key))cast(Number(e.key)-1);if(e.code==='Space'){e.preventDefault();hit()}});hydrateArt();save()}
