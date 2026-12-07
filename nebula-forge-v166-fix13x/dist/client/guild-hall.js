'use strict';
// fix13n: the guild hall on the server — guild list with join buttons, roles (길드장 · 운영진 · 길드원),
// shared guild levels with bonuses, three donations a day and staff management. Test sessions keep the
// local practice guild (mission-ui.js).
const guildHall=(()=>{
 const ROLE={leader:'길드장',officer:'운영진',member:'길드원'};
 let me=null,list=null,loading=false,error='',section='info',draft=null,armed='',armedTimer=0,busy=false;
 const live=()=>typeof saveGuard!=='undefined'&&saveGuard.usesServer?.()&&!testSession&&!s?.testOnly;
 async function api(path,payload){
  const options={cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(10000)};
  if(payload)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  let res,data;
  try{res=await fetch('/api/guild'+path,options);data=await res.json()}catch{throw Error('길드 서버에 연결할 수 없습니다.')}
  if(!res.ok)throw Object.assign(Error(data.error||'길드 요청을 처리하지 못했습니다.'),{waitUntil:data.waitUntil||0});
  return data;
 }
 const redraw=()=>{if(view==='online'&&(tab==='guild'||!['arena','raid'].includes(tab)))render()};
 let listAt=0;
 async function refresh(withList=false){
  if(loading)return;loading=true;error='';redraw();
  try{
   me=await api('/me');
   if(s){s.guildLevel=me.guild?me.guild.level:0}
   if(!me.guild&&(withList||!list)){list=await api('/list');listAt=Date.now()}
  }catch(e){error=e.message}
  loading=false;redraw();paint?.();
 }
 async function act(payload,done){
  if(busy)return;busy=true;redraw();
  try{let out=await api('',payload);if(out.guild===undefined)out=await api('/me');me=out;if(s)s.guildLevel=out.guild?out.guild.level:0;
   if(done)notice(done);if(!me?.guild)list=await api('/list');
  }catch(e){notice(e.message);if(e.waitUntil&&me)me.waitUntil=e.waitUntil}
  busy=false;draft=null;redraw();paint?.();
 }
 // Two taps for actions that cannot be undone: the first arms the button for three seconds.
 function confirmTap(key,run){
  if(armed===key){armed='';clearTimeout(armedTimer);run();return}
  armed=key;clearTimeout(armedTimer);armedTimer=setTimeout(()=>{armed='';redraw()},3000);redraw();
 }
 const esc=v=>safeText(String(v??''));
 // A value placed inside a quoted string of an inline handler. HTML entities are decoded before the script
 // runs, so quotes and backslashes are written as JavaScript escapes, which survive that decoding.
 const jsq=v=>esc(String(v??'').replace(/[\\'"<>&\n\r\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')));
 function waitText(until){const mins=Math.ceil(Math.max(0,until-Date.now())/60000),h=Math.floor(mins/60),m=mins%60;return h?h+'시간 '+(m?m+'분':''):m+'분'}
 function perkText(p){const out=[];if(p.attack)out.push('공격력 +'+Math.round(p.attack*100)+'%');if(p.hp)out.push('체력 +'+Math.round(p.hp*100)+'%');if(p.gold)out.push('골드 +'+Math.round(p.gold*100)+'%');return out.join(' · ')||'혜택 없음'}
 function donatedToday(){const book=s?.economyClaims?.guildDonate;return book&&book.period===today()?Object.keys(book.claims||{}).length:0}
 // fix13s: what the guild offers right now, for the red dots (menu, 거점, guild tabs).
 function canDonate(){return !!me?.guild&&donatedToday()<GUILD_DONATION.daily&&(s?.gold||0)>=GUILD_DONATION.gold}
 function missionReady(){try{const o=OnlineService.snapshot();return !!me?.guild&&!o.daily?.mission&&guildOrdersDone(o)>=3}catch(e){return false}}
 function ready(){return live()&&(canDonate()||missionReady())}

 function findView(){
  const wait=me?.waitUntil>Date.now()?me.waitUntil:0;
  const rows=(list?.guilds||[]).map(g=>{const full=g.members>=g.capacity;
   return `<article class="gh-row"><span class="gh-crest">${art('guildHall')}</span><div class="gh-row-text"><h4>${esc(g.name)}</h4>
    <p><span class="gh-lv">Lv.${g.level}</span> 길드장 ${esc(g.leader||'—')}</p></div>
    <div class="gh-row-side"><b class="${full?'full':''}">${num(g.members)}/${num(g.capacity)}</b>
    <button class="gold-button" onclick="guildHall.join('${jsq(g.key)}')" ${full||wait||busy?'disabled':''}>${full?'정원 마감':'가입'}</button></div></article>`}).join('');
  return `<section class="gh-find"><header class="gh-find-head"><div><h3>길드 찾기</h3><small>가입할 길드를 골라 주세요</small></div>
   <button class="muted-button" onclick="guildHall.reload()" ${loading?'disabled':''}>새로고침</button></header>
   ${wait?`<p class="gh-wait">탈퇴 후 24시간 동안은 다른 길드에 가입할 수 없습니다 · 남은 시간 ${waitText(wait)}</p>`:''}
   <div class="gh-list">${rows||`<p class="gh-empty">${loading?'길드 목록을 불러오는 중…':'지금 가입할 수 있는 길드가 없습니다. 새 길드를 만들어 보세요.'}</p>`}</div>
   <section class="gh-create"><h4>새 길드 만들기</h4><div><input id="ghName" data-live-input="true" maxlength="12" autocomplete="off" placeholder="길드 이름 (1~12자)" value="${esc(draft??'')}" oninput="guildHall.draft(this.value)">
   <button class="gold-button purple" onclick="guildHall.create()" ${wait||busy?'disabled':''}>길드 만들기</button></div></section></section>`;
 }
 function tabs(staff){
  const items=[['info','정보'],['members','길드원'],['donate','기부'],['missions','임무']].concat(staff?[['manage','관리']]:[]);
  const dot=id=>(id==='donate'&&canDonate())||(id==='missions'&&missionReady())?'<i class="claim-dot" aria-label="할 수 있는 일 있음"></i>':'';
  return `<nav class="mission-tabs gh-tabs" aria-label="길드 메뉴">${items.map(([id,n])=>`<button aria-pressed="${section===id}" onclick="guildHall.show('${id}')">${n}${dot(id)}</button>`).join('')}</nav>`;
 }
 function infoView(g,role){
  const next=g.nextXp,span=next?next-g.levelXp:0,gained=next?g.xp-g.levelXp:0;
  const perk=GUILD_PERKS[g.level-1]||{},nextPerk=GUILD_PERKS[g.level]||null;
  return `<section class="gh-sign">${art('guildHall')}<div><h3>${esc(g.name)}</h3><p><span class="gh-lv">Lv.${g.level}</span> 길드원 ${num(g.members)}/${num(g.capacity)} · <span class="gh-role ${role}">${ROLE[role]}</span></p></div></section>
  <section class="gh-card"><div class="gh-card-head"><b>길드 경험치</b><span>${next?num(g.xp)+' / '+num(next):'최고 등급'}</span></div>
   ${next?progressGauge('길드 경험치',gained,span):''}
   <div class="gh-perks"><div><small>현재 혜택</small><b>${perkText(perk)}</b></div>${nextPerk?`<div><small>Lv.${g.level+1} 혜택${g.level+1===3?' · 정원 40명':g.level+1===6?' · 정원 50명':''}</small><b>${perkText(nextPerk)}</b></div>`:''}</div></section>
  <section class="gh-card gh-notice"><div class="gh-card-head"><b>길드 공지</b>${role!=='member'?`<button class="muted-button" onclick="guildHall.show('manage')">공지 작성</button>`:''}</div><p>${g.notice?esc(g.notice):'등록된 공지가 없습니다.'}</p></section>
  <div class="gh-actions"><button class="muted-button" onclick="guildHall.chat()">길드 채팅</button><button class="muted-button gh-leave" onclick="guildHall.leave()">${armed==='leave'?'한 번 더 눌러 탈퇴':'길드 탈퇴'}</button></div>
  ${role==='leader'&&g.members>1?'<p class="gh-hint">길드장이 탈퇴하면 운영진(없으면 가장 오래된 길드원)이 길드장이 됩니다.</p>':''}
  <p class="gh-hint">탈퇴하면 24시간 동안 다른 길드에 가입할 수 없습니다.</p>`;
 }
 function memberRow(m,staffActions){
  const c=CLASSES.find(x=>x.id===m.job);
  const rank=Number(m.outfit),limited=m.outfit==='season2'?SEASON_TWO_ID:m.outfit==='event'?PHOENIX_EVENT.id:null;
  const look=!c?art('guildHall'):limited&&typeof eventCostumeSprite==='function'?eventCostumeSprite(m.job,'',limited):classSprite(m.job,Number.isInteger(rank)?rank:0,'',false);
  return `<article class="gh-member ${m.mine?'mine':''}"><span class="gh-avatar">${look}</span>
   <div class="gh-member-text"><h4>${esc(m.name)}${m.mine?' <em>나</em>':''}</h4><p><span class="gh-role ${m.role}">${ROLE[m.role]}</span>${c?' '+c.name:''}${m.level?' · Lv.'+num(m.level):''}${m.power?' · 전투력 '+ratingText(m.power):''}</p></div>
   <div class="gh-member-side"><small>기여도</small><b>${num(m.contribution)}</b></div>${staffActions||''}</article>`;
 }
 function membersView(){return `<div class="gh-members">${(me.members||[]).map(m=>memberRow(m)).join('')}</div>`}
 function donateView(){
  const done=donatedToday(),left=GUILD_DONATION.daily-done,poor=(s.gold||0)<GUILD_DONATION.gold;
  const items=[['@coin','길드 코인',GUILD_DONATION.coins],['quests','기여도',GUILD_DONATION.contribution],['guildHall','길드 경험치',GUILD_DONATION.xp],['stone','강화석',GUILD_DONATION.rewards.stones],['ore','성운석',GUILD_DONATION.rewards.ore]];
  return `<section class="gh-card gh-donate"><div class="gh-card-head"><b>길드 기부</b><span>오늘 ${done}/${GUILD_DONATION.daily}</span></div>
   <p>${num(GUILD_DONATION.gold)} 골드를 기부하면 아래 보상을 받고 길드가 성장합니다.</p>
   <div class="gh-gifts">${items.map(([a,n,v])=>`<span>${a==='@coin'?havenCoin('guild'):art(a)}<b>+${num(v)}</b><small>${n}</small></span>`).join('')}</div>
   <button class="gold-button profile-wide" onclick="guildHall.donate()" ${left<=0||poor||busy?'disabled':''}>${left<=0?'오늘 기부 완료':poor?'골드 부족':'기부하기 · '+num(GUILD_DONATION.gold)+' 골드'}</button>
   <p class="gh-hint">보유 길드 코인 <b>${num(onlineState().guildCoins)}</b> · 성운의 상점에서 교환할 수 있습니다.</p></section>`;
 }
 function manageView(role){
  const g=me.guild,rows=(me.members||[]).filter(m=>!m.mine).map(m=>{
   const btn=(key,label,cls='muted-button')=>`<button class="${cls}" onclick="guildHall.manage('${key}','${jsq(m.name)}')">${armed===key+':'+m.name?'한 번 더':label}</button>`;
   const out=[];
   if(role==='leader'){out.push(m.role==='officer'?btn('demote','운영진 해제'):btn('promote','운영진 임명'));out.push(btn('transfer','길드장 위임'))}
   if(role==='leader'||m.role==='member')out.push(btn('kick','내보내기','muted-button gh-danger'));
   return memberRow(m,`<div class="gh-manage-buttons">${out.join('')}</div>`);
  }).join('');
  return `<section class="gh-card"><div class="gh-card-head"><b>공지 작성</b><span>120자</span></div>
   <textarea id="ghNotice" data-live-input="true" maxlength="120" rows="3" oninput="guildHall.draft(this.value)">${esc(draft??g.notice)}</textarea>
   <button class="gold-button profile-wide" onclick="guildHall.notice()" ${busy?'disabled':''}>공지 저장</button></section>
   <section class="gh-card"><div class="gh-card-head"><b>길드원 관리</b><span>운영진 최대 3명</span></div><div class="gh-members">${rows||'<p class="gh-empty">다른 길드원이 없습니다.</p>'}</div></section>`;
 }
 function hallMarkup(practice){
  if(!live())return practice();
  if(!me){if(!loading)refresh(true);return `<p class="gh-empty">${error||'길드 정보를 불러오는 중…'}</p>`}
  // Without a guild the list is read again when the hall is opened, so a guild founded a minute ago is there.
  if(!me.guild){if(!loading&&!busy&&!draft&&Date.now()-listAt>30000&&!/INPUT|TEXTAREA/.test(document.activeElement?.tagName||'')){listAt=Date.now();setTimeout(()=>refresh(true),0)}return findView()}
  const role=me.role||'member',staff=role!=='member';
  if(section==='manage'&&!staff)section='info';
  const body=section==='members'?membersView():section==='donate'?donateView():section==='missions'?guildMissionsUI(OnlineService.snapshot()):section==='manage'?manageView(role):infoView(me.guild,role);
  return tabs(staff)+body;
 }
 return {
  render:hallMarkup,refresh,live,ready,
  reload(){refresh(true)},
  show(id){section=id;draft=null;redraw();$('content').scrollTop=0},
  draft(v){draft=v},
  chat(){closeMenu();setTimeout(()=>{openGameChat();selectChatTab('guild')},60)},
  join(key){if(guardFeature('guild'))act({action:'join',key},'길드에 가입했습니다.')},
  create(){const name=$('ghName')?.value||'';if(guardFeature('guild'))act({action:'create',name},'길드를 만들었습니다.')},
  leave(){confirmTap('leave',()=>act({action:'leave'},'길드에서 탈퇴했습니다.'))},
  notice(){act({action:'notice',notice:$('ghNotice')?.value||''},'길드 공지를 저장했습니다.')},
  manage(kind,name){
   const done={promote:'운영진으로 임명했습니다.',demote:'운영진에서 해제했습니다.',transfer:'길드장을 위임했습니다.',kick:'길드에서 내보냈습니다.'}[kind];
   const run=()=>act({action:kind,name},done);
   if(kind==='kick'||kind==='transfer')confirmTap(kind+':'+name,run);else run();
  },
  donate(){
   if(busy||donatedToday()>=GUILD_DONATION.daily)return;busy=true;redraw();
   saveGuard.command('guildDonate',{id:String(donatedToday()+1)}).then(result=>{
    busy=false;
    // fix13s: a server donation counts for the daily/weekly '길드 기부' missions and the limited-roulette goal, like practice play did.
    if(result){rewardNotice(result.rewards||{},'길드 기부 완료 · 길드 코인 +'+(result.guildCoins||GUILD_DONATION.coins));playSound?.('reward');refresh()}
    else redraw();
   }).catch(e=>{busy=false;notice(e?.message||'기부하지 못했습니다.');redraw()});
  }
 };
})();
{
  onlineGuildUI=actionLayer('onlineGuildUI','guild-hall',onlineGuildUI,prev=>function(o){return guildHall.render(()=>prev(o))});
}

// fix13s: read the guild once after sign-in so its level bonus and dots are right before the guild screen is opened.
setTimeout(function guildFirstLook(){if(typeof accountName!=='undefined'&&accountName&&guildHall.live())guildHall.refresh();else if(!document.hidden)setTimeout(guildFirstLook,5000)},4000);
