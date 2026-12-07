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

function notice(t){$('notice').textContent=t;$('notice').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').classList.remove('show'),1900)}function statCost(i){return Math.ceil([30,100,150][i]*Math.pow([1.17,1.19,1.2][i],s.stats[i]-1))}function power(){let g=Object.values(s.equipped).reduce((n,id)=>{let x=s.gear.find(g=>g.id===id);return n+(x?(x.r+1)*12*(1+x.plus*.2):0)},0);return Math.floor((15+s.stats[0]*6+g)*(1+s.relics[0]*.04)*(1+s.costumes.length*.02))}function goldGain(){return Math.ceil((7+s.stage*2)*(1+s.stats[2]*.06)*(1+s.relics[3]*.03))}function maxHp(){return Math.ceil((35+s.stage*12)*Math.pow(1.085,s.stage-1))}









function actionButton(label,code,cls=''){return `<button class="action ${cls}" onclick="${code}">${label}</button>`}function panel(t,body){return `<div class="card"><h3>${t}</h3>${body}</div>`}
function switchTab(t){tab=t;render()}

function unlockedR(){return s.forgeLevel>=FORGE_UNLOCK[10]?10:s.forgeLevel>=18?9:s.forgeLevel>=15?8:s.forgeLevel>=12?7:s.forgeLevel>=9?6:s.forgeLevel>=7?5:s.forgeLevel>=5?4:s.forgeLevel>=3?3:s.forgeLevel>=2?2:1}function rollR(){let max=unlockedR(),weights=[];for(let i=0;i<=max;i++)weights.push(Math.pow(2.9,max-i));let sum=weights.reduce((a,b)=>a+b,0),v=Math.random()*sum;for(let i=0;i<weights.length;i++){v-=weights[i];if(v<=0)return i}return 0}

function equippedItem(p){return s.gear.find(g=>g.id===s.equipped[p])}function equip(id){let g=s.gear.find(x=>x.id===id);if(!g||g.p===0)return;s.equipped[g.p]=g.id;paint();save()}function improve(id){let g=s.gear.find(x=>x.id===id);if(!g||g.plus>=15)return;let cost=10*(g.plus+1)*(g.r+1);if(s.stones<cost){notice('강화석 부족');return}s.stones-=cost;g.plus++;paint();save()}
function salvageLow(){let ids=new Set(Object.values(s.equipped));let count=0;s.gear=s.gear.filter(g=>{if(g.r<=1&&!ids.has(g.id)){s.stones+=(g.r+1)*5;count++;return false}return true});notice(count+'개 분해');paint();save()}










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
const ATT=[['gem',100],['ore',30],['skills',2],['gem',300],['shard',10],['ticket',2],['gem',1000]];

function buy(kind,n,cost){return askDiamondUse((RESOURCE_NAMES[kind]||'재료')+' '+n+'개',cost,()=>{s.gems-=cost;s[kind]+=n;paint();saveTransaction()})}

function wear(i){if(s.costumes.includes(i))s.wear=i;paint();save()}function rollCostume(n,useCoin=false){return executeGameDraw('costume',n,useCoin)}
function claimPass(n,reward){if(s.maxStage<n||s.passClaimed[n]){notice('조건 미달 또는 수령 완료');return}s.passClaimed[n]=true;s.gems+=reward;paint();save()}
function exportSave(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(s,null,2)],{type:'application/json'}));a.download='성운의모루_저장.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}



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
function hydrateArt(root=document){root.querySelectorAll('[data-art]').forEach(el=>{const a=ART[el.dataset.art]||ART.gem;el.style.backgroundSize=`${1672/a[2]*100}% ${941/a[3]*100}%`;el.style.backgroundPosition=`${a[0]/(1672-a[2])*100}% ${a[1]/(941-a[3])*100}%`;el.removeAttribute('data-art')})}
const originalFresh=fresh;
let cooldowns=[0,0,0,0],strikeTimeouts=[],lastLoot=[],dungeonRun=null,currentSkillTab='전체',lastFocused=null,frameTime=0,particles=[],effectRaf=0,fxContext=null,fxSize={w:1,h:1},soundContext=null,storageOK=true,combatTimer=0;
function starter(){let a=originalFresh();a.autoBoss=true;a.autoSkills=true;a.effects=true;a.sound=false;a.rankPower=0;a.mailClaimed=false;a.battleCount=0;a.collectionClaimed={};a.vipClaimed={};a.daily={kills:0,crafted:0,upgrades:0,claimed:{}};a.bossKills=0;a.saveVersion=8;a.forgeBoosts=0;a.dungeonWins=[0,0,0];for(let p=0;p<7;p++){let g={id:'starter_'+p,p,r:0,plus:0,set:-1};a.gear.push(g);a.equipped[p]=g.id}a.skills={0:1,4:1,5:1,12:1};a.slots=[0,4,5,12];return a}
function migrate(data){let a=Object.assign(starter(),data||{});for(const k of ['gold','gems','ore','stones','shards','xp','kills','crafted','forgeExp','attendance','rolls','quest','bossKills','battleCount','forgeBoosts'])a[k]=Number.isFinite(a[k])?Math.max(0,Math.floor(a[k])):0;a.stage=Math.max(1,Math.min(300,Math.floor(a.stage)||1));a.maxStage=Math.max(a.stage,Math.min(300,Math.floor(a.maxStage)||1));a.level=Math.max(1,Math.min(9999,Math.floor(a.level)||1));a.forgeLevel=Math.max(1,Math.min(FORGE_MAX_LEVEL,Math.floor(a.forgeLevel)||1));a.stats=Array.from({length:3},(_,i)=>Math.max(1,Math.min(300,Number(a.stats?.[i])||1)));a.relics=Array.from({length:4},(_,i)=>Math.max(0,Math.min(50,Number(a.relics?.[i])||0)));a.tickets=Array.from({length:3},(_,i)=>Math.max(0,Math.min(99,Math.floor(a.tickets?.[i])||0)));a.dungeonLevel=Array.from({length:3},(_,i)=>materialTier(a.dungeonLevel?.[i]));a.dungeonWins=Array.from({length:3},(_,i)=>Math.max(0,Math.min(1e9,Math.floor(Number(a.dungeonWins?.[i]))||0)));a.skills=Object.fromEntries(Object.entries(a.skills||{}).filter(([k,v])=>Number.isInteger(+k)&&+k>=0&&+k<SK.length&&Number.isFinite(v)&&v>0).map(([k,v])=>[k,Math.min(100,Math.floor(v))]));a.slots=Array.from({length:4},(_,i)=>Number.isInteger(a.slots?.[i])&&a.skills[a.slots[i]]?a.slots[i]:-1);a.gear=Array.isArray(a.gear)?a.gear.filter(g=>g&&typeof g.id==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(g.id)&&Number.isInteger(g.p)&&g.p>=0&&g.p<7&&Number.isInteger(g.r)&&g.r>=0&&g.r<11&&Number.isInteger(g.plus)&&g.plus>=0&&g.plus<=15).slice(0,GEAR_CAPACITY):[];a.equipped=Object.fromEntries(Object.entries(a.equipped||{}).filter(([p,id])=>a.gear.some(g=>g.id===id&&g.p===+p)));a.costumes=(Array.isArray(a.costumes)?a.costumes:[0]).filter(x=>Number.isInteger(x)&&x>=0&&x<8);if(!a.costumes.includes(0))a.costumes.unshift(0);a.wear=a.costumes.includes(a.wear)?a.wear:0;delete a.records;delete a.previousCombatRanks;delete a.previousAttackRanks;delete a.classPowerBests;delete a.combatRatingVersion;a.rankPower=Number.isSafeInteger(a.rankPower)&&a.rankPower>0?a.rankPower:0;a.daily=typeof a.daily==='object'&&a.daily?a.daily:{};a.daily.claimed=a.daily.claimed||{};a.collectionClaimed=a.collectionClaimed||{};a.vipClaimed=a.vipClaimed||{};a.passClaimed=a.passClaimed||{};a.unlocked=a.unlocked||{};return a}
// Action layers. Several content files add behaviour to the same UI action (navigate, openMenu, render...). Each does it
// with NAME=actionLayer('NAME','file',NAME,prev=>function(...){... prev(...) ...}): the layer receives the function it extends
// and returns the new one. ACTION_LAYERS keeps every chain in order (outermost last), and actionLayersBroken() (boot.js)
// reports a chain whose newest layer is no longer the live function, i.e. a layer that a later file silently replaced.
const ACTION_LAYERS={};
function actionLayer(name,owner,previous,make){
 if(typeof previous!=='function')throw Error('layer '+name+'/'+owner+': nothing to extend');
 const list=ACTION_LAYERS[name]||(ACTION_LAYERS[name]=[]);
 if(list.some(entry=>entry.owner===owner))throw Error('layer '+name+'/'+owner+' added twice');
 const fn=make(previous);
 if(typeof fn!=='function')throw Error('layer '+name+'/'+owner+' must return a function');
 list.push({owner,fn});return fn;
}
// Names of chains whose newest layer is not the live function (a later file replaced it without actionLayer()).
function actionLayersBroken(){
 const live={navigate,openMenu,dismissPopup,closeMenu,render,renderScreen,switchScreenTab};
 return Object.keys(ACTION_LAYERS).filter(name=>!Object.hasOwn(live,name)||ACTION_LAYERS[name][ACTION_LAYERS[name].length-1].fn!==live[name]);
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
const baseStarter=starter,baseMigrate=migrate;
starter=function(){let a=baseStarter();for(const step of SAVE_STEPS)a=step.start(a);return a};
migrate=function(data){let a=baseMigrate(data);for(const step of SAVE_STEPS)a=step.load(a,data);return a};
function load(){s=saveGuard.readLocal();resetDay();let elapsed=Math.min(28800,Math.max(0,(Date.now()-(s.last||Date.now()))/1000));if(elapsed>60){const reward=Math.floor(elapsed*goldGain()*.12);s.gold+=reward;setTimeout(()=>notice(`자리를 비운 ${Math.floor(elapsed/60)}분 · 골드 +${num(reward)}`),900)}if(!Number.isFinite(s.enemyHp)||s.enemyHp<=0||s.enemyHp>maxHp())s.enemyHp=maxHp();s.autoBoss=s.autoBoss!==false;s.autoSkills=s.autoSkills!==false;s.effects=s.effects!==false}
function resetDay(){if(s.day!==today()){s.day=today();s.daily={kills:0,crafted:0,upgrades:0,claimed:{}};s.lastDailyReset=Date.now()}}
const TRANSACTION_OFFLINE_MESSAGE='서버와 연결되면 다시 할 수 있습니다';
function saveTransaction(){
 save();
 if(storageOK&&!saveGuard.locked())void saveGuard.sync(true);
}
function save(){if(saveGuard.locked())return;s.last=Date.now();s.saveVersion=SAVE_VERSION;try{storageOK=saveGuard.write(saveTarget(),JSON.stringify(s))}catch{storageOK=false;notice('저장하지 못했습니다')}}
function compact(n){n=Math.max(0,Number(n)||0);if(n>=1e12)return(n/1e12).toFixed(1)+'T';if(n>=1e9)return(n/1e9).toFixed(1)+'B';if(n>=1e6)return(n/1e6).toFixed(1)+'M';if(n>=1e4)return(n/1e3).toFixed(1)+'K';return Math.floor(n).toLocaleString('ko-KR')}
function armor(){return Math.floor(power()*.44*(1+s.relics[1]*.025))}function health(){return Math.floor(power()*10*(1+s.relics[1]*.04))}
function stageText(n=s.stage){return Math.floor((n-1)/10)+1+'–'+((n-1)%10+1)}
function paintBattle(){const hp=dungeonRun?dungeonRun.hp:s.enemyHp,mx=dungeonRun?dungeonRun.maxHp:maxHp();$('stage').textContent=dungeonRun?['황금 광산','고대 무기고','마법 도서관'][dungeonRun.i]:'STAGE '+stageText();$('region').textContent=dungeonRun?`${dungeonRun.n}단계 · ${Math.ceil(dungeonRun.time)}초 남음`:['폐허의 숲','잿빛 협곡','고대의 성채','얼어붙은 폐허','심연의 성역','천공의 회랑'][Math.floor((s.stage-1)/50)%6];$('enemy').textContent=dungeonRun?'던전 수호자':s.stage%10===0?'광폭한 숲의 지배자':'숲의 멧돼지 무리';$('enemybar').style.width=Math.max(0,Math.min(100,100*hp/mx))+'%';$('enemytext').textContent=compact(hp)+' / '+compact(mx);$('mobActor').classList.toggle('boss-form',s.stage%10===0||!!dungeonRun);$('route').innerHTML=[0,1,2,3].map(i=>`<span class="${((s.stage-1)%10)>=i*2?'filled':''}"></span>`).join('')+`<b title="보스 스테이지"><ui-mark data-shape=boss aria-hidden=true></ui-mark></b>`;document.querySelector('.landscape').style.filter=dungeonRun?['sepia(.25) saturate(1.2)','hue-rotate(15deg)','hue-rotate(35deg)'][dungeonRun.i]:['none','sepia(.15)','hue-rotate(10deg)','saturate(.7)','hue-rotate(25deg)','brightness(1.1)'][Math.floor((s.stage-1)/50)%6]}
function paint(){if(!s)return;for(let k of ['gold','gems','ore'])$(k).textContent=compact(s[k]);$('energy').textContent=s.tickets.reduce((a,b)=>a+b,0)+'/6';$('level').textContent='Lv.'+s.level+' 성운기사';$('power').textContent='전투력 '+ratingText(combatPower());$('xpFill').style.width=Math.min(100,s.xp/(playerXpGoal())*100)+'%';$('vipLabel').textContent='VIP '+vipLevel();$('auto').classList.toggle('off',!s.auto);$('auto').innerHTML=`<i>${s.auto?'<ui-mark data-shape=check aria-hidden=true></ui-mark>':'<ui-mark data-shape=minus aria-hidden=true></ui-mark>'}</i>자동 전투`;$('autoBoss').classList.toggle('off',!s.autoBoss);$('autoBoss').innerHTML=`<i>${s.autoBoss?'<ui-mark data-shape=check aria-hidden=true></ui-mark>':'<ui-mark data-shape=minus aria-hidden=true></ui-mark>'}</i>보스 자동 도전`;$('battle').classList.toggle('off',!s.auto);$('speed').textContent='×'+s.speed;$('crafts').textContent='('+num(s.crafted)+'회)';$('mailDot').hidden=s.mailClaimed;document.body.classList.toggle('low-motion',!s.effects);$('heroActor').style.filter=s.wear?`hue-rotate(${[0,185,0,240,40,295,270,140][s.wear]}deg) drop-shadow(0 7px 5px #1119)`:'drop-shadow(0 7px 5px #1119)';paintBattle();paintSkillButtons();paintDashboard();if(view)render();hydrateArt()}
function paintSkillButtons(){$('skillbuttons').innerHTML=s.slots.map((k,i)=>`<button class="${k<0?'locked':''}" onclick="cast(${i})" aria-label="${k<0?'스킬 장착':SK[k][0]}" title="${k<0?'스킬 장착':SK[k][0]}">${art('cast'+i)}<small id="cool${i}" style="display:${cooldowns[i]>0?'grid':'none'}">${k<0?'+':Math.ceil(cooldowns[i])}</small><em>${i+1}</em></button>`).join('')}
function toggleAuto(){s.auto=!s.auto;paint();save()}function toggleBoss(){s.autoBoss=!s.autoBoss;paint();save()}
function travel(d){if(dungeonRun){notice('던전 전투 중에는 이동할 수 없습니다');return}const target=s.stage+d;if(target<1||target>s.maxStage){notice('먼저 현재 스테이지를 클리어하세요');return}s.stage=target;s.enemyHp=maxHp();paint();save()}
function damageText(d,crit=false,index=0){let el=document.createElement('div');el.className='hit'+(crit?' critical':'');el.textContent='−'+compact(d);el.style.left=(54+index*12+Math.random()*5)+'%';el.style.top=(35+index*11)+'%';$('fx').append(el);setTimeout(()=>el.remove(),1000)}
function visualStrike(){const h=$('heroActor'),mobs=[$('mobActor'),$('mobTwo'),$('mobThree')];strikeTimeouts.forEach(clearTimeout);strikeTimeouts=[];h.classList.remove('attacking');void h.offsetWidth;h.classList.add('attacking');[0,1,2,3,0].forEach((frame,i)=>strikeTimeouts.push(setTimeout(()=>{h.style.backgroundPosition=(frame*100/3)+'% 0'},i*90)));mobs.forEach((m,i)=>{m.classList.remove('damaged');void m.offsetWidth;m.classList.add('damaged');strikeTimeouts.push(setTimeout(()=>m.classList.remove('damaged'),330+i*35))});emitEffect('slash',.61,.64);playSound('hit')}
function hit(){if(!s)return;visualStrike();const crit=Math.random()<.15,damage=Math.max(1,Math.floor(power()*(.75+Math.random()*.5)*(crit?1.75:1)));applyDamage(damage,crit);if(Math.random()<.45)damageText(Math.round(damage*.85),false,1);paintBattle()}
function applyDamage(d,crit=false){damageText(d,crit);if(dungeonRun){dungeonRun.hp-=d;if(dungeonRun.hp<=0)finishDungeon(true);return}s.enemyHp-=d;if(s.enemyHp<=0){const defeated=s.stage;s.kills++;s.daily.kills=(s.daily.kills||0)+1;s.gold+=goldGain();gainXP(4+Math.floor(s.stage/4));if(Math.random()<.45)s.ore++;if(s.stage%10===0){s.ore+=5;s.bossKills=(s.bossKills||0)+1;banner('BOSS CLEAR');playSound('reward')}const next=s.stage+1;if(next%10!==0||s.autoBoss)s.stage=Math.min(300,next);s.maxStage=Math.max(s.maxStage,s.stage);if(defeated%5===0)s.stones+=2;s.enemyHp=maxHp();if(!s.autoBoss&&next%10===0)notice('보스 도전 대기 · 보스 자동 도전을 켜면 진행합니다');s.battleCount=(s.battleCount||0)+1;if(s.battleCount%10===0)recordPower();paint();save()}}
function cast(i,automatic=false){let k=s.slots[i];if(k<0){if(!automatic)openMenu('skills');return}if(cooldowns[i]>0){if(!automatic)notice('스킬 재사용 대기 '+Math.ceil(cooldowns[i])+'초');return}cooldowns[i]=[5,8,11,14][i];visualStrike();skillVisual(k);const damage=Math.ceil(power()*(2+(s.skills[k]||1)*.15)*(1+s.relics[2]*.025));applyDamage(damage,true);if(!automatic)banner(SK[k][0],900);paintBattle();paintCooldowns()}
function paintCooldowns(){for(let i=0;i<4;i++){const el=$('cool'+i);if(el){el.style.display=cooldowns[i]>0?'grid':'none';el.textContent=Math.ceil(cooldowns[i])}}}
function skillVisual(k){emitEffect(k===12||k===11?'void':k>=7&&k<=8?'ice':k>=9&&k<=10?'holy':'fire',.73,.63);playSound('skill')}
function banner(t,time=1500){$('combatBanner').textContent=t;clearTimeout(banner.timer);banner.timer=setTimeout(()=>$('combatBanner').textContent='',time)}
function playSound(){return false}
function emitEffect(type,x,y){if(!s.effects||s.powerSaving)return;const colors={slash:'#ffd591',fire:'#ff8238',ice:'#a2efff',void:'#c767ff',holy:'#fff3a5',gold:'#ffdd70'},c=colors[type]||colors.fire;particles.push({kind:type==='slash'?'arc':'ring',x,y,t:0,born:performance.now(),life:type==='slash'?.32:.65,c});for(let i=0;i<(type==='slash'?12:28);i++){let a=Math.random()*Math.PI*2,v=.03+Math.random()*.18;particles.push({kind:'spark',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:0,born:performance.now(),life:.35+Math.random()*.5,c,size:2+Math.random()*3})}if(particles.length>180)particles=particles.slice(-180);if(!effectRaf){frameTime=performance.now();effectRaf=requestAnimationFrame(drawEffects)}}
function resizeEffects(){let r=$('battle').getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1);fxSize={w:r.width,h:r.height};$('battle').style.setProperty('--tower-mini-size',Math.round(Math.min(r.width*(Number($('battle').dataset.miniScale)||.46),r.height*.53))+'px');let cv=$('effects');cv.width=Math.round(r.width*d);cv.height=Math.round(r.height*d);fxContext=cv.getContext('2d');fxContext.setTransform(d,0,0,d,0,0)}
function drawEffects(now){const dt=Math.min(.04,(now-frameTime)/1000);frameTime=now;const ctx=fxContext;if(!ctx){effectRaf=0;return}ctx.clearRect(0,0,fxSize.w,fxSize.h);ctx.globalCompositeOperation='lighter';particles=particles.filter(p=>p.t<p.life);particles.forEach(p=>{p.t=Math.max(0,(now-p.born)/1000);if(p.t>=p.life)return;const f=p.t/p.life,alpha=Math.max(0,1-f);ctx.globalAlpha=alpha;ctx.strokeStyle=p.c;ctx.fillStyle=p.c;ctx.shadowColor=p.c;ctx.shadowBlur=7;let x=p.x*fxSize.w,y=p.y*fxSize.h;if(p.kind==='spark'){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=.12*dt;ctx.beginPath();ctx.arc(x,y,p.size*alpha,0,Math.PI*2);ctx.fill()}else if(p.kind==='arc'){ctx.lineWidth=(1-f)*7+2;ctx.beginPath();ctx.ellipse(x,y,fxSize.w*(.09+f*.1),fxSize.h*(.04+f*.10),-.18,-Math.PI*.7,Math.PI*.5);ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle='#fff8ce';ctx.stroke()}else{ctx.lineWidth=3*(1-f)+1;ctx.beginPath();ctx.ellipse(x,y,(20+f*95)*fxSize.w/900,(10+f*55)*fxSize.h/380,0,0,Math.PI*2);ctx.stroke()}});ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';effectRaf=particles.length?requestAnimationFrame(drawEffects):0}
function upgrade(i,n=1){if(![0,1,2].includes(i))return;let count=0;while(count<n&&s.gold>=statCost(i)&&s.stats[i]<300){s.gold-=statCost(i);s.stats[i]++;count++}if(!count)notice(s.stats[i]>=300?'최대 레벨입니다':'골드가 부족합니다');else{s.daily.upgrades=(s.daily.upgrades||0)+count;notice(['공격력','공격속도','골드 획득'][i]+' +'+count);playSound('reward')}paint();save()}
function make(n){let count=Math.min(Math.max(0,Math.floor(n)),Math.floor(s.ore),100);if(!count){notice('성운석이 부족합니다');return}lastLoot=[];for(let i=0;i<count;i++){s.ore--;s.crafted++;s.forgeExp++;let r=rollR(),p=1+Math.floor(Math.random()*6),g={id:Date.now().toString(36)+'_'+s.crafted,p,r,plus:0};s.unlocked[p+'_'+r]=true;lastLoot.push({...g,salvaged:s.autoSalvage&&r<=1});if(s.autoSalvage&&r<=1)s.stones+=r+1;else if(s.gear.length>=GEAR_CAPACITY){s.stones+=r+1;lastLoot[lastLoot.length-1].salvaged=true}else{s.gear.push(g);if(s.autoEquip){let old=equippedItem(p);if(!old||(g.r+1)*(1+g.plus*.2)>(old.r+1)*(1+old.plus*.2))s.equipped[p]=g.id}}while(s.forgeLevel<FORGE_MAX_LEVEL&&s.forgeExp>=NEED[s.forgeLevel-1]){s.forgeExp-=NEED[s.forgeLevel-1];s.forgeLevel++}}s.daily.crafted=(s.daily.crafted||0)+count;playSound('reward');paint();save();openMenu('loot');banner('제작 완료',1000)}
function salvage(id){let g=s.gear.find(x=>x.id===id);if(!g)return;if(s.equipped[g.p]===id){notice('착용 중인 장비는 분해할 수 없습니다');return}s.stones+=(g.r+1)*5+g.plus*3;s.gear=s.gear.filter(x=>x.id!==id);paint();save();notice('장비를 분해했습니다')}
function equipBest(){for(let p=0;p<7;p++){let best=s.gear.filter(g=>g.p===p).sort((a,b)=>(b.r+1)*(1+b.plus*.2)-(a.r+1)*(1+a.plus*.2))[0];if(best)s.equipped[p]=best.id}paint();save();notice('최고 전투력 장비를 장착했습니다')}
function skillLevel(i){if(s.shards<10){notice('스킬 조각이 부족합니다');return}if((s.skills[i]||0)>=100){notice('최대 레벨입니다');return}s.shards-=10;s.skills[i]=(s.skills[i]||0)+1;s.daily.upgrades=(s.daily.upgrades||0)+1;paint();save()}
function levelAllSkills(maximum){const learned=Object.keys(s.skills).map(Number);if(!learned.length||s.shards<10){notice('스킬 조각이 부족합니다');return}let count=0;for(let round=0;round<(maximum?100:1);round++){let done=0;for(const k of learned){if(s.shards<10)break;if(s.skills[k]>=100)continue;s.skills[k]++;s.shards-=10;done++;count++}if(!done)break}s.daily.upgrades=(s.daily.upgrades||0)+count;paint();save();notice('스킬 '+count+'회 강화 완료')}
function summon(n,useTicket=false,freeDay=null){return executeGameDraw('skill',n,useTicket,freeDay)}
function dungeon(i){resetDay();if(dungeonRun){notice('이미 던전 전투 중입니다');return}if(s.tickets[i]<1){notice('입장권이 부족합니다. 내일 다시 도전하세요');return}s.tickets[i]--;let n=s.dungeonLevel[i];dungeonRun={i,n,hp:power()*(6+n*2),maxHp:power()*(6+n*2),time:40,startPower:power()};closeMenu();banner(['황금 광산','고대 무기고','마법 도서관'][i]+' 입장');paint();save()}
function finishDungeon(win){const run=dungeonRun;if(!run)return;dungeonRun=null;let reward=0;if(win){reward=run.i===0?500*run.n:run.i===1?15*run.n:12*run.n;s[['gold','ore','shards'][run.i]]+=reward;s.dungeonLevel[run.i]=run.n+1;s.daily.dungeons=(s.daily.dungeons||0)+1;playSound('reward')}paint();save();view='dungeonResult';window.lastDungeonResult={...run,win,reward};$('overlay').classList.add('show');render()}
function recordPower(){
 if(!s?.classId||testSession||s.testOnly||dungeonRun?.mode==='trial')return;
 const score=Math.round(combatPower());
 if(Number.isSafeInteger(score)&&score>0)s.rankPower=Math.max(s.rankPower||0,score);
}

function claimMail(){if(s.mailClaimed){notice('이미 수령한 우편입니다');return}s.mailClaimed=true;s.gems+=300;s.ore+=30;s.shards+=30;notice('환영 보상 · 다이아 300 · 성운석 30 · 스킬 조각 30');paint();save()}
function claimCollection(p){let found=Object.keys(s.unlocked).filter(k=>k.startsWith(p+'_')).length,claimed=s.collectionClaimed[p]||0;if(found<=claimed){notice('새로운 등급의 장비를 수집하세요');return}s.gems+=(found-claimed)*20;s.collectionClaimed[p]=found;paint();save();notice('도감 보상 수령')}
function dailyClaim(type){const goals={kills:30,crafted:10,upgrades:5,dungeons:1};if((s.daily[type]||0)<goals[type]||s.daily.claimed[type]){notice('조건 미달 또는 수령 완료');return}s.daily.claimed[type]=true;s.gems+=50;paint();save();notice('일일 미션 · 다이아 +50')}
function setSkillTab(t){currentSkillTab=t;paintSkillPreview();hydrateArt()}
function paintSkillPreview(){const tabs=['전체','무속성','화염','냉기','신성','암흑'];$('skillTabs').innerHTML=tabs.map(t=>`<button class="${currentSkillTab===t?'active':''}" onclick="setSkillTab('${t}')">${t}</button>`).join('');const types=['무속성','무속성','무속성','무속성','화염','화염','화염','냉기','냉기','신성','신성','암흑','암흑'];let list=SK.map((_,i)=>i).filter(i=>currentSkillTab==='전체'||types[i]===currentSkillTab).slice(0,10);$('skillPreview').innerHTML=list.map(i=>`<button class="skill-tile ${s.skills[i]?'':'unlearned'}" onclick="skillDetail(${i})" title="${SK[i][0]}">${art('s'+(i%10))}<small>${s.skills[i]?'Lv.'+s.skills[i]:'미습득'}</small></button>`).join('')}
function questProgress(index){const values=[s.kills,s.crafted,s.stats[0],s.maxStage,s.crafted,s.kills,s.maxStage,s.stats[1],s.crafted,s.maxStage,s.forgeLevel,s.kills,s.maxStage,s.stats[0],s.forgeLevel,s.maxStage,s.crafted,s.kills,s.maxStage,s.forgeLevel,s.maxStage,s.forgeLevel],goals=[10,10,10,5,30,50,10,10,100,20,3,200,30,30,5,50,500,1000,75,8,100,10];return [values[index]||0,goals[index]||1]}
function lootUI(items=lastLoot,action=currentResultAction('loot'),selected=new Set()){
 const sorted=[...items].sort((a,b)=>b.r-a.r),owned=new Map(s.gear.map(g=>[g.id,g]));
 return forgeBatchHighlight(sorted[0],items.length)+`<div class="summary-strip">${items.length}회 제작 완료 <b class="rar${sorted[0]?.r||0}">최고 ${RAR[sorted[0]?.r]||'일반'}</b></div>${items.length>12?resultFooter(action):''}${salvageBar(selected)}<div class="collection-grid4">${sorted.map(g=>equipmentTile(g,owned.get(g.id),selected)).join('')}</div>${items.length<=12?resultFooter(action):''}<button class="muted-button profile-wide" onclick="openMenu('inventory')">장비 가방</button>`;
}
function relicLevel(i){if(s.maxStage<REL[i][2]){notice('최고 스테이지 '+stageText(REL[i][2])+'에서 해금됩니다');return}const cost=5+s.relics[i]*2;if(s.relics[i]>=50){notice('최대 레벨입니다');return}if(s.shards<cost){notice('조각이 부족합니다');return}s.shards-=cost;s.relics[i]++;paint();save()}
function dungeonResultUI(){const r=window.lastDungeonResult;return panel(r.win?'DUNGEON CLEAR':'도전 종료',`<div style="text-align:center">${art('dungeon'+r.i,'large-relic')}<h3>${['황금 광산','고대 무기고','마법 도서관'][r.i]} ${r.n}단계</h3><p>${r.win?['골드','성운석','스킬 조각'][r.i]+' +'+num(r.reward):'제한 시간이 종료되었거나 도전을 포기했습니다.'}</p>${actionButton('확인','closeMenu()')}${actionButton('던전 목록',"openMenu('dungeon')",'alt')}</div>`)}
function collectionUI(){return panel('장비 도감',`발견한 장비 등급마다 다이아 20개를 받을 수 있습니다. 같은 등급을 다시 제작해도 보상은 중복 지급되지 않습니다.`)+PARTS.map((p,i)=>panel(p,`<div class="collection-grid">${RAR.map((r,j)=>`<div class="collection-cell ${s.unlocked[i+'_'+j]?'':'locked'}">${gearArt({p:i,r:j})}<b class="collection-name">${GEAR_NAMES[i][j]}</b><div class="rar${j}">${r}</div><div>${s.unlocked[i+'_'+j]?'발견':'미발견'}</div></div>`).join('')}</div>${actionButton('도감 보상 수령','claimCollection('+i+')')}`)).join('')}
function vipUI(){return panel('모험 VIP '+vipLevel(),`장비 제작 250회마다 VIP 레벨이 오릅니다. 누적 제작 ${num(s.crafted)}회.`)+[0,1,2,3,4,5].map(i=>`<div class="card between"><span>VIP ${i} · 제작 ${i*250}회<br><small class="muted">다이아 ${100+i*50} · 성운석 ${10+i*5}</small></span>${actionButton(s.vipClaimed[i]?'수령 완료':'보상 받기','claimVip('+i+')')}</div>`).join('')}
function mailUI(){return panel('성운기사에게 보내는 초대장',`<p>천공의 대장간에 오신 것을 환영합니다.<br>기사의 첫 모험을 위한 선물을 받아 주세요.</p><div class="grid"><div class="tile"><span class="ico">${art('gem')}</span><strong>다이아 300</strong></div><div class="tile"><span class="ico">${art('ore')}</span><strong>성운석 30</strong></div><div class="tile"><span class="ico">${art('shard')}</span><strong>스킬 조각 30</strong></div></div>${actionButton(s.mailClaimed?'수령 완료':'모두 받기','claimMail()')}`)}
function settingsUI(){return panel('플레이 설정',`<div class="settings-grid">${[['auto','자동 전투'],['autoBoss','보스 자동 도전'],['autoSkills','스킬 자동 사용'],['autoEquip','좋은 장비 자동 장착'],['autoSalvage','일반 · 매직 자동 분해'],['effects','전투 이펙트 · 움직임'],['sound','효과음']].map(([k,label])=>`<label><input type="checkbox" ${s[k]?'checked':''} onchange="s.${k}=this.checked;paint();save()">${label}</label>`).join('')}</div><p>${actionButton('전투 속도 ×'+(s.speedPref||s.speed),'toggleBattleSpeed()','alt')}${actionButton('전체 화면','toggleFullscreen()','alt')}</p>`)+panel('진행 데이터',`<p>이 기기에 자동 저장됩니다. 기기 변경 전 저장 파일을 내보내세요.</p><p class="small">${storageOK?'자동 저장 사용 중':'자동 저장을 사용할 수 없습니다'}</p>${actionButton('지금 저장',"save();notice('저장 완료')")}${actionButton('저장 파일 내보내기','exportSave()','alt')}${actionButton('저장 파일 가져오기',"document.getElementById('importFile').click()",'alt')}${actionButton('게임 초기화','resetSave()','red')}`)+panel('조작 안내',`1–4: 스킬 사용 · Space: 일반 공격 · Esc: 메뉴 닫기<p class="muted">로컬 플레이 · 결제 및 온라인 계정 연동은 제공하지 않습니다.</p>`)}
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
