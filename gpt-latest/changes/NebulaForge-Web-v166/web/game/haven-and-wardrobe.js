/* One-tap content town, compact mailbox, and individually illustrated outfits. */
'use strict';
Object.assign(HD_ART,{"guildHall":["hub-icons",1254,1254,2,2,623,623],"arenaHall":["hub-icons",1254,1254,629,2,623,623],"worldBossGate":["hub-icons",1254,1254,2,629,623,623],"offlineChest":["hub-icons",1254,1254,629,629,623,623]});
SCREEN_META.content=['콘텐츠','STARLIGHT HAVEN','guild'];
SCREEN_TABS.content=[];
const PRIMARY_NAV=['home','character','content','skills','dungeon','shop'];
const TOWN_PLACES=[
 {id:'guild',name:'길드',group:'online',art:'guildHall',x:50,y:27,desc:'함께하는 기사들의 전당'},
 {id:'arena',name:'아레나',group:'online',art:'arenaHall',x:25,y:51,desc:'다른 기사와 실력을 겨루는 투기장'},
 {id:'raid',name:'월드보스',group:'online',art:'worldBossGate',x:75,y:51,desc:'거대한 적에 맞서세요'},
 {id:'raidComing',name:'레이드',group:'online',art:'worldBossGate',x:25,y:82,desc:'월식의 파수꾼 · 60초 레이드'},
 {id:'havenShop',name:'성운의 상점',group:'exchange',art:'shop',x:75,y:82,desc:'네 가지 전용 코인 교환소'}
];
function openTownPlace(id){if(!TOWN_PLACES.some(p=>p.id===id)||!canOpenHaven(id))return false;if(id==='havenShop')openMenu('havenShop','guild');else if(id==='raidComing')openMenu('raidComing');else openMenu('online',id);return true}
function townPlaceStatus(){return '준비 중'}
function townPlaceReady(){return false}
function townScreen(){
 return `<div class="town-map-viewport"><h2 class="haven-heading">성운의 거점</h2><div class="town-map" role="group" aria-label="성운의 거점 · 다섯 건물">${TOWN_PLACES.map(p=>`<button class="town-building ${p.group}" data-feature="${featureForHavenPlace(p.id)}" style="--place-x:${p.x}%;--place-y:${p.y}%" onclick="openTownPlace('${p.id}')" aria-label="${p.name}"><span class="town-hit-area"></span><span class="town-nameplate"><b>${p.name}</b></span></button>`).join('')}</div></div>`;
}
function townDirectoryCard(p){return `<button class="town-directory-card place-${p.id}" onclick="openTownPlace('${p.id}')">${art(p.art)}<span><strong>${p.name}</strong><small>${p.desc}</small><em>${townPlaceStatus(p)}</em></span><b><ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></b></button>`}
const beforeTownRender=renderScreen;
renderScreen=function(keepScroll=true){$('featureScreen').classList.toggle('town-screen',activeScreen==='content');beforeTownRender(keepScroll)};


onlinePopup=function(){const p=TOWN_PLACES.find(p=>p.id===tab&&p.group==='online');return `<div class="online-place-hero place-${p?.id||'guild'}">${art(p?.art||'guild')}<h3>${p?.name||'온라인 콘텐츠'}</h3><p>${p?.desc||'함께하는 모험의 시작'}</p></div><div class="online-opening"><b>온라인 오픈 준비 중</b><p>현재는 이 기기에 저장된 모험을 플레이할 수 있습니다.<br>서버가 연결되면 이 메뉴에서 바로 이용할 수 있습니다.</p></div><button class="gold-button profile-wide" onclick="navigate('content','online')">온라인 메뉴 보기</button>`};
EXTRA_POPUPS.online=['온라인 콘텐츠',onlinePopup];

