// Monthly membership (월정액) and the rewarded ad that doubles the offline chest. Rules only: the server bundle runs
// this file, and the device runs the same rules when it plays without a server.
'use strict';

// 24,000원 for 30 days: 1,000 diamonds at once, then a daily reward on each Korean day the player claims it
// (a missed day is not carried over), and no ads: every rewarded ad pays at once.
// Value against the plain diamond rate (1,200원 = 100): about 8,200 diamonds of goods, about 4x, between the
// growth packages (2-3x) and the beginner line (7-16x).
const MEMBERSHIP={price:24000,days:30,instant:{gems:1000},daily:{gems:150,summonTickets:1,starIron:10}};
const MEMBERSHIP_DAY_MS=86400000;
// The ledger only the server writes. A payment hook calls grantMembership; nothing a device sends can.
function membershipUntil(state){
 const until=Number(state?.economyClaims?.membership?.until);
 return Number.isSafeInteger(until)&&until>0?until:0;
}
function membershipActive(state,now=Date.now()){return membershipUntil(state)>now}
function membershipDaysLeft(state,now=Date.now()){return Math.max(0,Math.ceil((membershipUntil(state)-now)/MEMBERSHIP_DAY_MS))}
// For the payment hook once payments are connected: adds 30 days (from now, or from the end of a running term)
// and pays the instant diamonds. Returns the rewards paid.
function grantMembership(state,now=Date.now()){
 const ledger=initializeEconomyClaims(state),book=ledger.membership&&typeof ledger.membership==='object'?ledger.membership:{};
 const from=Math.max(now,membershipUntil(state));
 ledger.membership={until:from+MEMBERSHIP.days*MEMBERSHIP_DAY_MS,bought:(Number.isSafeInteger(book.bought)?book.bought:0)+1};
 creditEconomyGems(state,MEMBERSHIP.instant.gems);
 return {...MEMBERSHIP.instant};
}

// The offline chest's second half. The device pays the chest itself (its yield is limited by the server's growth
// allowances); this claim pays the same amount again from the server's own clock: at most the offline cap, and at
// most the time since the last doubled chest, so a forged chest cannot be doubled twice or for longer than real time.
// Without membership the server first starts an ad (a nonce and its clock), like the shop's gift ads.
// At most 4 hours of offline time are doubled per Korean day. A free player who watches the ad finished in 351-359
// days with the whole chest doubled and 363 with 8 hours, under the 12-15 month target; 4 hours: 397 (plain: 405).
const OFFLINE_AD_DAILY=8,OFFLINE_AD_MIN_SECONDS=60,OFFLINE_AD_DAY_SECONDS=4*3600;
function offlineAdSecondsLeft(book){const used=Number.isSafeInteger(book?.seconds)?book.seconds:0;return Math.max(0,OFFLINE_AD_DAY_SECONDS-used)}
function offlineAdSeconds(id){
 const n=Number(id);
 if(!Number.isSafeInteger(n)||String(n)!==String(id)||n<OFFLINE_AD_MIN_SECONDS||n>86400)throw Error('등록되지 않은 보상입니다.');
 return n;
}
function membershipClaimRule(state,input,random,now,meta={}){
 const {source,id}=input,ledger=initializeEconomyClaims(state),day=today(),member=membershipActive(state,now);
 const rewards={};let extra={};
 if(source==='membership'){
  if(String(id)!==day)throw Error('오늘의 월정액 보상만 받을 수 있습니다.');
  if(!member)throw Error('월정액 이용 기간이 아닙니다.');
  const book=economyPeriod(ledger,'memberDaily',day);
  if(book.daily)rejectEconomyClaim();
  book.daily=true;Object.assign(rewards,MEMBERSHIP.daily);
  extra={daysLeft:membershipDaysLeft(state,now)};
 }else{
  const asked=offlineAdSeconds(id),book=economyPeriod(ledger,'offlineAd',day);
  const used=Number.isSafeInteger(book.count)?book.count:0;
  if(used>=OFFLINE_AD_DAILY||offlineAdSecondsLeft(book)<OFFLINE_AD_MIN_SECONDS)throw Error('오늘의 2배 보상을 모두 받았습니다. (하루 '+OFFLINE_AD_DAILY+'회 · 4시간까지)');
  if(source==='offlineAdStart'){
   if(member)return {source,id,rewards:{},count:0,ad:{seconds:0}};
   const nonce=Array.from({length:4},()=>Math.floor(random()*4294967296).toString(16).padStart(8,'0')).join('');
   ledger.offlineAdStart={day,seconds:asked,at:now,nonce};
   return {source,id,rewards:{},count:1,ad:{nonce,seconds:SHOP_AD_SECONDS}};
  }
  if(meta.server===true&&!member){
   const started=ledger.offlineAdStart;
   if(started?.day!==day||started.seconds!==asked)throw Error('광고를 처음부터 다시 시청해 주세요.');
   if(now-started.at<SHOP_AD_MIN_MS)throw Error('광고 시청이 끝난 뒤 받을 수 있습니다.');
   if(meta.adProof===false)throw Error('광고 시청 확인을 기다리는 중입니다. 잠시 후 다시 시도해 주세요.');
  }
  delete ledger.offlineAdStart;
  const last=Number.isSafeInteger(ledger.offlineAdAt)?ledger.offlineAdAt:0;
  const seconds=Math.floor(Math.min(asked,offlineCap(),offlineAdSecondsLeft(book),Math.max(0,(now-last)/1000)));
  if(seconds<OFFLINE_AD_MIN_SECONDS)throw Error('2배로 받을 오프라인 보상이 없습니다.');
  const gain=offlineGains(seconds);
  ledger.offlineAdAt=now;book.count=used+1;book.seconds=OFFLINE_AD_DAY_SECONDS-offlineAdSecondsLeft(book)+seconds;
  rewards.gold=gain.gold;rewards.ore=gain.ore;
  // Experience and weapon practice of the doubled half, settled here like the shop's instant battle.
  state.xp=(state.xp||0)+Math.floor(gain.xp);
  while(state.level<9999&&state.xp>=playerXpGoal(state.level)){state.xp-=playerXpGoal(state.level);state.level++}
  if(state.level>=9999)state.xp=Math.min(state.xp,playerXpGoal(state.level));
  creditEconomyLevels(state);
  const weapon=state.weapons?.[state.classId];
  if(weapon&&weaponGoal(weapon))weapon.xp=Math.min(2000000,weapon.xp+Math.floor(gain.seconds/60));
  extra={seconds,xp:Math.floor(gain.xp),left:OFFLINE_AD_DAILY-used-1};
 }
 for(const [key,n] of Object.entries(rewards)){
  if(!Number.isSafeInteger(n)||n<=0){delete rewards[key];continue}
  if(key==='gems')creditEconomyGems(state,n);else state[key]=(state[key]||0)+n;
 }
 return {source,id,rewards,count:1,...extra};
}
const economyClaimRuleBeforeMembership=economyClaimRule;
economyClaimRule=function(state,input,random,now,meta={}){
 if(['membership','offlineAd','offlineAdStart'].includes(input?.source))return membershipClaimRule(state,input,random,now,meta);
 return economyClaimRuleBeforeMembership(state,input,random,now,meta);
};
