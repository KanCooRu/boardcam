'use strict';
const assert = require('node:assert/strict');
const {run} = require('./harness.cjs');

function setup(job) {
  run(`s=starter();chooseClass('${job}');s.maxStage=21;view='costumeDetail';s.costumeShards=200`);
}
for (const job of ['warrior','shadow','paladin','mage','archer']) {
  setup(job);
  assert.equal(run(`(()=>{
    for(const row of wardrobeRows()){
      tab=row.key;
      if(!row.event && row.tier===0){
        if(upgradeSkin(row.key,1)||skinStars(row))return false;
        continue;
      }
      if(row.event)royalClassState(s,s.classId,row.season).owned=true;
      else addCostume(row.key);
      let previous=rowHoldStats(row);
      for(let level=1;level<SKIN_MAX_LEVEL;level++){
        const needed=skinUpgradeCost(row,level);
        if(upgradeSkin(row.key,level))return false;
        for(let i=0;i<needed;i++)addSkinCopy(row);
        if(!upgradeSkin(row.key,level)||upgradeSkin(row.key,level)||skinCopies(row)!==0)return false;
        const current=rowHoldStats(row);
        if(Object.entries(previous).some(([k,n])=>current[k]<n)||!Object.keys(current).some(k=>current[k]>previous[k]))return false;
        for(const value of [...Object.values(current),...Object.values(rowWearStats(row))]){
          if(Math.abs(value*100-Math.round(value*100))>1e-9)return false;
        }
        previous=current;
      }
      if(upgradeSkin(row.key,SKIN_MAX_LEVEL)||s.costumeShards!==200)return false;
      s=migrate(JSON.parse(JSON.stringify(s)));
      if(s.skinUpgrades[skinRowId(row)]!==SKIN_MAX_LEVEL)return false;
    }
    return true;
  })()`),true,job);
}
setup('warrior');
assert.equal(run(`(()=>{
  const [basic,row,other]=wardrobeRows();tab=row.key;
  if(upgradeSkin(row.key,1))return false;
  addCostume(row.key);addCostume(other.key);addCostume(other.key);
  if(upgradeSkin(row.key,1)||skinCopies(row)!==0||skinCopies(other)!==1)return false;
  addCostume(row.key);s=migrate(JSON.parse(JSON.stringify(s)));
  if(skinCopies(row)!==1||skinCopies(other)!==1)return false;
  view='home';if(upgradeSkin(row.key,1))return false;
  view='costumeDetail';if(!upgradeSkin(row.key,1)||skinCopies(other)!==1)return false;
  const migrated=migrate({...s,skinUpgrades:{'1':9,'3':5},skinCopies:{'1':8,'2':100,'3':1,'bogus':4}});
  return JSON.stringify(migrated.skinUpgrades)==='{"1":7}'&&JSON.stringify(migrated.skinCopies)==='{"2":21}'&&s.costumeShards===200;
})()`),true,'duplicate isolation and save migration');
setup('warrior');
assert.equal(run(`(()=>{
  const row=wardrobeRows().find(r=>r.season===PHOENIX_EVENT.id);
  s.maxStage=51;s.gems=30000;Math.random=()=>0;
  rollRoyalEvent(1);if(!eventSkinOwned()||skinCopies(row)!==0)return false;
  wearEventSkin(row.season);tab=row.key;view='costumeDetail';
  const hpBefore=health(),powerBefore=power(),critBefore=criticalChance();heroCurrentHp=hpBefore/2;
  const pool=()=>royalDrawPool().find(x=>x.kind==='eventSkin');
  if(pool().closed||pool().drawWeight!==10)return false;
  Math.random=()=>.99;royalClassState().pity=496;
  rollRoyalEvent(1);s=migrate(JSON.parse(JSON.stringify(s)));
  if(royalClassState().pity!==497)return false;
  rollRoyalEvent(1);rollRoyalEvent(1);rollRoyalEvent(1);
  if(skinCopies(row)!==1||royalClassState().pity!==0)return false;
  Math.random=()=>0;rollRoyalEvent(10);
  if(skinCopies(row)<4||pool().closed)return false;
  if(royalClassState(s,'mage').owned||s.skinCopies['mage:'+row.season])return false;
  tab=row.key;view='costumeDetail';s.skinCopies[skinRowId(row)]=copiesToFinish(row);
  for(let level=1;level<SKIN_MAX_LEVEL;level++)if(!upgradeSkin(row.key,level))return false;
  return Math.abs(costumeWearBonus('attack')-.40)<1e-9&&Math.abs(costumeWearBonus('critical')-.13)<1e-9&&pool().drawWeight===0&&
    power()>powerBefore&&criticalChance()>critBefore&&health()>hpBefore&&Math.abs(heroCurrentHp/health()-.5)<1e-8&&
    pool().closed&&skinCopies(row)===0&&costumeDetailUI().includes('최대 강화')&&!costumeDetailUI().includes('별 강화');
})()`),true,'limited draw, repeat guarantee, stock cap, real stats and HP');
assert.equal(run(`(()=>{
  const season=PHOENIX_EVENT.id;royalClassState(s,'shadow',season).owned=true;
  const before=costumeBonus('speed');s.skinUpgrades={...s.skinUpgrades,['shadow:'+season]:3};
  const next=wardrobeRows().find(r=>r.season===SEASON_TWO_ID),future=rowWearStats(next,5);
  return costumeBonus('speed')===before&&Math.abs(future.attack-.27)<1e-8&&Math.abs(future.penetration-.18)<1e-8&&
    SCREEN_TABS.shop.find(x=>x[0]==='costumes')[1]==='스킨'&&SCREEN_TABS.character.find(x=>x[0]==='costume')[1]==='스킨'&&
    [costumeRoulette(),royalEventUI()].every(screen=>!/룰렛 보상 미리보기|atelier-preview|wheel-pins/.test(screen))&&
    !EXTRA_POPUPS.costumeExchange&&typeof exchangeCostume==='undefined';
})()`),true,'seasonal stacking, stat caps, menus and retired exchange');
setup('warrior');
assert.deepEqual(JSON.parse(run(`JSON.stringify([1,2,3,4,5,6,7].map(level=>{
 const row=wardrobeRows().find(r=>r.season===PHOENIX_EVENT.id);
 royalClassState().owned=true;wearEventSkin(row.season);
 s.skinUpgrades={[skinRowId(row)]:level};
 const wear=wornOutfitStats();
 return [wear.attack,wear.hp,wear.critical].map(v=>Math.round(100*v));
}))`)),[[15,15,5],[16,16,6],[18,18,7],[22,22,8],[30,30,10],[34,34,11],[40,40,13]]);
assert.equal(run(`(()=>{
 s.costumeLegacyFloor=.1025;
 return holdingOutfitStats().attack===.11&&holdingOutfitStats().hp===.11&&costumePercent(costumeBonus())==='11%';
})()`),true,'legacy fractions round upward without reducing earned stats');
// fix13r: 0-6 stars, 1-6 copies per star for every grade.
assert.deepEqual(JSON.parse(run(`JSON.stringify([1,2,3,4,5].map(t=>skinCosts({tier:t})).concat([skinCosts({event:true})]))`)),Array(6).fill([1,2,3,4,5,6]));
console.log('PASS 35 drawable skins + 5 starter outfits, duplicate inventory, actual rolls, guarantee, stat updates and persistence');
