
/* A second tab must not overwrite a newer game with its stale autosave. */
function startNebulaGame(){const broken=actionLayersBroken();if(broken.length)console.error('UI action layers replaced outside actionLayer(): '+broken.join(', '));return saveGuard.boot(()=>{init();initExpansion();initDiversity();initProfile();initRewardsDungeons();initTownWardrobe();initClassesCombat();initGameChat();syncAccountNickname().then(restoreChatGuild).catch(()=>{}).finally(scheduleEarnedClaims)})}
function showSessionConflict(){
 document.body.innerHTML='<main style="margin:auto;padding:28px;max-width:440px;text-align:center;color:inherit"><h1 style="font-size:24px">다른 탭에서 모험 중입니다</h1><p style="line-height:1.8">진행 기록을 보호하기 위해 게임은 한 탭에서 실행됩니다.<br>기존 게임 탭을 닫은 뒤 다시 불러오세요.</p><button class="gold-button" onclick="location.reload()">다시 불러오기</button></main>';
}
if(navigator.locks&&navigator.locks.request){
 navigator.locks.request(KEY+'_active_game',{mode:'exclusive',ifAvailable:true},lock=>{
  if(!lock){showSessionConflict();return}
  startNebulaGame();
  return new Promise(()=>{});
 }).catch(error=>{console.error('Game session could not start',error);showSessionConflict()});
}else startNebulaGame();
