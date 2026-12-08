/* Stable IDs: equipment remains part+rarity; legacy pet indices keep their levels. */
'use strict';
// Four seven-day tracks. One source drives payment, calendar art and reward details.
const MONTHLY_ATTENDANCE_REWARDS=[
 [{ore:30},{stones:30},{shards:10},{gems:50},{relicShards:3},{summonTickets:1},{rouletteCoins:1,gems:100}],
 [{ore:40},{stones:40},{shards:15},{gems:75},{relicShards:4},{summonTickets:1},{rouletteCoins:1,gems:150}],
 [{ore:50},{stones:60},{shards:25},{gems:75},{relicShards:6},{summonTickets:2},{rouletteCoins:1,gems:200}],
 [{ore:60},{stones:70},{shards:30},{gems:100},{relicShards:7},{summonTickets:2},{rouletteCoins:1,gems:250}]
].flat().map(Object.freeze);
Object.freeze(MONTHLY_ATTENDANCE_REWARDS);
function normalizeMonthlyRecord(raw={}){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))raw={};
 const count=Math.max(0,Math.min(28,Math.floor(Number(raw.count)||0)));
 const legacyCount=raw.rewardsVersion===2?Math.max(0,Math.min(count,Math.floor(Number(raw.legacyCount)||0))):count;
 const earned=Math.max(count,Math.min(28,Math.floor(Number(raw.earned)||0)));
 return {count,earned,last:typeof raw.last==='string'?raw.last:'',rewardsVersion:2,legacyCount};
}
const SEVEN_ATTENDANCE_REWARDS=[{gems:100},{ore:30},{summonTickets:2},{gems:300},{relicShards:10},{tickets:2},{gems:1000,ore:100}];
function monthlyRecord(key=attendanceDay().slice(0,7)){return normalizeMonthlyRecord(s.monthlyAttendance[key])}
function validAttendanceDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const time=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
}
function restoreAttendance(a,raw){
 const book=raw?.attendanceBook;
 if(book&&typeof book==='object'){
  a.attendanceBook={last:validAttendanceDate(book.last)?book.last:'',pending:Math.floor(bounded(book.pending,0,365250))};
  return;
 }
 // Older saves recorded receipts and the last active game day, but no complete login calendar.
 const now=attendanceDay(),known=day=>validAttendanceDate(day)&&day<=now;
 const paid=new Set(Object.keys(a.newbieDays).filter(day=>a.newbieDays[day]===true&&known(day)));
 if(known(a.lastAttendance))paid.add(a.lastAttendance);
 const evidence=[...paid,raw?.day,...Object.values(a.monthlyAttendance).map(m=>m.last)];
 if(Number.isFinite(raw?.joinedAt)&&raw.joinedAt>0&&raw.joinedAt<=Date.now())evidence.push(attendanceDay(koreaDayNumber(raw.joinedAt)));
 if(Number.isInteger(raw?.lastFreeSkillDay)&&raw.lastFreeSkillDay>0&&raw.lastFreeSkillDay<=koreaDayNumber())evidence.push(attendanceDay(raw.lastFreeSkillDay));
 const days=[...new Set(evidence.filter(known))].sort();
 const allReceiptsKnown=paid.size>=a.attendance;
 a.attendanceBook={last:days.at(-1)||'',pending:days.filter(day=>!paid.has(day)&&(allReceiptsKnown||day>a.lastAttendance)).length};
 const months=new Map();
 for(const day of days){
  const month=day.slice(0,7);
  if(!months.has(month))months.set(month,[]);
  months.get(month).push(day);
 }
 for(const [month,visits] of months){
  const m=normalizeMonthlyRecord(a.monthlyAttendance[month]);
  const prior=visits.filter(day=>day<=m.last).length;
  m.earned=Math.min(28,known(m.last)?Math.max(m.count,prior)+visits.length-prior:Math.max(m.count,visits.length));
  a.monthlyAttendance[month]=m;
 }
}
function recordAttendanceVisit(){
 if(!s||document.hidden)return false;
 const day=attendanceDay(),book=s.attendanceBook;
 if(day<=book.last)return false;
 const month=day.slice(0,7),m=monthlyRecord(month);
 book.last=day;book.pending++;
 m.earned=Math.min(28,m.earned+1);s.monthlyAttendance[month]=m;
 return true;
}
function refreshAttendance(){
 if(!recordAttendanceVisit())return;
 save();if(view==='attendance')render();
}
function monthlyPending(){return Object.values(s.monthlyAttendance).reduce((sum,m)=>sum+m.earned-m.count,0)}
function attendanceButton(days){return days===1?'보상 받기':days>1?days+'일분 함께 받기':'수령 완료'}
function monthlyReward(day,record=monthlyRecord()){
 if(!Number.isInteger(day)||day<1||day>28)return null;
 if(day<=record.legacyCount)return day%7===0?{gems:300,rouletteCoins:2}:{gems:30,ore:10};
 return {...MONTHLY_ATTENDANCE_REWARDS[day-1]};
}
function monthlyRewardTotals(record=monthlyRecord()){
 const totals={};for(let day=1;day<=28;day++)for(const [key,n]of Object.entries(monthlyReward(day,record)))totals[key]=(totals[key]||0)+n;
 return totals;
}
const GEAR_NAMES=[
 ['낡은 철검','룬 청동 단검','수풀 사냥활','은월의 창','사막 초승도끼','심연 쌍날','불사조 대검','빙하의 지팡이','고룡의 낫','천익 전투망치','창세 성환검'],
 ['여행자의 두건','청동 룬투구','잎사귀 사냥모','은월의 면갑','모래바람 터번','심연의 가면','불사조 왕관','빙정 머리장식','고룡 두개관','천익 투구','성운의 관'],
 ['견습 가죽갑옷','청동 비늘갑옷','숲지기 외투','은월 판금갑옷','사막 유랑복','심연 흑갑','불사조 흉갑','빙정 로브','용골 전투갑','천익 성갑','창세의 예복'],
 ['수선한 천바지','청동 무릎갑','숲지기 각반','은월 판금하의','사막 유랑하의','심연 척추갑','불사조 다리갑','빙정 수호하의','용골 경갑','천익 성각갑','별궤도 전투하의'],
 ['낡은 가죽장갑','청동 룬장갑','가시덩굴 손보호대','은월 건틀릿','사막 매발톱','심연 갈퀴','불사조 화염권','빙정 마도장갑','용골 손아귀','천익 성수갑','창세의 손'],
 ['여행자의 장화','청동 발보호대','숲지기 사냥화','은월 철화','사막 유랑신','심연 흑철화','불사조 전투화','빙정 설화','용골 발톱화','천익 비행화','별길의 장화'],
 ['소박한 철반지','청동 룬펜던트','숲의 잎사귀 목걸이','은월 보석반지','사막 태양부적','심연 눈동자','불사조 깃목걸이','빙정 눈꽃반지','용골 이빨부적','천익 성휘','창세의 별심장']
];
const PET_EFFECT_LABELS={
 skill:'스킬 피해',critical:'치명타 확률',health:'최대 체력',critDamage:'치명타 피해',
 offlineXp:'방치 경험치',speed:'공격속도',areaSkill:'광역 스킬 피해',offlineGold:'방치 골드',
 penetration:'방어 관통력',firstSlotSkill:'1번 슬롯 스킬 피해',singleSkill:'단일 스킬 피해',gold:'골드 획득',
 offlineOre:'방치 성운석',attack:'공격력'
};
const COMPANIONS=[
 ['별빛 아기용','성운의 불씨를 품은 작은 용.',{skill:.006}],
 ['서리 꼬리여우','얼음꽃이 피는 꼬리로 길을 밝힌다.',{critical:.001}],
 ['숲의 꽃사슴','오래된 숲에서 태어난 어린 수호자.',{health:.006}],
 ['잿불 불사조','한 줌의 재에서도 다시 날아오른다.',{critDamage:.008}],
 ['달빛 부엉이','밤하늘의 별자리를 기억하는 동료.',{offlineXp:.01}],
 ['천공 가오리','별의 바다를 헤엄치는 하늘의 여행자.',{speed:.002,areaSkill:.003}],
 ['이끼 등거북','등 위에 작은 정원을 가꾸고 있다.',{offlineGold:.008}],
 ['황동 꼬마골렘','대장간의 남은 부품에서 태어난 친구.',{penetration:.002}],
 ['초승달 토끼','달 조각을 찾아 별길을 뛰어다닌다.',{firstSlotSkill:.008}],
 ['밤그늘 늑대','어둠 속에서도 기사의 곁을 지킨다.',{singleSkill:.006}],
 ['포자 요정','버섯 우산 아래 보물을 숨겨 놓는다.',{gold:.006,offlineOre:.008}],
 ['황금 아기그리핀','작은 발톱에 용맹한 심장을 품었다.',{attack:.004}]
];
// Weights are basis points. The same pool drives draws and disclosed odds.
const PET_SUMMON_PRICE=200;
const PET_TIERS=[
 {name:'일반',weight:5000,pets:[6,7],color:'#c5c1d3',holdingBase:.0025,specialScale:1},
 {name:'희귀',weight:2800,pets:[4,8],color:'#83c6f4',holdingBase:.00375,specialScale:1.15},
 {name:'영웅',weight:1400,pets:[2,9],color:'#bf96ff',holdingBase:.005,specialScale:1.3},
 {name:'전설',weight:600,pets:[5,10],color:'#ffd17c',holdingBase:.0075,specialScale:1.5},
 {name:'신화',weight:180,pets:[1,11],color:'#ff96cf',holdingBase:.01,specialScale:1.7},
 {name:'천상',weight:20,pets:[0,3],color:'#9af0ed',holdingBase:.0125,specialScale:1.9}
];
const PET_SUMMON_POOL=PET_TIERS.flatMap((tier,t)=>tier.pets.map(i=>({i,t,weight:tier.weight/tier.pets.length})));
const PET_TIER_BY_ID=[];
for(const {i,t} of PET_SUMMON_POOL)PET_TIER_BY_ID[i]=PET_TIERS[t];
function petTier(i){return PET_TIER_BY_ID[i]}
function petProbability(i){return PET_SUMMON_POOL.find(p=>p.i===i).weight/100}
function petPercent(n){return Number(n.toFixed(3))+'%'}
function petHoldingEffect(id,level){
 return level>0?petTier(id).holdingBase+(Math.min(level,50)-1)*.0005:0;
}
function petEffectValue(id,kind,level){
 const rate=COMPANIONS[id]?.[2][kind];
 return rate&&level>0?(Math.min(level,50)+1)*rate*petTier(id).specialScale:0;
}
function petEffectText(kind,value){
 return petPercent(value*100)+(['critical','penetration','critDamage'].includes(kind)?'p':'');
}

