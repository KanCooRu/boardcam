'use strict';
function materialHUD(icon,label,amount,hint,ready){
 return '<div class="material-hud" aria-label="'+label+' 보유량"><span class="material-wallet">'+art(icon)+'<span>'+label+'</span><b>'+num(amount)+'</b></span><small class="'+(ready?'ready':'')+'">'+hint+'</small></div>';
}
function summonMaterialHUD(pet,id){
 const levels=pet?s.pets:s.skills,stock=pet?s.petShards:s.shards,limit=pet?50:100;
 const cost=pet?petCost:skillCost;
 const eligible=k=>levels[k]>0&&levels[k]<limit&&stock>=cost(k);
 const count=id==null?(pet?petDisplayOrder():classSkillIds()).filter(eligible).length:0;
 const ready=id==null?count>0:eligible(id);
 // fix13s: the overview names a count only when something can be upgraded (no '강화 가능 0종').
 const hint=id==null?(count?'강화 가능 '+count+'종':''):!levels[id]?'미보유':levels[id]>=limit?'최대 강화':'강화에 '+num(cost(id))+'개 필요';
 return materialHUD(pet?'petShard':'shard',pet?'동료 조각':'스킬 조각',stock,hint,ready);
}
function petMaterialHUD(id){return summonMaterialHUD(true,id)}
function skillMaterialHUD(id){return summonMaterialHUD(false,id)}
function gearMaterialHUD(part){
 const eligible=i=>{const level=s.gearSlotLevels[i],cost=slotUpgradeCost(level);return level<15&&s.gold>=cost.gold&&s.stones>=cost.stones};
 const count=PARTS.slice(1).filter((_,i)=>eligible(i+1)).length;
 const hint=part==null?(count?'강화 가능 '+count+'부위':''):s.gearSlotLevels[part]>=15?'최대 강화':eligible(part)?'슬롯 강화 가능':'강화 재료 부족';
 return materialHUD('stone','강화석',s.stones,hint,part==null?count>0:eligible(part));
}
const SET_GEAR_STYLES={
 0:['잎맥','녹엽 관모'],1:['검은숲','밤그늘 두건'],2:['붉은 협곡','붉은 갈기 투구'],
 3:['늪안개','주술사의 뼈가면'],4:['잿불','용암뿔 투구'],5:['서리결','빙하 수호 투구'],
 6:['폐허의 은철','금 간 기사면갑'],7:['흑철','군주의 가시 왕관'],
 13:['천공의 빛','성소의 날개관'],14:['공허결','공허 추적 면갑']
};
function setEmblem(id){return SET_GEAR_STYLES[id]?'<img src="'+catalogPath('set-'+id)+'" alt="" width="24" height="24">':''}
equipmentTitle=actionLayer('equipmentTitle','menu-materials',equipmentTitle,prev=>function(g){
 if(isPlainStarter(g))return '기본 '+PARTS[g.p];
 const theme=SET_GEAR_STYLES[g?.set];if(!theme||!g.p||masterworkDef(g))return prev(g);
 return g.p===1?theme[1]:theme[0]+' '+PARTS[g.p];
});
gearArt=actionLayer('gearArt','menu-materials',gearArt,prev=>function(g,cls=''){
 const theme=SET_GEAR_STYLES[g?.set];if(!theme||!g.p||masterworkDef(g))return prev(g,cls);
 if(g.p===1)return '<img class="art catalog-icon equipment-art gear-illustration set-helmet '+cls+'" src="'+catalogPath('helmet-'+g.set)+'" alt="" decoding="async">';
 return prev(g,cls+' set-insignia').replace('data-art=', 'data-set="'+g.set+'" data-art=');
});
