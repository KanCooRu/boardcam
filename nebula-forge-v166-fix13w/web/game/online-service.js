/* Playable local service adapter. No fabricated live users or shared server state.
 * Replace OnlineService with an authenticated server adapter for release;
 * command validation, day limits and wallet settlement must then run server-side. */
'use strict';
let onlineGuildDraft='';
const ONLINE_LIMITS={arena:5,raid:3};
// One opponent pays the winner's prize ARENA_SAME_FOE_WINS times a day (two accounts taking turns to lose cannot
// farm it). A further win over the same knight that day is a practice win: the entry prize, the rating unchanged.
const ARENA_SAME_FOE_WINS=2,ARENA_SAME_FOE_NOTE='같은 상대에게 받는 승리 보상은 하루 '+ARENA_SAME_FOE_WINS+'번까지입니다';
const ARENA_PRIZES={won:{rewards:{gold:1000,stones:10},coins:20,rating:20,message:'아레나 승리 · 점수 +20'},
 lost:{rewards:{gold:100},coins:10,rating:-10,message:'아레나 패배 · 점수 -10'},
 again:{rewards:{gold:100},coins:10,rating:0,message:'아레나 승리 · '+ARENA_SAME_FOE_NOTE+' · 참가 보상 지급'}};
const TRAINING_OPPONENTS=[
 {id:'rookie',name:'수련 기사',factor:.72,art:'portrait'},
 {id:'veteran',name:'숙련 기사',factor:1,art:'arenaHall'},
 {id:'champion',name:'정예 기사',factor:1.3,art:'guildHall'}
];
function onlineDay(){return new Date().toISOString().slice(0,10)}
function onlineDaily(){return {orderVersion:2,arena:0,raid:0,donated:false,mission:false,shop:false,shopPurchases:{},raidClaimed:[],raidDamage:0,bossMax:0,arenaBase:null}}
function onlineState(){
 let o=s.onlineTest;
 if(!o||o.version!==1)o=s.onlineTest={version:1,day:onlineDay(),guild:'',guildCoins:0,contribution:0,rating:1000,wins:0,losses:0,daily:onlineDaily(),lastResult:null};
 const raw=recordMap(o.daily),d=o.daily={...onlineDaily(),...raw};
 if(raw.orderVersion!==2){d.legacyGuildReady=[raw.donated===true,raw.arena>=1,raw.raid>=1,raw.skill>=12,raw.dungeon>=1].filter(Boolean).length>=3;d.orderVersion=2}
 for(const key of ['arena','raid'])d[key]=Math.floor(bounded(raw[key],0,ONLINE_LIMITS[key]));
 for(const key of ['donated','mission','shop'])d[key]=raw[key]===true;
 d.raidClaimed=Array.isArray(raw.raidClaimed)?[...new Set(raw.raidClaimed.filter(n=>[1,2,3].includes(n)))]:[];
 d.bossMax=bounded(raw.bossMax);d.raidDamage=bounded(raw.raidDamage);
 if(raw.legacyBossCleared===undefined)d.legacyBossCleared=d.bossMax>0&&d.raidDamage>=d.bossMax;
 o.raidLastCleared=Math.floor(bounded(o.raidLastCleared,0,100));
 if(!d.arenaBase||!['attack','hp','speed','crit','critDamage'].every(k=>Number.isFinite(d.arenaBase[k]))||d.arenaBase.hp<=0||d.arenaBase.attack<=0)d.arenaBase=null;
 for(const key of ['contribution','rating','wins','losses'])o[key]=Math.floor(bounded(o[key]??(key==='rating'?1000:0)));
 o.guild=typeof o.guild==='string'?o.guild:'';
 // An arena result is a real-time timeline; older turn-by-turn arena records are not replayed.
 if(o.lastResult&&(!['arena','raid'].includes(o.lastResult.kind)||!Array.isArray(o.lastResult.kind==='arena'?o.lastResult.events:o.lastResult.rounds)))o.lastResult=null;
 if(o.lastResult?.kind==='raid')o.lastRaidResult=o.lastResult;
 o.raidBest=Math.max(bounded(o.raidBest),bounded(o.lastRaidResult?.damage));
 normalizeHavenCoins(o);
 const recovered=worldBoss.settleOutstanding(o);
 const today=onlineDay();
 if(o.day!==today){o.day=today;o.daily=onlineDaily();normalizeHavenCoins(o)}
 // The server keeps the arena record and the day's entries (economyClaims). These copies only display them.
 const arenaLedger=s.economyClaims;
 if(arenaLedger?.arenaRecord){const r=arenaLedger.arenaRecord;o.rating=r.rating;o.wins=r.wins;o.losses=r.losses}
 if(arenaLedger?.arena?.period===o.day)o.daily.arena=Math.max(o.daily.arena,Math.min(ONLINE_LIMITS.arena,arenaLedger.arena.claims.free||0));
 if(recovered)save();
 return o;
}
// Arena settlement on the server (economy kind 'arena'). input.duel is the server's own replay of the two verified sheets.
// The day's entries (onlineDay, 09:00 KST like every haven daily), the rating and the record live in the server-kept ledger.
function economyArenaRule(state,input){
 if(!featureOpen('arena'))throw Error(featureLockText('arena'));
 const ledger=initializeEconomyClaims(state),o=onlineState(),d=o.daily,duel=input.duel,foe=input.opponent;
 const n=v=>Number.isSafeInteger(v)&&v>0?v:0;
 // The first server duel carries the earlier device record once, rated no higher than its own wins explain.
 const record=ledger.arenaRecord||={wins:n(o.wins),losses:n(o.losses),rating:Math.min(n(o.rating),1000+20*n(o.wins))};
 const book=economyPeriod(ledger,'arena',o.day);
 // Duels already fought on this device today, before the server kept count, stay spent.
 book.free=Math.max(n(book.free),d.arena);
 if(book.free<ONLINE_LIMITS.arena)book.free++;
 else if(n(state.arenaPass)>0){state.arenaPass--;book.passes=n(book.passes)+1}
 else throw Error('오늘의 아레나 입장 횟수를 모두 사용했습니다.');
 d.arena=book.free;
 // The server names the opponent by a key only this pair of accounts has (never the account itself).
 const key=typeof foe.key==='string'&&/^[0-9a-f]{8,32}$/.test(foe.key)?foe.key:'',beaten=book.foes&&typeof book.foes==='object'&&!Array.isArray(book.foes)?book.foes:book.foes={};
 const again=duel.won&&!!key&&n(beaten[key])>=ARENA_SAME_FOE_WINS;
 if(duel.won&&key&&!again)beaten[key]=n(beaten[key])+1;
 const prize=ARENA_PRIZES[again?'again':duel.won?'won':'lost'];
 record.rating=Math.max(0,record.rating+prize.rating);record[duel.won?'wins':'losses']++;
 o.rating=record.rating;o.wins=record.wins;o.losses=record.losses;o.arenaCoins+=prize.coins;
 for(const [key,amount] of Object.entries(prize.rewards))state[key]=(state[key]||0)+amount;
 recordPlayerActivity('arena',1,state);settleActivity(state,'arena');
 o.lastResult={kind:'arena',name:foe.name,job:foe.job,outfit:foe.outfit,weapon:foe.weapon,
  mine:{job:state.classId,outfit:String(outfitRigRank()),weapon:state.weapons?.[state.classId]?.skin||0},won:duel.won,duration:duel.duration,
  moves:duel.moves,events:duel.events,stats:duel.stats,playerMax:duel.playerMax,enemyMax:duel.enemyMax,rewards:prize.rewards,coinRewards:{arena:prize.coins},...(again?{limited:true}:{}),at:Date.now()};
 return {won:duel.won,...(again?{limited:true}:{}),rewards:prize.rewards,coinRewards:{arena:prize.coins},message:prize.message+' · 아레나 코인 +'+prize.coins,
  rating:record.rating,wins:record.wins,losses:record.losses,free:ONLINE_LIMITS.arena-book.free};
}
function onlineFighter(){return {attack:power(),hp:health(),armor:armor(),speed:attackSpeed(),crit:criticalChance(),critDamage:criticalDamageMultiplier(),penetration:armorPenetration()}}
function onlineArenaOpponents(){return communityRecords.arena()}
// Real-time arena duel. One fixed clock runs both knights at once: each walks into its class's range,
// swings on its own attack speed and fires its equipped skills on their cooldowns. The server replays it
// for every receipt, so the only randomness comes from the receipt's seed.
const ARENA_RULES={tick:50,limit:60000,pace:20000,hpScale:[2,400],start:[.22,.78],reach:{melee:.2,ranged:1},walk:.3,
 firstSkill:900,skillGap:700,castLock:660,spread:.1,swing:1150};