const MAIL_DEFINITIONS=[
 {id:'welcome',title:'성운기사에게 보내는 초대장',sender:'천공의 대장간',body:'천공의 대장간에 오신 것을 환영합니다. 기사의 첫 모험을 위한 선물을 받아 주세요.',rewards:{gems:300,ore:30,shards:30}},
 {id:'town-214',title:'별빛 거점과 스킨 목록 오픈',sender:'성운의 모루 운영 소식',date:'2026.11.03',body:'하단 거점 메뉴에서 길드·아레나·월드보스·레이드를 찾을 수 있습니다. 광산·탐험과 보스 러시는 던전 메뉴에서 이용하세요. 직업별 스킨을 모아 별을 강화하고 전용 스킬로 모험하세요. 모루는 메인 화면의 10회 제작 옆 모루 그림을 누르면 열립니다.',rewards:{}}
];
let mailboxFilter='all',lastArchivedMailIds=[],pendingMailBatch=null;
// Reward-code gifts: one mail per code the player entered (s.couponInbox). Claimed = the coupon was paid.
function couponMails(a=s){
 const inbox=Array.isArray(a?.couponInbox)?a.couponInbox:[];
 return inbox.map(id=>{const c=[...REWARD_CODES.values()].find(x=>x.id===id);return c&&{id:'coupon:'+id,coupon:id,title:'보상 코드 선물',sender:'성운의 모루 운영팀',body:'입력하신 보상 코드의 선물이 도착했습니다. 아래 보상을 받아 주세요.',rewards:c.rewards}}).filter(Boolean);
}
function mailDefs(a=s){return MAIL_DEFINITIONS.concat(couponMails(a))}

