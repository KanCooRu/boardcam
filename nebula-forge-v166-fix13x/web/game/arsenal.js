// Arsenal: expedition dungeons, weapon items (5 classes x 3 types x 5 grades), stigma lines and named sets.
// Every item lives in the server ledger (economyClaims.arsenal). Only the account server rolls, changes or
// removes them through the 'arsenal' command; a device reads the ledger it was sent. Local test play runs the
// same rule on the device. The combat helpers at the end read the equipped items from the same ledger.
'use strict';

// Tables ---------------------------------------------------------------------------------------------------
const ARSENAL_JOBS=['warrior','shadow','paladin','mage','archer'];
const ARSENAL_GRADES=[
 {key:'common',name:'일반',prefix:'단조',mult:1,color:'#c9ced8',base:2000},
 {key:'rare',name:'희귀',prefix:'청강',mult:1.12,color:'#7fc8ff',base:8000},
 {key:'hero',name:'영웅',prefix:'자수정',mult:1.25,color:'#c69bff',base:30000},
 {key:'legend',name:'전설',prefix:'황금 성운',mult:1.4,color:'#ffc35c',base:120000},
 {key:'myth',name:'신화',prefix:'천공의',mult:1.6,color:'#ff7d7d',base:500000}
];
// [art key, name, specialty, values by grade]
const ARSENAL_TYPES={
 warrior:[['greatsword','대검','area',[4,7,11,16,22]],['axe','전투도끼','bleed',[4,7,11,16,22]],['spear','장창','pen',[2,4,6,9,12]]],
 shadow:[['dagger','단검','crit',[2,3,5,7,10]],['twinblades','쌍검','speed',[3,5,8,12,16]],['claw','발톱','leech',[1,2,3,4,6]]],
 paladin:[['mace','철퇴','stun',[2,3,5,7,10]],['swordshield','기사검·방패','dr',[2,4,6,9,12]],['holyspear','성창','holy',[4,7,11,16,22]]],
 mage:[['staff','지팡이','skill',[4,7,11,16,22]],['grimoire','마도서','cdr',[2,4,6,8,10]],['orb','보주','element',[4,7,11,16,22]]],
 archer:[['longbow','장궁','boss',[5,9,14,20,28]],['crossbow','석궁','pierce',[4,7,11,16,22]],['recurve','연궁','multi',[4,7,11,16,22]]]
};
const ARSENAL_SPECIALTY={
 area:['광역 스킬 피해','%'],bleed:['출혈 확률','%'],pen:['방어 관통','%p'],crit:['치명타 확률','%p'],speed:['공격속도','%'],
 leech:['흡혈','%'],stun:['기절 확률','%'],dr:['받는 피해 감소','%'],holy:['신성(스킬) 피해','%'],skill:['스킬 피해','%'],
 cdr:['쿨타임 감소','%'],element:['속성 스킬 피해','%'],boss:['보스 피해','%'],pierce:['관통 화살 확률','%'],multi:['다발 확률','%']
};
const STIGMA_STATS=[
 ['atk','공격력','%',[[2,4],[4,6],[6,9],[9,12]]],
 ['skill','스킬 피해','%',[[3,5],[5,8],[8,12],[12,16]]],
 ['critDmg','치명타 피해','%',[[3,5],[5,8],[8,12],[12,18]]],
 ['boss','보스 피해','%',[[4,7],[7,11],[11,16],[16,24]]],
 ['speed','공격속도','%',[[2,3],[3,5],[5,7],[7,10]]],
 ['pen','방어 관통','%p',[[1,2],[2,3],[3,5],[5,7]]],
 ['hp','최대 체력','%',[[3,5],[5,8],[8,12],[12,16]]],
 ['gold','골드 획득','%',[[4,7],[7,11],[11,16],[16,24]]]
];
const STIGMA_TIERS=[['희미함','faint'],['빛남','bright'],['찬란함','radiant'],['성운','nebula']];
const STIGMA_TIER_ODDS=[75,20,4.5,.5];
const STIGMA_COLORS=[['fire','불','#ff8a5c'],['frost','얼음','#86dcff'],['storm','번개','#c9a6ff'],['light','빛','#ffe08a'],['dark','어둠','#a98bff']];
// Two lines of a colour: a small bonus. Three: the colour's resonance.
const STIGMA_RESONANCE={
 fire:{two:['skill',5,'스킬 피해 +5%'],three:'5번째 타격마다 화염 폭발 (공격력 120%)'},
 frost:{two:['critDmg',5,'치명타 피해 +5%'],three:'치명타 시 15% 확률로 빙결 (적의 다음 공격 무산)'},
 storm:{two:['speed',3,'공격속도 +3%'],three:'5번째 타격마다 낙뢰 (공격력 150%)'},
 light:{two:['hp',5,'최대 체력 +5%'],three:'스킬을 쓸 때 체력 2% 회복'},
 dark:{two:['boss',5,'보스 피해 +5%'],three:'보스 체력 50% 이하일 때 피해 +12%'}
};
const ARSENAL_PARTS=['무기','투구','갑옷','하의','장갑','신발','장신구'];
const ARSENAL_PART_ART=['','helm','chest','legs','gloves','boots','trinket'];
// Named sets. Bonuses at 2 / 4 / 7 parts; one unique line per part; a weapon for each class.
const NAMED_SETS={
 warden:{name:'망각의 수문장',type:0,
  bonus:[['atk',6,'공격력 +6%'],['boss',12,'보스 피해 +12%'],['lowBoss30',25,'보스 체력 30% 이하일 때 피해 +25%']],
  parts:[null,['수문장의 투구','bossOpen','보스전 시작 5초간 받는 피해 −15%'],['망각의 흉갑','lowHpDr','체력 50% 이하일 때 받는 피해 −10%'],
   ['묘역 순찰자의 각반','killHeal','적을 쓰러뜨릴 때마다 체력 3% 회복'],['유령불 건틀릿','critGhost','치명타 시 유령불 추가 피해 (공격력 30%)'],
   ['침묵의 철장화','killHaste','적 처치 시 2초간 공격속도 +10%'],['잊힌 맹세의 인장','bossFlat','보스 피해 +8%']],
  weapons:{warrior:['수문장의 처형검','execute','보스에게 5번째 타격마다 처형 일격 (공격력 250%)'],shadow:['망령의 속삭임','echo','치명타 시 20% 확률로 그림자 일격 1회 추가'],
   paladin:['묘역의 종','bell','기절 발동 후 3초간 받는 피해 −20%'],mage:['망각의 등불','lamp','스킬 처치 시 모든 쿨타임 0.5초 감소'],archer:['망자의 활','twice','보스에게 화살이 두 번 꽂힘 (두 번째 40%)']}},
 ember:{name:'잿불 대장군',type:1,
  bonus:[['critDmg',10,'치명타 피해 +10%'],['speed',8,'공격속도 +8%'],['emberBurst',200,'5번째 타격마다 잿불 폭발 (공격력 200%)']],
  parts:[null,['대장군의 화염투구','fireSkill10','불 속성 스킬 피해 +10%'],['잿불 판금갑','burnBack','피격 시 10% 확률로 적에게 화상'],
   ['용광 각반','burnFocus','화상 입은 적에게 피해 +12%'],['제련공의 화염장갑','speed6','공격속도 +6%'],
   ['잿길 군화','killRage','적 처치 후 3초간 공격력 +15%'],['불씨의 심장 목걸이','critDmg12','치명타 피해 +12%']],
  weapons:{warrior:['대장군의 잿불도끼','emberAxe','출혈 대신 화상, 화상 적 치명타 피해 +25%'],shadow:['쌍둥이 불꽃','twinFlame','연속 10타마다 잿불 회오리 (공격력 150%)'],
   paladin:['용광의 방벽','reflect','막아낸 피해의 20%를 불꽃으로 되돌려 줌'],mage:['불의 연대기','fireSkill20','불 속성 스킬 피해 +20%'],archer:['잿불 화포','cannon','관통 화살이 화상을 남김']}},
 frost:{name:'서리왕의 유산',type:2,
  bonus:[['hp',10,'최대 체력 +10%'],['skill',12,'스킬 피해 +12%'],['frostSet',20,'스킬 적중 시 10% 확률 빙결, 빙결 적 피해 +20%']],
  parts:[null,['서리왕의 왕관','skill8','스킬 피해 +8%'],['빙결의 왕포','dr8','받는 피해 −8%'],
   ['얼음 결의 각반','frozenCrit','빙결된 적에게 치명타 확률 +10%p'],['서리손 장갑','cdr5','스킬 쿨타임 −5%'],
   ['눈길 군화','bossHaste','보스전 공격속도 +8%'],['서리왕의 반지','hp8','최대 체력 +8%']],
  weapons:{warrior:['서리왕의 창','frostSpear','관통 화살·5번째 타격이 적을 1초 빙결'],shadow:['빙하 발톱','frostClaw','빙결된 적에게 흡혈 2배'],
   paladin:['새벽 서리 성창','dawnHeal','스킬 회복량 +30%'],mage:['얼어붙은 별의 보주','frostOrb','얼음 속성 스킬 피해 +20%, 빙결 +0.5초'],archer:['눈보라 연궁','blizzard','다발 화살 1발 추가']}}
};
// Expedition dungeons and their five tiers. Tier: [name, stamina, weapon grade odds, named %, stage offset]
const ARSENAL_DUNGEONS=[
 {key:'tomb',name:'망각의 병기 묘역',stage:60,set:'warden',region:6,mobs:['묘역 망령','녹슨 파수병','무덤 까마귀'],elite:'묘지기 기사',boss:'망각의 수문장'},
 {key:'foundry',name:'잿불 제련소',stage:120,set:'ember',region:4,mobs:['잿불 정령','용광로 일꾼','숯검댕 사냥개'],elite:'제련소 감독관',boss:'잿불 대장군'},
 {key:'frost',name:'서리왕의 무덤',stage:160,set:'frost',region:5,mobs:['서리 해골','얼음 늑대','눈보라 유령'],elite:'서리 근위대장',boss:'서리왕의 그림자'}
];
const EXPEDITION_TIERS=[
 ['보통',8,[86,12,1.8,.2,0],.02,0],['숙련',10,[83,14,2.6,.4,0],.04,240],['명장',12,[80,16,3.5,.5,0],.07,600],
 ['전설',14,[76,19,4.3,.7,0],.12,1200],['심연',16,[72,22,5,1,0],.2,2100]
];
const EXPEDITION_STAMINA=300,EXPEDITION_WEAPON_CHANCE=.12,EXPEDITION_PITY=800,ARSENAL_CAPACITY=100;
// Whether a run can be won is the stored character's power (expeditionWinnable) and stamina bounds a day;
// EXPEDITION_MIN_MS only stops a finish from being claimed in the same moment as the start (see MATERIAL_MIN_MS).
const EXPEDITION_MIN_MS=3000,EXPEDITION_STALE_MS=30*60000,EXPEDITION_TIME=150;
// Dismantle: ingots and refining stones by grade, plus one ingot per enhancement step.
const ARSENAL_DISMANTLE=[[1,1],[2,3],[4,8],[8,20],[16,50]];
const NAMED_ESSENCE_PER_DUPLICATE=10;