const BIOMES=[
 {name:'별이슬 초원',sub:'푸른 달빛과 고대의 돌',color:'#83d7cd',mobs:[{name:'달빛 늑대',kind:'striker'},{name:'바위등 멧돼지',kind:'guard'},{name:'뿔토끼',kind:'normal'}],boss:'별뿔의 수호왕',desc:'잠든 별의 힘이 고대 거석 사이로 흐릅니다.'},
 {name:'속삭이는 어둠숲',sub:'거목 아래 빛나는 포자',color:'#9ac672',mobs:[{name:'독버섯 고블린',kind:'normal'},{name:'그늘 거미',kind:'striker'},{name:'뒤틀린 나무정령',kind:'healer'}],boss:'천년목 파수꾼',desc:'빛나는 포자를 따라가면 숲의 깊은 심장에 닿습니다.'},
 {name:'황혼의 바위협곡',sub:'모래바람 속 잊힌 유적',color:'#e9bd75',mobs:[{name:'사막 전갈',kind:'guard'},{name:'모래 자칼',kind:'striker'},{name:'협곡 도적 코볼트',kind:'normal'}],boss:'사암의 거신',desc:'무너진 석문 너머로 고대 왕국의 흔적이 남아 있습니다.'},
 {name:'침묵의 안개늪',sub:'독안개와 가라앉은 신전',color:'#92c3a4',mobs:[{name:'독늪 두꺼비',kind:'guard'},{name:'수렁 뱀',kind:'striker'},{name:'이끼 망자',kind:'normal'}],boss:'늪의 삼두 히드라',desc:'고요한 수면 아래 세 개의 그림자가 움직입니다.'},
 {name:'잿불 용암동굴',sub:'붉은 강과 불타는 대장간',color:'#ef9975',mobs:[{name:'잿불 임프',kind:'normal'},{name:'용암 사냥개',kind:'striker'},{name:'화산 갑충',kind:'guard'}],boss:'용암 심장의 거인',desc:'대지의 심장부에서 식지 않는 불꽃이 솟아오릅니다.'},
 {name:'영원의 설원',sub:'서리꽃과 푸른 빙하',color:'#99d9f1',mobs:[{name:'설원 늑대',kind:'striker'},{name:'빙정 박쥐',kind:'normal'},{name:'얼음 트롤',kind:'guard'}],boss:'빙하의 맘모스',desc:'얼어붙은 신전에는 오래된 수호자가 잠들어 있습니다.'},
 {name:'잊힌 왕의 폐허성',sub:'잿빛 성벽과 망자의 행렬',color:'#a6b5c3',mobs:[{name:'해골 병사',kind:'guard'},{name:'성벽 가고일',kind:'guard'},{name:'유령 기사',kind:'striker'}],boss:'망국의 불사왕',desc:'끝나지 않은 왕의 명령이 폐허의 군단을 깨웁니다.'},
 {name:'공허의 마왕성',sub:'갈라진 하늘과 별의 심연',color:'#c59bfa',mobs:[{name:'흑철 지옥사냥개',kind:'striker'},{name:'붉은 사슬 집행자',kind:'guard'},{name:'마왕성의 화염술사',kind:'normal'}],boss:'흑철왕 바알고르',desc:'세계의 가장자리에서 별을 먹는 용이 기다립니다.'}
];
BIOMES.push({name:'천공의 성역',sub:'별빛 구름 위 고대 성소',color:'#ead3a3',mobs:[{name:'황금 날개 사자',kind:'striker'},{name:'성역의 천구 수호체',kind:'healer'},{name:'광휘의 창기사',kind:'guard'}],boss:'여섯 날개의 성역 군주',desc:'구름 위의 성소에 별의 흔적이 남아 있습니다.'},{name:'별의 심연',sub:'검은 태양과 세계의 끝',color:'#cf8cf0',mobs:[{name:'심연의 다안 앵무조개',kind:'guard'},{name:'별결정 백족충',kind:'striker'},{name:'공허의 예언자',kind:'healer'}],boss:'검은별의 리바이어던',desc:'검은 태양 아래 마지막 문이 열립니다.'});
const DIAMOND_PRODUCTS=[
 {id:'nebula.gems.100',name:'별빛 한 줌',gems:100,price:1200,art:'diamonds0'},
 {id:'nebula.gems.550',name:'달빛 주머니',gems:550,price:5900,art:'diamonds1'},
 {id:'nebula.gems.1200',name:'성운의 결정',gems:1200,price:12000,art:'diamonds2'},
 {id:'nebula.gems.3600',name:'천공의 보석함',gems:3600,price:33000,art:'diamonds3'},
 {id:'nebula.gems.6000',name:'은하의 보석함',gems:6000,price:55000,art:'diamonds3'},
 {id:'nebula.gems.10000',name:'성좌의 금고',gems:10000,price:89000,art:'diamonds4'},
 {id:'nebula.gems.14000',name:'별의 보물상자',gems:14000,price:120000,art:'diamonds4'}
];
function equipmentTitle(g){return GEAR_NAMES[g.p]?.[g.r]||PARTS[g.p]}
function gearArt(g,cls=''){return art('equipment_'+g.p+'_'+g.r,'equipment-art '+cls)}
function petSpecial(kind){const id=s?.activePet;return petEffectValue(id,kind,s?.pets?.[id]||0)}
function encounterFor(stage,run=null){
 const n=Math.max(1,Math.floor(Number(stage)||1));
 if(run?.mode==='tower')return towerEncounter(run.n);
 const region=run?(run.mode==='daily'?[2,6,7][run.i]:run.mode==='rush'?(run.bosses||0)%BIOMES.length:Math.floor((run.n-1)/10)%8):Math.floor((n-1)/10)%8;
 const boss=!!run||n%10===0,variant=boss?3:(n-1)%10%3,biome=BIOMES[region];
 return{region,variant,boss,name:boss?biome.boss:biome.mobs[variant].name,art:'creature_'+region+'_'+variant,background:'region_'+region,cycle:Math.floor((n-1)/80)+1};
}