function extendMailbox(a){const old=a.mailbox&&typeof a.mailbox==='object'&&!Array.isArray(a.mailbox)?a.mailbox:{};a.mailbox={};for(const m of mailDefs(a)){const st=old[m.id]&&typeof old[m.id]==='object'?old[m.id]:{};const claimed=m.coupon?(Array.isArray(a.redeemedRewardCodes)&&a.redeemedRewardCodes.includes(m.coupon)):m.id==='welcome'?(a.mailClaimed===true||st.claimed===true):st.claimed===true;a.mailbox[m.id]={read:claimed||st.read===true,claimed,archived:st.archived===true&&(claimed||!Object.keys(m.rewards).length),receivedAt:Number.isFinite(st.receivedAt)&&st.receivedAt>0&&st.receivedAt<=Date.now()?st.receivedAt:Date.now()};}a.mailClaimed=a.mailbox.welcome.claimed;return a}
const beforeTownStarter=starter,beforeTownMigrate=migrate;
starter=function(){return extendMailbox(beforeTownStarter())};
migrate=function(data){return extendMailbox(beforeTownMigrate(data))};
function mailState(id){if(!s.mailbox||!s.mailbox[id])extendMailbox(s);return s.mailbox[id]}
function mailboxEntries(filter=mailboxFilter){return mailDefs().filter(m=>{const st=mailState(m.id);return !st.archived&&(filter==='all'||(filter==='pending'&&Object.keys(m.rewards).length&&!st.claimed)||(filter==='received'&&st.claimed))}).sort((a,b)=>mailRank(a)-mailRank(b))}
function mailRank(m){const st=mailState(m.id);return Object.keys(m.rewards).length&&!st.claimed?0:!st.read?1:st.claimed?3:2}
function hasMailNotification(){return mailDefs().some(m=>{const st=mailState(m.id);return !st.archived&&(!st.read||Object.keys(m.rewards).length&&!st.claimed)})}
function mailDate(m){if(m.date)return m.date;const d=new Date(mailState(m.id).receivedAt);return d.getFullYear()+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+String(d.getDate()).padStart(2,'0')}
function setMailFilter(filter){if(!['all','pending','received'].includes(filter))return;mailboxFilter=filter;$('content').scrollTop=0;render()}
function mailRewardMini(m){return Object.entries(m.rewards).map(([key,count])=>`<span class="mail-mini-reward ${mailState(m.id).claimed?'claimed':''}" aria-label="${RESOURCE_NAMES[key]} ${count}${mailState(m.id).claimed?' 수령 완료':''}">${art(RESOURCE_ART[key])}<b>${num(count)}</b>${mailState(m.id).claimed?'<i class="received-check"><ui-mark data-shape=check aria-hidden=true></ui-mark></i>':''}</span>`).join('')}
mailUI=function(){const rows=mailboxEntries(),pending=mailboxEntries('pending').length,canArchive=mailboxEntries('all').some(m=>mailState(m.id).read&&(mailState(m.id).claimed||!Object.keys(m.rewards).length));return `<div class="mailbox-summary"><b>받은 우편 <span>${mailboxEntries('all').length}</span></b><small>${pending?'수령할 보상 '+pending+'건':'모든 보상을 수령했습니다'}</small></div><div class="mailbox-tabs">${[['all','전체'],['pending','미수령'],['received','수령 완료']].map(([k,n])=>`<button class="${mailboxFilter===k?'active':''}" onclick="setMailFilter('${k}')" aria-pressed="${mailboxFilter===k}">${n}</button>`).join('')}</div><div class="mailbox-list ${Date.now()<mailClaimEffectUntil?'mail-claim-animation':''}">${rows.map(m=>{const st=mailState(m.id),reward=Object.keys(m.rewards).length;return `<button class="mail-list-row ${st.read?'read':'unread'} ${st.claimed?'mail-received':''}" data-mail-id="${m.id}" onclick="openMail('${m.id}')">${art('mail','mail-row-envelope')}<span class="mail-row-text"><strong>${m.title}</strong><small>${mailDate(m)} <i>·</i> ${st.claimed?'<ui-mark data-shape=check aria-hidden=true></ui-mark> 수령 완료':reward?'보상 수령 가능':st.read?'읽음':'새 소식'}</small></span><span class="mail-row-rewards">${reward?`<span class="mail-gift${st.claimed?' claimed':''}" role="img" aria-label="${st.claimed?'보상 수령 완료':'보상 있음'}">${art('event')}${st.claimed?'<ui-mark data-shape=check aria-hidden=true></ui-mark>':''}</span>`:'<b class="mail-info-label">안내</b>'}</span><span class="mail-row-arrow"><ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></span></button>`}).join('')||'<div class="mailbox-empty">'+art('mail')+'<b>표시할 우편이 없습니다</b><small>새로운 소식과 보상은 이곳에 도착합니다.</small></div>'}</div><div class="mailbox-actions"><button class="muted-button" onclick="archiveReadMail()" ${canArchive?'':'disabled'}>읽은 우편 정리</button><button class="gold-button" onclick="claimAllMail()" ${pending&&!pendingMailBatch?'':'disabled'}>${pending?'전부 수령':'수령 완료'}</button></div>${lastArchivedMailIds.length?'<button class="mail-undo" onclick="undoArchiveMail()">방금 정리한 우편 되돌리기</button>':''}`};
function openMail(id){const m=mailDefs().find(m=>m.id===id);if(!m||mailState(id).archived)return false;mailState(id).read=true;save();paint();openMenu('mailDetail',id);return true}
function claimMailById(id,quiet=false){
 const m=mailDefs().find(m=>m.id===id),st=mailState(id);
 if(!m||!st||st.claimed||st.archived||!Object.keys(m.rewards).length)return false;
 if(m.coupon){
  // A code gift pays through the one-time coupon claim.
  if(saveGuard.usesServer())return claimAccountReward('coupon',m.coupon,quiet).then(receipt=>{
   if(receipt){const e=mailState(id);if(e){e.claimed=e.read=true}mailClaimEffectUntil=Date.now()+1000;
    if(!quiet&&view==='mailDetail'&&tab===id)$('content').querySelector('.mail-detail')?.classList.add('mail-claim-animation');}
   return receipt;
  });
  const used=Array.isArray(s.redeemedRewardCodes)?s.redeemedRewardCodes:[];
  if(used.includes(m.coupon)){st.claimed=st.read=true;return false}
  grant(m.rewards);s.redeemedRewardCodes=[...used,m.coupon];st.claimed=st.read=true;mailClaimEffectUntil=Date.now()+1000;
  if(!quiet){paint();save();notice('우편 보상을 수령했습니다')}return true;
 }
 if(saveGuard.usesServer())return claimAccountReward('mail',id,quiet).then(receipt=>{
  if(receipt){
   mailClaimEffectUntil=Date.now()+1000;
   if(!quiet&&view==='mailDetail'&&tab===id)$('content').querySelector('.mail-detail')?.classList.add('mail-claim-animation');
  }
  return receipt;
 });
 st.claimed=true;st.read=true;if(id==='welcome')s.mailClaimed=true;grant(m.rewards);mailClaimEffectUntil=Date.now()+1000;
 if(!quiet){paint();save();notice('우편 보상을 수령했습니다')}return true;
}
claimMail=function(){return claimMailById('welcome')};
function claimAllMail(){
 if(saveGuard.usesServer()){
  if(pendingMailBatch)return pendingMailBatch;
  const owner=s,messages=mailboxEntries('pending');
  if(!messages.length)return 0;
  pendingMailBatch=Promise.all(messages.map(m=>claimMailById(m.id,true))).then(receipts=>{
   if(owner!==s)return 0;
   const paid=receipts.filter(Boolean),rewards={};
   for(const receipt of paid){
    for(const [key,n] of Object.entries(receipt.rewards))rewards[key]=(rewards[key]||0)+n;
   }
   if(paid.length){rewardNotice(rewards,'우편 '+paid.length+'건 보상 수령');playSound('reward');paint()}
   return paid.length;
  }).finally(()=>{pendingMailBatch=null;if(owner===s&&(view==='mail'||view==='mailDetail'))render()});
  if(view==='mail')render();
  return pendingMailBatch;
 }
 let count=0;for(const m of mailDefs())if(claimMailById(m.id,true))count++;if(count){paint();save();playSound('reward');notice('우편 '+count+'건의 보상을 모두 수령했습니다')}return count}