function arenaRanged(job){return job==='mage'||job==='archer'}
// Contact time after the swing or cast starts, the same cadence as the party raid's knights.
function arenaHitDelay(job,id){
 if(id>=0&&skillMeta(id).target==='self')return 285;
 if(id>=0&&SKILL_RULES[id]?.effect==='quake')return 400;
 return arenaRanged(job)||[24,44,47,48,51].includes(id)?460:285;
}
// Defense lowers incoming damage the same way for both sides; penetration cancels part of it.
function arenaDefense(attacker,defender){
 return 1-armorMitigation(defender.armor??Math.floor(defender.hp*.04))*(1-Math.max(0,Math.min(1,attacker.penetration||0)));
}
function arenaRandom(seed){
 let a=seed>>>0;
 return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296};
}
// The current character's arena entry: verified stats plus the skills of the given slots, as they hit now.
// The arena presets are worn while it is taken; a server replay passes the client's skills and companion.
function arenaSheet(ids,pet){return withContentLoadout('arena',()=>{
 if(ids!==undefined)s.slots=Array.from({length:4},(_,i)=>Array.isArray(ids)&&Number.isInteger(ids[i])?ids[i]:-1);
 if(Number.isInteger(pet)&&(pet<0||s.pets?.[pet]>0))s.activePet=pet;
 const used=new Set();
 const skills=s.slots.slice(0,4).map((id,i)=>Number.isInteger(id)&&id>=0&&SKILL_RULES[id]&&slotOpen(i)&&skillUnlocked(id)&&s.skills[id]&&!used.has(id)&&used.add(id)?
  {id,hit:skillDamage(id),dot:skillDotRatio(id,s.skills[id])}:null).filter(Boolean);
 return {job:s.classId,fighter:onlineFighter(),skills};
})}
// Events: [t,side,'a',skill,hits] swing or cast starts; [t,side,'h',skill,damage,crit,hp0,hp1] a hit lands on the other knight;
// [t,side,'d',skill,damage,hp0,hp1] damage over time; [t,side,'r',skill,amount,hp0,hp1] healing. Side 0 is the challenger.
// Both knights' health is multiplied by one shared factor so that an even duel lasts about R.pace at any level.
// The factor comes from the two sheets alone, so it never favors either side.
function arenaPace(pair){
 const R=ARENA_RULES,dps=(k,o)=>{const f=k.fighter,crit=1+Math.max(0,Math.min(1,f.crit||0))*Math.max(0,(f.critDamage||1)-1);
  const skills=(k.skills||[]).reduce((sum,q)=>sum+(SKILL_RULES[q.id]?q.hit*skillMeta(q.id).factor/Math.max(R.skillGap,SKILL_RULES[q.id].cd*1000):0),0);
  return Math.max(1e-9,((f.attack||0)*(f.speed||1)/R.swing+skills)*crit*arenaDefense(f,o.fighter))};
 const kill=(k,o)=>Math.max(1,o.fighter.hp||1)/dps(k,o);
 return Math.max(R.hpScale[0],Math.min(R.hpScale[1],R.pace/((kill(pair[0],pair[1])+kill(pair[1],pair[0]))/2)));
}
function simulateArena(player,enemy,seed=0){
 const R=ARENA_RULES,rand=arenaRandom(seed),sheet=x=>x?.fighter?x:{job:'',fighter:x,skills:[]};
 const pair=[sheet(player),sheet(enemy)],scale=arenaPace(pair);
 const sides=pair.map((x,i)=>{
  const f=x.fighter,max=Math.max(1,Math.round(f.hp*scale));
  return {i,job:x.job,f,max,hp:max,x:R.start[i],dir:i?-1:1,reach:arenaRanged(x.job)?R.reach.ranged:R.reach.melee,
   // Each knight steps in on its own rhythm: the first swing and first skill start at a seeded offset.
   next:R.swing/Math.max(.1,f.speed||1)*(.4+.6*rand()),nextSkill:R.firstSkill*(.6+.8*rand()),stop:0,until:{},dots:{},dealt:0,casts:0,
   skills:(x.skills||[]).filter(k=>k&&SKILL_RULES[k.id]).map(k=>({id:k.id,hit:k.hit,dot:k.dot,cd:SKILL_RULES[k.id].cd*1000,ready:0}))};
 });
 const events=[],pending=[],hp=()=>sides.map(k=>Math.max(0,Math.round(k.hp)));
 let t=0;
 const near=k=>sides[1].x-sides[0].x<=k.reach+1e-9;
 function act(k,id,sk){
  const m=skillMeta(id),self=id>=0&&m.target==='self',hits=id>=0?SKILL_RULES[id].hits||1:1;
  const crit=!self&&rand()<k.f.crit,spread=1+R.spread*(2*rand()-1);
  const raw=(id>=0?sk.hit*m.factor:k.f.attack)*spread*(crit?k.f.critDamage:1),delay=arenaHitDelay(k.job,id);
  events.push([t,k.i,'a',id,hits]);
  for(let n=0;n<(self?1:hits);n++)pending.push({at:t+delay+n*70,k,id,n,self,crit,share:raw/hits,dot:sk?.dot||0});
 }
 function effect(k,o,h){
  const {status}=skillMeta(h.id);
  if(status==='boost'||status==='guard')k.until[status]=t+(h.id===9?4000:6000);
  if(status==='break')o.until.break=t+6000;
  if(status==='weaken')o.until.weaken=t+4000;
  if(status==='stun'){o.next=Math.max(o.next,t+1200);o.nextSkill=Math.max(o.nextSkill,t+1200)}
  if(status==='burn'||status==='poison')o.dots[status]={by:k,id:h.id,next:t+1000,left:4,raw:k.f.attack*h.dot};
  if(status==='heal'){
   const before=k.hp;k.hp=Math.min(k.max,k.hp+k.max*({22:.18,28:.12,31:.25}[h.id]||.15));
   events.push([t,k.i,'r',h.id,Math.round(k.hp-before),...hp()]);
  }
 }
 // Every hit due in a tick is judged from the same moment: skill effects first, then damage from health before the tick.
 function land(due){
  for(const h of due)if(h.id>=0&&h.n===0)effect(h.k,sides[1-h.k.i],h);
  const before=sides.map(k=>k.hp/k.max);
  const hits=due.filter(h=>!h.self).map(h=>{
   const k=h.k,o=sides[1-k.i];
   let amount=h.share*arenaDefense(k.f,o.f)*(k.until.boost>t?1.5:1)*(o.until.break>t?1.25:1)*(o.until.guard>t?.55:1)*(k.until.weaken>t?.65:1);
   if(skillMeta(h.id).status==='execute'&&before[o.i]<=.35)amount*=1.6;
   return [h,Math.max(1,Math.round(amount))];
  });
  for(const [h,amount] of hits){const k=h.k;sides[1-k.i].hp-=amount;k.dealt+=amount;events.push([t,k.i,'h',h.id,amount,h.crit?1:0,...hp()])}
 }
 while(t<R.limit&&sides.every(k=>k.hp>0)){
  t+=R.tick;
  for(const k of sides)if(!near(k)){k.x+=k.dir*R.walk*R.tick/1000;k.stop=t}
  // Hits due in the same tick land together, so neither knight gets a free last blow.
  for(const k of sides)for(const dot of Object.values(k.dots))if(dot.left&&t>=dot.next){
   const amount=Math.max(1,Math.round(dot.raw*arenaDefense(dot.by.f,k.f)*(k.until.break>t?1.25:1)));
   k.hp-=amount;dot.by.dealt+=amount;dot.left--;dot.next+=1000;events.push([t,dot.by.i,'d',dot.id,amount,...hp()]);
  }
  const due=[];for(let i=0;i<pending.length;)if(pending[i].at<=t)due.push(pending.splice(i,1)[0]);else i++;
  if(due.length)land(due);
  for(const k of sides){
   if(k.hp<=0||sides[1-k.i].hp<=0)continue;
   if(t>=k.nextSkill){
    const sk=k.skills.find(sk=>{
     if(t<sk.ready)return false;
     const {target,status}=skillMeta(sk.id);
     if(target!=='self'&&!near(k))return false;
     if(status==='heal'&&target==='self'&&k.hp>k.max*.75)return false;
     return !((status==='boost'||status==='guard')&&k.until[status]>t);
    });
    if(sk){sk.ready=t+sk.cd;k.nextSkill=t+R.skillGap;k.next=Math.max(k.next,t+R.castLock);k.casts++;act(k,sk.id,sk);continue}
   }
   if(t>=k.next&&near(k)){act(k,-1,null);k.next=t+R.swing/Math.max(.1,k.f.speed||1)}
  }
 }
 const [a,b]=sides,share=k=>Math.max(0,k.hp)/k.max;
 // A knock-out decides and the time limit compares remaining health. A double knock-out or equal health goes to the defender.
 const won=b.hp<=0&&a.hp>0||(a.hp<=0)===(b.hp<=0)&&share(a)>share(b);
 return {won,seed:seed>>>0,duration:t,playerMax:a.max,enemyMax:b.max,moves:sides.map(k=>k.stop),events,
  stats:sides.map(k=>({dealt:k.dealt,casts:k.casts}))};
}
function onlinePay(rewards){for(const[k,n]of Object.entries(rewards))s[k]=(s[k]||0)+n}
const ONLINE_FEATURES={join:'guild',leave:'guild',donate:'guild',mission:'guild',guildNotice:'guild',shop:'havenShop',townExchange:'havenShop',arena:'arena'};
const LocalOnlineService={
 snapshot(){return onlineState()},
 command(type,payload={}){
  const fail=message=>({ok:false,message});
  const feature=type==='raid'&&payload.sweep?'worldBoss':ONLINE_FEATURES[type];
  if(feature&&!featureOpen(feature))return fail(featureLockText(feature));
  const o=onlineState(),d=o.daily;
  if(o.guild)guildProfile(o);
  if(dungeonRun||forgeBusy)return fail('현재 도전·제작이 끝난 뒤 이용하세요');
  let message='',rewards={};
  switch(type){
   case 'join': {
    if(o.guild)return fail('이미 길드에 가입되어 있습니다');
    const name=payload.name==='starlight'?'별빛 기사단':validNickname(payload.name||'');
    if(!name)return fail('길드 이름은 1~12자로 입력하세요');
    o.guild=name;o.guildProfile=newGuildProfile(name,payload.name==='starlight'?'member':'leader');guildSection='overview';guildLog(o,payload.name==='starlight'?'길드에 가입했습니다':'길드를 창설했습니다');message=name+' 가입 완료';break;
   }
   case 'leave':
    if(!o.guild)return fail('가입한 길드가 없습니다');
    o.guild='';o.guildProfile=null;guildSection='overview';message='길드에서 나왔습니다';break;
   case 'donate':
    if(!o.guild||d.donated)return fail('길드 기부는 하루 한 번 가능합니다');
    if(s.gold<500)return fail('500 골드가 필요합니다');
    s.gold-=500;d.donated=true;o.guildCoins+=20;o.contribution+=20;guildContribution(o,20,'500 골드 기부 · 기여도 +20');message='기여도 +20 · 길드 코인 +20';break;
   case 'mission':
    if(!o.guild||d.mission||guildOrdersDone(o)<3)return fail('오늘의 길드 임무를 먼저 완료하세요');
    d.mission=true;o.guildCoins+=20;o.contribution+=20;guildContribution(o,20,'일일 임무 완료 · 기여도 +20');rewards={ore:20,stones:20};message='길드 임무 완료 · 길드 코인 +20';break;
   case 'guildNotice': {
    if(!o.guild||guildProfile(o).role!=='leader')return fail('길드장만 공지를 수정할 수 있습니다');
    const value=String(payload.text||'').trim();
    if(!value||value.length>120)return fail('공지는 1~120자로 입력하세요');
    guildProfile(o).notice=value;guildLog(o,'길드 공지를 수정했습니다');message='길드 공지 저장 완료';break;
   }
   case 'shop':return this.command('townExchange',{id:'guild-ore'});
   case 'townExchange': {
    if(!saveGuard.canTransact(true))return fail(TRANSACTION_OFFLINE_MESSAGE);
    const item=TOWN_SHOP_ITEMS.find(i=>i.id===payload.id);
    if(!item)return fail('교환 상품을 확인하세요');
    const currency=HAVEN_COINS[item.kind];
    if(d.shopPurchases[item.id]>=item.limit)return fail('오늘 교환 횟수를 모두 사용했습니다');
    if(o[currency.key]<item.cost)return fail(currency.name+'이 부족합니다');
    o[currency.key]-=item.cost;d.shopPurchases[item.id]++;
    if(item.id==='guild-ore')d.shop=true;
    recordWheelGoal('haven');
    rewards={...item.reward};message=item.name+' 교환 완료';break;
   }
   case 'arena': {
    // With the server connected the duel and its rewards are settled there (economyArenaRule); this is the offline path.
    if(saveGuard.usesServer?.())return fail('대결 서버에 연결한 뒤 다시 시도해 주세요.');
    if(!entryAvailability('arena',d).can)return fail('아레나 입장권이 부족합니다');
    const opponent=onlineArenaOpponents(o).find(x=>x.id===payload.id);
    if(!opponent)return fail('등록된 상대를 선택하세요');
    const result=simulateArena(arenaSheet(),{job:opponent.job||'',fighter:opponent,skills:[]},Math.floor(Math.random()*4294967296));
    const prize=ARENA_PRIZES[result.won?'won':'lost'];
    if(!spendEntry('arena',d))return fail('아레나 입장권이 부족합니다');o.rating=Math.max(0,o.rating+prize.rating);o[result.won?'wins':'losses']++;
    rewards={...prize.rewards};
    const coins=prize.coins;o.arenaCoins+=coins;
    o.lastResult={kind:'arena',name:opponent.name,job:opponent.job,outfit:opponent.outfit,weapon:opponent.weapon,
     mine:{job:s.classId,outfit:String(outfitRigRank()),weapon:s.weapons?.[s.classId]?.skin||0},won:result.won,duration:result.duration,
     moves:result.moves,events:result.events,stats:result.stats,playerMax:result.playerMax,enemyMax:result.enemyMax,rewards,coinRewards:{arena:coins},at:Date.now()};
    message=prize.message+' · 아레나 코인 +'+coins;break;
   }
   case 'raid': {
    const result=worldBoss.settle(o,payload);
    if(!result.ok)return result;
    message=result.message;rewards=result.rewards;break;
   }
   default:return fail('알 수 없는 동작입니다');
  }
  if(type==='raid'&&saveGuard.usesServer())worldBoss.payWorldReceipt(o,d.raid,d.raidLoot[d.raid],rewards);
  else onlinePay(rewards);
  if(type==='townExchange')saveTransaction();else save();
  return {ok:true,message,rewards};
 }
};
let OnlineService=LocalOnlineService;
function onlineAct(type,payload={}){
 const result=OnlineService.command(type,payload);
 if(!result.ok){notice(result.message);return false}
 paint();
 const spent=['donate','shop','townExchange'].includes(type);
 const announce=()=>{
  if(Object.keys(result.rewards).length){
   if(!spent)rewardNotice(result.rewards,result.message);
   playSound('reward');
  }else if(!spent)notice(result.message);
 };
 // The arena is already settled and saved here. The recorded exchanges play out first, then the result opens.
 if(type==='arena'){arenaDuel.play(OnlineService.snapshot().lastResult,()=>{if(view==='online'&&tab==='arena')openMenu('onlineResult');announce()});return true}
 if(type==='raid')openMenu('onlineResult');
 announce();
 return true;
}
function onlineGuildCreate(){return onlineAct('join',{name:$('guildName').value})}
function onlineGuildUI(o){
 const d=o.daily;
 if(!o.guild)return `<section class="online-card"><h3>함께할 기사단 선택</h3><p>기부·일일 임무로 얻은 길드 코인은 성운의 상점에서 교환하세요.</p><button class="gold-button profile-wide" onclick="onlineAct('join',{name:'starlight'})">별빛 기사단 가입</button><div class="online-create"><label for="guildName">새 길드 이름</label><input id="guildName" value="${safeText(onlineGuildDraft)}" oninput="onlineGuildDraft=this.value" maxlength="12" placeholder="1~12자" autocomplete="off"><button class="gold-button purple" onclick="onlineGuildCreate()">길드 만들기</button></div></section>`;
 return `<section class="online-card"><h3>${safeText(o.guild)}</h3><p>내 기여도 <b>${num(o.contribution)}</b> · 길드 코인 <b>${num(o.guildCoins)}</b></p><button class="gold-button profile-wide" onclick="onlineAct('donate')" ${d.donated||s.gold<500?'disabled':''}>${d.donated?'오늘 기부 완료':'기부 · 500 골드 → 길드 코인 20'}</button></section><section class="online-card"><h3>오늘의 기사단 임무</h3>${[[d.donated,'길드 기부'],[d.arena>0,'아레나 1회'],[d.raid>0,'월드 보스 1회']].map(([done,label])=>`<div class="online-task"><span>${label}</span><b>${done?'<ui-mark data-shape=check aria-hidden=true></ui-mark> 완료':'진행 중'}</b></div>`).join('')}<p>성운석 20 · 강화석 20 · 길드 코인 20</p><button class="gold-button profile-wide" onclick="onlineAct('mission')" ${d.mission||!d.donated||!d.arena||!d.raid?'disabled':''}>${d.mission?'보상 수령 완료':'임무 보상 받기'}</button></section><section class="online-card"><h3>길드 상점</h3><p>성운석 20개 · 하루 한 번</p><button class="gold-button purple profile-wide" onclick="onlineAct('shop')" ${d.shop||o.guildCoins<40?'disabled':''}>${d.shop?'오늘 교환 완료':'증표 40개로 교환'}</button></section><button class="muted-button" onclick="onlineAct('leave')">길드 나가기</button>`;
}
function onlineArenaUI(o){
 const tier=o.rating>=1400?'골드':o.rating>=1200?'실버':'브론즈',opponents=onlineArenaOpponents();
 return `<div class="online-score"><strong>${tier} ${num(o.rating)}</strong><span>${o.wins}승 ${o.losses}패</span></div>${entrySummary('arena',o.daily)}
 <p class="online-note">두 기사의 인증된 장비·능력치·스킬로 실시간 자동 대결합니다. ${ARENA_SAME_FOE_NOTE}.</p>${contentPresetPicker('arena')}${opponents.map(p=>`<article class="online-opponent">${CLASSES.some(c=>c.id===p.job)&&typeof faceURL==='function'?'<img class="arena-face" src="'+faceURL(displayFaceIndex(p.portrait,p.job))+'" alt="">':art('arenaHall')}<div><small>비동기 대결</small><h3>${safeText(p.name)}</h3><p>전투력 ${ratingText(p.power)}</p></div><button class="gold-button" onclick="enterArenaOpponent('${p.id}')" ${entryAvailability('arena',o.daily).can?'':'disabled'}>${entryButton('arena','대결',o.daily)}</button></article>`).join('')||communityRecords.message('arena','대결할 다른 기사의 기록이 없습니다.')}`;
}
function onlineRaidUI(o){return worldBoss.lobby(o)}
onlinePopup=function(){
 const id=['guild','arena','raid'].includes(tab)?tab:'guild',p=TOWN_PLACES.find(x=>x.id===id),o=OnlineService.snapshot(),live=typeof communityRecords!=='undefined'&&communityRecords.available();
 return havenBack()+`<section class="online-play ${id==='guild'?'guild-view':''}"><header class="online-header">${art(p.art)}<div><h3>${p.name}</h3>${live?'':'<span class="online-test-badge">테스트 플레이</span>'}</div></header>${live?'':'<p class="online-note">테스트 대전 · 매일 한국 시간 오전 9시 횟수 초기화</p>'}${id==='guild'?onlineGuildUI(o):id==='arena'?onlineArenaUI(o):onlineRaidUI(o)}${o.lastResult?'<button class="muted-button profile-wide" onclick="openMenu(\'onlineResult\')">최근 전투 결과</button>':''}</section>`;
};
function onlineSelect(id){if(!TOWN_PLACES.some(p=>p.id===id)||!guardFeature(featureForHavenPlace(id)))return false;tab=id;render();$('content').scrollTop=0}
function onlineResultPopup(){
 const r=OnlineService.snapshot().lastResult;if(!r)return '<p>아직 전투 기록이 없습니다.</p>';
 if(r.kind==='arena')return arenaResultPopup(r);
 return `<section class="online-play"><header class="online-result-header"><h3>${r.kind==='arena'?(r.won?'승리':'패배'):'도전 완료'}</h3><p>${safeText(r.name)} · ${r.rounds.length}턴</p>${r.kind==='raid'?'<strong>누적 피해 +'+num(r.damage)+'</strong>':'<strong>보상 지급 완료</strong>'}</header>${rewardsHTML(r.rewards)}${havenCoinRewards(r.coinRewards)}<div class="online-battle-log">${r.rounds.map((x,i)=>`<div style="--turn:${Math.min(i,12)}"><small>${i+1}턴</small><span>${r.kind==='arena'&&!x.hit?'먼저 쓰러짐':(i%4===3?'강화 공격':'공격')+' <b>'+num(x.hit)+'</b>'}${r.kind==='arena'?(x.counter?' · 받은 피해 <b>'+num(x.counter)+'</b>':'')+'<br><small>내 체력 '+num(x.player)+' · 상대 '+num(x.enemy)+'</small>':''}</span></div>`).join('')}</div><button class="gold-button profile-wide" onclick="closeMenu()">돌아가기</button></section>`;
}
function arenaResultPopup(r){
 const last=r.events.findLast(e=>e[2]!=='a'),hp=last?(last[2]==='h'?last.slice(6,8):last.slice(5,7)):[r.playerMax,r.enemyMax],stats=r.stats||[{},{}];
 const pct=(v,max)=>Math.max(0,Math.round(100*v/Math.max(1,max)))+'%';
 const casts=r.events.filter(e=>e[2]==='a'&&e[3]>=0).slice(0,16);
 return `<section class="online-play"><header class="online-result-header"><h3>${r.won?'승리':'패배'}</h3><p>${safeText(r.name)} · ${(r.duration/1000).toFixed(1)}초</p><strong>${r.limited?'참가 보상 지급 완료':'보상 지급 완료'}</strong>${r.limited?'<p class="online-note">'+ARENA_SAME_FOE_NOTE+'. 다른 기사와 겨뤄 보세요.</p>':''}</header>${rewardsHTML(r.rewards)}${havenCoinRewards(r.coinRewards)}
 <div class="online-battle-log arena-summary"><div><small>준 피해</small><span><b>${num(stats[0].dealt||0)}</b></span></div><div><small>받은 피해</small><span><b>${num(stats[1].dealt||0)}</b></span></div>
 <div><small>남은 체력</small><span>나 <b>${pct(hp[0],r.playerMax)}</b> · 상대 <b>${pct(hp[1],r.enemyMax)}</b></span></div><div><small>스킬 사용</small><span>나 <b>${num(stats[0].casts||0)}</b> · 상대 <b>${num(stats[1].casts||0)}</b></span></div></div>
 ${casts.length?`<div class="online-battle-log">${casts.map((e,i)=>`<div style="--turn:${Math.min(i,12)}"><small>${(e[0]/1000).toFixed(1)}초</small><span>${e[1]?safeText(r.name):'나'} · <b>${safeText(SK[e[3]][0])}</b></span></div>`).join('')}</div>`:''}
 <button class="gold-button profile-wide" onclick="closeMenu()">돌아가기</button></section>`;
}
// Arena battle scene. It plays the settled timeline (server receipt or local rules) in real time and never changes it.
// The knights are the hunting rigs, effects and sounds; the enemy knight is drawn mirrored on the right.
const arenaDuel=(()=>{
 const INTRO=700,FLOOR=.86,images=new Map();
 let dialog=null,finish=null,raf=0,run=null,endTimer=0;
 const cap=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x)),smooth=t=>{const p=cap(t);return p*p*(3-2*p)};
 function imageFor(key,path){if(!images.has(key)){const img=new Image();img.decoding='async';img.src=path;images.set(key,img)}return images.get(key)}
 const ready=img=>!!img?.naturalWidth;
 function knight(r,i){
  const look=i?{job:r.job,outfit:r.outfit,weapon:r.weapon}:r.mine||{job:s.classId,outfit:String(outfitRigRank()),weapon:s.weapons?.[s.classId]?.skin||0};
  const job=CLASSES.some(c=>c.id===look.job)?look.job:'warrior',wanted=job+'-'+(look.outfit??0),key=SKIN_RIGS[wanted]?wanted:job+'-0';
  return {i,job,key,weapon:Number(look.weapon)||0,dir:i?-1:1,swing:null,hurt:-9999,hp:i?r.enemyMax:r.playerMax,stop:r.moves?.[i]||0,
   ranged:arenaRanged(job),name:i?r.name:(s.nickname||'성운기사')};
 }
 function place(k,T){
  const R=ARENA_RULES,x=R.start[k.i]+k.dir*R.walk*Math.min(Math.max(0,T),k.stop)/1000;
  const sw=k.swing,age=sw?T-sw.at:9999,reach=sw&&!sw.casting&&!k.ranged?.05:0;
  const forward=age<285?smooth(age/285):age<360?1:1-smooth((age-360)/300),recoil=Math.max(0,1-(T-k.hurt)/220);
  return [x+k.dir*(reach*forward-.012*recoil),FLOOR];
 }
 function target(k,T){const [x]=place(run.k[1-k.i],T);return [x,FLOOR-.2]}
 function size(w,h){return Math.min(h*.66,w*.36)}
 function hosts(side){return {front:dialog.querySelector('.arena-fx.front.side'+side),rear:dialog.querySelector('.arena-fx.rear.side'+side)}}
 // Effects of the right-hand knight play in mirrored layers, so slashes and trails face its target.
 function burst(k,id,ordinal,group,onCaster,delay=0){
  if(!combatEffects.enabled()||run.catching)return;
  const {front,rear}=hosts(k.i),w=front.clientWidth,h=front.clientHeight,feet=combatEffects.ground(id);
  const at=onCaster?place(k,run.T):target(k,run.T);
  const x=(k.i?1-at[0]:at[0])*w,y=h*(feet?FLOOR:onCaster?FLOOR-.24:at[1]+.04);
  const sz=id<0?(k.job==='archer'?24:w*.13):combatEffects.extent(id,w)*.8;
  combatEffects.emit(front,{id,job:k.job,self:onCaster,feet,rearHost:rear,x,y,size:sz,heading:0,anchor:'arena'+k.i,group,player:!k.i,
   ordinal,echo:ordinal>0,hard:true,delay,duration:combatEffects.duration(id,k.job,ordinal>0)});
 }
 function number(k,amount,crit,kind=''){
  if(run.catching)return;
  const host=dialog.querySelector('.arena-duel-numbers'),w=host.clientWidth,h=host.clientHeight,[x]=place(k,run.T);
  const left=x*w+'px',top=h*(FLOOR-.5)+'px',drift=(run.cursor*7)%19-9;
  let mark=kind?null:typeof battlePresentation!=='undefined'?battlePresentation.damageNumber(host,amount,crit,{left,top,drift}):null;
  if(!mark){
   mark=document.createElement('b');mark.className='arena-duel-num'+(crit?' critical':'')+(kind?' '+kind:'');
   mark.textContent=(kind==='heal'?'+':'−')+num(amount);mark.style.left=left;mark.style.top=top;host.appendChild(mark);setTimeout(()=>mark.remove(),700);
  }
 }
 function castLabel(k,id){
  if(run.catching)return;
  const host=dialog.querySelector('.arena-duel-numbers'),[x]=place(k,run.T),el=document.createElement('span');
  host.querySelector('.arena-cast.side'+k.i)?.remove();
  el.className='arena-cast side'+k.i;el.textContent=SK[id][0];el.style.left=cap(x,.2,.8)*100+'%';host.appendChild(el);setTimeout(()=>el.remove(),1200);
 }
 function bars(hp){
  for(const [side,v,max] of [['player',hp[0],run.r.playerMax],['enemy',hp[1],run.r.enemyMax]]){
   const fill=dialog.querySelector('[data-hp="'+side+'"]');const pct=100*Math.max(0,v)/Math.max(1,max);if(fill)fill.style.width=pct+'%';
   const trail=dialog.querySelector('[data-hp-trail="'+side+'"]');if(trail)trail.style.width=pct+'%';
   const label=dialog.querySelector('[data-hp-pct="'+side+'"]');if(label)label.textContent=(v>0?Math.max(1,Math.round(pct)):0)+'%';
   const text=dialog.querySelector('[data-hp-text="'+side+'"]');if(text)text.textContent=num(Math.max(0,v))+' / '+num(max);
  }
 }
 function apply(e){
  const [t,side,kind,id]=e,k=run.k[side],o=run.k[1-side],quiet=run.catching||document.hidden;
  if(kind==='a'){
   const meta=skillMeta(id),self=id>=0&&meta.target==='self',style=self?null:rangedCombat.heroStyle(k.job,id);
   k.swing={at:t,id,hits:e[4],casting:!!(style||self||(id>=0&&SKILL_RULES[id]?.effect==='quake'))};
   if(motionAllowed())combatEffects.load(id,k.job);
   if(style)for(let n=0;n<e[4];n++)run.flights.push({k,id,n,style,start:t,at:t+arenaHitDelay(k.job,id)+n*70});
   if(id>=0)castLabel(k,id);
   if(self)burst(k,id,0,t,true,arenaHitDelay(k.job,id));
   if(!quiet)playSound('swing',{classId:k.job,skillId:id,hitCount:e[4]});
   return;
  }
  if(kind==='h'){
   const [,,,,amount,crit]=e,ordinal=k.swing&&k.swing.id===id?Math.max(0,Math.round((t-k.swing.at-arenaHitDelay(k.job,id))/70)):0;
   o.hurt=t;bars([e[6],e[7]]);number(o,amount,!!crit);
   burst(k,id,ordinal,k.swing?.at??t,id>=0&&impactDepth.atCaster(id));
   if(id<0&&!k.ranged&&!run.catching&&motionAllowed()){const [x]=place(o,run.T);raidContactGlint(dialog.querySelector('.arena-duel-stage'),x*100+'%',(FLOOR-.24)*100+'%',!!crit)}
   if(!quiet)playSound('impact',{classId:k.job,skillId:id,surface:'steel',big:!!crit||id>=0,ordinal,echo:ordinal>0});
   return;
  }
  bars([e[5],e[6]]);
  if(kind==='d'){o.hurt=t;number(o,e[4],false,'dot')}
  if(kind==='r')number(k,e[4],false,'heal');
 }
 function actor(ctx,w,h,k,T,animate){
  const rig=SKIN_RIGS[k.key],img=imageFor(k.key,heroRigURL(k.key));if(!rig||!ready(img))return;
  if(k.job==='archer')twilightRain.ready(k.key);if(k.job==='paladin')paladinMotion.ready(k.key);
  const sw=k.swing,age=sw?T-sw.at:9999,live=k.down!==true,t=animate&&live&&age>=0&&age<650?age:null;
  const body=rig.body[0],scale=size(w,h)/Math.max(360,body[3]),[x,y]=place(k,T),xx=x*w,yy=y*h;
  const walking=animate&&T>0&&T<k.stop,walkImg=imageFor('walk-'+k.key,'./assets/hero-walk/'+k.key+'.webp?v=134');
  let walk=null;
  if(walking){const step=Math.sin(T/1000*Math.PI*3.2);walk={frame:Math.abs(step)<.28?0:step>0?1:2,image:ready(walkImg)?walkImg:null,pitch:2*step,lean:1.8,moving:true}}
  const pose=t===null||walk?0:skinMotion.poseIndex(skinMotion.heroFrame(k.job,t,sw.hits||1));
  const weapon=weaponAppearance(k.job,k.weapon);
  ctx.save();ctx.globalAlpha=live?1:.42;ctx.translate(xx,yy);ctx.scale(k.dir*scale,scale);ctx.translate(-body[4]-body[2]/2,-body[5]-body[3]);
  const muzzle=skinMotion.paintActor(ctx,img,rig,k.key,pose,walk?null:t,sw?.hits||1,!!sw?.casting,weapon?.ready?weapon:null,-1,t===null||walk?-1:sw.id,walk,
   {owner:k,now:T,animate:animate&&live,x:0,y:0,lean:0});
  ctx.restore();
  k.muzzle=muzzle?{x:(xx+k.dir*(muzzle[0]-body[4]-body[2]/2)*scale)/w,y:(yy+(muzzle[1]-body[5]-body[3])*scale)/h}:null;
 }
 function flights(ctx,w,h,T){
  run.flights=run.flights.filter(f=>T<f.at);
  for(const f of run.flights){
   const release=f.start+rangedCombat.releaseTime(f.k.job,f.id)+f.n*70;if(T<release)continue;
   const p=cap((T-release)/Math.max(1,f.at-release)),[x,y]=place(f.k,T),to=target(f.k,T);
   f.origin??=f.k.muzzle||{x:x+f.k.dir*.04,y:y-.24};
   const from={x:f.origin.x*w,y:f.origin.y*h},dest={x:to[0]*w,y:to[1]*h};
   if(f.k.job==='archer')rangedCombat.drawArrow(ctx,from,dest,p,f.style,w,1,f.id,f.n);
   else rangedCombat.spellFlight(ctx,from,dest,p,f.style,w,1,f.id,f.n);
  }
 }
 function draw(T){
  const canvas=dialog.querySelector('.arena-fighters'),ctx=canvas?.getContext?.('2d'),w=canvas?.clientWidth,h=canvas?.clientHeight;
  if(!ctx||!w||!h)return;
  const d=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.imageSmoothingQuality='high'}
  ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
  const animate=motionAllowed();
  for(const k of run.k){
   const [x,y]=place(k,T);ctx.save();ctx.translate(x*w,y*h);ctx.scale(w*.07,w*.016);
   const g=ctx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'#08060eca');g.addColorStop(1,'#08060e00');ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  try{for(const k of run.k)actor(ctx,w,h,k,T,animate);if(animate)flights(ctx,w,h,T)}catch(e){console.error(e)}
 }
 function frame(now){
  if(!dialog||!run)return;
  const T=Math.min(run.r.duration,now-run.started-INTRO),events=run.r.events;
  run.catching=T-run.T>1000;run.T=T;
  while(run.cursor<events.length&&events[run.cursor][0]<=T)apply(events[run.cursor++]);
  run.catching=false;
  const clock=dialog.querySelector('[data-clock]');if(clock)clock.textContent=T<0?'준비':Math.max(0,Math.ceil((ARENA_RULES.limit-T)/1000))+'초';
  if(!document.hidden)draw(T);
  if(T>=run.r.duration&&run.cursor>=events.length){
   if(!endTimer){
    run.k[run.r.won?1:0].down=true;draw(T);
    const banner=dialog.querySelector('.arena-duel-banner');
    if(banner){banner.hidden=false;banner.textContent=run.r.won?'승리':'패배';banner.classList.toggle('lost',!run.r.won)}
    endTimer=setTimeout(end,1300);
   }
   return;
  }
  raf=requestAnimationFrame(frame);
 }
 function play(r,done){
  end(false);finish=done;
  if(r?.kind!=='arena'||!Array.isArray(r.events)||!(r.playerMax>0&&r.enemyMax>0)||typeof document?.createElement!=='function'){end();return false}
  run={r,k:[knight(r,0),knight(r,1)],cursor:0,T:-INTRO,flights:[],started:performance.now()};
  for(const k of run.k){imageFor(k.key,heroRigURL(k.key));imageFor('walk-'+k.key,'./assets/hero-walk/'+k.key+'.webp?v=134')}
  dialog=document.createElement('dialog');dialog.className='arena-duel';dialog.setAttribute('aria-label','아레나 대결');
  dialog.addEventListener('cancel',e=>{e.preventDefault();end()});
  const side=(who,name)=>`<div class="arena-duel-side ${who}"><b>${safeText(name)}</b><span class="arena-gauge"><span class="ag-bar"><i class="ag-trail" data-hp-trail="${who}"></i><i class="ag-fill" data-hp="${who}"></i><b class="ag-pct" data-hp-pct="${who}"></b></span><i class="ag-frame" aria-hidden="true"></i></span><small data-hp-text="${who}"></small></div>`;
  const layer=(kind,i)=>`<div class="arena-fx ${kind} side${i}" aria-hidden="true"></div>`;
  dialog.innerHTML=`<header class="arena-duel-head">${side('player',run.k[0].name)}<strong data-clock role="timer">준비</strong>${side('enemy',run.k[1].name)}</header>
   <div class="arena-duel-stage">${layer('rear',0)}${layer('rear',1)}<canvas class="arena-fighters" role="img" aria-label="${safeText(run.k[0].name)} 대 ${safeText(r.name)} 대결"></canvas>${layer('front',0)}${layer('front',1)}
   <div class="arena-duel-numbers" aria-hidden="true"></div><div class="arena-duel-banner" role="status" hidden></div></div>
   <footer class="arena-duel-foot"><button class="muted-button" onclick="arenaDuel.skip()">결과 보기</button></footer>`;
  document.body.appendChild(dialog);dialog.showModal?.();
  bars([r.playerMax,r.enemyMax]);
  raf=requestAnimationFrame(frame);
  return true;
 }
 function end(report=true){
  cancelAnimationFrame(raf);raf=0;clearTimeout(endTimer);endTimer=0;
  for(const el of dialog?.querySelectorAll('.arena-fx.front')||[])combatEffects.clear(el);
  if(dialog){dialog.close?.();dialog.remove();dialog=null}
  run=null;const done=finish;finish=null;if(report&&done)done();
 }
 return {play,skip:()=>end(),busy:()=>!!dialog};
})();
EXTRA_POPUPS.online=['거점 콘텐츠',onlinePopup];
EXTRA_POPUPS.onlineResult=['전투 결과',onlineResultPopup];
townPlaceStatus=function(){return '테스트 플레이'};
