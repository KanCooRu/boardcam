/* Star heritage (별의 계승): ranks of three goals each, read from records the server already keeps. */
'use strict';
// Every goal reads a figure the server holds or checks: stages cleared (the stage seal), items crafted and the
// anvil level (crafting is a server command), stat levels and slot levels (bought with gold and stones under the
// spend check). Nothing is claimed or stored, so a rank cannot be asked for: it is read from the save each time,
// and the server's own replays (rank-simulation.js) read the same bonus from the same save.
const HERITAGE_GOALS={
 clear:{label:n=>stageText(n)+' 클리어',value:a=>Math.floor(Number(a.campaignCleared)||0)},
 craft:{label:n=>'장비 '+num(n)+'회 제작',value:a=>Math.floor(Number(a.crafted)||0)},
 forge:{label:n=>'모루 Lv.'+n,value:a=>Math.floor(Number(a.forgeLevel)||1)},
 stats:{label:n=>'능력 강화 합계 Lv.'+num(n),value:a=>(Array.isArray(a.stats)?a.stats:[]).reduce((t,v)=>t+(Number.isFinite(v)?Math.floor(v):0),0)},
 slots:{label:n=>'슬롯 강화 합계 +'+n,value:a=>(Array.isArray(a.gearSlotLevels)?a.gearSlotLevels:[]).reduce((t,v)=>t+(Number.isFinite(v)?Math.floor(v):0),0)}
};
// [name, goals, reward]. A reward adds to final attack (atk) and health (hp); every fifth rank blesses both.
const HERITAGE_RANKS=[
 ['별씨앗',[['clear',10],['craft',10],['stats',15]],{atk:.03}],
 ['첫 별빛',[['clear',20],['forge',2],['stats',30]],{hp:.03}],
 ['새벽별',[['clear',40],['craft',60],['slots',3]],{atk:.03}],
 ['길잡이별',[['clear',60],['stats',80],['forge',3]],{hp:.03}],
 ['쌍둥이별',[['clear',100],['craft',150],['slots',10]],{atk:.05,hp:.05}],
 ['은빛 성좌',[['clear',150],['stats',150],['forge',5]],{atk:.04}],
 ['불꽃 성좌',[['clear',200],['craft',300],['slots',20]],{hp:.04}],
 ['푸른 성운',[['clear',300],['stats',250],['forge',7]],{atk:.04}],
 ['황금 성운',[['clear',450],['craft',600],['slots',35]],{hp:.04}],
 ['별의 수호자',[['clear',600],['stats',400],['forge',10]],{atk:.06,hp:.06}],
 ['은하의 기사',[['clear',900],['craft',1200],['slots',50]],{atk:.05}],
 ['성좌의 왕관',[['clear',1200],['stats',550],['forge',15]],{hp:.05}],
 ['창공의 길',[['clear',1800],['craft',2500],['slots',65]],{atk:.05}],
 ['별을 잇는 자',[['clear',2400],['stats',700],['forge',20]],{hp:.05}],
 ['별의 계승자',[['clear',3000],['craft',5000],['slots',80]],{atk:.08,hp:.08}]
];
function heritageGoalDone(state,[kind,need]){return HERITAGE_GOALS[kind].value(state)>=need}
// The rank: how many ranks in a row have all three goals met.
function heritageRank(state=s){
 if(!state)return 0;
 let rank=0;
 while(rank<HERITAGE_RANKS.length&&HERITAGE_RANKS[rank][1].every(goal=>heritageGoalDone(state,goal)))rank++;
 return rank;
}
function heritageBonus(kind,rank=heritageRank()){
 let total=0;
 for(let i=0;i<rank;i++)total+=HERITAGE_RANKS[i][2][kind]||0;
 return total;
}
function heritageTitle(rank=heritageRank()){return rank>0?HERITAGE_RANKS[rank-1][0]:'계승 전'}
function heritageRewardText(reward){
 const pct=v=>Math.round(v*100)+'%';
 return reward.atk&&reward.hp?'공격력·체력 +'+pct(reward.atk):reward.atk?'공격력 +'+pct(reward.atk):'체력 +'+pct(reward.hp);
}
// The next rank's goals as lit (done) or dark stars, for the panel and for the device's notices.
function heritageNext(state=s){
 const rank=heritageRank(state),row=HERITAGE_RANKS[rank];
 if(!row)return null;
 return {rank:rank+1,name:row[0],reward:row[2],goals:row[1].map(goal=>{
  const [kind,need]=goal,have=HERITAGE_GOALS[kind].value(state);
  return {kind,need,have:Math.min(have,need),done:have>=need,label:HERITAGE_GOALS[kind].label(need)};
 })};
}
function heritagePanel(){
 const rank=heritageRank(),next=heritageNext(),atk=heritageBonus('atk',rank),hp=heritageBonus('hp',rank);
 const pct=v=>Math.round(v*100)+'%';
 const stars=next?next.goals.map(g=>'<li class="'+(g.done?'lit':'')+'"><i class="heritage-star" aria-hidden="true"></i><span>'+safeText(g.label)+'</span><b>'+(g.done?'달성':num(g.have)+' / '+num(g.need))+'</b></li>').join(''):'';
 return '<section class="heritage-card" aria-label="별의 계승">'+
  '<header><small>별의 계승 · '+rank+' / '+HERITAGE_RANKS.length+'등급</small><h3>'+safeText(heritageTitle(rank))+'</h3>'+
  '<p>공격력 +'+pct(atk)+' · 체력 +'+pct(hp)+'</p></header>'+
  (next?'<div class="heritage-next"><div><span>다음 등급 · '+safeText(next.name)+'</span><b>'+heritageRewardText(next.reward)+'</b></div><ol>'+stars+'</ol>'+
   '<p class="small">세 별을 모두 밝히면 등급이 오르고 능력이 바로 적용됩니다.</p></div>'
   :'<p class="heritage-done">모든 별을 이었습니다.</p>')+
  '<details class="heritage-all"><summary>전체 등급 보기</summary><ol>'+HERITAGE_RANKS.map(([name,goals,reward],i)=>
   '<li class="'+(i<rank?'done':i===rank?'now':'')+'"><b>'+(i+1)+'. '+safeText(name)+'</b><span>'+heritageRewardText(reward)+'</span><small>'+goals.map(goal=>safeText(HERITAGE_GOALS[goal[0]].label(goal[1]))).join(' · ')+'</small></li>').join('')+'</ol></details>'+
 '</section>';
}
power=actionLayer('power','star-heritage',power,prev=>function(){return Math.floor(prev()*(1+heritageBonus('atk')))});
health=actionLayer('health','star-heritage',health,prev=>function(){return Math.floor(prev()*(1+heritageBonus('hp')))});
characterScreen=actionLayer('characterScreen','star-heritage',characterScreen,prev=>function(){return screenTab==='constellation'?heritagePanel()+prev():prev()});