function archiveReadMail(){lastArchivedMailIds=mailboxEntries('all').filter(m=>{const st=mailState(m.id);return st.read&&(st.claimed||!Object.keys(m.rewards).length)}).map(m=>m.id);for(const id of lastArchivedMailIds)mailState(id).archived=true;paint();save();return lastArchivedMailIds.length}
function undoArchiveMail(){for(const id of lastArchivedMailIds)mailState(id).archived=false;lastArchivedMailIds=[];paint();save()}
function mailDetail(){const m=mailDefs().find(m=>m.id===tab);if(!m)return '<p>우편을 찾을 수 없습니다.</p>';const st=mailState(m.id),hasRewards=Object.keys(m.rewards).length;return `<article class="mail-detail ${st.claimed?'mail-received':''} ${st.claimed&&Date.now()<mailClaimEffectUntil?'mail-claim-animation':''}"><div class="mail-detail-sender">${art('mail')}<span>${m.sender}<small>${mailDate(m)}</small></span><b>${st.claimed?'<ui-mark data-shape=check aria-hidden=true></ui-mark> 수령 완료':st.read?'읽음':'새 우편'}</b></div><h3>${m.title}</h3><p>${m.body}</p>${hasRewards?`<div class="mail-detail-rewards">${Object.entries(m.rewards).map(([key,count],i)=>`<div class="mail-reward ${st.claimed?'claimed':''}" style="--claim-delay:${i*90}ms"><div class="mail-reward-icon">${art(RESOURCE_ART[key])}${st.claimed?'<span class="received-check"><ui-mark data-shape=check aria-hidden=true></ui-mark></span>':''}</div><strong>${RESOURCE_NAMES[key]} <b>${num(count)}</b></strong>${st.claimed?'<span class="received-stamp">수령 완료</span>':''}</div>`).join('')}</div><button class="gold-button profile-wide mail-claim-button" onclick="claimMailById('${m.id}')" ${st.claimed?'disabled':''}>${st.claimed?'<ui-mark data-shape=check aria-hidden=true></ui-mark> 수령 완료':'보상 받기'}</button>`:`<button class="gold-button profile-wide" onclick="navigate('content')">콘텐츠 거점으로</button>`}</article>`}
EXTRA_POPUPS.mailDetail=['우편 내용',mailDetail];

