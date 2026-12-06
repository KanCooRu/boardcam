// Drives the shipped combat and economy with a virtual clock. Rendering and sound
// are omitted. Run one class per process. No live or personal save is opened.
const fs = require('node:fs');
const vm = require('node:vm');
const {ctx} = require('./harness.cjs');
require('./arena-account.cjs');

function installSimulation() {
  const RealDate = Date;
  let clock = RealDate.UTC(2026, 10, 7, 3);
  if(config.orderAudit&&config.restore)clock=Math.max(clock,(config.restore.last||clock)+86400000);
  const origin = clock;
  let random = Number(config.seed);
  Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [clock])); }
    static now() { return clock; }
  };
  Math.random = () => {
    random = (Math.imul(random,1664525) + 1013904223) >>> 0;
    return random / 4294967296;
  };
  const queue = new Map();
  let seq = 0;
  setTimeout = (fn, ms=0) => { queue.set(++seq, {fn, at:clock+ms}); return seq; };
  clearTimeout = id => queue.delete(id);
  // Only replace presentation or persistence I/O. The ratios, timers, resource
  // transactions, damage, advancement and reset paths run inside game code.
  const silent = () => {};
  save = paint = paintBattle = paintTactics = paintHeroHealth = paintStageBossHUD = silent;
  render = renderScreen = notice = banner = emitEffect = playSound = damageText = silent;
  animateClassAttack = launchClassProjectile = spawnClassFx = animateEnemy = silent;
  paintJourneyPanel = showDefeatFeedback = openMenu = silent;
  const statsCache = new Map();
  const cached = (name, get) => () => {
    if (!statsCache.has(name)) statsCache.set(name,get());
    return statsCache.get(name);
  };
  // These five stats only change on inventory, build or skill/collection changes.
  // Never cache stage rewards or combat effects. An uncached parity run is supported.
  if (!config.uncached) {
    power=cached('attack',power); health=cached('health',health);
    attackSpeed=cached('speed',attackSpeed); criticalChance=cached('crit',criticalChance);
    criticalDamageMultiplier=cached('critDamage',criticalDamageMultiplier);
  }
  GROWTH_RULES[0].step*=config.attackScale;
  s=starter(); s.classId=config.cls; s.costumes=[classIndex(s.classId)*6]; s.wear=s.costumes[0];
  s.guidance.status='done'; s.journey.status='done';
  s.slots=[-1,-1,-1,-1]; s.auto=true; s.autoBoss=true; s.autoSkills=true;
  s.speed=config.speed; s.sound=false; s.effects=false;
  unlockClassSkills();
  if(config.mode==='career') practiceDraw();
  if (config.mode==='route' || config.mode==='duel') {
    // Legal, intentionally supplied equipment/levels. This probe isolates all
    // campaign fights and transitions and measures no acquisition time.
    s.stats=[601,251,201,301,121]; s.relics.fill(50);
    s.gearSlotLevels=[0,15,15,15,15,15,15];
    s.gear.forEach(g=>{g.r=10;g.set=2;});
    for (const k of classSkillIds()) s.skills[k]=100;
    if(config.mode==='duel') {
      s.stage=s.maxStage=config.stage; s.campaignCleared=s.stage-1;
    }
  }
  if (config.restore) s=migrate(config.restore);
  // Spending profiles (PROFILE): f2p plays for free; mid buys the premium season pass and one
  // 3,600-diamond box a month (about 47,000 KRW); whale redeems the owner's test codes
  // (TEST4567 + T1E0S2T9: 100,000 of every resource) on the first day.
  if(config.profile==='whale'){
    for(const code of ['TEST4567','T1E0S2T9'])for(const [key,amount] of Object.entries(REWARD_CODES.get(code).rewards))s[key]=(s[key]||0)+amount;
  }
  if (config.stage && config.restore) {
    s.stage=config.stage;
    s.maxStage=config.orderAudit?Math.max(s.stage,s.maxStage):s.stage;
    s.campaignCleared=config.orderAudit?Math.max(s.campaignCleared,s.stage-1):s.stage-1;
    s.stageKills=0; s.tactics.encounter=null; s.stageBossAttempt=null;
  }
  if(config.mode==='duel'){
    s.stats[0]=Math.min(GROWTH_RULES[0].max,1+Math.round((s.stats[0]-1)*config.strength));
    s.tactics.ready={};s.tactics.buffs={};s.tactics.classReadyAt=0;
  }
  statsCache.clear(); heroCurrentHp=health(); s.enemyHp=maxHp(); combatTimer=0;
  let clears=[], deaths=0, timeouts=0, hpFailures=0, lastBossFailure=s.lastStageBossFailure?.at||0, lastDeath=s.lastCombatDefeat?.at||0;
  let entry=clock, nextManage=0, active=0, bossTries={}, bossHits=0, stageMinHp=1;
  const samples={};
  let firstDay={}, days=[], auditReloads=0;
  let dailyQueue=[], dungeonWins=0, dungeonAttempts=0;
  const orders={};
  const originalDamage=applyHeroDamage;
  applyHeroDamage=function(n){const loss=originalDamage(n);stageMinHp=Math.min(stageMinHp,heroCurrentHp/health());if(stageBossActive())bossHits+=loss;return loss};
  const refresh=()=>statsCache.clear();
  function changePreset() {
    unlockClassSkills(); refresh(); applySkillPreset(s.stage%10===0?'boss':'hunt');
  }
  function checkpoint() {
    const old=s;
    const raw=JSON.parse(JSON.stringify(s));
    s=migrate(raw);refresh();
    for (const key of ['stage','maxStage','stageKills','campaignCleared','campaignCompleted','kills','gold','gems','ore','stones','shards','crafted']) {
      if(s[key]!==old[key])throw Error('Save roundtrip '+key+' at '+old.stage+' '+old[key]+' -> '+s[key]);
    }
    for(const key of ['stats','equipped','slots','skills']){
      if(JSON.stringify(s[key])!==JSON.stringify(old[key]))throw Error('Save roundtrip '+key+' at '+old.stage);
    }
    auditReloads++;
  }
  function snapshot(){
    const ab=typeof arsenalOf==='function'?arsenalOf(s):null,aw=ab?.items?.[ab.equip?.[s.classId]];
    return {cp:Math.round(combatPower()),arsenal:ab?[aw?aw.g:-1,Object.keys(ab.named||{}).length,ab.cleared]:null,constellation:constellationLevel(),plus:s.weapons?.[s.classId]?.plus,pets:Object.values(s.pets||{}).reduce((a,b)=>a+b,0),costumes:s.costumes.length,gems:s.gems,starIron:s.starIron,stones:s.stones,best:s.maxStage,cleared:s.campaignCleared,stage:s.stage,power:power(),health:health(),gold:s.gold,
      goldPerKill:campaignKillGold(),nextAttackCost:statCost(0),stats:[...s.stats],forge:s.forgeLevel,crafted:s.crafted,
      gear:s.gear.filter(g=>s.equipped[g.p]===g.id).sort((a,b)=>a.p-b.p).map(g=>[g.r,gearEnhancement(g)]),skillLevels:classSkillIds().map(k=>s.skills[k]||0),relics:[...s.relics],deaths,timeouts,hpFailures};
  }
  function gearCycle(){
    while(s.ore>=1){
      if(s.gear.length>215){
        const spare=s.gear.filter(g=>!g.locked&&s.equipped[g.p]!==g.id);
        spare.sort((a,b)=>Number(b.r===10)-Number(a.r===10)||a.r-b.r);
        for(const g of spare.slice(0,s.gear.length-180))salvage(g.id);
      }
      const made=forgeCraft(Math.min(100,s.ore),true);refresh();
      if(!made)throw Error('No payable craft with ore '+s.ore+' and inventory '+s.gear.length);
      equipBest();refresh();
      if(s.gear.length>215)for(const g of [...s.gear])if(g.r<=2&&s.equipped[g.p]!==g.id)salvage(g.id);
    }
  }
  function grow(){
    refresh();
    if(s.ore>0)gearCycle();
    // Buy the least expensive next improvement after applying the listed
    // priority weights. Each transaction uses the actual payable in-game cost.
    const weights=[3,0.8,0.7,1.45,0.7],parts=[4,1,2,3,5,6];
    for(let i=0;i<2000;i++){
      const candidates=[];
      for(let k=0;k<5;k++)if(!growthAtLimit(k)&&statCost(k)<=s.gold)
        candidates.push({score:statCost(k)/weights[k],stat:k});
      for(const p of parts){
        const g=equippedItem(p);if(!g)continue;
        const c=upgradeCost(g);
        if(gearEnhancement(g)<15&&c.gold<=s.gold&&c.stones<=s.stones)candidates.push({score:c.gold/([0,4].includes(p)?9:2),item:g.id});
      }
      if(!candidates.length)break;
      const best=candidates.reduce((a,b)=>a.score<=b.score?a:b);
      if(best.item)improve(best.item);else upgrade(best.stat,1);
      refresh();
    }
    while(s.summonTickets>=1){
      const count=s.summonTickets>=10?10:1,day=skillDrawDay();
      const usedFree=count===1&&s.lastFreeSkillDay!==day;
      const paid=usedFree?practiceDraw():summon(count,true);
      if(!paid)throw Error('Available skill draw was rejected on '+today());
      refresh();
    }
    const skillsOpen=()=>!config.weapon||classSkillIds().some(k=>(s.skills[k]||0)<100);
    while(s.gems>=drawDiamondCost('skill',10)&&skillsOpen()){
      if(!summon(10))throw Error('Available ten-skill draw was rejected on '+today());
      refresh();
    }
    // Once every skill is at its last level, diamonds buy relic shards for relics below their level cap.
    if(config.weapon&&!skillsOpen()){
      const want=()=>REL.some((r,i)=>s.maxStage>=r[2]&&s.relics[i]<(typeof difficultyLevelCap==='function'?difficultyLevelCap():50));
      for(let i=0;i<400&&want()&&s.gems>=300+(WEAPON_DESTROY_RATES[s.weapons[s.classId].plus]>0?FORGE_GUARD_PRICE:0);i++){
        if(!shopBuy(shopExchangeId('relicShards',10)))break;
        for(const k of [0,2,1,3,4,6,5,7])relicLevel(k,true);
      }
      refresh();
    }
    levelAllSkills(true);refresh();
    for(const i of [0,2,1,3,4,6,5,7]){relicLevel(i,true);refresh();}
    if(config.weapon){weaponCycle();refresh();}
    spendCompanions();
  }
  const shopBuy=id=>{try{runEconomyRule(s,'shop',{itemId:id},Math.random,Date.now());return true}catch(error){return false}};
  // Weapon enhancement (guards bought with diamonds or debris from +15), then constellation engraving.
  function weaponCycle(){
    const w=s.weapons?.[s.classId];
    for(let i=0;i<600&&w&&w.plus<WEAPON_MAX_PLUS&&canPayWeapon(w,s);i++){
      const risky=WEAPON_DESTROY_RATES[w.plus]>0;
      if(risky&&!(s.forgeGuards>0)&&!shopBuy('debris-guard')&&s.gems>=FORGE_GUARD_PRICE)shopBuy(shopExchangeId('forgeGuards',1));
      if(risky&&!(s.forgeGuards>0))break;
      runEconomyRule(s,'forge',{useGuard:risky},Math.random,Date.now());refresh();
    }
    for(let i=0;i<2000;i++){
      const c=constellationCost(),reserve=w&&w.plus<WEAPON_MAX_PLUS?400:0;
      if(constellationBlock()||s.starIron-c.starIron<reserve||s.stones<c.stones)break;
      if(!engraveConstellation(1))break;
      refresh();
    }
  }
  // Companion and outfit draws with tickets and coins on hand, then levels and skin stars.
  function spendCompanions(){
    for(let i=0;i<20000&&s.petTickets>=10;i++){try{runEconomyRule(s,'draw',{kind:'pet',count:10},Math.random,Date.now())}catch(error){break}}
    for(let i=0;i<20000&&s.rouletteCoins>=10;i++){try{runEconomyRule(s,'draw',{kind:'costume',count:10},Math.random,Date.now())}catch(error){break}}
    for(let round=0;round<60;round++){let done=0;for(let id=0;id<COMPANIONS.length;id++){const before=s.pets[id];if(before&&before<50){levelPet(id);if(s.pets[id]>before)done++}}if(!done)break}
    if(s.activePet>=0){let best=s.activePet;for(let id=0;id<COMPANIONS.length;id++)if((s.pets[id]||0)>(s.pets[best]||0))best=id;s.activePet=best}
    try{const saved=[view,tab];for(let round=0;round<10;round++){let done=0;for(const row of wardrobeRows()){if(!row.owned)continue;const lv=skinRowLevel(row);view='costumeDetail';tab=row.key;if(upgradeSkin(row.key,lv))done++}if(!done)break}[view,tab]=saved}catch(error){}
    refresh();
  }
  // Income that the routines above do not claim: daily and weekly orders, the world boss, the
  // tower, the season pass, mini-games. Paid profiles add what they buy.
  function stipend(day){
    const open=s.maxStage>50;
    s.gems+=open?620:370;
    if(day%7===0)s.forgeGuards=(s.forgeGuards||0)+1;
    if(day%28===0){s.forgeGuards=(s.forgeGuards||0)+1;s.petTickets+=4;s.summonTickets+=10;s.starIron+=200;}
    if(day%7===0)s.petTickets+=2;
    s.summonTickets+=open?8:3;
    if(open)s.starIron+=88;
    s.stones+=open?600:0;
    if(config.profile==='member'){
      // The 24,000 KRW monthly membership: 1,000 diamonds a term, then the daily reward every day.
      if(day%30===1)s.gems+=MEMBERSHIP.instant.gems;
      for(const [key,n] of Object.entries(MEMBERSHIP.daily))s[key]=(s[key]||0)+n;
    }
    if(config.profile==='mid'){
      // Premium pass extras over the free track every 28 days plus 3,600 diamonds a month.
      s.gems+=Math.round(3000/28+3600/30);
      if(day%28===1){s.starIron+=200;s.stones+=540;s.forgeGuards=(s.forgeGuards||0)+2;s.summonTickets+=15;s.petTickets+=8;s.rouletteCoins+=8;s.relicShards+=100;s.ore+=120;s.shards+=140;}
    }
  }
  function routines(){
    resetDay();claimAttendance();claimAllMail();claimShopDaily();claimFreeGift('gold');
    for(let i=0;i<64;i++){const q=s.quest;claimQuest();if(q===s.quest)break;}
    refresh();
  }
  changePreset();
  let cur=s.stage, wasCompleted=s.campaignCompleted;
  function step(){
    clock+=50;active+=50;
    for(const [id,job] of queue)if(job.at<=clock){queue.delete(id);job.fn();}
    if(active%100===0){
      if(dungeonRun){dungeonRun.time-=.1;if(dungeonRun.time<=0){finishDungeon(false);refresh();}}
      combatTimer+=.1*s.speed;
      if(s.auto&&combatTimer>=1.15/attackSpeed()){
        combatTimer=0;
        const idx=s.slots.findIndex((k,i)=>k>=0&&slotOpen(i)&&autoSkillUsable(k));
        if(idx>=0)cast(idx,true);else hit();
      }
    }
    if(active%250===0){
      if(stageBossTick())updateCombatSurvival(.25);
      tickTactics();paintCooldowns();
    }
    if(s.lastCombatDefeat?.at>lastDeath){lastDeath=s.lastCombatDefeat.at;deaths++;}
    const fail=s.lastStageBossFailure;
    if(fail?.at>lastBossFailure){
      lastBossFailure=fail.at;
      if(fail.reason==='timeout')timeouts++;else hpFailures++;
    }
    if(s.stage!==cur||s.campaignCompleted!==wasCompleted){
      if(s.stage>cur||s.campaignCompleted!==wasCompleted){
        if(!firstDay[cur])firstDay[cur]=1+Math.floor((clock-origin)/86400000);
        if(config.mode!=='career'||cur%10===0)clears.push({stage:cur,seconds:(clock-entry)/1000,minHp:+stageMinHp.toFixed(3),incoming:Math.round(bossHits)});
      }
      cur=s.stage;wasCompleted=s.campaignCompleted;changePreset();
      if(cur%10===0)bossTries[cur]=(bossTries[cur]||0)+1;
      if(config.mode==='career' && [10,30,100,300,600,900,1200].includes(cur) && !samples[cur])samples[cur]=JSON.parse(JSON.stringify(s));
      stageMinHp=heroCurrentHp/health();bossHits=0;entry=clock;
      if(config.mode==='route'&&[301,601,901].includes(cur))checkpoint();
    }
  }
  function runSession(seconds){
    for(let t=0;t<seconds*1000&&!s.campaignCompleted;t+=50){
      if(config.mode==='career' && active>=nextManage){
        grow();nextManage=active+120000;
        if(!s.autoBoss)s.autoBoss=true;
      }
      if(config.mode==='career' && !dungeonRun && dailyQueue.length && !stageBossActive() && heroCurrentHp>0){
        const i=dailyQueue.shift();
        s.dungeonSelected[i]=s.dungeonLevel[i];
        dungeon(i);if(dungeonRun)dungeonAttempts++;
      }
      const previousRun=dungeonRun;
      step();
      if(config.orderAudit && active%1000===0){
        for(const row of orderRows('daily')){
          if(!row.ready||row.claimed)continue;
          if(!claimAdventure('daily',row.id))throw Error('Ready order claim failed '+row.id);
          orders[row.id]=active/1000;
        }
        if(adventureActivity('daily')===100&&!orders.full){
          if(!claimOrderChest('daily',4))throw Error('Full activity reward unavailable');
          orders.full=active/1000;
        }
      }
      if(previousRun&&!dungeonRun){refresh();if(challengeResult?.win)dungeonWins++;}
      if(config.mode==='duel' && (cur!==config.stage||timeouts||hpFailures))break;
      if(config.mode==='route' && (deaths||timeouts||hpFailures))break;
    }
  }
  // ARSENAL=1: the day's expedition stamina is spent on the hardest tier the character clears in two minutes,
  // through the shipped rule (the server's own), and the best weapon and named pieces are worn.
  const arsenalStats={runs:0,weapons:[0,0,0,0,0],named:0};
  function simArsenal(day){
    if(typeof economyArsenalRule!=='function')return;
    statsCache.clear();
    for(let guard=0;guard<60;guard++){
      let pick=null;
      for(let d=ARSENAL_DUNGEONS.length-1;d>=0&&!pick;d--)for(let t=EXPEDITION_TIERS.length-1;t>=0;t--){
        if(expeditionOpen(s,d,t)&&expeditionTotalHp(d,t)<=combatPower()*120){pick={d,t};break}
      }
      if(!pick||arsenalStamina(arsenalOf(s),clock)<EXPEDITION_TIERS[pick.t][1])break;
      const run=economyArsenalRule(s,{op:'start',...pick},Math.random,clock);
      const r=economyArsenalRule(s,{op:'finish',run:run.run,win:true},Math.random,clock+60000);
      arsenalStats.runs++;
      for(const item of r.loot?.items||[]){if(item.ns)arsenalStats.named++;else arsenalStats.weapons[item.g]++}
    }
    // Stage 2: every daily entry in each material dungeon (sweep at three stars), then the blacksmith.
    if(typeof materialOpen==='function'){
      for(let m=0;m<MATERIAL_DUNGEONS.length;m++){
        let lvl=-1;for(let l=MATERIAL_LEVELS-1;l>=0;l--)if(materialOpen(s,m,l)&&materialRatio(m,l)>=1){lvl=l;break}
        if(lvl<0)continue;
        const type=arsenalStats.craftType??0;
        for(let n=0;n<MATERIAL_DAILY;n++){
          try{
            if((arsenalOf(s).md?.stars?.[MATERIAL_DUNGEONS[m].key]?.[lvl]||0)>=3)economyArsenalRule(s,{op:'msweep',m,lvl,color:0,type},Math.random,clock);
            else{const r=economyArsenalRule(s,{op:'mstart',m,lvl,color:0,type},Math.random,clock);economyArsenalRule(s,{op:'mfinish',run:r.run,win:true},Math.random,clock+30000)}
          }catch(e){break}
        }
      }
      const own=()=>Object.values(arsenalOf(s).items).filter(item=>item.job===s.classId&&Number.isInteger(item.t));
      const worn=arsenalEquipped(s).weapon;
      arsenalStats.craftType=worn?worn.t:0;
      for(let guard=0;guard<20;guard++){
        const mats=arsenalOf(s).mats,color=STIGMA_COLORS.map(c=>c[0]).sort((a,b)=>mats.crystal[b]-mats.crystal[a])[0];
        if(s.gold<SMITH_CRAFT.gold*3)break;
        try{const r=economyArsenalRule(s,{op:'craft',type:arsenalStats.craftType,color:STIGMA_COLORS.findIndex(c=>c[0]===color)},Math.random,clock);
          arsenalStats.crafted=(arsenalStats.crafted||0)+1;arsenalStats.craftGrades=arsenalStats.craftGrades||[0,0,0,0,0];arsenalStats.craftGrades[r.item.g]++}catch(e){break}
      }
      // Refine the worn weapon's weakest line with a quarter of the stones; awaken when ready.
      if(worn){
        for(let guard=0;guard<10;guard++){
          const w=arsenalOf(s).items[worn.id];if(!w||arsenalOf(s).mats.stone<SMITH_REFINE_STONE[w.st]*4||s.gold<SMITH_REFINE_GOLD[w.st]*5)break;
          let low=0;w.l.forEach((row,i)=>{if(row[1]<w.l[low][1])low=i});
          try{economyArsenalRule(s,{op:'refine',id:w.id,line:low},Math.random,clock);arsenalStats.refined=(arsenalStats.refined||0)+1}catch(e){break}
        }
        const w=arsenalOf(s).items[worn.id],need=w&&SMITH_AWAKEN[w.aw||0];
        if(need){
          const fodder=own().filter(x=>x.id!==w.id&&x.t===w.t&&x.g>=need.grade&&!x.lk&&!arsenalWorn(arsenalOf(s),x.id)).sort((a,b)=>a.g-b.g)[0];
          if(fodder)try{economyArsenalRule(s,{op:'awaken',id:w.id,fodder:fodder.id},Math.random,clock);arsenalStats.awakened=(arsenalStats.awakened||0)+1;arsenalStats.awakenDay=arsenalStats.awakenDay||[];arsenalStats.awakenDay.push(day)}catch(e){}
        }
      }
    }
    const book=arsenalOf(s),score=item=>item.g*100+(item.ns?50:0)+item.st*10+(item.l||[]).reduce((n,[k,v])=>n+([0,3,1,2].includes(k)?v:0),0);
    const mine=Object.values(book.items).filter(item=>item.job===s.classId).sort((a,b)=>score(b)-score(a));
    if(mine[0])economyArsenalRule(s,{op:'equip',id:mine[0].id},Math.random,clock);
    for(let p=1;p<=6;p++){const best=Object.values(book.items).filter(item=>item.p===p).sort((a,b)=>score(b)-score(a))[0];if(best)economyArsenalRule(s,{op:'equip',id:best.id},Math.random,clock)}
    const spare=Object.values(book.items).filter(item=>!arsenalWorn(book,item.id)&&!item.ns&&item.g<=2).map(item=>item.id);
    for(let i=0;i<spare.length;i+=50)economyArsenalRule(s,{op:'dismantle',ids:spare.slice(i,i+50)},Math.random,clock);
    statsCache.clear();
  }
  return {
    day(day){
      if(day>1){
        const next=origin+(day-1)*86400000; entry+=next-clock;clock=next;
        if(dungeonRun){finishDungeon(false);refresh();}
        cancelCombatAnimation();queue.clear();s.last=clock-(86400000-config.minutes*60000);
        accrueOffline((clock-s.last)/1000);
        // OFFLINE2X=1 (and every member): the chest is doubled by the rewarded ad (web/game/membership.js).
        const chest=Math.floor(s.offlineRewards?.seconds||0);
        if((config.offline2x||config.profile==='member')&&chest>=60)try{economyClaimRule(s,{source:'offlineAd',id:String(chest)},Math.random,clock)}catch{}
        claimOffline();statsCache.clear();
        // A normal launch restores health, migrates the save and retains the
        // live boss deadline. The offline reward never advances a stage.
        checkpoint();heroCurrentHp=health();
      }
      if(config.stipend)stipend(day);
      if(config.arsenal)simArsenal(day);
      routines();grow();
      if(config.orderAudit){
        s.speed=config.speed;
        for(let i=0;i<4;i++)OnlineService.command('arena',{id:onlineArenaOpponents(onlineState())[0].id});
      }
      dailyQueue=[0,1,2,0,1,2];runSession(config.minutes*60);
      const row={day,...snapshot()};days.push(row);return {completed:s.campaignCompleted,day};
    },
    block(seconds){runSession(seconds);return {stage:s.stage,done:s.campaignCompleted,deaths,timeouts,hpFailures};},
    result(){return {config:{...config,restore:undefined},days,firstDay,clears,bossTries,deaths,timeouts,hpFailures,
      orders,arsenal:arsenalStats,simulatedActiveSeconds:active/1000,reloads:auditReloads,final:snapshot(),completed:s.campaignCompleted,dungeonAttempts,dungeonWins};},
    samples(){return samples;},
    saveState(){return JSON.parse(JSON.stringify(s));}
  };
}
const cfg={orderAudit:process.env.ORDER_AUDIT==='1',mode:process.env.MODE||'career',cls:process.env.CLASS||'warrior',seed:+(process.env.SEED||1),speed:+(process.env.SPEED||2),
  days:+(process.env.DAYS||90),minutes:+(process.env.MINUTES||15),strength:+(process.env.STRENGTH||1),
  attackScale:+(process.env.ATTACK_STEP_SCALE||1),weapon:process.env.WEAPON==='1',stipend:process.env.STIPEND==='1',arsenal:process.env.ARSENAL==='1',profile:process.env.PROFILE||'f2p',offline2x:process.env.OFFLINE2X==='1',stage:+(process.env.STAGE||0),uncached:process.env.UNCACHED==='1'};
