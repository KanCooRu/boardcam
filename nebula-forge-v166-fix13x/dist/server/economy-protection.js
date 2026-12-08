import {rankedAction} from './rank-simulation.js';
import {limitUpload} from './progress-limits.js';
import {leanRules,leanAnswer} from './rule-cache.js';

const jobs=['warrior','shadow','paladin','mage','archer'];
const protectedWeapon=['plus','peakPlus','inheritedPlus','grade','legacyAttack'];
const object=value=>value&&typeof value==='object'?value:{};
const sorted=value=>Array.isArray(value)?value.map(sorted):value&&typeof value==='object'?
 Object.fromEntries(Object.keys(value).sort().map(key=>[key,sorted(value[key])])):value;
const equal=(a,b)=>JSON.stringify(sorted(a))===JSON.stringify(sorted(b));
const inventoryIds=values=>Object.keys(object(values)).filter(key=>values[key]>0).sort();
function protectedState(game){
 const events={};
 for(const [id,event] of Object.entries(object(game.costumeEvents))){
  const classes={};
  for(const job of jobs){
   const row=event?.classes?.[job];
   if(row?.owned||row?.pity||row?.rolls)classes[job]=[row.owned??false,row.pity??0,row.rolls??0];
  }
  if(event?.rolls||event?.missions?.spent||Object.keys(classes).length)
   events[id]={rolls:event.rolls??0,spent:event.missions?.spent??0,classes};
 }
 return {gems:game.gems??0,guards:game.forgeGuards??0,debris:game.forgeDebris??0,peak:game.trialPeak??0,tries:game.forgeManualTries??0,
  rolls:game.rolls??0,normal:game.normalCostumeRolls??0,royal:game.royalTitlePity??0,
  free:game.lastFreeSkillDay??null,royalTitle:game.titlesOwned?.['roulette-fate']??false,trialTitle:game.titlesOwned?.['trial-conqueror']??false,
  classId:game.classId??null,classChangedAt:game.classChangedAt||0,legacyCostume:game.costumeLegacyFloor??0,newbieGift:game.eventClaims?.newbieGift6??null,
  events,skills:inventoryIds(game.skills),pets:inventoryIds(game.pets),
  costumes:Array.isArray(game.costumes)?[...game.costumes].sort((a,b)=>a-b):[],
  weapons:jobs.map(job=>{
   const w=game.weapons?.[job]||{};
   return [...protectedWeapon.map(key=>w[key]??0),w.basic??false,w.master??false];
  })
 };
}
// Daily admission stock belongs to the UTC day used by onlineState. Permit the
// browser's real rollover while preventing a fabricated date from restoring stock.
function dayCounterValid(oldDay,day,oldCounts,counts,today){
 const active=map=>Object.fromEntries(Object.entries(object(map)).filter(([,v])=>v!==0));
 const old=active(oldCounts),next=active(counts);
 if(day===oldDay)return equal(old,next);
 if(oldDay===today&&Object.keys(old).length)return false;
 return Object.keys(next).length===0;
}
function sameEconomy(before,after,now){
 const expected=protectedState(before),actual=protectedState(after);
 if(expected.classId===null&&jobs.includes(actual.classId)){
  const i=jobs.indexOf(actual.classId);
  expected.classId=actual.classId;
  expected.skills=[...new Set([...expected.skills,String(i*4)])].sort();
  expected.costumes=[...new Set([...expected.costumes,i*6])].sort((a,b)=>a-b);
 }
 if(!equal(expected,actual))return false;
 for(const [list,max] of [['skills',100],['pets',50]]){
  if(!equal(before[list],after[list])&&Object.values(object(after[list])).some(level=>level!=null&&
   (!Number.isInteger(level)||level<0||level>max)))return false;
 }
 // Limited roulette coins: the missions a season marks paid are settled by the server ('wheelMission').
 const marked=game=>Object.fromEntries(Object.entries(object(game.costumeEvents)).map(([id,event])=>
  [id,[...new Set(Array.isArray(event?.missions?.claimed)?event.missions.claimed:[])].map(String).sort()]));
 if(!equal(marked(before),marked(after))){
  const coins=state=>rankedAction({state},{action:'economyWheelCoins'},now);
  if(!equal(coins(before),coins(after)))return false;
 }
 if(!equal(before.skinUpgrades,after.skinUpgrades)||!equal(before.skinCopies,after.skinCopies)){
  const quantity=state=>rankedAction({state},{action:'economySkinInventory'},now);
  const newCopies=quantity(after);
  if(!newCopies||!equal(quantity(before),newCopies))return false;
 }
 if(before.weaponVersion===1&&after.weaponVersion!==1||before.rouletteVersion>=4&&after.rouletteVersion!==before.rouletteVersion)return false;
 const day=new Date(now).toISOString().slice(0,10),gameDay=new Date(now+9*3600000).toISOString().slice(0,10);
 const oldShop=before.onlineTest,newShop=after.onlineTest;
 return dayCounterValid(oldShop?.day,newShop?.day,oldShop?.daily?.diamondPassPurchases,newShop?.daily?.diamondPassPurchases,day)&&
  dayCounterValid(before.day,after.day,{fast:before.daily?.fastBattle??0},{fast:after.daily?.fastBattle??0},gameDay);
}
// Settings a replaced first upload may keep. Everything else restarts from the server's new game.
const profileKeys={nickname:value=>typeof value==='string'&&value.length<=24,
 sound:value=>typeof value==='boolean',music:value=>typeof value==='boolean',effects:value=>typeof value==='boolean',
 haptics:value=>typeof value==='boolean',powerSaving:value=>typeof value==='boolean',
 soundVolume:value=>Number.isInteger(value)&&value>=0&&value<=100,musicVolume:value=>Number.isInteger(value)&&value>=0&&value<=100};
