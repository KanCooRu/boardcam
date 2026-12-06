import {rankedAction} from './rank-simulation.js';
import {guildLevel} from './guild.js';
import {leanRules} from './rule-cache.js';

// The character the server trusts is the stored save read through the game's own rules (verifiedCharacter in
// web/game/growth-commands.js): migrated, with the guild level the server holds, no carried combat boosts and a
// clean loadout. The upload audit keeps that save's growth verified; these helpers read it for the replays.
const professions=new Set(['warrior','shadow','paladin','mage','archer']);
export async function serverGuildLevel(db,owner){
 const guild=await db.prepare('SELECT g.xp FROM chat_members m JOIN chat_guilds g ON g.guild_key=m.guild_key WHERE m.owner=?').bind(owner).first();
 return guild?guildLevel(guild.xp):0;
}
// The verified character of an account, or null while it has no save with a chosen class.
export async function verifiedSave(db,owner,now=Date.now()){
 const row=await db.prepare('SELECT data FROM player_saves WHERE owner=?').bind(owner).first();
 let save;try{save=JSON.parse(row?.data)}catch{return null}
 if(!save||typeof save!=='object'||save.testOnly||!professions.has(save.classId))return null;
 const sheet=rankedAction({state:save},{action:'power',verify:true,guildLevel:await serverGuildLevel(db,owner)},now);
 return {state:sheet.state,power:sheet.power,job:save.classId};
}
// World boss rewards count the damage of a certified run, or what the server's own automatic fights with the
// verified character reach. Skilled play beats the automatic fight, so its damage counts twice.
const WORLD_AUTO_MARGIN=2;
export function worldDamageCeiling(state,level,now){
 if(!professions.has(state?.classId))return 0;
 const damage=rankedAction({state,seed:1},{action:'worldCeiling',guildLevel:level},now).damage;
 return Number.isFinite(damage)&&damage>0?Math.floor(damage*WORLD_AUTO_MARGIN):0;
}
// Stage progress on a save counts as far as the verified character's damage reaches: one enemy within 270
// seconds, a stage boss within 90 (its fight lasts 30). Rankings use the stricter 90 and 60 with a real replay
// (rank-records.js); the wider reach here only keeps an honest upload from ever losing a cleared stage.
const SAVE_REACH={stage:270,boss:90};
const count=value=>Number.isFinite(value)?Math.max(0,Math.floor(value)):0;
// wanted: the clears the upload asked for, before the pace allowance lowered them.
export function sealStages(proposed,stored,level,now,wanted=proposed.campaignCleared){
 const trimmed=[],claimed=count(proposed.campaignCleared),wants=count(proposed.maxStage);
 if(claimed>stored.cleared||wants>Math.max(stored.top,stored.cleared+1)){
  const {reach}=rankedAction({state:proposed},{action:'stageReach',from:stored.cleared,to:Math.max(claimed,wants-1),
   limits:SAVE_REACH,ideal:true,guildLevel:level,...(leanRules()?{lean:true}:{})},now);
  const cleared=Math.max(stored.cleared,reach),top=Math.max(stored.top,cleared+1);
  if(claimed>cleared){proposed.campaignCleared=cleared;trimmed.push('campaignCleared')}
  if(wants>top){
   proposed.maxStage=top;trimmed.push('maxStage');
   if(Number.isFinite(proposed.stage)&&proposed.stage>top)proposed.stage=top;
  }
 }
 // The current stage is never ahead of the best stage, and the best stage never more than one past the clears:
 // the game's migration reads either as progress (normalizeCampaign), so neither is stored.
 const best=Math.max(1,count(proposed.maxStage));
 if(count(proposed.campaignCleared)<best-1&&best>Math.max(stored.top,count(proposed.campaignCleared)+1)){
  proposed.maxStage=Math.max(stored.top,count(proposed.campaignCleared)+1);trimmed.push('maxStage');
 }
 if(Number.isFinite(proposed.stage)&&proposed.stage>Math.max(1,count(proposed.maxStage))){proposed.stage=Math.max(1,count(proposed.maxStage));trimmed.push('stage')}
 if(proposed.campaignCompleted===true&&!stored.completed&&count(proposed.campaignCleared)<stored.limit){
  proposed.campaignCompleted=false;trimmed.push('campaignCompleted');
 }
 // Relic and companion levels were priced with the cap of the clears the upload claimed. Clears that were not
 // kept (by the pace or by the check above) do not open levels.
 if(count(proposed.campaignCleared)<count(wanted)){
  const capped=rankedAction({state:proposed},{action:'capLevels',stored},now);
  if(capped.trimmed.length){
   Object.assign(proposed,{relics:capped.relics,pets:capped.pets,relicShards:capped.relicShards,petShards:capped.petShards});
   trimmed.push(...capped.trimmed);
  }
 }
 return trimmed;
}
