// Server-verified growth. Crafting is an account command: the server rolls the part, grade and set and the
// device plays back the receipt. A stored bag changes on a device only by removing items. The upload audit
// and the verified character are here too, so the server and the isolated tests read one set of formulas.
'use strict';

// Crafting rules -------------------------------------------------------------------------------------------
// A signed-in device crafts automatically in one request every nine seconds (the same pace as ten every three).
const AUTO_CRAFT={seconds:9,batch:30};
function craftGrade(state,random){
 const odds=forgeProb(state.forgeLevel);let draw=random()*100,last=0;
 for(let i=0;i<odds.length;i++){
  if(odds[i]<=0)continue;
  last=i;draw-=odds[i];if(draw<0)return i;
 }
 return last;
}
function craftBatchRule(state,input,random,now){
 const n=input.count;
 if(!Number.isInteger(n)||n<1||n>100||Object.keys(input).length!==1)throw Error('제작 횟수를 확인하세요');
 const room=Math.max(0,GEAR_CAPACITY-state.gear.length);
 if(!room)throw Error('장비 가방이 가득 찼습니다. 장비를 정리한 뒤 제작하세요');
 const count=Math.min(n,Math.floor(Number(state.ore)||0),room);
 if(!(count>0))throw Error('성운석이 부족합니다');
 const items=[];
 for(let i=0;i<count;i++){
  state.ore--;state.crafted++;
  const g={id:'g_'+now.toString(36)+'_'+state.crafted+'_'+i,p:1+Math.floor(random()*6),r:craftGrade(state,random),plus:0,set:rollCraftSet(random()),locked:false};
  items.push(obtainGear(g));addForgeExperience(state,1);
 }
 state.lastLoot=items;
 trackOrderEvent('crafted',count,state);
 state.daily.crafted=(state.daily.crafted||0)+count;state.weekly.crafted=(state.weekly.crafted||0)+count;
 // Missions count the items the server made (verifiedActivity in economy-rules.js).
 settleActivity(state,'crafted',count);
 return {kind:'craft',count,items};
}
function craftMasterworkRule(state,input,now){
 const i=input.masterwork,p=input.part,t=Number.isInteger(i)?MASTERWORKS[i]:null;
 if(!t||!Number.isInteger(p)||p<1||p>6||Object.keys(input).length!==2)throw Error('장비를 선택하세요');
 if(!masterworkUnlocked(i))throw Error('해금 조건을 달성하세요');
 if(state.gear.length>=GEAR_CAPACITY)throw Error('장비 가방에 빈칸이 필요합니다');
 if(Object.entries(t.cost).some(([key,amount])=>!(state[key]>=amount)))throw Error('제작 재료가 부족합니다');
 for(const [key,amount] of Object.entries(t.cost))state[key]-=amount;
 state.crafted++;
 const g={...masterworkSample(i,p),id:'mw_'+now.toString(36)+'_'+state.crafted};
 const discovered=!state.unlocked[g.p+'_'+g.r];
 state.gear.push(g);state.unlocked[g.p+'_'+g.r]=true;
 if(state.autoEquip&&gearValue(g)>gearValue(equippedItem(g.p)))state.equipped[g.p]=g.id;
 addForgeExperience(state,1);
 trackOrderEvent('crafted',1,state);
 state.daily.crafted=(state.daily.crafted||0)+1;state.weekly.crafted=(state.weekly.crafted||0)+1;
 settleActivity(state,'crafted');
 state.lastLoot=[{...g,salvaged:false,discovered}];
 return {kind:'craft',count:1,items:state.lastLoot};
}
function economyCraftRule(state,input,random,now){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('제작 요청을 확인하세요');
 // The gear helpers read the active record.
 const active=s;s=state;
 try{return Object.hasOwn(input,'masterwork')?craftMasterworkRule(state,input,now):craftBatchRule(state,input,random,now)}
 finally{s=active}
}
runEconomyRule=actionLayer('runEconomyRule','growth-commands',runEconomyRule,prev=>function(state,action,input,random,now,meta={}){
 return action==='craft'?economyCraftRule(state,input,random,now):prev(state,action,input,random,now,meta);
});

