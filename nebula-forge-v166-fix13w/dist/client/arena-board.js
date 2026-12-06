'use strict';
// Arena screen. Entering the arena shows the board at once: every knight's place and rating, the player's own
// line fixed under the list, and three buttons (presets, challenge, record). Choosing an opponent, the record and
// the rules each open as their own sheet, so the screen itself carries only what is read every visit.
const arenaBoard=(()=>{
 const tierOf=rating=>rating>=1400?'골드':rating>=1200?'실버':'브론즈';
 function face(profile){
  return CLASSES.some(c=>c.id===profile?.job)&&typeof faceURL==='function'
   ?'<img class="rank-portrait" src="'+faceURL(displayFaceIndex(profile.portrait,profile.job))+'" alt="">'
   :'<span class="rank-seal" aria-hidden="true"><ui-mark data-shape=spark aria-hidden=true></ui-mark></span>';
 }
 function openable(name){
  const text=safeText(name);
  return ' data-player="'+text+'" tabindex="0" onclick="rankBoard.showPlayer(this.dataset.player)" onkeydown="if(event.key===\'Enter\')rankBoard.showPlayer(this.dataset.player)"';
 }
 function line(row){
  const medal=row.place<=3?' arena-medal-'+row.place:'';
  return '<div class="rank-line arena-line'+medal+(row.mine?' arena-own':'')+'" role="listitem"'+openable(row.name)+'><b class="rank-position">'+row.place+'</b>'+
   '<span class="rank-icon">'+face(row)+'</span><span class="rank-identity"><strong>'+safeText(row.name)+'</strong>'+(row.level?'<small>Lv.'+num(row.level)+'</small>':'')+'</span>'+
   '<b class="rank-value">'+num(row.rating)+'</b></div>';
 }
 function ownLine(o,me){
  const mine=typeof raidRecords!=='undefined'?raidRecords.snapshot():{job:s.classId},rating=me?me.rating:o.rating,wins=me?me.wins:o.wins,losses=me?me.losses:o.losses;
  return '<div class="rank-line rank-personal arena-mine"><b class="rank-position">'+(me?.place??'—')+'</b><span class="rank-icon">'+face(mine)+'</span>'+
   '<span class="rank-identity"><strong>'+safeText(s.nickname||'성운기사')+'</strong><small>'+tierOf(rating)+' · '+num(wins)+'승 '+num(losses)+'패</small></span>'+
   '<b class="rank-value">'+num(rating)+'</b></div>';
 }
 function listText(state,live){
  if(!live)return '계정을 연결하면 다른 기사들의 순위가 보입니다.';
  if(state.error&&!state.data)return '순위를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.';
  if(!state.data)return '순위를 불러오는 중…';
  return '아직 순위에 오른 기사가 없습니다. 첫 대결의 주인공이 되어 보세요.';
 }
 function entryText(o){
  const {free,limit,stock,can}=entryAvailability('arena',o.daily);
  return {can,badge:free?free+'/'+limit:stock?'입장권 '+num(stock):'0/'+limit};
 }
 function screen(){
  const o=OnlineService.snapshot(),state=communityRecords.arenaScreen(),live=communityRecords.available(),rows=state.data?.board||[],entry=entryText(o);
  return '<section class="arena-hall">'+
   '<header class="arena-bar"><span>입장 초기화 <time data-reset-clock="online">'+resetCountdown('online')+'</time></span>'+(live?'':'<b class="online-test-badge">테스트 플레이</b>')+
    '<button type="button" class="arena-info" aria-label="아레나 안내" onclick="openMenu(\'arenaHelp\')"><ui-mark data-shape=bang aria-hidden=true></ui-mark></button></header>'+
   '<div class="arena-list" role="list" aria-label="아레나 순위">'+(rows.length?rows.map(line).join(''):'<p class="arena-empty" role="status">'+listText(state,live)+'</p>')+'</div>'+
   ownLine(o,live?state.data?.me:null)+
   '<nav class="arena-actions" aria-label="아레나 메뉴"><button type="button" class="muted-button" onclick="openMenu(\'arenaPreset\')">프리셋</button>'+
    '<button type="button" class="gold-button arena-go" onclick="openMenu(\'arenaFoes\')">도전<i>'+entry.badge+'</i></button>'+
    '<button type="button" class="muted-button" onclick="openMenu(\'arenaLog\')">기록</button></nav></section>';
 }
 // Opponents: the same five the server offers (nearest in power), with what decides the pick: rating and power.
 function foes(){
  const o=OnlineService.snapshot(),state=communityRecords.arenaScreen(),live=communityRecords.available(),list=onlineArenaOpponents(o),entry=entryAvailability('arena',o.daily);
  const mine=combatPower(),prize=ARENA_PRIZES.won;
  const rows=list.map(p=>'<article class="arena-foe">'+'<span class="rank-icon">'+face(p)+'</span>'+
   '<div><h3>'+safeText(p.name)+'</h3><p class="'+(p.power>mine?'stronger':'weaker')+'"><ui-mark data-shape=swords aria-hidden=true></ui-mark> '+ratingText(p.power)+'</p></div>'+
   (Number.isFinite(p.rating)?'<b class="arena-foe-rating">'+num(p.rating)+'</b>':'<b></b>')+
   '<button type="button" class="gold-button" onclick="enterArenaOpponent(\''+p.id+'\')" '+(entry.can?'':'disabled')+'>'+entryButton('arena','도전',o.daily)+'</button></article>').join('');
  const empty=!live?'계정을 연결하면 다른 기사와 겨룰 수 있습니다.':state.error&&!state.data?'상대를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.':!state.data&&state.loading?'상대를 찾는 중…':'대결할 다른 기사의 기록이 없습니다.';
  return '<section class="arena-foes"><header class="arena-bar"><span>'+art(ENTRY_PASSES.arena.resource)+' 무료 <b>'+entry.free+' / '+entry.limit+'</b> · 입장권 <b>'+num(entry.stock)+'</b>장</span>'+
    '<span><ui-mark data-shape=swords aria-hidden=true></ui-mark> 내 전투력 <b>'+ratingText(mine)+'</b></span></header>'+
   (rows||'<p class="arena-empty" role="status">'+empty+'</p>')+
   '<p class="arena-prize"><span>승리 보상</span>'+Object.entries(prize.rewards).map(([key,amount])=>'<b>'+art(RESOURCE_ART[key]||'gem')+num(amount)+'</b>').join('')+'<b>'+havenCoin('arena')+num(prize.coins)+'</b><b>점수 +'+prize.rating+'</b></p>'+
   '<p class="arena-foe-note">'+ARENA_SAME_FOE_NOTE+'.</p>'+
   '<nav class="arena-actions two"><button type="button" class="muted-button" onclick="openMenu(\'arenaPreset\')">프리셋</button>'+
    '<button type="button" class="muted-button" onclick="arenaBoard.others()" '+(live&&!state.loading?'':'disabled')+'>다른 상대</button></nav></section>';
 }
 function others(){if(view!=='arenaFoes'||!communityRecords.arenaRefresh(true))return false;render();return true}
 function ago(at){
  const minutes=Math.max(0,Math.floor((Date.now()-at)/60000));
  if(minutes<1)return '방금';
  if(minutes<60)return minutes+'분 전';
  if(minutes<1440)return Math.floor(minutes/60)+'시간 전';
  const day=new Date(at);return (day.getMonth()+1)+'월 '+day.getDate()+'일';
 }
 function log(){
  const o=OnlineService.snapshot(),state=communityRecords.arenaScreen(),live=communityRecords.available(),rows=state.data?.log||[];
  const list=rows.map(r=>'<div class="arena-log-line '+(r.won?'won':'lost')+'"><b>'+(r.won?'승':'패')+'</b><strong>'+safeText(r.name)+'</strong>'+
   '<span>'+(r.limited?'참가 보상':(r.change>0?'+':'')+num(r.change)+'점')+'</span><small>'+ago(r.at)+'</small></div>').join('');
  const empty=!live?'계정을 연결하면 대전 기록이 남습니다.':state.error&&!state.data?'기록을 불러오지 못했습니다.':!state.data?'기록을 불러오는 중…':'아직 대전 기록이 없습니다.';
  return '<section class="arena-log">'+(list||'<p class="arena-empty" role="status">'+empty+'</p>')+
   (o.lastResult?.kind==='arena'?'<button type="button" class="muted-button profile-wide" onclick="openMenu(\'onlineResult\')">마지막 대결 자세히 보기</button>':'')+'</section>';
 }
 function preset(){return '<section class="arena-preset"><p class="online-note">아레나에서 쓸 스킬과 동료 구성입니다. 대결이 끝나면 사냥 구성으로 돌아옵니다.</p>'+contentPresetPicker('arena')+'</section>'}
 function help(){
  const won=ARENA_PRIZES.won,lost=ARENA_PRIZES.lost,names=key=>RESOURCE_NAMES[key]||key;
  const pay=p=>Object.entries(p.rewards).map(([key,amount])=>names(key)+' '+num(amount)).join(' · ')+' · 아레나 코인 '+p.coins+' · 점수 '+(p.rating>0?'+':'')+p.rating;
  return '<section class="arena-help"><p>두 기사의 인증된 장비·능력치·스킬로 실시간 자동 대결합니다. 진 쪽 기사는 잃는 것이 없습니다.</p>'+
   '<dl><dt>입장</dt><dd>무료 '+ONLINE_LIMITS.arena+'회 · 매일 09:00(한국 시간) 초기화 · 다 쓰면 입장권 사용</dd>'+
   '<dt>승리</dt><dd>'+pay(won)+'</dd><dt>패배</dt><dd>'+pay(lost)+'</dd>'+
   '<dt>같은 상대</dt><dd>'+ARENA_SAME_FOE_NOTE+'. 그 뒤의 승리는 참가 보상만 받고 점수는 그대로입니다.</dd>'+
   '<dt>등급</dt><dd>브론즈 → 실버 1,200점 → 골드 1,400점</dd></dl></section>';
 }
 return {screen,foes,log,preset,help,others};
})();
const onlineBeforeArenaBoard=onlinePopup;
onlinePopup=function(){return tab==='arena'?arenaBoard.screen():onlineBeforeArenaBoard()};
EXTRA_POPUPS.online=[EXTRA_POPUPS.online[0],onlinePopup];
EXTRA_POPUPS.arenaFoes=['상대 선택',arenaBoard.foes];
EXTRA_POPUPS.arenaLog=['대전 기록',arenaBoard.log];
EXTRA_POPUPS.arenaPreset=['아레나 프리셋',arenaBoard.preset];
EXTRA_POPUPS.arenaHelp=['아레나 안내',arenaBoard.help];