const OUTFITS=[
 ['성운기사','흑철 갑옷 · 붉은 망토 · 별빛 검','별의 길을 걷는 기사의 첫 장비'],
 ['서리 수호자','설원 모피 · 은빛 중갑 · 얼음 대검','긴 겨울을 지키는 서리의 수호자'],
 ['붉은 망토 사냥꾼','붉은 후드 · 가죽 경갑 · 곡궁','별빛 숲을 누비는 날렵한 사냥꾼'],
 ['달그림자 자객','밤의 두건 · 사슬 장식 · 쌍단검','달빛 아래 흔적을 감추는 자객'],
 ['황금 사자 기사','사자 어깨 갑옷 · 문장 방패 · 철퇴','황금 성문을 수호하는 용맹한 기사'],
 ['별의 마도사','별무늬 고깔 · 긴 로브 · 초승달 지팡이','밤하늘의 마법을 기록하는 현자'],
 ['심연의 용기사','용의 뿔 · 비늘 중갑 · 용아 미늘창','깊은 심연에서 돌아온 용의 기사'],
 ['천상의 세라핌','순백의 날개 · 광륜 · 황금 창','하늘의 빛을 품은 날개 달린 수호자']
];
OUTFITS.forEach((o,i)=>COSTUME_NAMES[i]=o[0]);
function costumeSprite(i,cls=''){const id=Number.isInteger(i)&&i>=0&&i<OUTFITS.length?i:0;return `<div class="paperdoll costume-sprite costume-${id} ${cls}" data-costume="${id}" role="img" aria-label="${COSTUME_NAMES[id]}"></div>`}
costumeFilter=function(){return 'none'};
selectCostume=function(i){if(!Number.isInteger(i)||i<0||i>=OUTFITS.length)return false;selectedCostume=i;renderScreen(false);return true};
function paintHeroCostume(){const id=Number.isInteger(s.wear)&&s.costumes.includes(s.wear)?s.wear:0,hero=$('heroActor');hero.dataset.costume=String(id);hero.classList.toggle('dressed-hero',id>0);hero.style.setProperty('--worn-costume','var(--costume-'+id+')');hero.style.filter='drop-shadow(0 7px 5px #1119)';hero.setAttribute('aria-label',COSTUME_NAMES[id])}
costumeScreen=function(){const i=selectedCostume,owned=s.costumes.includes(i),worn=s.wear===i;return `<div class="wardrobe-stage tier-${COSTUME_TIERS[i]}"><div class="wardrobe-stars"></div><div class="wardrobe-pedestal"></div>${costumeSprite(i)}<button class="wardrobe-prev" onclick="changeCostume(-1)" aria-label="이전 스킨"><ui-mark data-shape=chevron-left aria-hidden=true></ui-mark></button><button class="wardrobe-next" onclick="changeCostume(1)" aria-label="다음 스킨"><ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></button><span class="wardrobe-rarity">${TIER_NAMES[COSTUME_TIERS[i]]} · ${owned?'Lv.'+s.costumeLevels[i]:'미보유 미리보기'}</span></div><div class="wardrobe-title"><h2>${COSTUME_NAMES[i]}</h2><p>${OUTFITS[i][1]}</p><small>${OUTFITS[i][2]}</small></div><div class="action-row">${button(worn?'<ui-mark data-shape=check aria-hidden=true></ui-mark> 착용 중':owned?'이 스킨 착용':'미보유',`wear(${i})`,!owned||worn)}${button('스킨 룰렛',"navigate('shop','costumes')",false,true)}</div><div class="wardrobe-collection"><span>옷장 <b>${s.costumes.length} / ${OUTFITS.length}</b></span></div><div class="wardrobe-grid">${OUTFITS.map((o,j)=>`<button class="wardrobe-card ${i===j?'selected':''} ${s.wear===j?'worn':''} ${s.costumes.includes(j)?'owned':'unowned'}" onclick="selectCostume(${j})" aria-label="${o[0]} ${s.wear===j?'착용 중':s.costumes.includes(j)?'보유':'미보유'}" aria-pressed="${i===j}">${costumeSprite(j)}<strong>${o[0]}</strong><small>${s.wear===j?'<ui-mark data-shape=check aria-hidden=true></ui-mark> 착용 중':s.costumes.includes(j)?'Lv.'+s.costumeLevels[j]:'미보유'}</small></button>`).join('')}</div><p class="small">착용한 스킨은 전투에도 표시됩니다. 중복 스킨으로 별을 강화하세요.</p><div class="effect-table">${costumeSets().map(t=>`<div><span>${t.name} 3종</span><b>${t.complete?'세트 효과 +1%':'미완성'}</b></div>`).join('')}</div>`};
const beforeTownPaint=paint;
paint=function(){beforeTownPaint();if(s){$('mailDot').hidden=!hasMailNotification();paintHeroCostume();paintOfflineReward()}};
function initTownWardrobe(){extendMailbox(s);lastArchivedMailIds=[];const shortcut=document.querySelector('.content-shortcut');if(shortcut){shortcut.setAttribute('onclick',"navigate('content')");shortcut.setAttribute('aria-label','콘텐츠 거점')}paint();save()}
