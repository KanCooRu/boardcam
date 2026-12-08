'use strict';

// One objective and one claim per activity in a season.
// The legacy save format maps paid missions by position. Preserve every slot for migration.
const WHEEL_MISSION_CATALOG=[
 ['kills','모험 몬스터 처치',160,'마리'],['skill','전투 스킬 사용',75,'회'],
 ['crafted','모루에서 장비 제작',30,'개'],['dungeon','재료 던전 클리어',5,'회'],
 ['bosses','스테이지 보스 처치',4,'마리'],['fieldOre','모험에서 성운석 획득',60,'개'],
 ['arena','아레나 대전 완료',4,'회'],['worldBoss','월드보스 토벌 참여',3,'회'],
 ['guild','길드 기부',3,'일'],['salvage','장비 분해',18,'개'],
 ['shelf','진열장에 서로 다른 장비 등록',6,'종'],['tower','무한탑 도달',5,'층'],
 ['rush','보스러시 누적 처치',7,'마리'],['haven','성운의 상점에서 교환',4,'회'],
 ['orders','일일 모험 의뢰 보상 수령',5,'건'],['slotLevels','방어구 슬롯 강화 합계',8,'단계'],
 ['skillLevels','보유 스킬의 레벨업 합계',9,'단계'],['petCollection','서로 다른 동료 보유',3,'종'],
 ['relicDepth','유물 강화 레벨 합계',6,'단계'],['raid','월식 레이드 완료',3,'회']
];
const WHEEL_GOALS=WHEEL_MISSION_CATALOG.filter(([key])=>key!=='tower');
const WHEEL_LEGACY={
 kills:[45,150,360,720],skill:[25,90,200,400],crafted:[8,25,60,120],dungeon:[1,3,6,12],bosses:[1,3,5,8]
};
function normalizeWheelJournal(prior={}){
 const count={},claimed=[],carried=[];
 for(const [i,[key,,goal]] of WHEEL_MISSION_CATALOG.entries()){
  const oldKey=Object.keys(WHEEL_LEGACY)[i%5],oldId=oldKey+'-'+WHEEL_LEGACY[oldKey][Math.floor(i/5)];
  const paid=Array.isArray(prior?.claimed)&&prior.claimed.includes(prior.version===2?key:oldId);
  count[key]=paid?goal:Math.floor(bounded(prior?.count?.[key],0,goal));
  if(paid){claimed.push(key);if(prior.version!==2||prior.carried?.includes(key))carried.push(key)}
 }
 return {version:2,count,claimed,carried,spent:Math.floor(bounded(prior?.spent,0,claimed.length))};
}
function wheelJournal(){return royalEventState().missions}
function wheelTokens(){const journal=wheelJournal();return journal.claimed.length-journal.spent}
function recordWheelGoal(key,amount=1){
 const def=WHEEL_GOALS.find(row=>row[0]===key);
 if(!def||!s?.classId||!royalEventActive()||!Number.isFinite(amount)||amount<=0)return;
 const j=wheelJournal();j.count[key]=Math.min(def[2],j.count[key]+amount);
}
function wheelMissionRows(){
 const book=wheelJournal(),total=a=>(a||[]).reduce((v,n)=>v+(Number(n)||0),0);
 const characterGoals={shelf:Object.keys(s.showcaseEntries||{}).filter(k=>!k.startsWith('0:')).length,
 slotLevels:total(s.gearSlotLevels),skillLevels:classSkillIds().reduce((v,id)=>v+Math.max(0,(s.skills[id]||0)-1),0),
 petCollection:Object.values(s.pets||{}).filter(n=>n>0).length,relicDepth:total(s.relics),raid:s.partyRaid?.clears??s.partyRaid?.tier??0};
 return WHEEL_GOALS.map(([id,label,goal,unit])=>{
  const value=Math.min(goal,Math.max(book.count[id],characterGoals[id]||0)),claimed=book.claimed.includes(id);
  return {id,label,goal,unit,value,claimed,carried:book.carried.includes(id),ready:value===goal&&!claimed};
 }).sort((a,b)=>Number(b.ready)-Number(a.ready)||Number(a.claimed)-Number(b.claimed));
}
function eventTokenArt(){return '<img class="event-token-art" src="./assets/event-wheel-token.webp" width="27" height="27" alt="">'}
// fix13u: 한정 코인 is a resource like any other in mail, reward codes and the resource bag (name and coin picture).
RESOURCE_NAMES.eventCoins='한정 코인';RESOURCE_ART.eventCoins='eventToken';
{art=actionLayer('art','event-missions',art,prev=>function(name,cls=''){return name==='eventToken'?'<img class="art event-token-art '+cls+'" src="./assets/event-wheel-token.webp" width="40" height="40" alt="">':prev(name,cls)})}
function claimWheelMission(id){
 if(!guardFeature('roulette')||!s.classId||!royalEventActive())return false;
 const row=wheelMissionRows().find(row=>row.id===id);if(!row?.ready)return false;
 // With a server save the coin is settled by the server's 'wheelMission' reward rule.
 if(saveGuard.usesServer?.())return claimServerReward('wheelMission',id,()=>{render();notice('한정 룰렛 코인 +1')});
 const book=wheelJournal();book.count[id]=row.goal;book.claimed.push(id);save();render();notice('한정 룰렛 코인 +1');return true;
}
function wheelMissionUI(){
 const rows=wheelMissionRows();
 return '<div class="wheel-mission-summary"><b>한정 룰렛 미션</b><span>수령 '+rows.filter(row=>row.claimed).length+' / '+rows.length+'</span></div><p class="wheel-mission-note">'+eventTokenArt()+' 목표마다 한 번, 코인 1개</p>'+
 rows.map(row=>'<div class="wheel-mission-row"><div><strong>'+row.label+'</strong><small>'+num(row.value)+' / '+num(row.goal)+row.unit+'</small></div>'+
 button(row.carried?'이전 미션 수령':row.claimed?'수령 완료':row.ready?'코인 받기':'진행 중',"claimWheelMission('"+row.id+"')",!row.ready||!royalEventActive(),!row.ready)+'</div>').join('');
}
function eventDiamondCost(count){return count===10?4500:500}
function wheelEventActions(){
 const ready=wheelMissionRows().filter(row=>row.ready).length;
 return '<div class="wheel-funds"><span aria-label="다이아 '+num(s.gems)+'">'+art('gem')+' '+num(s.gems)+'</span>'+drawBalance('eventCostume')+
 button('한정 미션'+(ready?' · '+ready:''),"openMenu('wheelMissions')",false,true)+'</div>'+drawControls('eventCostume');
}
EXTRA_POPUPS.wheelMissions=['한정 룰렛 미션',wheelMissionUI];