// Ledger ---------------------------------------------------------------------------------------------------
function arsenalDay(now){return new Date(now).toISOString().slice(0,10)}
function emptyArsenal(){
 return {v:1,rev:0,seq:0,items:{},equip:{},named:{},stamina:{day:'',used:0},run:null,pity:{},cleared:{},log:[],
  mats:{ingot:0,stone:0,core:0,essence:0,crystal:{fire:0,frost:0,storm:0,light:0,dark:0},blueprint:{0:0,1:0,2:0}}};
}
const ARSENAL_EMPTY=Object.freeze(emptyArsenal());
// The ledger of a record (read-only unless `create`).
function arsenalOf(state=s,create=false){
 const book=state?.economyClaims;
 if(book?.arsenal?.v===1)return book.arsenal;
 if(!create)return ARSENAL_EMPTY;
 state.economyClaims=book&&typeof book==='object'?book:{};
 return state.economyClaims.arsenal=emptyArsenal();
}
function arsenalStamina(book,now=Date.now()){return book.stamina.day===arsenalDay(now)?Math.max(0,EXPEDITION_STAMINA-book.stamina.used):EXPEDITION_STAMINA}
function arsenalList(book){return Object.values(book.items||{})}
function arsenalWeaponCount(book){return arsenalList(book).length}

