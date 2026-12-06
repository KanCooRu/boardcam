// Membership screens: the card on the packages shelf, the doubled offline chest, and ad-free gifts for members.
'use strict';

function memberNow(){return membershipActive(s,Date.now())}
function memberClaimedToday(){const book=s.economyClaims?.memberDaily;return book?.period===today()&&!!book.claims?.daily}
function membershipPurchase(){notice('결제 연결 후 구매할 수 있습니다');return false}
function claimMembershipDay(){
 if(!memberNow()||memberClaimedToday())return false;
 if(saveGuard.usesServer?.())return claimAccountReward('membership',today()).then(r=>{if(r&&activeScreen==='shop')renderScreen();return !!r});
 try{const r=economyClaimRule(s,{source:'membership',id:today()},Math.random,Date.now());save();paint();rewardNotice(r.rewards);renderScreen();return true}
 catch(error){notice(error.message);return false}
}
function membershipCard(){
 const on=memberNow(),left=membershipDaysLeft(s,Date.now()),done=memberClaimedToday();
 const items=Object.entries(MEMBERSHIP.daily).map(([key,n])=>'<li><span class="shelf-icon">'+art(RESOURCE_ART[key])+'<b>'+compact(n)+'</b></span><small>'+RESOURCE_NAMES[key]+'</small></li>').join('');
 const action=on?`<button type="button" class="gold-button shelf-price" onclick="claimMembershipDay()" ${done?'disabled':''}>${done?'오늘 수령 완료':'오늘 보상 받기'}</button>`:
  `<button type="button" class="gold-button shelf-price" onclick="membershipPurchase()">${num(MEMBERSHIP.price)}원</button>`;
 return `<article class="shelf-pack member-pack ${on?'on':''}" data-package="membership"><header><h3>월정액 · 별빛 후원</h3><small>${on?left+'일 남음':MEMBERSHIP.days+'일'}</small></header>
  <div class="member-body"><ul class="member-perks"><li><b>즉시</b>다이아 ${num(MEMBERSHIP.instant.gems)}</li><li><b>광고 제거</b>선물·오프라인 2배 바로 받기</li><li><b>매일 ${MEMBERSHIP.days}일</b>아래 보상</li></ul>
  <ul class="shelf-pack-items">${items}</ul></div>
  <div class="shelf-pack-buy"><img src="./assets/package-loot/daily.webp" width="64" height="64" alt="" loading="lazy" decoding="async">${action}</div></article>`;
}
const shopScreenBeforeMembership=shopScreen;
shopScreen=function(){
 const html=shopScreenBeforeMembership();
 if(screenTab!=='packages')return html;
 return `<section class="shelf"><header class="shelf-head"><h3>월정액</h3><span>${memberNow()?'이용 중':'결제 연결 전'}</span></header>${membershipCard()}</section>`+html;
};

// Gift ads: a member's ad pays at once.
const startGiftAdBeforeMembership=startGiftAd;
startGiftAd=function(kind){
 if(!memberNow())return startGiftAdBeforeMembership(kind);
 resetDay();const g=dailyGifts[kind];if(!g||!s.daily[g.flag]||giftAds(kind)>=2||pendingGiftAd)return false;
 const ad={kind,owner:s,day:s.day,amount:g.amount(),ends:0};pendingGiftAd=ad;
 return finishGiftAd(ad);
};