// Device play: a signed-in device asks the account server; local test play runs the same rule here.
let autoCraftAt=0,autoCraftBusy=false;
function autoCraftLabel(){return saveGuard.usesServer?.()?AUTO_CRAFT.seconds+'초마다 최대 '+AUTO_CRAFT.batch+'회':'3초마다 최대 10회'}
function craftInput(action){return action.kind==='masterwork'?{masterwork:action.i,part:action.p}:{count:action.n}}
function requestAutoCraft(){
 const now=Date.now();
 if(autoCraftBusy||now<autoCraftAt||!saveGuard.canTransact(true))return 0;
 const count=Math.min(AUTO_CRAFT.batch,Math.floor(s.ore),GEAR_CAPACITY-s.gear.length);
 if(!(count>=1))return 0;
 autoCraftAt=now+AUTO_CRAFT.seconds*1000;autoCraftBusy=true;
 const owner=s;
 void saveGuard.command('craft',{count},{},{quiet:true}).then(receipt=>{
  if(receipt&&s===owner)showDrawReceipt(receipt,false);
 }).catch(()=>{}).finally(()=>{autoCraftBusy=false});
 return count;
}
function forgeCraft(n,quiet=false){
 if(!Number.isFinite(n)||n<1)return 0;
 // A signed-in device crafts by hand through the result action (see runResultAction).
 if(saveGuard.usesServer?.())return quiet?requestAutoCraft():0;
 let receipt;
 try{receipt=economyCraftRule(s,{count:Math.min(100,Math.floor(n))},Math.random,Date.now())}
 catch(error){if(!quiet)notice(error.message);return 0}
 lastLoot=s.lastLoot;paint();save();
 if(!quiet){playSound('forge');openMenu('loot')}
 return receipt.count;
}
function craftMasterwork(i,p){
 const block=masterworkBlock(i,p);if(block){notice(block);return false}
 if(saveGuard.usesServer?.())return false;
 try{economyCraftRule(s,{masterwork:i,part:p},Math.random,Date.now())}
 catch(error){notice(error.message);return false}
 lastLoot=s.lastLoot;save();paint();openMenu('loot');playSound('forge');return true;
}

