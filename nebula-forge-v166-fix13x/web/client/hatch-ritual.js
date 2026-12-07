'use strict';

const hatchArtRoot='./assets/summon-ritual/';
let hatchArtPrimed=false;
function primeHatchAssets(){
 if(hatchArtPrimed)return;
 hatchArtPrimed=true;
 for(const name of ['hatch-shells.webp','hatch-cavern.webp','hatch-chip.webp']){
  const image=new Image();
  image.src=hatchArtRoot+name;
  image.decode?.().catch(()=>{});
 }
}

function hatchTableau(reward,animate){
 const layers=reward
  ? '<i class="hatch-sprite hatch-left"></i><i class="hatch-sprite hatch-right"></i>'+
    '<div class="ritual-drop hatch-creature">'+drawRewardArt('pet',reward,animate)+'</div>'+
    '<i class="hatch-sprite hatch-bowl"></i><i class="hatch-sprite hatch-last-shell"></i>'+
    '<div class="hatch-spall"><i></i><i></i><i></i><i></i><i></i></div>'
  : '<div class="hatch-body"><i class="hatch-sprite hatch-sealed"></i>'+
    '<i class="hatch-sprite hatch-veined"></i><i class="hatch-sprite hatch-riven"></i></div>';
 return '<div class="hatch-lens"><i class="hatch-grounding"></i><i class="hatch-reflection"></i>'+
  '<div class="hatch-subject">'+layers+'</div></div>';
}