// The offline chest: claim it as it is, or watch an ad (members: no ad) and take it twice.
function offlineAdBook(){const book=s.economyClaims?.offlineAd;return book?.period===today()?book.claims:null}
function offlineAdLeft(){const book=offlineAdBook(),used=Number(book?.count)||0;return offlineAdSecondsLeft(book)<OFFLINE_AD_MIN_SECONDS?0:Math.max(0,OFFLINE_AD_DAILY-used)}
function offlineSpan(sec){const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60);return h?h+'시간'+(m?' '+m+'분':''):m+'분'}
function offlineAdHoursLeft(){return offlineSpan(offlineAdSecondsLeft(offlineAdBook()))}
let offlineAd=null;
function settleOfflineDouble(ad){
 if(offlineAd!==ad||ad.settling)return false;
 ad.settling=true;if(view==='offlineAd')render();
 const server=saveGuard.usesServer?.();
 let paid;
 if(server)paid=claimAccountReward('offlineAd',ad.seconds,true);
 else{
  try{paid=economyClaimRule(s,{source:'offlineAd',id:String(ad.seconds)},Math.random,Date.now())}catch(error){notice(error.message);paid=null}
 }
 return Promise.resolve(paid).then(receipt=>{
  if(offlineAd!==ad)return false;
  offlineAd=null;
  if(view==='offlineAd')dismissPopup();
  if(!receipt){if(view==='offline')render();return false}
  const whole=!(receipt.seconds<ad.seconds);
  claimOffline();
  notice(whole?'오프라인 보상을 2배로 받았습니다':'오프라인 보상 중 '+offlineSpan(receipt.seconds)+'만큼을 한 번 더 받았습니다 (2배는 하루 4시간까지)');
  if(view==='offline')render();
  return true;
 });
}
function claimOfflineDouble(){
 const seconds=Math.floor(s.offlineRewards?.seconds||0);
 if(seconds<OFFLINE_AD_MIN_SECONDS||offlineAd||!offlineAdLeft())return false;
 const ad={seconds,owner:s,ends:Infinity};offlineAd=ad;
 if(memberNow())return settleOfflineDouble(ad);
 openMenu('offlineAd');
 const arm=()=>{ad.timer=setTimeout(()=>{if(offlineAd===ad&&view==='offlineAd')render()},Math.max(0,ad.ends-Date.now())+20)};
 if(saveGuard.usesServer?.()){
  claimAccountReward('offlineAdStart',seconds,true).then(receipt=>{
   if(offlineAd!==ad)return;
   if(!receipt){offlineAd=null;if(view==='offlineAd')dismissPopup();return}
   ad.ends=Date.now()+(receipt.ad?.seconds||3)*1000;arm();if(view==='offlineAd')render();
  });
 }else{ad.ends=Date.now()+3000;arm()}
 return true;
}
function collectOfflineAd(){const ad=offlineAd;if(!ad||view!=='offlineAd'||document.hidden||Date.now()<ad.ends)return false;return settleOfflineDouble(ad)}
function cancelOfflineAd(){if(offlineAd&&!offlineAd.settling){clearTimeout(offlineAd.timer);offlineAd=null}}
EXTRA_POPUPS.offlineAd=['광고 보상',()=>{
 const a=offlineAd;if(!a)return '';
 const done=Date.now()>=a.ends;
 return '<div class="test-ad">'+art('offlineChest')+'<h3>오프라인 보상 2배</h3><p>'+(testSession?'테스트 재생 · 3초':'광고 시청 중 · 3초')+'</p><i></i></div><div class="action-row">'+button('닫기','closeMenu()',false,true)+button('2배 받기','collectOfflineAd()',!done||a.settling)+'</div>';
}];
const offlinePopupBeforeMembership=EXTRA_POPUPS.offline[1];
EXTRA_POPUPS.offline[1]=function(){
 const html=offlinePopupBeforeMembership(),ready=(s.offlineRewards?.seconds||0)>=OFFLINE_AD_MIN_SECONDS,member=memberNow(),left=offlineAdLeft();
 const double=`<button class="gold-button purple offline-double" onclick="claimOfflineDouble()" ${ready&&left&&!offlineAd?'':'disabled'}>${member?'2배 받기':'광고 보고 2배'}<small>${(member?'광고 없음 · ':'')+'오늘 '+(left?offlineAdHoursLeft()+' 남음':'모두 받음')}</small></button>`;
 return html.replace(/(<button class="gold-button profile-wide" onclick="claimOffline\(\)"[^>]*>[^<]*<\/button>)/,'<div class="offline-claims">$1'+double+'</div>');
};
const closeBeforeOfflineAd=closeMenu,dismissBeforeOfflineAd=dismissPopup;
closeMenu=function(...args){if(view==='offlineAd')cancelOfflineAd();return closeBeforeOfflineAd(...args)};
dismissPopup=function(...args){if(view==='offlineAd')cancelOfflineAd();return dismissBeforeOfflineAd(...args)};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&offlineAd&&!offlineAd.settling){cancelOfflineAd();if(view==='offlineAd')closeMenu()}});