// A new game has fought no world boss and holds no run waiting for its reward. A first record that says otherwise
// would become the account's reward ledger (worldLegacy in initializeEconomyClaims), so it starts again as well.
function earnedElsewhere(state){
 const positive=value=>Number.isFinite(value)?value>0:value!==undefined&&value!==null&&value!==0&&value!==false;
 const filled=value=>!!value&&typeof value==='object'&&Object.keys(value).length>0;
 const online=object(state.onlineTest),daily=object(online.daily);
 return positive(daily.raid)||positive(daily.raidDamage)||positive(daily.bossMax)||positive(daily.legacyBossCleared)||filled(daily.raidClaimed)||filled(daily.raidLoot)||
  filled(online.lastRaidResult)||online.lastResult?.kind==='raid'||positive(online.raidBest)||positive(online.raidLastCleared)||
  Object.values(object(state.pendingEconomyRuns)).some(filled);
}
function firstUpload(proposed,data,now){
 // An account's first record is compared with the server's own new game. A device
 // file with purchased or drawn goods the server never issued starts again instead.
 const fresh=rankedAction(null,{action:'economyStarter'},now);
 const carriedLedger=Object.hasOwn(proposed,'economyClaims');
 delete proposed.economyClaims;
 if(sameEconomy(fresh,proposed,now)&&!earnedElsewhere(proposed))return {data:carriedLedger?JSON.stringify(proposed):data,before:fresh,proposed};
 const profile={};
 for(const [key,valid] of Object.entries(profileKeys))if(valid(proposed[key]))profile[key]=proposed[key];
 const restart=rankedAction(null,{action:'economyStarter',job:jobs.includes(proposed.classId)?proposed.classId:null,profile},now);
 return {data:JSON.stringify(restart),before:restart,proposed:restart};
}
// An upload is checked, and stored, in the form the game's own migration leaves alone (canonicalUpload in
// tools/rank-simulation/run.js). An honest device uploads exactly that form. A record whose guarded values the
// migration would change (a removed version marker, a legacy field, a stage above the best stage) is replaced by
// its migrated form before any check, so no later read derives a value that was never checked.
// A record the migration cannot read is refused (UNREADABLE).
export const UNREADABLE='unreadable_record';
function canonical(data,now){
 let read;
 try{read=rankedAction({state:JSON.parse(data)},{action:'canonicalUpload'},now)}
 catch(error){throw Object.assign(Error('The upload cannot be read by the game rules.'),{code:UNREADABLE})}
 // Today's game never uploads such a record; a tab still open on an earlier version, or an edited record, does.
 if(read.drift.length)console.error('[limits] upload read through the migration:',read.drift.slice(0,12).join(','));
 return {proposed:read.state,data:read.drift.length?JSON.stringify(read.state):data,drift:read.drift};
}
function inspectUpload(existing,sent,now){
 const {proposed,data,drift}=canonical(sent,now);
 const checked=inspectRead(existing,proposed,data,now);
 // passed: the upload exactly as it was sent, when the reading found nothing in it to change (see limitedUpload).
 return checked&&{...checked,passed:drift.length?undefined:sent};
}
function inspectRead(existing,proposed,data,now){
 if(!existing)return firstUpload(proposed,data,now);
 let before=JSON.parse(existing.data);
 // Compare a legitimately upgraded device with the server's own migration of
 // the previous record. A caller cannot inject equipment into the migration.
 if((before.weaponVersion!==1&&proposed.weaponVersion===1)||(before.rouletteVersion!==4&&proposed.rouletteVersion===4))
  before=rankedAction({state:before},{action:'economyMigrate'},now);
 if(before.eventClaims?.newbieGift6===true&&proposed.eventClaims?.newbieGift6!==true)
  before=rankedAction({state:before},{action:'economyLegacyGift'},now);
 if((proposed.titleId==='trial-conqueror'||proposed.title==='탑의 정복자')&&!before.titlesOwned?.['trial-conqueror'])return null;
 if(!sameEconomy(before,proposed,now))return null;
 if(Object.hasOwn(proposed,'economyClaims')&&!equal(before.economyClaims,proposed.economyClaims))return null;
 if(before.economyClaims){
  if(Object.hasOwn(proposed,'economyClaims'))return {data,before,proposed};
  proposed.economyClaims=before.economyClaims;
 }else{
  // Keep legacy wire snapshots byte-exact until an economic progress boundary
  // moves. In particular, snapshot the old level before the client advances it.
  const flags=['level','quest','towerFloor','attendance','lastAttendance','mailClaimed','redeemedRewardCodes',
   'discoveryClaimed','achievements','eventClaims','passClaimed','monthlyAttendance','onlineTest','weekly','guidance','mailbox','adventureOrders','season','nightmareTour','daily','day'];
  if(flags.every(key=>equal(before[key],proposed[key])))return {data,before,proposed};
  proposed.economyClaims=rankedAction({state:before},{action:'economyBaseline'},now);
 }
 return {data:JSON.stringify(proposed),before,proposed};
}
// A snapshot from the retired backup store is promoted to an account's first record under the same rule as a
// first upload: goods the server never issued start again. Returns the record to store.
export function promotedSnapshot(snapshot,now){
 let proposed=null,data=snapshot;
 // Read like an upload: an old snapshot is stored in the form today's game loads it.
 try{const parsed=JSON.parse(snapshot);if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))({proposed,data}=canonical(snapshot,now))}catch{proposed=null}
 if(!proposed){proposed={};data=snapshot}
 return firstUpload(proposed,data,now).data;
}
// Returns the record to store, or null when the upload changes a value only the server issues.
export function protectedUpload(existing,data,now){
 return inspectUpload(existing,data,now)?.data??null;
}
// One warning per account and hour when the server trimmed its upload (review 3, O-01): an operator can see that
// players are being trimmed, and which values, without a line per save. The memory is bounded: when more accounts
// than TRIM_NOTE_OWNERS are trimmed within the hour, the ones noted longest ago are forgotten first.
export const TRIM_NOTE_MS=3600000,TRIM_NOTE_OWNERS=5000;
const trimNotes=new Map();
export function noteTrimmed(owner,trimmed,now=Date.now()){
 if(!Array.isArray(trimmed)||!trimmed.length)return false;
 const key=String(owner),last=trimNotes.get(key);
 if(last!==undefined&&now>=last&&now-last<TRIM_NOTE_MS)return false;
 trimNotes.delete(key);trimNotes.set(key,now);
 for(const old of trimNotes.keys()){if(trimNotes.size<=TRIM_NOTE_OWNERS)break;trimNotes.delete(old)}
 const fields=[...new Set(trimmed.map(String))];
 console.error('[limits] upload trimmed: '+fields.slice(0,24).join(',')+(fields.length>24?',+'+(fields.length-24):'')+' (owner '+key.replace(/[^\x21-\x7e]/g,'?').slice(0,80)+')');
 return true;
}
export const trimNoteCount=()=>trimNotes.size;
// The same check, followed by the allowances for values ordinary play raises on the device.
// Fails closed: without stored allowances, or when they cannot be computed, nothing is stored.
export function limitedUpload(existing,data,now,limits){
 if(!limits?.stored)throw Error('Upload allowances are unavailable.');
 return leanAnswer('upload',()=>leanRules()?leanUpload(existing,data,now,limits):limitedUploadOnce(existing,data,now,limits));
}
function limitedUploadOnce(existing,data,now,limits){
 const checked=inspectUpload(existing,data,now);
 return checked&&limitInspected(existing,checked,now,limits,null);
}
// The same checks in the same order, with the first reading of the upload and its first review made by one rule
// call (uploadCheck): the server's own checks run between the two, inside that call.
function leanUpload(existing,sent,now,limits){
 let entered=false;
 try{
  return rankedAction({state:JSON.parse(sent)},{action:'uploadCheck',lean:true,proceed(read,review){
   entered=true;
   if(read.drift.length)console.error('[limits] upload read through the migration:',read.drift.slice(0,12).join(','));
   const inspected=inspectRead(existing,read.state,read.drift.length?JSON.stringify(read.state):sent,now);
   if(!inspected)return null;
   const passed=read.drift.length?undefined:sent;
   return limitInspected(existing,{...inspected,passed},now,limits,{run:review,sent:passed});
  }},now);
 }catch(error){
  // As in canonical(): a record the migration cannot read is refused. Anything thrown later is not that.
  if(!entered)throw Object.assign(Error('The upload cannot be read by the game rules.'),{code:UNREADABLE});
  throw error;
 }
}
function limitInspected(existing,checked,now,limits,first){
 const limited=limitUpload(checked.before,checked.proposed,limits.memory,existing?.updatedAt,now,!!existing,{guildLevel:limits.guildLevel},first);
 if(!limited)return null;
 const {trimmed,memory}=limited;
 // What is stored is again a record the migration leaves alone: no trim may leave it a value to derive.
 // (Only the guarded values are compared here: the record's shape was settled before the checks ran.)
 // When the first reading found nothing to change, no check trimmed anything and the record is still, byte for byte,
 // the upload that reading passed, the same question at the same moment has the same answer: it is not asked twice.
 const unchanged=leanRules()&&checked.passed!==undefined&&!trimmed.length&&JSON.stringify(checked.proposed)===checked.passed;
 if(!unchanged){
  const settled=rankedAction({state:checked.proposed},{action:'canonicalUpload',shape:false},now);
  if(settled.drift.length){console.error('[limits] trimmed record refused, not canonical:',settled.drift.join(','));return null}
 }
 return {data:trimmed.length?JSON.stringify(checked.proposed):checked.data,memory,trimmed};
}