// Items ----------------------------------------------------------------------------------------------------
function weightedIndex(odds,random){
 const total=odds.reduce((n,x)=>n+x,0);let draw=random()*total;
 for(let i=0;i<odds.length;i++){if(odds[i]<=0)continue;draw-=odds[i];if(draw<0)return i}
 return odds.findLastIndex(x=>x>0);
}
function rollStigmaLine(tier,random,color=null,exclude=[]){
 const open=STIGMA_STATS.map((_,i)=>i).filter(i=>!exclude.includes(i));
 const stat=open[Math.floor(random()*open.length)],[lo,hi]=STIGMA_STATS[stat][3][tier];
 return [stat,lo+Math.floor(random()*(hi-lo+1)),color??Math.floor(random()*STIGMA_COLORS.length)];
}
function rollStigma(lines,random,tier=weightedIndex(STIGMA_TIER_ODDS,random)){
 const rows=[];
 for(let i=0;i<lines;i++)rows.push(rollStigmaLine(tier,random,null,rows.map(r=>r[0])));
 return {st:tier,l:rows};
}
function arsenalId(book,random){
 book.seq++;
 let tag='';for(let i=0;i<3;i++)tag+=Math.floor(random()*0x100000).toString(16).padStart(5,'0');
 return 'a'+book.seq.toString(36)+tag;
}
function makeArsenalWeapon(book,job,type,grade,random,now,named=null){
 return {id:arsenalId(book,random),job,t:type,g:grade,...(named?{ns:named}:{}),...rollStigma(named?4:3,random),plus:0,aw:0,tr:5,lk:false,at:now};
}
function makeNamedArmor(book,set,part,random,now){
 return {id:arsenalId(book,random),p:part,g:3,ns:set,...rollStigma(2,random),plus:0,tr:5,lk:false,at:now};
}
function arsenalIsWeapon(item){return Number.isInteger(item?.t)}
function arsenalName(item){
 if(item?.ns){
  const set=NAMED_SETS[item.ns];
  return arsenalIsWeapon(item)?set.weapons[item.job][0]:set.parts[item.p][0];
 }
 const row=ARSENAL_TYPES[item?.job]?.[item?.t];
 return row?ARSENAL_GRADES[item.g].prefix+' '+row[1]:'무기';
}
function arsenalArt(item){
 const dir='./assets/arsenal/';
 if(item?.ns)return dir+'named/'+item.ns+'/'+(arsenalIsWeapon(item)?item.job+'-'+ARSENAL_TYPES[item.job][item.t][0]:ARSENAL_PART_ART[item.p])+'.webp';
 const row=ARSENAL_TYPES[item?.job]?.[item?.t];
 return row?dir+'weapons/'+item.job+'-'+row[0]+'-'+ARSENAL_GRADES[item.g].key+'.webp':'';
}
function arsenalSpecialty(item){
 if(!arsenalIsWeapon(item))return null;
 const [, ,key,values]=ARSENAL_TYPES[item.job][item.t];
 return {key,value:values[item.g]*(item.aw>=1?1.5:1)};
}
function stigmaLineText(line){
 const [stat,value,color]=line,row=STIGMA_STATS[stat];
 return {label:row[1]+' +'+value+row[2],color:STIGMA_COLORS[color]};
}
function stigmaColorCounts(item){
 const counts={};for(const [, ,c] of item?.l||[])counts[STIGMA_COLORS[c][0]]=(counts[STIGMA_COLORS[c][0]]||0)+1;return counts;
}
// The gold reference price used by the market: grade x enhancement x stigma tier x awakening.
function arsenalBasePrice(item){
 return Math.round(ARSENAL_GRADES[item.g].base*(1+.12*(item.plus||0))*[1,1.5,3,8][item.st]*[1,2,4][item.aw||0]);
}

