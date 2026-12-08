'use strict';

// Every ten-floor gallery ends at a campaign guardian. The three galleries have
// their own roster; the next visit starts at a different position in its roster.
const TOWER_MINIS=[
 // name, body, technique, weapon origin (in the original cell), attack interval, projectile
 ['도끼 집행자','fighter',7,.12,.56,2770],['쇠뇌 망령','wraith',7,.07,.35,2210,'bolt'],['칼등 멧돼지','boar',0,.075,.59,2440],
 ['철벽 창병','knight',7,.025,.79,2350],['화로 사제','fighter',4,.28,.13,2830],['철갑 사냥개','hound',0,.38,.90,2100],
 ['잿빛 검술사','fighter',7,.05,.35,2240],['삼각 포탑','giant',2,.10,.225,2710,'shell'],['공성 골렘','giant',2,.125,.69,2930],
 ['비늘 창병','fighter',7,.08,.52,2350],['백로 예언자','seraph',8,.12,.33,2740],['비취 악어','hound',0,.06,.60,2430],
 ['고목 방패수','tree',1,.05,.8,2860],['달나방 주술사','bat',6,.08,.31,2580],['비취 독전갈','scorpion',3,.56,.38,2330],
 ['갈고리 자객','fighter',7,.06,.73,2110],['등불 포자술사','cap',3,.12,.51,2600],['늪의 뿔사슴','stag',0,.15,.39,2490],
 ['흑요석 철퇴병','knight',2,.175,.63,2720],['천구술사','orb',9,.23,.22,2850],['화염 도롱뇽','toad',4,.06,.55,2420,'flame'],
 ['태양 창병','knight',8,.04,.47,2290,'bolt'],['월식 예언자','wraith',9,.13,.275,2790],['용암 산양','stag',0,.07,.33,2380],
 ['은낫 수확자','fighter',7,.025,.87,2180],['시계 대포병','giant',2,.09,.375,2900,'shell'],['현무암 비룡','griffin',4,.067,.475,2650,'breath']
].map(([name,body,technique,x,y,interval,shot],i)=>{
 const id=String(i).padStart(2,'0'),art='tower_mini_'+id;
 const scale=[.42,.40,.46,.43,.40,.42,.42,.46,.53,.44,.43,.49,.51,.43,.47,.40,.40,.48,.47,.44,.46,.44,.43,.46,.46,.50,.57][i];
 return {id,art,scale,name,body,technique,origin:[x,y],interval,shot,region:technique,mini:true,boss:true,background:'tower-interior'};
});
function towerEncounter(floor){
 const group=Math.floor((floor-1)/10),position=(floor-1)%10;
 if(position!==9)return TOWER_MINIS[group%3*9+(position+Math.floor(group/3)*2)%9];
 const region=CAMPAIGN_CREATURE_REGIONS[group%CAMPAIGN_CREATURE_REGIONS.length];
 return {region,variant:3,boss:true,name:BIOMES[region].boss,art:'creature_'+region+'_3',background:'tower-interior'};
}

