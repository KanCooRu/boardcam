 // The most each device-earned value can rise through play, from the game's own formulas.
 // hourly refills an allowance up to hold; credit is added for this upload alone.
 // Kills are counted at the attack cadence, but what they pay follows the character: a stage pays at the rate
 // its enemies can fall to this character (PACE_KILL_MARGIN times its expected damage, which covers skills,
 // critical bursts and double speed), and a stage counts as reached only while one enemy takes no longer than
 // PACE_REACH_SECONDS. Tickets, coins, season points and entry passes are paid by the server alone.
 const PACE_KILL_MARGIN=10,PACE_DUNGEON_MARGIN=2.5;
 const paceCount=value=>Number.isFinite(value)?Math.max(0,Math.floor(value)):0;
 const paceCadence=stage=>stage>=CAMPAIGN_LIMIT?26500:12000;
 // Lean rule calls (command.lean, sent by the server unless NEBULA_RULE_CACHE=off) give the same answers with less
 // work. Nothing is remembered from one call to the next: every lever acts inside one call, on one record, at one time.
 //  - steadyCharacter: while nothing changes the character in s, its attack, health, attack speed, critical figures,
 //    skill damage, armour penetration and weapon runes are the same numbers however often they are asked for (with
 //    the same plain arguments). They are worked out once for that span and forgotten when it ends.
 //    Used only around spans that never write to s: one combat power reading, the dungeon guardian scan.
 //  - uploadPace: the spend review and the pace of one upload share one reading of the stored record.
 //  - uploadCheck: the first reading of an upload (canonicalUpload) and its first review (uploadPace) in one call.
 //    When that reading found nothing to change and nothing corrected the upload since, the pace reads the uploaded
 //    character from the migrated form the first reading already made.
 const leanCall=command.lean===true;
 // The stored record a pace is worked out against, as it is stored (the record of the call, except in uploadCheck).
 let paceRecord=record?.state;
 function steadyCharacter(run){
  const figures=[power,health,attackSpeed,criticalChance,criticalDamageMultiplier,skillDamage,penetrationMultiplier,weaponModifier];
  const plain=value=>value===undefined||typeof value==='number'||typeof value==='string'||typeof value==='boolean';
  const once=figure=>{
   const known=new Map();
   return function(...args){
    if(!args.every(plain))return figure(...args);
    const key=args.map(value=>typeof value+':'+value).join('|');
    if(known.has(key))return known.get(key);
    const value=figure(...args);
    if(typeof value==='number')known.set(key,value);
    return value;
   };
  };
  [power,health,attackSpeed,criticalChance,criticalDamageMultiplier,skillDamage,penetrationMultiplier,weaponModifier]=figures.map(once);
  try{return run()}
  finally{[power,health,attackSpeed,criticalChance,criticalDamageMultiplier,skillDamage,penetrationMultiplier,weaponModifier]=figures}
 }
 if(leanCall){
  // One reading of the combat power never changes the character it reads.
  const reading=combatPower;
  combatPower=function(...args){return steadyCharacter(()=>reading(...args))};
 }
 // What the character now in s can do: the stage it reaches from `from` (no further than `wanted`), the best
 // hourly yields over the stages up to there, the dungeon tier within its power and the offline yields.
 function paceSheet(from,wanted,tierWanted,elapsed){
  const dps=Math.max(1,combatPower()),at=s.stage;
  const need=n=>{s.stage=n;return maxHp()/dps};
  let reach=from;
  for(let n=from+1;n<=wanted;n++){if(n%10&&need(n)>PACE_REACH_SECONDS)break;reach=n}
  const top=Math.min(CAMPAIGN_LIMIT,reach+20),stages=new Set([1,top]);
  for(let i=1;i<48;i++)stages.add(Math.max(1,Math.round(top*i/48)));
  for(let n=Math.max(1,top-24);n<=top;n++)stages.add(n);
  const best={gold:0,stack:0,relic:0,xp:0};
  for(const n of stages){
   const rate=Math.min(paceCadence(n),3600*PACE_KILL_MARGIN/Math.max(.001,need(n))),stack=campaignMaterialStack(n);
   const xpKill=4+Math.floor(campaignEconomyStage(n)/4);
   best.gold=Math.max(best.gold,rate*campaignKillGold(n));best.stack=Math.max(best.stack,rate*stack);
   best.relic=Math.max(best.relic,rate*(stack+2));best.xp=Math.max(best.xp,rate*(xpKill+Math.round(xpKill/9)));
  }
  s.stage=at;
  const dungeons=()=>{
   const strength=power()*PACE_DUNGEON_MARGIN;
   let tier=1;
   while(tier<tierWanted&&recommendedPower(tier)<=strength)tier++;
   return {tier,mineOre:30+Math.floor(800*.45)+Math.floor(Math.log10(Math.max(10,power()))*5)};
  };
  // The dungeon guardians are measured against one unchanging character: its figures are worked out once.
  const {tier,mineOre}=leanCall?steadyCharacter(dungeons):dungeons();
  return {reach,top,...best,tier,mineOre,away:offlineGains(elapsed)};
 }
 function progressPace(next,sheet,elapsed,shown=[]){
  const RUNS=9,stack=campaignMaterialStack(sheet.top);
  const tier=i=>materialTier(s.dungeonLevel?.[i]);
  const prize=(i,n)=>materialDungeonLoot(i,n);
  const best=i=>prize(i,tier(i)+5);
  const count=paceCount;
  const daily=amount=>({hourly:amount/24,hold:amount});
  const none={hourly:0,hold:0};
  const steady=(hourly,extra=0)=>({hourly,hold:hourly*2+extra});
  // New dungeon tiers are won back to back without entries, one a second at most (the guardian
  // can fall to the first strike). A burst may cover a capped dungeon's whole range, as far as the
  // character's power reaches (sheet.tier).
  const CLIMB_HOLD=MATERIAL_MAX_LEVEL;
  const climbTop=i=>Math.max(tier(i),Math.min(materialLevelCap(i)+1,sheet.tier));
  // Winning a new dungeon tier pays once without an entry. Credit exactly those first wins.
  const first={};
  for(let i=0;i<3;i++){
   const top=Math.min(tier(i)+CLIMB_HOLD,climbTop(i),materialTier(next?.dungeonLevel?.[i]));
   for(let n=tier(i);n<top;n++)for(const [key,amount] of Object.entries(prize(i,n)))first[key]=(first[key]||0)+amount;
  }
  // A sixty-second mine run registers one strike every 120ms at most, plus the automatic strikes.
  const mineOre=sheet.mineOre;
  // Time away is credited from the server's clock: what the stored bank held, plus what the time since the
  // last stored record can have added, less what the upload still keeps in the bank.
  const bank=s.offlineRewards||{},banked=next?.offlineRewards||{},away={};
  for(const key of ['seconds','gold','ore','xp']){
   const allowed=key==='seconds'?Math.ceil(elapsed)+60:Math.ceil(sheet.away[key]*1.1)+(key==='gold'?0:2);
   away[key]={allowed,spent:Math.max(0,count(bank[key])+allowed-Math.min(count(banked[key]),count(bank[key])+allowed))};
  }
  // Field ore: one roll a kill, doubled at weekends. The mine adds the rest.
  const oreHour=sheet.stack*Math.min(.9,.45*(1+count(s.legacyGrowth?.[2])*.05))*2+90*(15+2*stack)+mineOre*RUNS/24+60;
  const ore={...steady(oreHour,mineOre*RUNS+700),credit:away.ore.spent};
  // One ore makes one item and an item is dismantled once. Dismantled items are those
  // the bag held or this upload made that the uploaded bag no longer holds.
  const made=Math.max(0,Math.min(count(next?.crafted)-count(s.crafted),count(s.ore)+ore.hold+ore.credit));
  // Items that left the stored bag pay their exact value. Items made and dismantled within
  // this upload pay twice the forge's average for its level, which covers a lucky batch.
  // Items moved to the showcase in this upload (shown, from the growth audit) were displayed, not dismantled.
  const stored=Array.isArray(s.gear)?s.gear:[],kept=new Set([...(Array.isArray(next?.gear)?next.gear.map(g=>g?.id):[]),...shown]);
  const left=stored.filter(g=>g&&!kept.has(g.id));
  const fresh=Math.max(0,kept.size-(stored.length-left.length));
  const melted=Math.max(0,made-fresh);
  const odds=forgeProb(Math.min(FORGE_MAX_LEVEL,count(s.forgeLevel)+2));
  const average=value=>odds.reduce((sum,chance,r)=>sum+chance/100*value({r,plus:0}),0);
  const salvaged=value=>left.reduce((sum,g)=>sum+(Number(value(g))||0),0)+(melted?Math.ceil(melted*average(value)*2)+value({r:10,plus:0}):0);
  const xpHour=sheet.xp+720;
  const climb=xp=>{
   let level=Math.max(1,count(s.level)),gained=0;
   while(level<9999&&gained<5000&&xp>=playerXpGoal(level)){xp-=playerXpGoal(level);level++;gained++}
   return gained+(level<9999?xp/playerXpGoal(level):0);
  };
  const goldHour=sheet.gold+best(0).gold*RUNS/24+60000;
  const pace={
   gold:{path:['gold'],hourly:goldHour,hold:goldHour*2+best(0).gold*RUNS+150000,credit:away.gold.spent},
   ore:{path:['ore'],...ore},
   stones:{path:['stones'],...steady(sheet.stack*2+3000+(best(1).stones+mineOre/5)*RUNS/24,(best(1).stones+mineOre/5)*RUNS+1000),
    credit:salvaged(salvageStones)},
   starIron:{path:['starIron'],...daily((best(1).starIron+Math.floor(mineOre/10))*RUNS),
    credit:salvaged(salvageIron)},
   shards:{path:['shards'],...steady(sheet.stack/90*2+200+best(2).shards*RUNS/24,best(2).shards*RUNS+500)},
   relicShards:{path:['relicShards'],...steady(sheet.relic/90+50,150)},
   // Tickets, coins, companion shards, season points and the haven wallets come from the server alone:
   // the world boss, expeditions, season missions, the party raid, donations and the coin shops are settled there.
   petShards:{path:['petShards'],...none},
   costumeShards:{path:['costumeShards'],...none},
   petTickets:{path:['petTickets'],...none},
   summonTickets:{path:['summonTickets'],...none},
   rouletteCoins:{path:['rouletteCoins'],...none},
   passCoins:{path:['passCoins'],...none},
   arenaCoins:{path:['onlineTest','arenaCoins'],...none},
   guildCoins:{path:['onlineTest','guildCoins'],...none},
   worldBossCoins:{path:['onlineTest','worldBossCoins'],...none},
   raidCoins:{path:['onlineTest','raidCoins'],...none},
   seasonPoints:{path:['season','points'],...none},
   offlineSeconds:{path:['offlineRewards','seconds'],...none,credit:away.seconds.allowed},
   offlineGold:{path:['offlineRewards','gold'],...none,credit:away.gold.allowed},
   offlineOre:{path:['offlineRewards','ore'],...none,credit:away.ore.allowed},
   offlineXp:{path:['offlineRewards','xp'],...none,credit:away.xp.allowed},
   level:{path:['level'],hourly:climb(xpHour),hold:Math.max(3,climb(xpHour*2)),credit:away.xp.spent?climb(away.xp.spent):0},
   // Half an hour of play may arrive in one upload (a tunnel, a flight mode): kills and stages hold that much.
   kills:{path:['kills'],hourly:paceCadence(sheet.top)*1.2,hold:paceCadence(sheet.top)/2},
   // Nine kills a stage: at best a stage every two seconds, and no further than the character's reach.
   maxStage:{path:['maxStage'],hourly:1800,hold:900,most:Math.max(count(s.maxStage),sheet.reach)},
   campaignCleared:{path:['campaignCleared'],hourly:1800,hold:900,most:Math.max(count(s.campaignCleared),sheet.reach)}
  };
  // Constellation stars are bought with star iron and one starlight each. Starlight refills one a day
  // up to a stock of sixty, so a rise is never beyond that stock plus a day's refill, and never beyond
  // what the stored and the day's star iron pay for. Before Hard is in reach there is none.
  const starCost=constellationCost(constellationLevel(s)).starIron,ironDay=(best(1).starIron+Math.floor(mineOre/10))*RUNS;
  const ironRise=Math.ceil(ironDay/starCost)+1+Math.floor(count(s.starIron)/starCost);
  pace.constellation=count(s.campaignCleared)>=CONSTELLATION.stage-100?
   {path:['constellation'],had:constellationLevel(s),hourly:Math.min(ironDay/starCost,CONSTELLATION.daily)/24,hold:Math.min(ironRise,CONSTELLATION.bank+CONSTELLATION.daily)}:
   {path:['constellation'],had:constellationLevel(s),...none};
  // most: a stored level above the cap means the last level is cleared (see materialLevelCap).
  for(let i=0;i<3;i++)pace['dungeon'+i]={path:['dungeonLevel',i],hourly:3600,hold:CLIMB_HOLD,most:climbTop(i)};
  // Entry passes are sold by the server (diamonds and the haven coin shops).
  for(const {resource} of Object.values(ENTRY_PASSES))pace[resource]={path:[resource],...none};
  for(const [key,amount] of Object.entries(first))if(pace[key])pace[key].credit=(pace[key].credit||0)+amount;
  // The day's allowance holds nine runs a dungeon. A player who saved up passes may play more in one day: every
  // pass that left the stock (the server sells them, so a fall is a run played) pays one more run.
  MATERIAL_ENTRIES.forEach((entry,i)=>{
   const resource=ENTRY_PASSES[entry].resource,spent=Math.max(0,count(s[resource])-count(next?.[resource]));
   if(spent)for(const [key,amount] of Object.entries(best(i)))if(pace[key])pace[key].credit=(pace[key].credit||0)+amount*Math.min(spent,1000);
  });
  // Retired or server-only levels never rise on the device. The first constellation release stored its level as
  // anvilAwakening (now read through constellationLevel); the retired legacy growth tree is a fixed bonus.
  pace.anvilAwakening={path:['anvilAwakening'],had:Number(paceRecord?.anvilAwakening)||0,...none};
  for(let i=0;i<4;i++)pace['legacyGrowth'+i]={path:['legacyGrowth',i],had:count(s.legacyGrowth?.[i]),...none};
  return pace;
 }
 // An upload is checked in the form the game itself reads it. A device writes its record after loading it through
 // migrate(), so for an honest upload migrate() changes none of the values listed here. When it would (a removed
 // version marker that runs an old conversion again, a legacy field name, a current stage above the best stage,
 // claim marks that turn into titles), the checks and the stored record use the migrated record instead: nothing
 // is left for a later read to derive unchecked. New save fields that carry power or goods are added to this list.
 const CANON_FIELDS=['classId','level','gold','gems','ore','stones','shards','starIron','relicShards','petShards','costumeShards',
  'summonTickets','petTickets','rouletteCoins','passCoins','forgeGuards','forgeDebris','goldPass','armoryPass','libraryPass','minePass','rushPass','arenaPass',
  'kills','crafted','forgeLevel','forgeExp','forgeBoosts','stage','maxStage','campaignCleared','campaignCompleted',
  'stats','relics','skills','pets','legacyGrowth','constellation','anvilAwakening','gearSlotLevels','highestGearPlus',
  'showcase','showcaseEntries','legacyShowcasePower','unlocked','gear','dungeonLevel','costumes','costumeLevels','costumeLegacyFloor',
  'skinUpgrades','skinCopies','titlesOwned','vipLifetimeSpent','trialPeak','royalTitlePity','rolls','normalCostumeRolls'];
 const CANON_NESTED=[['onlineTest',['arenaCoins','guildCoins','worldBossCoins','raidCoins']],['season',['points']]];
 const CANON_WEAPON=['plus','peakPlus','inheritedPlus','grade','legacyAttack','basic','master','xp','runes'];
 // Nothing, zero, false and empty lists read the same (a record may leave a default out).
 const canonHollow=value=>value==null||value===0||value===false||value===''||typeof value==='object'&&Object.values(value).every(canonHollow);
 function canonAlike(a,b){
  if(canonHollow(a)&&canonHollow(b))return true;
  if(typeof a==='number'&&typeof b==='number')return Math.floor(a)===Math.floor(b);
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return a===b;
  if(Array.isArray(a)!==Array.isArray(b))return false;
  for(const key of new Set([...Object.keys(a),...Object.keys(b)]))if(!canonAlike(a[key],b[key]))return false;
  return true;
 }
 // The rest of the record carries no power or goods, but the reward rules read it as the migration leaves it:
 // a list where the game keeps a list, a table where it keeps a table (state.weekly.key, state.season.claimed).
 // Where the migration would replace a missing part of the record or a part of the wrong kind by its own (a deleted
 // `weekly`, `season:'x'`), the upload is stored in its migrated form as well, so a stored record does not make a
 // rule fail on its shape. An honest device uploads what it loaded through the same migration: for it nothing differs.
 const canonKind=value=>value==null?'none':Array.isArray(value)?'list':typeof value;
 const CANON_GUARDED=new Set(CANON_FIELDS);
 function canonShape(raw,normal,name,out,depth){
  if(out.length>=8)return;
  const lists=Array.isArray(normal);
  for(const key of lists?normal.keys():Object.keys(normal)){
   const want=canonKind(normal[key]);
   if(want==='none'||!depth&&CANON_GUARDED.has(key))continue;
   const got=raw[key],path=name?name+'.'+key:String(key),kind=canonKind(got);
   // A default the device has not written yet is not a difference: inside a part (a new day's `daily` begins without
   // its counters; the game and the rules fill those in as they go), and at the top a plain value or an empty part
   // (a device that began a new record has no `backupInfo` until its next start). A whole part with contents that
   // is missing is one, and so is a part of another kind at any depth.
   if(kind==='none'&&(depth||want!=='object'&&want!=='list'||!Object.keys(normal[key]).length))continue;
   if(kind!==want){out.push('shape:'+path);if(out.length>=8)return;continue}
   if((want==='object'||want==='list')&&depth<6)canonShape(got,normal[key],path,out,depth+1);
  }
 }
 function canonicalDrift(raw,normal,shape=true){
  const drift=[],same=(name,a,b)=>{if(!canonAlike(a,b))drift.push(name)};
  for(const key of Object.keys(normal))if(key.endsWith('Version'))same(key,raw[key],normal[key]);
  for(const key of Object.keys(raw))if(key.endsWith('Version')&&!Object.hasOwn(normal,key))same(key,raw[key],undefined);
  for(const key of CANON_FIELDS)same(key,raw[key],normal[key]);
  for(const [key,fields] of CANON_NESTED)for(const field of fields)same(key+'.'+field,raw[key]?.[field],normal[key]?.[field]);
  for(const job of Object.keys(WEAPON_NAMES))for(const field of CANON_WEAPON)same('weapons.'+job+'.'+field,raw.weapons?.[job]?.[field],normal.weapons?.[job]?.[field]);
  if(shape&&!drift.length)canonShape(raw,normal,'',drift,0);
  return drift;
 }
 // A rule refuses with a message for the player (or a status). Anything else it throws is a record it could not read.
 const ruleRefusal=error=>Number.isInteger(error?.status)||error?.constructor===Error&&/[가-힣]/.test(String(error.message));
 // Records stored before uploads were kept in the migration's form can still hold a part no rule can read. Such a
 // rule runs once more on the record as the game itself loads it, and the repaired record is what gets stored.
 function onReadableRecord(run){
  try{return run(false)}
  catch(error){
   if(ruleRefusal(error))throw error;
   console.error('[rules] record repaired through the migration:',String(error?.message).slice(0,120));
   return run(true);
  }
 }
 // Pure combat does not emit visual, audio, storage, or network events in the worker.
 paint=paintBattle=render=renderScreen=save=notice=banner=damageText=playSound=animateClassAttack=launchClassProjectile=spawnClassFx=captureCampaignDefeat=showDefeatFeedback=paintStageBossHUD=()=>{};
 warmClassArt=warmSoundEffects=showClassOnboarding=paintTactics=paintHeroHealth=navigate=openMenu=()=>{};
 // A device without a server settles the world boss chests of its day record by itself (settleOutstanding, called
 // by onlineState). The server never does: its rules read saveGuard.usesServer() as false, so that path would pay
 // chests, coins and diamonds from a day record and a damage figure the device wrote, on every rule that reads
 // onlineState. Here chests are paid by the claim rule alone, against its ledger and the certified damage.
 worldBoss.settleOutstanding=()=>false;
 if(command.action==='campaignLimit')return CAMPAIGN_LIMIT;
 if(command.action==='trialDate')return trialDayInfo(now);
 if(command.action==='trialSettlement')return onReadableRecord(repair=>{
  s=structuredClone(record.state);if(repair)s=migrate(s);
  return applyTrialSettlement(s,command,now);
 });
 if(command.action==='trialAwardPreview')return trialWeeklyPrize(command.rank,command.participantCount);
 if(command.action==='trialAward')return onReadableRecord(repair=>{
  s=structuredClone(record.state);if(repair)s=migrate(s);
  return grantTrialWeeklyPrize(s,command.weekKey,command.rank,command.participantCount);
 });
 if(economy){
  s=structuredClone(record.state);
  if(command.action==='economyMigrate')return migrate(s);
  if(command.action==='economyLegacyGift'){
   settleLegacyNewbieGift(s);return s;
  }
  if(command.action==='economySkinInventory'){
   // Wardrobe upgrades consume duplicates locally. Their conserved quantity
   // is the owned copies plus the exact number invested in existing stars.
   const quantities={};
   for(const id of new Set([...Object.keys(s.skinUpgrades||{}),...Object.keys(s.skinCopies||{})])){
    const level=s.skinUpgrades?.[id]??1,held=s.skinCopies?.[id]??0;
    const row=id.includes(':')?{event:true}:{tier:Number(id)%OUTFIT_STRIDE};
    const costs=skinCosts(row);
    if(!costs||!Number.isInteger(level)||level<1||level>1+costs.length||!Number.isSafeInteger(held)||held<0)return null;
    const total=held+costs.slice(0,level-1).reduce((n,cost)=>n+cost,0);
    if(total)quantities[id]=total;
   }
   return quantities;
  }
  if(command.action==='economyBaseline')return initializeEconomyClaims(s);
  if(command.action==='economyWheelCoins'){
   // Limited roulette coins earned per season: one per listed mission marked paid.
   const coins={};
   for(const [id,event] of Object.entries(s.costumeEvents&&typeof s.costumeEvents==='object'?s.costumeEvents:{})){
    const n=wheelCoinsEarned(event?.missions);if(n)coins[id]=n;
   }
   return coins;
  }
  return onReadableRecord(repair=>{
   if(repair)s=migrate(structuredClone(record.state));
   else if(!s.weapons||!s.costumeEvents||!s.daily||s.weaponVersion!==1)s=migrate(s);
   if(s.eventClaims?.newbieGift6===true)settleLegacyNewbieGift(s);
   initializeEconomyClaims(s);resetDay();
   const result=runEconomyRule(s,command.kind,command.input,secureRandom,now,command.meta);
   return {state:s,result};
  });
 }
 if(command.action==='economyStarter'){
  // The record every new account starts from. A chosen class receives the same kit as registration.
  s=starter();
  const i=classIndex(command.job);
  if(i>=0){
   s.classId=command.job;s.costumes=[i*OUTFIT_STRIDE];s.wear=s.costumes[0];
   s.slots=[...s.classLoadouts[command.job].slots];unlockClassSkills();rememberClass();
  }
  Object.assign(s,command.profile);
  return s;
 }
 // The pace of an upload against the stored record (already read through the migration: `stored`).
 // read: the upload's own migrated form, when a lean call already holds it (see uploadCheck).
 function uploadPace(stored,command,read=null){
  // Always read the stored record through the game's migration, so a record missing or mistyping
  // an older field is paced from normalized values instead of failing the pace (which rejects the upload).
  const next=command.next&&typeof command.next==='object'?command.next:{};
  const elapsed=Math.max(0,Math.min(86400,Number(command.elapsed)||0));
  const from=Math.max(1,paceCount(stored.maxStage)),wanted=Math.min(CAMPAIGN_LIMIT,Math.max(from,paceCount(next.maxStage),paceCount(next.campaignCleared)));
  const tierWanted=Math.min(20000,Math.max(1,...[0,1,2].map(i=>materialTier(next.dungeonLevel?.[i]))));
  // The uploaded character's rises are paid for (see upgradeSpend), so yields follow the stronger of the stored
  // and the uploaded character: play between two uploads is done by something in between.
  // Both are read as the verified character: the server's guild level, no carried boosts, each skill worn once
  // (verifiedCharacter in growth-commands.js). The upload's growth has been through the growth audit.
  // (A lean call reads the stored character from the migration it already holds instead of migrating once more.)
  s=leanCall?verifiedRead(structuredClone(stored),command.guildLevel):verifiedCharacter(structuredClone(paceRecord),command.guildLevel);
  const sheet=paceSheet(from,wanted,tierWanted,elapsed);
  if(Object.keys(next).length){
   // An upload the game's own migration cannot read is paced by the stored character alone.
   let fresh=null;
   try{
    s=read?verifiedRead(structuredClone(read),command.guildLevel):verifiedCharacter(structuredClone(next),command.guildLevel);
    fresh=paceSheet(from,wanted,tierWanted,elapsed);
   }catch{fresh=null}
   if(fresh){
    for(const key of ['reach','top','gold','stack','relic','xp','tier','mineOre'])if(Number.isFinite(fresh[key]))sheet[key]=Math.max(sheet[key],fresh[key]);
    for(const key of ['seconds','gold','ore','xp'])if(Number.isFinite(fresh.away[key]))sheet.away[key]=Math.max(sheet.away[key],fresh.away[key]);
   }
  }
  s=stored;
  return progressPace(next,sheet,elapsed,Array.isArray(command.shown)?command.shown:[]);
 }
 // The resources the level rises from the stored record (in s, read through the migration) to an upload cost at
 // the game's own prices. A group whose new levels are not whole numbers within the game's limits is reported
 // as invalid.
 function upgradeSpend(command){
  const next=command.next||{},out={};
  const whole=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max;
  const group=(name,from,to,max,price)=>{
   const row=out[name]={ok:true,spend:{},from:structuredClone(from)};
   for(const key of new Set([...Object.keys(from||{}),...Object.keys(to||{})])){
    const a=Number(from?.[key])||0,b=to?.[key];
    if(b===undefined||b===null&&!a)continue;
    if(!whole(b,max(key))){row.ok=false;continue}
    for(let level=a;level<b;level++)for(const [resource,n] of Object.entries(price(key,level)))row.spend[resource]=(row.spend[resource]||0)+n;
   }
  };
  group('stats',s.stats,Array.isArray(next.stats)?Object.assign({},next.stats):{},i=>GROWTH_RULES[i]?.max??0,(i,level)=>({gold:growthCostAt(Number(i),Math.max(1,level))}));
  // Relic and companion levels stop at the cap of the cleared difficulties (difficultyLevelCap), counted with
  // the upload's own clears so a difficulty finished in this upload already opens its levels. A level the
  // record already holds above the cap is kept.
  const cap=difficultyLevelCap({campaignCleared:Math.max(Number(s.campaignCleared)||0,Math.floor(Number(next.campaignCleared))||0)});
  group('relics',s.relics,Array.isArray(next.relics)?Object.assign({},next.relics):{},i=>Math.max(cap,Number(s.relics?.[i])||0),(i,level)=>({relicShards:5+level*2}));
  group('skills',s.skills,next.skills&&typeof next.skills==='object'?next.skills:{},()=>100,(k,level)=>level<1?{}:{shards:skillCost(Number(k),level)});
  group('pets',s.pets,next.pets&&typeof next.pets==='object'?next.pets:{},i=>Math.max(cap,Number(s.pets?.[i])||0),(i,level)=>level<1?{}:{petShards:petCost(Number(i),level)});
  group('constellation',{level:constellationLevel(s)},{level:Math.max(Number(next.constellation)||0,Number(next.anvilAwakening)||0)},()=>CONSTELLATION.max,(_,level)=>constellationCost(level));
  out.constellation.from={constellation:constellationLevel(s)};
  // The same call audits the growth only the server issues (bag, forge, collection) and adds the slot and rune groups.
  if(command.growth)out.audit=auditGrowth(command.growth.next,command.growth.facts,out);
  return out;
 }
 if(command.action==='progressPace')return uploadPace(migrate(structuredClone(record.state)),command);
 if(command.action==='upgradeSpend'){
  // Levels are compared with the server's migration of the stored record.
  s=migrate(structuredClone(record.state));
  return upgradeSpend(command);
 }
 if(command.action==='uploadPace'){
  // The spend review (with the growth audit) and then the pace of the same upload, as the two calls above made one
  // after the other: the audit returns the upload's growth to what the server issued before the pace reads it, and
  // names the items it moved to the showcase. Both read the stored record through one migration.
  const stored=s=migrate(structuredClone(record.state));
  const upgrades=upgradeSpend({next:command.spend,growth:command.growth});
  return {upgrades,pace:uploadPace(stored,{next:command.next,elapsed:command.elapsed,guildLevel:command.guildLevel,shown:upgrades.audit?.showcased})};
 }
 if(command.action==='uploadCheck'){
  // A lean upload in one rule call. First the reading of canonicalUpload, handed to command.proceed together with
  // `review`; the server goes on with its own checks inside proceed() and asks review() once, for the spend review and
  // the pace of the upload against the stored record it names (request.before). What proceed() returns is returned.
  if(!leanCall||typeof command.proceed!=='function')throw Error('uploadCheck is a lean call.');
  const raw=record.state;
  s=structuredClone(raw);
  const normal=migrate(s),drift=canonicalDrift(raw,normal,true);
  let reviewed=false;
  const review=request=>{
   if(reviewed)throw Error('An upload is reviewed once a call.');
   reviewed=true;paceRecord=request.before;
   const stored=s=migrate(structuredClone(request.before));
   const upgrades=upgradeSpend({next:request.spend,growth:request.growth});
   // Is the upload still, byte for byte, the text that was read above (nothing for the migration to change, no
   // ledger carried into it, nothing corrected by the audit)? Then its migrated form is `normal`.
   const same=!drift.length&&request.next===raw&&typeof request.sent==='string'&&JSON.stringify(raw)===request.sent;
   return {upgrades,pace:uploadPace(stored,{next:request.next,elapsed:request.elapsed,guildLevel:request.guildLevel,shown:upgrades.audit?.showcased},same?normal:null)};
  };
  return command.proceed({state:drift.length?normal:raw,drift},review);
 }
 if(command.action==='rushCeiling'){
  // Replay one boss rush (60 seconds at x1) with the stored character and automatic skills.
  // The server pays no more bosses than this replay reaches (plus a margin in the reward rule).
  s=verifiedCharacter(structuredClone(record.state),command.guildLevel);
  s.effects=false;s.sound=false;s.powerSaving=true;s.speed=1;s.auto=s.autoBoss=s.autoSkills=true;
  const startPower=power(),hp=Math.ceil(startPower*15*MONSTER_DIFFICULTY);
  const run={mode:'rush',i:2,n:1,bosses:0,hp,maxHp:hp,time:60,damage:0,startPower};
  let ended=false;
  finishDungeon=()=>{ended=true};
  dungeonRun=run;combatTimer=0;cooldowns=[0,0,0,0];heroCurrentHp=health();
  let nextCheck=now;
  for(let step=0;step<1300&&!ended&&run.time>0;step++){
   now+=50;
   for(const [id,task] of jobs)if(now>=task.at){jobs.delete(id);task.fn()}
   if(ended)break;
   cooldowns=cooldowns.map(x=>Math.max(0,x-.05*s.speed));combatTimer+=.05*s.speed;run.time-=.05;
   if(combatTimer>=1.15/attackSpeed()){
    const ready=cooldowns.findIndex((c,i)=>c<=0&&slotOpen(i)&&s.slots[i]>=0&&autoSkillUsable(s.slots[i]));
    if((ready>=0&&cast(ready,true))||hit())combatTimer=0;
   }
   if(now>=nextCheck){nextCheck=now+250;tickTactics();updateCombatSurvival(.25)}
  }
  return {bosses:run.bosses,damage:Math.round(run.damage)};
 }
 if(command.action==='featureInfo'){
  return {stage:featureStage(command.key),message:featureLockText(command.key)};
 }
 if(command.action==='trialCeiling'){
  // Replay the tower with this record at the fastest combat speed. The server
  // records no score above what the stored character can reach.
  s=verifiedCharacter(structuredClone(record.state),command.guildLevel);
  s.effects=false;s.sound=false;s.powerSaving=true;s.speed=2;s.auto=s.autoBoss=s.autoSkills=true;
  const info=command.info,hp=trialBossHp(1);
  const run={dayKey:info.dayKey,weekKey:info.weekKey,weakness:info.weakness,attempt:1,mode:'trial',n:1,bosses:0,floors:0,
   hp,maxHp:hp,time:TRIAL_TIME,damage:0,choosing:false,exitPending:false,selection:0,options:[],buffs:{},picks:[],weakUntil:[]};
  let ended=false;
  finishDungeon=()=>{ended=true};
  dungeonRun=run;combatTimer=0;cooldowns=[0,0,0,0];heroCurrentHp=health();
  const prefer=Array.isArray(command.prefer)?command.prefer:['attack','skillDamage','critDamage','speed','crit','cooldown','weakHp','time'];
  const choose=()=>chooseTrialBuff(prefer.find(key=>run.options.includes(key))||run.options[0]);
  openTrialChoice(run);choose();
  let nextCheck=now;
  for(let step=0;step<6000&&!ended&&run.time>0;step++){
   now+=50;
   for(const [id,task] of jobs)if(now>=task.at){jobs.delete(id);task.fn()}
   if(ended)break;
   if(run.choosing){choose();continue}
   if(tickTrialFloorTransition(run,.05)||trialCombatPaused(run))continue;
   cooldowns=cooldowns.map(x=>Math.max(0,x-.05*s.speed));combatTimer+=.05*s.speed;run.time-=.05;
   if(combatTimer>=1.15/attackSpeed()){
    const ready=cooldowns.findIndex((c,i)=>c<=0&&slotOpen(i)&&s.slots[i]>=0&&autoSkillUsable(s.slots[i]));
    if((ready>=0&&cast(ready,true))||hit())combatTimer=0;
   }
   if(now>=nextCheck){nextCheck=now+250;tickTactics();updateCombatSurvival(.25)}
  }
  return {floors:run.floors,score:trialScore(run),damage:Math.round(run.damage),picks:run.picks,defeated:ended&&run.time>0};
 }
 if(command.action==='worldReplay'){
  return {damage:worldBoss.replayTrial(command.world,command.casts)};
 }
 if(command.action==='worldCeiling'){
  // The damage the stored character deals in the server's own automatic world boss fights.
  s=verifiedCharacter(structuredClone(record.state),command.guildLevel);
  return worldCeiling();
 }
 if(command.action==='stageReach'){
  // How far the damage of a stored character reaches in the campaign (see stageReach in growth-commands.js).
  s=verifiedCharacter(structuredClone(record.state),command.guildLevel);
  return stageReach(command.from,command.to,command.limits,command.ideal===true);
 }
 if(command.action==='canonicalUpload'){
  // The record as the game's migration reads it, and the guarded values that reading would change (canonicalDrift).
  // Throws when the migration cannot read the record at all: such an upload is refused.
  const raw=record.state;
  s=structuredClone(raw);
  const normal=migrate(s),drift=canonicalDrift(raw,normal,command.shape!==false);
  return {state:drift.length?normal:raw,drift};
 }
 if(command.action==='capLevels'){
  // Relic and companion levels of an upload against the cap of the clears the server kept (capLevels in growth-commands.js).
  s=structuredClone(record.state);
  return capLevels(s,command.stored);
 }
 if(command.action==='register'){
  s=starter();
  const i=classIndex(command.job);
  if(i<0)throw Error('직업을 확인해 주세요.');
  s.classId=command.job;s.costumes=[i*OUTFIT_STRIDE];s.wear=s.costumes[0];
  s.slots=[...s.classLoadouts[command.job].slots];unlockClassSkills();rememberClass();
 }else {
  s=record.state;
  // A save is read as the verified character: migrated, with the server's guild level and a clean loadout.
  if(command.verify)s=verifiedCharacter(structuredClone(s),command.guildLevel);
 }
 if(command.action==='socialDuel'){
  // Both entries go back with the receipt, so anyone can replay the same seed to the same timeline.
  const mine=arenaSheet(command.skills||[],command.pet);return {sheets:[mine,command.enemy],...simulateArena(mine,command.enemy,command.seed)};
 }
 if(command.action==='socialFighter'){
  // A world boss entry wears the skills and companion of the client fight while its sheet is captured.
  if(Array.isArray(command.skills))s.slots=Array.from({length:4},(_,i)=>Number.isInteger(command.skills[i])?command.skills[i]:-1);
  if(Number.isInteger(command.pet)&&(command.pet<0||s.pets?.[command.pet]>0))s.activePet=Math.max(-1,command.pet);
  // An arena duel reads the opponent's arena sheet alone (a lean call): the other two sheets are not drawn up.
  // (arenaOpen: the record has the arena open, so a prize is not farmed from an account made a minute ago.)
  if(leanCall&&command.only==='arena')return {arena:arenaSheet(),arenaOpen:featureOpen('arena')};
  // (worldGate: why this record may not yet certify a world boss run; empty once the boss is open.)
  return {fighter:onlineFighter(),arena:arenaSheet(),arenaOpen:featureOpen('arena'),worldGate:featureOpen('worldBoss')?'':featureLockText('worldBoss'),
   world:worldBoss.captureForTrial(command.skills||[])};
 }
 if(command.action==='stageNeed'){
  // Seconds the saved character needs, at its expected damage per second, to defeat one enemy of each stage.
  const dps=Math.max(1,combatPower()),before=s.stage,out={};
  for(const n of command.targets||[]){s.stage=Math.max(1,Math.min(CAMPAIGN_LIMIT,Math.floor(n)));out[n]=maxHp()/dps}
  s.stage=before;return {power:dps,seconds:out};
 }
 if(command.action==='socialProfile'){
  // The public knight card reads the verified sheet with the same formulas as the player's own stats screen.
  const v=detailedStats();
  return {stats:{hp:v.hp,attack:v.attack,defense:v.defense,mitigation:armorMitigation(v.defense),speed:v.speed,
    penetration:armorPenetration(),crit:v.crit,critDamage:criticalDamageBonus(),skill:skillDamageFactor()-1}};
 }
 s.effects=false;s.sound=false;s.powerSaving=true;s.speed=1;
 dungeonRun=null;heroCurrentHp=health();s.enemyHp=maxHp();
 let elapsed=0,won=false;
 if(command.action==='upgrade')upgrade(command.stat,command.count);
 if(command.action==='fight'){
  if(command.mode!=='stage')throw Error('전투 대상을 확인해 주세요.');
  s.auto=s.autoBoss=s.autoSkills=true;
  s.stage=command.target;s.maxStage=Math.max(s.stage,s.maxStage);
  const entryStage=s.stage,initialKills=s.kills,started=now;
  s.stageKills=0;s.tactics.encounter=null;s.stageBossAttempt=null;s.tactics.ready={};s.tactics.buffs={};
  delete s.lastCombatDefeat;delete s.lastStageBossFailure;
  s.enemyHp=maxHp();unlockClassSkills();
  let nextCheck=now;
  // Play gives a normal stage no clock and a defeat only restarts its waves, so the proof does the same:
  // up to ten minutes with revives. A boss stage keeps its own 30-second rule (stageBossTick) as before.
  const bossStage=stageBossActive(),limit=bossStage?90000:600000;
  for(let dt=50;dt<=limit;dt+=50){
   now=started+dt;
   for(const [id,task] of jobs)if(now>=task.at){jobs.delete(id);task.fn()}
   if(dt%100===0){
    combatTimer+=.1;
    if(combatTimer>=1.15/attackSpeed()){
     combatTimer=0;
     const skill=s.slots.find((id,i)=>id>=0&&slotOpen(i)&&autoSkillUsable(id));
     performClassAttack(skill??-1,true);
    }
   }
   if(now>=nextCheck){
    nextCheck=now+250;
    tickTactics();updateCombatSurvival(.25);
    if(stageBossActive())stageBossTick();
   }
   won=(s.stage!==entryStage&&!s.lastStageBossFailure||s.campaignCompleted&&entryStage===CAMPAIGN_LIMIT&&s.stageKills===0&&s.kills>initialKills);
   if(won||s.lastStageBossFailure||bossStage&&s.lastCombatDefeat)break;
  }
  elapsed=now-started;
  // Drop phase-local handles from the private save; each proof starts at the encounter boundary.
  s.stageKills=0;s.tactics.encounter=null;s.tactics.ready={};s.tactics.buffs={};s.stageBossAttempt=null;
  s.tactics.classReadyAt=0;
 }
 return {state:s,seed,power:Math.round(combatPower()),stage:s.campaignCleared||0,elapsed,won};