// Expedition -----------------------------------------------------------------------------------------------
function expeditionTierStage(d,t){return Math.min(CAMPAIGN_LIMIT,ARSENAL_DUNGEONS[d].stage+EXPEDITION_TIERS[t][4])}
// The total health of a run: three waves, an elite and the boss, worth about forty campaign enemies of its stage.
function expeditionPhases(d,t){
 const hp=campaignEnemyHp(expeditionTierStage(d,t))*(1+t*.15);
 return [6,6,6,9,13].map(n=>Math.ceil(hp*n));
}
// The attack that clears a run in about ninety seconds at the current expected damage per second.
function expeditionTotalHp(d,t){return expeditionPhases(d,t).reduce((n,x)=>n+x,0)}
function expeditionRecommended(d,t){
 const dps=Math.max(1,combatPower());
 return Math.ceil(power()*expeditionTotalHp(d,t)/90/dps);
}
// The server's check: the stored character's damage clears the run within its time, with room for good fortune.
function expeditionWinnable(d,t){return combatPower()*EXPEDITION_TIME*1.5>=expeditionTotalHp(d,t)}
function expeditionOpen(state,d,t){
 const book=arsenalOf(state),dungeon=ARSENAL_DUNGEONS[d];
 if(!dungeon||!EXPEDITION_TIERS[t])return false;
 if((state.maxStage||1)<=dungeon.stage)return false;
 return t===0||(book.cleared[dungeon.key]||0)>=t;
}
function expeditionLoot(state,book,d,t,random,now){
 const dungeon=ARSENAL_DUNGEONS[d],tier=EXPEDITION_TIERS[t],out={gold:0,xp:0,mats:{},gear:null,items:[],overflow:[]};
 const idle=offlineGains(60+30*t);
 out.gold=Math.floor(idle.gold*(1.4+.3*t));out.xp=Math.floor(idle.xp*(1.2+.2*t));
 state.gold+=out.gold;gainXP(out.xp);
 // Materials for the blacksmith: ingots, refining stones and one random crystal.
 const mats=book.mats,ingot=1+t+Math.floor(random()*2),stone=1+Math.floor(t/2)+Math.floor(random()*2),crystal=STIGMA_COLORS[Math.floor(random()*5)][0];
 mats.ingot+=ingot;mats.stone+=stone;mats.crystal[crystal]++;
 out.mats={ingot,stone,crystal};
 // No ordinary armour here: that comes from the anvil, so the two never compete.
 const job=ARSENAL_JOBS.includes(state.classId)?state.classId:'warrior';
 const add=item=>{
  if(arsenalWeaponCount(book)<ARSENAL_CAPACITY){book.items[item.id]=item;out.items.push(item)}
  else{out.overflow.push(dismantleArsenal(book,item));}
 };
 if(random()<EXPEDITION_WEAPON_CHANCE)add(makeArsenalWeapon(book,job,Math.floor(random()*3),weightedIndex(tier[2],random),random,now));
 // Named: the tier's chance, certain after 300 runs without one in this dungeon (counted by the server).
 const pity=book.pity[dungeon.key]||0;
 if(pity+1>=EXPEDITION_PITY||random()*100<tier[3]){
  book.pity[dungeon.key]=0;
  const part=Math.floor(random()*7),set=dungeon.set;
  add(part===0?makeArsenalWeapon(book,job,NAMED_SETS[set].type,3,random,now,set):makeNamedArmor(book,set,part,random,now));
 }else book.pity[dungeon.key]=pity+1;
 return out;
}
function dismantleArsenal(book,item){
 const [ingot,stone]=ARSENAL_DISMANTLE[item.g]||[1,1],gain={ingot:ingot+(item.plus||0),stone,essence:item.ns?NAMED_ESSENCE_PER_DUPLICATE:0};
 book.mats.ingot+=gain.ingot;book.mats.stone+=gain.stone;book.mats.essence+=gain.essence;
 return {name:arsenalName(item),...gain};
}
// Commands -------------------------------------------------------------------------------------------------
// input.op: 'start' {d,t} · 'finish' {run,win} · 'equip' {id} · 'unequip' {slot} · 'lock' {id,on} · 'dismantle' {ids}
function economyArsenalRule(state,input,random,now,meta={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('요청을 확인하세요');
 const active=s;s=state;
 try{
  const book=arsenalOf(state,true);
  const result=arsenalCommand(state,book,input,random,now,meta);
  book.rev++;
  return result;
 }finally{s=active}
}
function arsenalItem(book,id){
 if(typeof id!=='string'||!Object.hasOwn(book.items,id))throw Error('무기를 찾을 수 없습니다');
 return book.items[id];
}
function arsenalWorn(book,id){return Object.values(book.equip).includes(id)||Object.values(book.named).includes(id)}
function arsenalCommand(state,book,input,random,now,meta={}){
 switch(input.op){
  case 'start':{
   const {d,t}=input;
   if(!Number.isInteger(d)||!Number.isInteger(t)||!expeditionOpen(state,d,t))throw Error('아직 열리지 않은 원정입니다');
   const cost=EXPEDITION_TIERS[t][1];
   if(book.stamina.day!==arsenalDay(now))book.stamina={day:arsenalDay(now),used:0};
   if(EXPEDITION_STAMINA-book.stamina.used<cost)throw Error('원정 행동력이 부족합니다');
   book.stamina.used+=cost;
   let id='';for(let i=0;i<4;i++)id+=Math.floor(random()*0x10000).toString(16).padStart(4,'0');
   // A new run replaces one left open: its stamina was already spent.
   book.run={id,d,t,at:now};
   return {op:'start',run:id,d,t,stamina:arsenalStamina(book,now)};
  }
  case 'finish':{
   const run=book.run;
   if(!run||run.id!==input.run)throw Error('이미 정산된 원정입니다');
   book.run=null;
   const elapsed=now-run.at,dungeon=ARSENAL_DUNGEONS[run.d];
   let win=input.win===true&&elapsed>=EXPEDITION_MIN_MS&&elapsed<=EXPEDITION_STALE_MS;
   // The character the server holds must be able to clear the tier (half the recommended power).
   if(win&&!expeditionWinnable(run.d,run.t))win=false;
   const entry={d:run.d,t:run.t,win,at:now};
   let loot=null;
   if(win){
    loot=expeditionLoot(state,book,run.d,run.t,random,now);
    book.cleared[dungeon.key]=Math.max(book.cleared[dungeon.key]||0,Math.min(EXPEDITION_TIERS.length-1,run.t+1));
    entry.gold=loot.gold;entry.items=loot.items.map(item=>item.id);
   }
   book.log=[entry,...book.log].slice(0,20);
   const announce=loot?loot.items.filter(item=>item.g>=3||item.ns).map(item=>({id:item.id,name:arsenalName(item)})):[];
   return {op:'finish',win,d:run.d,t:run.t,announce,loot:loot&&{gold:loot.gold,xp:loot.xp,mats:loot.mats,gear:loot.gear,items:loot.items,overflow:loot.overflow},stamina:arsenalStamina(book,now)};
  }
  case 'equip':{
   const item=arsenalItem(book,input.id);
   if(arsenalIsWeapon(item)){
    if(item.job!==state.classId)throw Error('내 직업의 무기만 장착할 수 있습니다');
    book.equip[item.job]=item.id;
   }else book.named[item.p]=item.id;
   return {op:'equip',id:item.id};
  }
  case 'unequip':{
   const slot=input.slot;
   if(ARSENAL_JOBS.includes(slot))delete book.equip[slot];
   else if(Number.isInteger(slot)&&slot>=1&&slot<=6)delete book.named[slot];
   else throw Error('장착 칸을 확인하세요');
   return {op:'unequip',slot};
  }
  case 'lock':{
   const item=arsenalItem(book,input.id);item.lk=input.on===true;
   return {op:'lock',id:item.id,on:item.lk};
  }
  case 'dismantle':{
   const ids=input.ids;
   if(!Array.isArray(ids)||!ids.length||ids.length>50||new Set(ids).size!==ids.length)throw Error('분해할 무기를 고르세요');
   const items=ids.map(id=>arsenalItem(book,id));
   if(items.some(item=>item.lk||arsenalWorn(book,item.id)))throw Error('장착 중이거나 잠긴 무기는 분해할 수 없습니다');
   const gained={ingot:0,stone:0,essence:0};
   for(const item of items){
    const gain=dismantleArsenal(book,item);delete book.items[item.id];
    for(const key of Object.keys(gained))gained[key]+=gain[key];
   }
   return {op:'dismantle',count:items.length,gained};
  }
  default:throw Error('지원하지 않는 요청입니다');
 }
}
runEconomyRule=actionLayer('runEconomyRule','arsenal',runEconomyRule,prev=>function(state,action,input,random,now,meta={}){
 return action==='arsenal'?economyArsenalRule(state,input,random,now,meta):prev(state,action,input,random,now,meta);
});

// Effects of the equipped items ----------------------------------------------------------------------------
const arsenalEffectCache=new WeakMap();
function arsenalEquipped(state=s){
 const book=arsenalOf(state);
 const weapon=book.items[book.equip[state?.classId]]||null;
 const named=[];
 for(let p=1;p<=6;p++){const item=book.items[book.named[p]];if(item&&item.p===p)named.push(item)}
 return {book,weapon:weapon&&weapon.job===state.classId?weapon:null,named};
}
function arsenalEffects(state=s){
 const book=arsenalOf(state);
 const key=state?.classId+':'+book.rev;
 const cached=arsenalEffectCache.get(book);
 if(cached?.key===key)return cached.fx;
 const {weapon,named}=arsenalEquipped(state),fx={mult:1,flags:{},atk:0,skill:0,critDmg:0,boss:0,speed:0,pen:0,hp:0,gold:0,crit:0,
  area:0,bleed:0,stun:0,dr:0,leech:0,cdr:0,element:0,pierce:0,multi:0,holy:0,colors:{},sets:{}};
 const worn=[...(weapon?[weapon]:[]),...named];
 if(weapon){
  fx.mult=ARSENAL_GRADES[weapon.g].mult;
  const spec=arsenalSpecialty(weapon);if(spec)fx[spec.key]+=spec.value;
  if(weapon.ns)fx.flags[NAMED_SETS[weapon.ns].weapons[weapon.job][1]]=true;
 }
 for(const item of worn){
  for(const [stat,value,color] of item.l||[]){fx[STIGMA_STATS[stat][0]]+=value;const c=STIGMA_COLORS[color][0];fx.colors[c]=(fx.colors[c]||0)+1}
  if(item.ns)fx.sets[item.ns]=(fx.sets[item.ns]||0)+1;
  if(item.ns&&!arsenalIsWeapon(item))fx.flags[NAMED_SETS[item.ns].parts[item.p][1]]=true;
 }
 // Resonance counts the colours of one item: two or three lines of a colour on the same weapon or piece.
 for(const item of worn){
  for(const [color,count] of Object.entries(stigmaColorCounts(item))){
   const r=STIGMA_RESONANCE[color];
   if(count>=2)fx[r.two[0]]+=r.two[1];
   if(count>=3)fx.flags['res_'+color]=true;
  }
 }
 for(const [set,count] of Object.entries(fx.sets)){
  NAMED_SETS[set].bonus.forEach(([stat,value],i)=>{
   if(count<[2,4,7][i])return;
   if(Object.hasOwn(fx,stat)&&typeof fx[stat]==='number')fx[stat]+=value;else fx.flags[stat]=value;
  });
 }
 const f=fx.flags;
 if(f.bossFlat)fx.boss+=8;if(f.speed6)fx.speed+=6;if(f.critDmg12)fx.critDmg+=12;if(f.skill8)fx.skill+=8;
 if(f.dr8)fx.dr+=8;if(f.cdr5)fx.cdr+=5;if(f.hp8)fx.hp+=8;
 arsenalEffectCache.set(book,{key,fx});
 return fx;
}

// Combat ---------------------------------------------------------------------------------------------------
// Short-lived states of the current fight: hit count, burns, freezes and stuns on the enemy, the hero's brief buffs.
const arsenalFight={hits:0,burn:0,frozen:0,stunned:0,haste:0,rage:0,guard:0,skillAt:0,bossKey:'',bossSince:0,busy:false};
function arsenalBossTarget(){
 if(dungeonRun)return dungeonRun.mode==='expedition'?dungeonRun.phase===4:true;
 return typeof stageBossActive==='function'&&stageBossActive();
}
function arsenalTargetRatio(){
 const hp=dungeonRun?dungeonRun.hp:s.enemyHp,max=dungeonRun?dungeonRun.maxHp:maxHp();
 return Math.max(0,hp)/Math.max(1,max);
}
function arsenalNoteBoss(now){
 const key=!arsenalBossTarget()?'':dungeonRun?'d'+(dungeonRun.runId||dungeonRun.mode)+':'+(dungeonRun.phase??0):'s'+s.stage;
 if(key!==arsenalFight.bossKey){arsenalFight.bossKey=key;arsenalFight.bossSince=now}
}
gearValue=actionLayer('gearValue','arsenal',gearValue,prev=>function(g){const v=prev(g);return g?.signature?v*arsenalEffects().mult:v});
power=actionLayer('power','arsenal',power,prev=>function(...args){const v=prev.apply(this,args),fx=arsenalEffects();return fx.atk?Math.floor(v*(1+fx.atk/100)):v});
health=actionLayer('health','arsenal',health,prev=>function(...args){const v=prev.apply(this,args),fx=arsenalEffects();return fx.hp?Math.floor(v*(1+fx.hp/100)):v});
attackSpeed=actionLayer('attackSpeed','arsenal',attackSpeed,prev=>function(...args){
 const v=prev.apply(this,args),fx=arsenalEffects(),now=Date.now();
 const extra=fx.speed+(fx.flags.killHaste&&now<arsenalFight.haste?10:0)+(fx.flags.bossHaste&&arsenalBossTarget()?8:0);
 return extra?v*(1+extra/100):v;
});
criticalChance=actionLayer('criticalChance','arsenal',criticalChance,prev=>function(...args){
 const v=prev.apply(this,args),fx=arsenalEffects();
 const extra=(fx.crit+(fx.flags.frozenCrit&&Date.now()<arsenalFight.frozen?10:0))/100;
 return extra?Math.min(Math.max(v,.6+(s?.classId==='shadow'?.08:0)),v+extra):v;
});
criticalDamageBonus=actionLayer('criticalDamageBonus','arsenal',criticalDamageBonus,prev=>function(...args){const v=prev.apply(this,args),fx=arsenalEffects();return v+fx.critDmg/100});
armorPenetration=actionLayer('armorPenetration','arsenal',armorPenetration,prev=>function(...args){const v=prev.apply(this,args),fx=arsenalEffects();return Math.min(1,v+fx.pen/100)});
function arsenalSkillBonus(k){
 const fx=arsenalEffects(),meta=typeof skillMeta==='function'&&Number.isInteger(k)?skillMeta(k):{target:'single',status:''};
 let bonus=fx.skill+fx.holy;
 if(meta.target==='all')bonus+=fx.area;
 if(['burn','poison','stun'].includes(meta.status))bonus+=fx.element;
 if(meta.status==='burn')bonus+=(fx.flags.fireSkill10?10:0)+(fx.flags.fireSkill20?20:0);
 if(meta.status==='stun'&&fx.flags.frostOrb)bonus+=20;
 return bonus;
}
skillDamage=actionLayer('skillDamage','arsenal',skillDamage,prev=>function(...args){const v=prev.apply(this,args),bonus=arsenalSkillBonus(args[0]);return bonus?Math.ceil(v*(1+bonus/100)):v});
goldGain=actionLayer('goldGain','arsenal',goldGain,prev=>function(...args){const v=prev.apply(this,args),fx=arsenalEffects();return fx.gold?Math.ceil(v*(1+fx.gold/100)):v});
// Extra damage on top of a hit (bursts, echoes, bleeding). It never carries into the next enemy.
function arsenalExtra(amount,crit=false){
 if(!(amount>=1))return;
 arsenalFight.busy=true;try{applyDamageBeforeArsenal(Math.floor(amount),crit)}finally{arsenalFight.busy=false}
}
function arsenalHeal(ratio){
 if(!(ratio>0)||!Number.isFinite(heroCurrentHp)||heroCurrentHp<=0)return;
 heroCurrentHp=Math.min(health(),heroCurrentHp+health()*ratio);
}
function arsenalOnKill(fx,now){
 if(fx.flags.killHeal)arsenalHeal(.03);
 if(fx.flags.killHaste)arsenalFight.haste=now+2000;
 if(fx.flags.killRage)arsenalFight.rage=now+3000;
 if(fx.flags.lamp&&now-arsenalFight.skillAt<1200)cooldowns=cooldowns.map(x=>Math.max(0,x-.5));
 arsenalFight.burn=arsenalFight.frozen=arsenalFight.stunned=0;arsenalFight.hits=0;
}
const applyDamageBeforeArsenal=applyDamage;
applyDamage=actionLayer('applyDamage','arsenal',applyDamage,()=>function(d,crit=false){
 if(arsenalFight.busy||!s?.classId)return applyDamageBeforeArsenal(d,crit);
 const fx=arsenalEffects(),now=Date.now(),boss=arsenalBossTarget(),ratio=arsenalTargetRatio();
 const burning=now<arsenalFight.burn,frozen=now<arsenalFight.frozen;
 let bonus=(boss?fx.boss:0)+(now<arsenalFight.rage?15:0)+(fx.flags.burnFocus&&burning?12:0)+(fx.flags.frostSet&&frozen?20:0)+
  (fx.flags.res_dark&&boss&&ratio<=.5?12:0)+(fx.flags.lowBoss30&&boss&&ratio<=.3?25:0);
 if(crit&&fx.flags.emberAxe&&burning)bonus+=25;
 const dealt=bonus?Math.floor((Number(d)||0)*(1+bonus/100)):d;
 const run=dungeonRun,phase=run?.phase,kills=s.kills,stage=s.stage;
 const result=applyDamageBeforeArsenal(dealt,crit);
 if(result===false||!(dealt>0))return result;
 const killed=run?dungeonRun!==run||run.phase!==phase:s.kills!==kills||s.stage!==stage;
 if(fx.leech)arsenalHeal(dealt*fx.leech/100*(fx.flags.frostClaw&&frozen?2:1)/Math.max(1,health()));
 if(killed){arsenalOnKill(fx,now);return result}
 const hits=++arsenalFight.hits,attack=power(),random=Math.random;
 if(hits%5===0){
  if(fx.flags.res_fire)arsenalExtra(attack*1.2);
  if(fx.flags.res_storm)arsenalExtra(attack*1.5);
  if(fx.flags.emberBurst)arsenalExtra(attack*2);
  if(fx.flags.execute&&boss)arsenalExtra(attack*2.5,true);
  if(fx.flags.frostSpear)arsenalFight.frozen=now+(boss?300:1000);
 }
 if(hits%10===0&&fx.flags.twinFlame)arsenalExtra(attack*1.5);
 if(crit){
  if(fx.flags.critGhost)arsenalExtra(attack*.3);
  if(fx.flags.echo&&random()<.2)arsenalExtra(dealt,true);
  if(fx.flags.res_frost&&random()<.15)arsenalFight.frozen=now+(boss?300:1000);
 }
 if(fx.bleed&&random()<fx.bleed/100){
  if(fx.flags.emberAxe)arsenalFight.burn=now+3000;
  arsenalExtra(attack*.6);
 }
 if(fx.stun&&random()<fx.stun/100){arsenalFight.stunned=now+(boss?300:1000);if(fx.flags.bell)arsenalFight.guard=now+3000}
 if(fx.pierce&&random()<fx.pierce/100){if(fx.flags.cannon)arsenalFight.burn=now+3000;arsenalExtra(attack*.5)}
 if(fx.multi&&random()<fx.multi/100)arsenalExtra(attack*(fx.flags.blizzard?.85:.5));
 if(fx.flags.twice&&boss)arsenalExtra(dealt*.4);
 return result;
});
applyHeroDamage=actionLayer('applyHeroDamage','arsenal',applyHeroDamage,prev=>function(amount,source){
 if(!s?.classId)return prev(amount,source);
 const fx=arsenalEffects(),now=Date.now();arsenalNoteBoss(now);
 // A frozen or stunned enemy loses its attack.
 if(now<arsenalFight.frozen||now<arsenalFight.stunned)return 0;
 const low=heroCurrentHp/Math.max(1,health())<=.5;
 const cut=Math.min(60,fx.dr+(fx.flags.lowHpDr&&low?10:0)+(fx.flags.bossOpen&&arsenalBossTarget()&&now-arsenalFight.bossSince<5000?15:0)+(now<arsenalFight.guard?20:0));
 const taken=cut?amount*(1-cut/100):amount;
 const actual=prev(taken,source);
 if(actual>0){
  if(fx.flags.reflect&&cut)arsenalExtra((amount-taken)*.2);
  if(fx.flags.burnBack&&Math.random()<.1)arsenalFight.burn=now+3000;
 }
 return actual;
});
cast=actionLayer('cast','arsenal',cast,prev=>function(i,...rest){
 const before=cooldowns[i],ok=prev(i,...rest);
 if(!s?.classId||!(cooldowns[i]>before))return ok;
 const fx=arsenalEffects(),now=Date.now(),k=s.slots[i],meta=typeof skillMeta==='function'?skillMeta(k):{status:''};
 arsenalFight.skillAt=now;
 if(fx.cdr)cooldowns[i]*=1-Math.min(40,fx.cdr)/100;
 if(fx.flags.res_light)arsenalHeal(.02);
 if(fx.flags.dawnHeal&&meta.status==='heal')arsenalHeal(.045);
 if(fx.flags.frostSet&&Math.random()<.1)arsenalFight.frozen=now+(arsenalBossTarget()?300:1000)+(fx.flags.frostOrb?500:0);
 return ok;
});

// Expedition runs on the battle field ------------------------------------------------------------------------
// expeditionSettling: a finished run the server has not answered yet; a new start would replace it (see materialSettling).
let expeditionSettling=false,expeditionAuto=false,expeditionBusy=false,expeditionPick={d:0,t:0},expeditionLast=null,expeditionNextAt=0;
function arsenalSend(input){
 if(saveGuard.usesServer?.())return saveGuard.command('arsenal',input);
 try{const result=economyArsenalRule(s,input,Math.random,Date.now());save();paint();return Promise.resolve(result)}
 catch(error){notice(error.message);return Promise.resolve(null)}
}
function expeditionBlock(d,t){
 if(expeditionSettling)return '전리품 정리 중입니다';
 if(dungeonRun)return '다른 전투가 끝난 뒤 입장할 수 있습니다';
 if(!expeditionOpen(s,d,t))return (s.maxStage||1)<=ARSENAL_DUNGEONS[d].stage?'STAGE '+ARSENAL_DUNGEONS[d].stage+' 클리어 시 열립니다':'앞 난이도를 먼저 깨 주세요';
 if(arsenalStamina(arsenalOf())<EXPEDITION_TIERS[t][1])return '원정 행동력이 부족합니다 · 매일 09:00 충전';
 return '';
}
function startExpedition(d=expeditionPick.d,t=expeditionPick.t){
 if(expeditionBusy)return false;
 const block=expeditionBlock(d,t);if(block){notice(block);if(expeditionAuto&&block!==''){expeditionAuto=false}return false}
 expeditionBusy=true;
 return arsenalSend({op:'start',d,t}).then(result=>{
  if(!result?.run||dungeonRun)return false;
  beginExpedition(d,t,result.run);return true;
 }).finally(()=>{expeditionBusy=false});
}
function beginExpedition(d,t,runId){
 const phases=expeditionPhases(d,t);
 challengeResult=null;
 dungeonRun={mode:'expedition',d,t,runId,phase:0,phases,hp:phases[0],maxHp:phases[0],time:EXPEDITION_TIME,damage:0,startPower:power(),startedAt:Date.now(),i:0,n:ARSENAL_DUNGEONS[d].region*10+1};
 Object.assign(arsenalFight,{hits:0,burn:0,frozen:0,stunned:0,haste:0,rage:0,guard:0});
 heroCurrentHp=health();navigate('home');paint();save();
 banner(ARSENAL_DUNGEONS[d].name+' · '+EXPEDITION_TIERS[t][0]);
 return true;
}
const EXPEDITION_PHASE_NAMES=['웨이브 1/3','웨이브 2/3','웨이브 3/3','정예','보스'];
encounterFor=actionLayer('encounterFor','arsenal',encounterFor,prev=>function(stage,run=null){
 if(run?.mode!=='expedition')return prev(stage,run);
 const x=ARSENAL_DUNGEONS[run.d],biome=BIOMES[x.region],phase=run.phase||0,boss=phase===4,variant=boss?3:phase===3?0:phase%3;
 return {region:x.region,variant,boss:phase>=3,name:boss?x.boss:phase===3?x.elite:x.mobs[phase],art:'creature_'+x.region+'_'+variant,background:'region_'+x.region,cycle:1+run.t};
});
finishDungeon=actionLayer('finishDungeon','arsenal',finishDungeon,prev=>function(win){
 const run=dungeonRun;
 if(run?.mode!=='expedition')return prev(win);
 if(win&&!run.abandoned&&run.phase<4){
  run.phase++;run.maxHp=run.phases[run.phase];run.hp=run.maxHp;
  banner(EXPEDITION_PHASE_NAMES[run.phase]);paintBattle();return true;
 }
 dungeonRun=null;heroCurrentHp=health();paint();
 const won=!!win&&!run.abandoned;
 if(run.abandoned)expeditionAuto=false;
 // The server settles a run only after its shortest time. A quick clear waits for it here.
 const wait=Math.max(0,EXPEDITION_MIN_MS+400-(Date.now()-run.startedAt));
 if(won&&wait>0)banner('전리품 정리 중 · '+Math.ceil(wait/1000)+'초',Math.min(4000,wait));
 expeditionSettling=true;
 setTimeout(()=>settleExpedition(run,won),won?wait:0);
 return true;
});
function settleExpedition(run,won){
 const owner=s;
 arsenalSend({op:'finish',run:run.runId,win:won}).finally(()=>{expeditionSettling=false}).then(result=>{
  if(owner!==s)return;
  expeditionLast=result||{op:'finish',win:false,d:run.d,t:run.t,loot:null};
  if(result?.loot)for(const item of result.loot.items)if(item.g>=3||item.ns)playSound('victory');
  paint();
  const cost=EXPEDITION_TIERS[run.t][1];
  if(expeditionAuto&&result?.win&&(result.stamina??0)>=cost){
   notice(expeditionSummary(result));expeditionNextAt=Date.now()+2500;
   setTimeout(()=>{if(expeditionAuto&&owner===s&&!dungeonRun&&Date.now()>=expeditionNextAt-50)startExpedition(run.d,run.t)},2500);
   return;
  }
  if(expeditionAuto&&result?.win)notice('원정 행동력이 모두 소모되어 반복 입장을 멈췄습니다');
  expeditionAuto=false;openMenu('expeditionResult');
 });
}
function expeditionSummary(result){
 if(!result?.win)return '원정 실패';
 const items=result.loot?.items||[];
 return '원정 완료 · 골드 '+compact(result.loot.gold)+(items.length?' · '+items.map(arsenalName).join(', '):'');
}