// Upload audit ---------------------------------------------------------------------------------------------
function growthSame(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&growthSame(a[key],b[key]));
}
// Skills are worn once each, and only when owned.
function wornSkills(slots,skills){
 const used=new Set();
 return Array.from({length:4},(_,i)=>{const k=slots?.[i];return Number.isInteger(k)&&k>=0&&skills?.[k]>0&&!used.has(k)&&used.add(k)?k:-1});
}
// s is the server's migration of the stored record and next the uploaded record, corrected in place.
// Crafting, the forge level and the collection change only through commands. The bag may lose items
// (dismantled or displayed) and lock them. Paid levels are returned as groups for the spend check (out).
function auditGrowth(next,facts,out){
 const trimmed=[],pace={};
 const put=(key,value)=>{if(!growthSame(next[key],value)){next[key]=structuredClone(value);trimmed.push(key)}};
 const list=value=>Array.isArray(value)?value.filter(g=>g&&typeof g==='object'):[];
 const owned=new Map();for(const g of s.gear)if(!owned.has(g.id))owned.set(g.id,g);
 const sent=new Map();for(const g of list(next.gear))if(owned.has(g.id)&&!sent.has(g.id))sent.set(g.id,g);
 // A device still running the previous version crafts by itself: its new items are not kept and their materials return.
 const unknown=list(next.gear).filter(g=>!owned.has(g.id));
 const refunds=Math.max(0,Math.min(unknown.length,Math.floor(Number(next.crafted)||0)-s.crafted));
 for(const g of unknown.slice(0,refunds)){
  const cost=masterworkDef(g)&&String(g.id).startsWith('mw_')?MASTERWORKS[g.masterwork].cost:{ore:1};
  for(const [key,amount] of Object.entries(cost))if(Number.isFinite(next[key]))next[key]+=amount;
 }
 const gear=[...owned.values()].filter(g=>sent.has(g.id)).map(g=>({...g,locked:sent.get(g.id).locked===true}));
 put('gear',gear);
 const parts=new Map(gear.map(g=>[g.id,g.p])),wants=recordMap(next.equipped),worn={};
 for(const p of new Set([...Object.keys(wants),...Object.keys(s.equipped)])){
  if(!(+p>0))continue;
  if(parts.get(wants[p])===+p)worn[p]=wants[p];
  else if(parts.get(s.equipped[p])===+p)worn[p]=s.equipped[p];
 }
 put('equipped',worn);
 for(const key of ['crafted','forgeLevel','forgeExp','forgeBoosts','unlocked','legacyShowcasePower','masterworkVersion'])put(key,s[key]);
 // The showcase rises only by items that left the bag, one of each kind (see registerShowcase).
 const entries={...s.showcaseEntries},points=[...s.showcase],claimed=recordMap(next.showcaseEntries),showcased=[];
 for(const g of s.gear){
  const key=showcaseKey(g);
  if(sent.has(g.id)||!(g.p>0)||entries[key]||claimed[key]!==true||points[g.p]>=SHOWCASE_CAP)continue;
  points[g.p]+=Math.min(g.r+1,SHOWCASE_CAP-points[g.p]);entries[key]=true;showcased.push(g.id);
 }
 put('showcase',points.map((most,p)=>Math.max(s.showcase[p],Math.min(most,Math.floor(Number(next.showcase?.[p])||0)))));
 put('showcaseEntries',entries);
 // Slot levels are bought with gold and stones.
 const levels=Array.isArray(next.gearSlotLevels)?next.gearSlotLevels:[];
 const slots=out.slots={ok:levels.length===s.gearSlotLevels.length,spend:{},revert:[{path:['gearSlotLevels'],value:[...s.gearSlotLevels]}]};
 s.gearSlotLevels.forEach((from,p)=>{
  const to=levels[p];
  if(!Number.isInteger(to)||to<from||to>15||!p&&to){slots.ok=false;return}
  for(let level=from;level<to;level++)for(const [key,amount] of Object.entries(slotUpgradeCost(level)))slots.spend[key]=(slots.spend[key]||0)+amount;
 });
 // Weapon runes are bought with that weapon's mastery. Mastery comes from kills with the weapon in hand
 // (five for a boss, which the last stage repeats), cleared dungeons, the boss rush and time away.
 const far=Math.max(1,Math.min(CAMPAIGN_LIMIT,Math.floor(Number(s.maxStage)||1)+20));
 const kills=far>=CAMPAIGN_LIMIT?26500*5:12000*1.5; // the kill cadence of progressPace
 const mastery={hourly:kills+60,hold:kills*2+8200};
 for(const job of Object.keys(WEAPON_NAMES)){
  const from=s.weapons[job],to=recordMap(recordMap(next.weapons)[job]),runes=recordMap(to.runes),resource='weaponXp.'+job;
  const row=out['runes.'+job]={ok:Object.keys(runes).every(key=>Object.hasOwn(WEAPON_ELEMENTS,key)),spend:{},revert:[{path:['weapons',job,'runes'],value:{...from.runes}}]};
  let rank=weaponRank(from),cost=0;
  for(const key of Object.keys(WEAPON_ELEMENTS)){
   const a=from.runes[key],b=runes[key];
   if(!Number.isInteger(b)||b<a||b>5){row.ok=false;continue}
   for(let n=a;n<b;n++)cost+=WEAPON_RANK_XP[rank++]||0;
  }
  if(cost)row.spend[resource]=cost;
  // The weapon in hand is the stored class's, or the class the upload plays (a first record, a class change).
  pace[resource]={path:['weapons',job,'xp'],had:from.xp,most:2000000,...(job===s.classId||job===next.classId?mastery:{hourly:0,hold:0})};
 }
 if(Array.isArray(next.slots)){
  const clean=wornSkills(next.slots,recordMap(next.skills));
  if(!growthSame(clean,next.slots)){next.slots=clean;trimmed.push('slots')}
 }
 // Guild bonuses follow the guild level the server holds.
 const guild=Number.isInteger(facts?.guildLevel)&&facts.guildLevel>0?facts.guildLevel:0;
 if((Number(next.guildLevel)||0)!==guild||next.guildLevel!=null&&next.guildLevel!==guild){next.guildLevel=guild;trimmed.push('guildLevel')}
 return {trimmed,pace,showcased,highest:Math.floor(Number(s.highestGearPlus)||0),
  stage:{cleared:Math.floor(Number(s.campaignCleared)||0),top:Math.floor(Number(s.maxStage)||1),completed:s.campaignCompleted===true,limit:CAMPAIGN_LIMIT,
   relics:[...s.relics],pets:{...s.pets}}};
}
// Relic and companion levels stop at the cap of the difficulties the server accepts as cleared. The spend check
// reads the cap from the upload's own clears; when the stage check lowers those clears, a level above the cap
// returns to the stored level (or the cap) together with its price.
function capLevels(next,stored){
 const cap=difficultyLevelCap(next),trimmed=[];
 const lower=(levels,had,purse,price,name)=>{
  if(!levels||typeof levels!=='object')return;
  for(const [key,level] of Object.entries(levels)){
   const keep=Math.max(cap,Math.floor(Number(had?.[key])||0));
   if(!Number.isInteger(level)||level<=keep)continue;
   let refund=0;for(let at=keep;at<level;at++)refund+=price(Number(key),at);
   levels[key]=keep;if(Number.isFinite(next[purse]))next[purse]+=refund;
   if(!trimmed.includes(name))trimmed.push(name);
  }
 };
 lower(next.relics,stored?.relics,'relicShards',(i,level)=>5+level*2,'spend.relics');
 lower(next.pets,stored?.pets,'petShards',(i,level)=>level<1?0:petCost(i,level),'spend.pets');
 return {relics:next.relics,pets:next.pets,relicShards:next.relicShards,petShards:next.petShards,trimmed};
}