if(process.env.RESTORE)cfg.restore=JSON.parse(fs.readFileSync(process.env.RESTORE,'utf8'));
ctx.config=cfg;
const sim=vm.runInContext('('+installSimulation.toString()+')()',ctx);
if(cfg.mode==='career'){
  for(let d=1;d<=cfg.days;d++){if(sim.day(d).completed)break;}
}else{
  for(let block=0;block<900;block++){
    const r=sim.block(cfg.mode==='duel'?32:120);
    if(r.done||r.deaths||r.timeouts||r.hpFailures||cfg.mode==='duel')break;
  }
}
const result=sim.result();
const expected=cfg.mode==='route'||process.env.EXPECT_COMPLETE==='1';
if(expected&&!result.completed)throw Error('Campaign did not finish; highest clear '+result.final.cleared);
if(cfg.orderAudit){console.log(JSON.stringify({orders:result.orders,dungeonWins:result.dungeonWins}));}
if(cfg.mode!=='duel'&&!cfg.orderAudit){
 for(let stage=1;stage<=result.final.cleared;stage++){
  if(!Number.isFinite(result.firstDay[stage]))throw Error('Missing clear for stage '+stage);
 }
}
if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(result));
if(process.env.SAMPLES)fs.writeFileSync(process.env.SAMPLES,JSON.stringify(sim.samples()));
if(process.env.SNAPSHOT)fs.writeFileSync(process.env.SNAPSHOT,JSON.stringify(sim.saveState()));
console.log(JSON.stringify({mode:cfg.mode,cls:cfg.cls,speed:cfg.speed,completed:result.completed,...result.final,stages:result.clears.length}));
