const assert=require('node:assert/strict'),{run}=require('./harness.cjs');
let passed=0;
function test(name,code){run("s=starter();s.classId='warrior';s.costumes=[0];s.wear=0;s.stats=Array(STAT_NAMES.length).fill(1);unlockClassSkills();heroCurrentHp=health();dungeonRun=null;enemyRespawnUntil=0");assert.equal(run(code),true,name);passed++;console.log('PASS',name)}
test('one attack purchase is two percent and costs ten gold',`(()=>{const gold=s.gold;upgrade(0,1);return s.stats[0]===2&&growthBonus(0)===.02&&gold-s.gold===10})()`);
test('each combat upgrade raises the rating at fixed attack on every class, gold upgrades affect only income',`CLASSES.every(c=>{
 for(let i=0;i<STAT_NAMES.length;i++){
  s=starter();chooseClass(c.id);s.gold=1e6;
  const attack=power(),rating=combatPower(),gold=s.gold,cost=statCost(i);
  upgrade(i,1,cost);
  if(s.gold!==gold-cost||s.stats[i]!==2)return false;
  if(i===2?combatPower()!==rating:combatPower()<=rating)return false;
  if(i!==0&&power()!==attack)return false;
  if(!statsPane().includes(ratingText(combatPower())+'<small>전투력')||
     !recommendedPowerHTML(power()).includes('현재 '+ratingText(combatPower())))return false;
 }
 return true;
})`);
test('combat ratings round to whole numbers at the half point',`ratingText(1234.49)==='1,234'&&ratingText(1234.5)==='1,235'&&ratingText(9999.5)==='10,000'`);
test('rating follows single-target output and caps the survival contribution',`(()=>{
 s.slots=[-1,-1,-1,-1];
 const interval=1.15/attackSpeed();
 const basic=playerCombatStats().dps*interval/(interval+.05)*penetrationMultiplier(.15),factors=combatPowerFactors();
 if(Math.abs(power()*factors.offense-basic)>1e-8)return false;
 const rated=combatPower(),hugeHp=combatPower(power(),{...factors,effectiveHp:1e14});
 if(rated<basic||hugeHp<rated||hugeHp>basic*1.05+.005)return false;
 const k=classSkillIds()[0];s.skills[k]=1;s.slots[0]=k;
 const withSkill=combatPower();s.skills[k]++;
 if(withSkill<=rated||combatPower()<=withSkill)return false;
 s.slots[0]=-1;
 return combatPower()===rated;
})()`);
test('successful resource spending is quiet and failed upgrades and earned rewards remain visible',`(()=>{
 const info=[],rewards=[],oldNotice=notice,oldReward=rewardNotice;
 notice=m=>info.push(m);rewardNotice=(...args)=>rewards.push(args);
 try{
  s.gold=s.gems=s.shards=s.stones=s.relicShards=10000;s.maxStage=100;
  upgrade(3,1);improveGearSlot(1);skillLevel(classSkillIds()[0]);levelAllSkills();relicLevel(0);
  const ore=s.ore;
  if(buyItem('ore',1,5)||buyGoldBox(1,5,1)||s.ore!==ore)return false;
  buyItem('ore',30,150);buyGoldBox(1,50,1);buyAdmissionPass('gold');
  if(info.length||rewards.length)return false;
  onlineAct('join',{name:'starlight'});info.length=0;
  onlineAct('donate');onlineState().guildCoins=100;exchangeHavenItem('guild-ore');
  if(s.ore!==ore+50||info.length||rewards.length)return false;
  s.gold=0;upgrade(3,1);if(!info.length)return false;
  claimFreeGift('gems');return rewards.length>0;
 }finally{notice=oldNotice;rewardNotice=oldReward}
})()`);
test('each stat has smaller exact increments and correct display precision',`GROWTH_RULES.every((r,i)=>r.step===[.02,.005,.01,.035,.0025,.0025,.005][i])&&growthPercent(4,.0025)==='+0.25%p'&&growthPercent(3,.035)==='+3.5%'`);
test('class selection adds the warrior passive to the common base, including after growth and reload',`CLASSES.every(c=>{
 s=starter();
 if(power()!==100||!chooseClass(c.id))return false;
 const start=c.id==='warrior'?108:100,upgraded=c.id==='warrior'?110:102;
 if(layerBefore('power','professions')()!==100||detailedStats().attack!==start)return false;
 s=migrate(JSON.parse(JSON.stringify(s)));
 if(power()!==start)return false;
 upgrade(0,1);
 if(layerBefore('power','professions')()!==102||detailedStats().attack!==upgraded)return false;
 s=migrate(JSON.parse(JSON.stringify(s)));return power()===upgraded&&s.stats[0]===2;
})`);
test('all five new heroes have plain starting gear and +10% critical damage across save and reload',`CLASSES.every(c=>{
 s=starter();chooseClass(c.id);
 for(let load=0;load<2;load++){
  if(criticalDamageMultiplier()!==1.1||collectionBonus()!==0||setBonuses().counts.some(Boolean))return false;
  for(let i=0;i<PARTS.length;i++){
   const g=equippedItem(i);if(!g||gearValue(g)!==0||Object.keys(gearSpecialties(g)).length)return false;
   if(i){tab=g.id;if(!gearPopup().includes('기본 '+PARTS[i])||gearPopup().includes('undefined'))return false}
  }
  s=migrate(JSON.parse(JSON.stringify(s)));
 }
 const chance=criticalChance();s.gold=90;s.growthBatch=1;
 if(!growthScreen().includes('+10% → <strong>+10.5%'))return false;
 upgrade(6,1);return s.gold===0&&s.stats[6]===2&&criticalChance()===chance&&
  Math.abs(onlineFighter().critDamage-1.105)<1e-9&&statsPane().includes('+10.5%');
})`);
test('critical damage growth reaches +100% at 100, with independent equipment and relic bonuses',`(()=>{
 for(const [level,step] of [[1,.5],[24,.5],[25,.8],[49,.8],[50,1.16],[99,1.16]]){
  if(Math.abs(100*(growthBonus(6,level+1)-growthBonus(6,level))-step)>1e-9)return false;
 }
 for(const [level,percent] of [[1,10],[25,22],[50,42],[99,98.84],[100,100]]){
  s.stats[6]=level;
  s=migrate(JSON.parse(JSON.stringify(s)));
  if(s.stats[6]!==level||Math.abs(100*criticalDamageBonus()-percent)>1e-9)return false;
 }
 s.stats[6]=99;s.gold=1e6;
 const chance=criticalChance(),preview=growthCombatPreview(6,1);
 if(preview.after.critDamage!==100||!growthScreen().includes('+98.84% → <strong>+100%'))return false;
 upgrade(6,1,preview.p.cost);
 const remaining=s.gold;upgrade(6,1);
 if(s.stats[6]!==100||!growthAtLimit(6)||s.gold!==remaining||criticalChance()!==chance||
    criticalDamageMultiplier()!==2||onlineFighter().critDamage!==2)return false;
 s.relics[7]=1;
 return criticalDamageText(100*criticalDamageBonus())==='+101%';
})()`);
test('an ordinary hit can defeat the opening striker; stage two guards survive the strongest ordinary hit',`CLASSES.every(c=>{
 s=starter();chooseClass(c.id);upgrade(0,1);
 const strongestHit=Math.floor(power()*1.1);
 return maxEncounterHp(1,'striker')<strongestHit&&maxEncounterHp(2,'normal')>strongestHit;
})`);
test('combat growth uses the ability level, and bundled quotes add every crossed tier exactly once',`(()=>{
 const marks=[[24,2],[25,3],[50,4],[100,6],[200,8],[400,10],[800,12],[1600,16],[3200,20]];
 for(const [lv,points] of marks){
  if(Math.round(100*(growthBonus(0,lv+1)-growthBonus(0,lv)))!==points)return false;
 }
 for(const i of GROWTH_RULES.keys()){
  s.stats=Array(STAT_NAMES.length).fill(1);s.stats[i]=24;s.gold=1e12;
  const quote=growthCombatPreview(i,50);
  if(quote.p.count!==50||!growthScreen().includes(growthStepHint(i)))return false;
  const start=JSON.stringify(s);
  upgrade(i,50);const singleBatch=s.gold,actual=playerCombatStats();
  if(s.stats[i]!==74||JSON.stringify(actual)!==JSON.stringify(quote.after))return false;
  s=migrate(JSON.parse(start));for(let n=0;n<50;n++)upgrade(i,1);
  if(s.gold!==singleBatch||JSON.stringify(playerCombatStats())!==JSON.stringify(actual))return false;
 }
 return true;
})()`);
test('critical chance and penetration use the new rates in previews and combat at both boundaries',`(()=>{
 const brackets=[[24,.0575,.0025],[25,.06,.005],[49,.18,.005],[50,.185,.0075]];
 for(const i of [4,5]){
  const actual=i===4?criticalChance:armorPenetration;
  for(const [level,bonus,step] of brackets){
   s.stats=Array(STAT_NAMES.length).fill(1);s.stats[i]=level;s.gold=1e9;
   const before=actual(),quote=growthCombatPreview(i,1);
   if(growthBonus(i)!==bonus||growthStepHint(i)!=='다음 1회 '+growthPercent(i,step))return false;
   upgrade(i,1,quote.p.cost);
   if(s.stats[i]!==level+1||Math.abs(actual()-before-step)>1e-9||
      JSON.stringify(quote.after)!==JSON.stringify(playerCombatStats()))return false;
  }
  if(growthBonus(i,99)!==.5525||growthBonus(i,100)!==.56||growthBonus(i,101)!==.56)return false;
 }
 // 치명타 확률 growth runs to Lv.100; chance above the 60% cap is added to 치명타 피해.
 s=starter();chooseClass('warrior');s.gold=1e9;s.stats[4]=98;s.relics[3]=40;
 const damageBefore=criticalDamageBonus();upgrade(4,1);upgrade(4,1);const remaining=s.gold;upgrade(4,1);
 if(criticalChance()!==.6||s.stats[4]!==100||s.gold!==remaining||!growthAtLimit(4)||!(criticalOverflow()>0)||!(criticalDamageBonus()>damageBefore))return false;
 s.stats[5]=99;upgrade(5,1);return s.stats[5]===100&&armorPenetration()===.56&&growthAtLimit(5);
})()`);
test('legacy levels above the new limit normalize once and capped combat stats cannot consume more gold',`(()=>{
 s.stats=[200,301,70,100,121,121];s.gold=1e12;
 const raw=JSON.stringify(s);s=migrate(JSON.parse(raw));
 if(s.stats[0]!==200||growthBonus(0)!==9.23||growthBonus(2)!==.69)return false;
 for(const [i,cap] of [[1,1.5],[4,.56],[5,.56]]){
  if(!growthAtLimit(i)||growthBonus(i)!==cap||growthPreview(i).count)return false;
  upgrade(i,1);
 }
 const expected=JSON.stringify([200,301,70,100,100,100,1]);
 return s.gold===1e12&&JSON.stringify(s.stats)===expected&&JSON.stringify(migrate(JSON.parse(JSON.stringify(s))).stats)===expected;
})()`);
test('opening enemy HP rises smoothly after the campaign HP cut',`campaignEnemyHp(1)===91&&campaignEnemyHp(10)===3888&&campaignEnemyAttack(1)===6*.9&&campaignEnemyAttack(9)===23*.9&&Array.from({length:8},(_,i)=>campaignEnemyHp(i+2)>campaignEnemyHp(i+1)).every(Boolean)`);
test('old levels convert once while retaining all earned bonuses and currencies',`(()=>{const raw=JSON.parse(JSON.stringify(s));delete raw.growthStepVersion;raw.stats=[25,21,31,41,16];raw.gold=12345;raw.daily.upgrades=5;const a=migrate(raw),b=migrate(JSON.parse(JSON.stringify(a))),oldSteps=[.06,.015,.02,.07,.005];return a.stats[5]===1&&a.stats.slice(0,5).every((level,i)=>Math.abs((level-1)*GROWTH_RULES[i].step-(raw.stats[i]-1)*oldSteps[i])<1e-10)&&JSON.stringify(a.stats)===JSON.stringify(b.stats)&&a.gold===12345&&a.daily.upgrades===5&&a.growthStepVersion===2})()`);
test('old maximum levels convert once to the current caps',`(()=>{const raw=JSON.parse(JSON.stringify(s));delete raw.growthStepVersion;raw.stats=[1200,101,1200,1200,61];const a=migrate(raw),b=migrate(JSON.parse(JSON.stringify(a)));return a.stats[5]===1&&a.stats.slice(0,5).every((n,i)=>n===GROWTH_RULES[i].max&&b.stats[i]===n)})()`);
test('equivalent investment remains close in cost rather than tripling grind',`GROWTH_RULES.slice(0,5).every((r,i)=>[1,20,100].every(oldLevel=>{const old=[30,100,150,30,120][i]*Math.pow(1.13,oldLevel-1);const n=1+(oldLevel-1)*r.split;const sum=Array.from({length:r.split},(_,j)=>growthCostAt(i,n+j)).reduce((a,b)=>a+b,0);return sum>=old*.99&&sum<=old*1.12}))`);
test('complete prices choose precisely 50, 10, 1 or none on all growth stats',`(()=>{
 s.growthBatch=50;s.stats=Array(STAT_NAMES.length).fill(1);
 for(let i=0;i<STAT_NAMES.length;i++){
  const price=n=>Array.from({length:n},(_,j)=>growthCostAt(i,1+j)).reduce((a,b)=>a+b,0);
  for(const [n,lower] of [[50,10],[10,1],[1,0]]){
   s.stats[i]=1;s.gold=price(n)-1;
   const before=s.gold;if(growthPreview(i).count!==lower||growthPreview(i,n).count!==0)return false;
   upgrade(i,n);if(s.gold!==before||s.stats[i]!==1)return false;
   s.gold=price(n);const daily=s.daily.upgrades||0;
   if(growthPreview(i).count!==n||growthPreview(i,n).cost!==s.gold)return false;
   upgrade(i,n);if(s.gold!==0||s.stats[i]!==n+1||s.daily.upgrades!==daily+n)return false;
  }
  s.stats[i]=1;
 }return true;
})()`);
test('manual lower ceiling, stale quote and level cap never spend an unexpected amount',`(()=>{
 s.gold=1e10;s.stats=Array(STAT_NAMES.length).fill(1);growthBatch(10);
 const p=growthPreview(0),original=s.gold;upgrade(0,10,p.cost+1);
 if(p.count!==10||s.gold!==original||s.stats[0]!==1)return false;
 growthBatch(1);if(growthPreview(0).count!==1)return false;
 growthBatch(50);s.stats[0]=GROWTH_RULES[0].max-9;
 s.gold=1e100;if(growthPreview(0).count!==1)return false;
 upgrade(0,10);return s.stats[0]===GROWTH_RULES[0].max-9&&s.gold===1e100;
})()`);
test('legacy 100 becomes 50 and newly selected limits persist',`(()=>{
 const legacy={...s,growthBatch:100};delete legacy.growthBatchVersion;
 const a=migrate(legacy);if(a.growthBatch!==50)return false;
 a.growthBatch=10;return migrate(a).growthBatch===10;
})()`);
test('saved opening monsters retain their health fraction under new maximum HP',`(()=>{s.stage=1;s.tactics.encounter=null;const e=ensureEncounter();e.foes.forEach(f=>{f.max=65;f.hp=65});e.foes[1].hp=32;s=migrate(JSON.parse(JSON.stringify(s)));const a=ensureEncounter();return a.foes[0].kind==='striker'&&a.foes[0].hp===82&&a.foes[2].hp===91&&a.foes[1].hp===45&&migrate(JSON.parse(JSON.stringify(s))).tactics.encounter.foes[1].hp===45})()`);
console.log(JSON.stringify({passed}));