// The verified character -----------------------------------------------------------------------------------
// Every server replay (tower, boss rush, world boss, arena, rankings) reads a save through this: the game's own
// migration, the guild level the server holds, no carried combat boosts and each owned skill worn once.
function verifiedCharacter(raw,guildLevel){return verifiedRead(migrate(raw),guildLevel)}
// The same of a record that has just been read through the migration (a: the migrated record, changed in place).
function verifiedRead(a,guildLevel){
 if(Number.isInteger(guildLevel))a.guildLevel=Math.max(0,guildLevel);
 a.tactics.buffs={};a.tactics.ready={};a.tactics.classReadyAt=0;a.tactics.encounter=null;
 a.slots=wornSkills(a.slots,a.skills);
 if(!(a.pets?.[a.activePet]>0))a.activePet=-1;
 return a;
}
// The damage per second of the active record. With ideal, the best of its own gear, skill sets and companions,
// so a loadout changed after a win never counts against the stage it cleared.
function damageRate(ideal){
 let top=combatPower();
 if(!ideal)return Math.max(1,top);
 const sets=[s.slots,...Array.from({length:PRESET_COUNT},(_,i)=>presetSlots(i))].map(slots=>wornSkills(slots,s.skills));
 const pets=[s.activePet,...Object.keys(s.pets||{}).map(Number).filter(i=>s.pets[i]>0)];
 const rate=()=>{
  let best=0,chosen=s.slots;
  for(const slots of sets){s.slots=slots;const power=combatPower();if(power>best){best=power;chosen=slots}}
  s.slots=chosen;
  for(const pet of pets){s.activePet=pet;best=Math.max(best,combatPower())}
  return best;
 };
 top=Math.max(top,rate());
 for(let p=1;p<PARTS.length;p++){
  const best=s.gear.filter(g=>g.p===p).reduce((a,g)=>!a||gearValue(g)>gearValue(a)?g:a,null);
  if(best)s.equipped[p]=best.id;
 }
 return Math.max(1,top,rate());
}
// The last stage from..to that the active record's damage reaches: one enemy within limits.stage seconds,
// a stage boss within limits.boss.
function stageReach(from,to,limits,ideal){
 const dps=damageRate(ideal),keep=s.stage;
 let reach=Math.max(0,Math.floor(Number(from)||0));
 const last=Math.min(CAMPAIGN_LIMIT,Math.floor(Number(to)||0));
 for(let n=reach+1;n<=last;n++){
  s.stage=n;
  if(maxHp()/dps>(stageBossActive()?limits.boss:limits.stage))break;
  reach=n;
 }
 s.stage=keep;
 return {reach,limit:CAMPAIGN_LIMIT,power:dps};
}
// The world boss damage the active record reaches by itself: automatic thirty-second fights with its
// world boss set and with the set it wears.
function worldCeiling(){
 let best=0;
 const fight=()=>{for(let i=0;i<3;i++)best=Math.max(best,worldBoss.autoTrial(worldBoss.captureForTrial(wornSkills(s.slots,s.skills))))};
 fight();withContentLoadout('worldBoss',fight);
 return {damage:Math.round(best)};
}
