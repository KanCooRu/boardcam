// Rankings follow the stored adventure: a saved stage counts once the saved character wins it on the server.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {adoptAdventureRecord,campaignEnd} from '../dist/server/rank-records.js';
import {rankedAction} from '../dist/server/rank-simulation.js';

const sql=new DatabaseSync(':memory:'),dir=new URL('../drizzle/',import.meta.url);
for(const f of readdirSync(dir).filter(n=>n.endsWith('.sql')).sort())sql.exec(readFileSync(new URL(f,dir),'utf8'));
const db={prepare(q){const s=sql.prepare(q);return {bind(...args){return {first:()=>s.get(...args),run:()=>s.run(...args),all:()=>({results:s.all(...args)})}}}}};
const row=owner=>sql.prepare('SELECT stage,power,current_power FROM ranked_progress WHERE owner=?').get(owner);
let now=Date.UTC(2026,10,27);

// A real character: the starter kit, then the same game played forward on the server for a few stages.
function played(job,stages){
 let state=rankedAction(null,{action:'economyStarter',job},now);
 for(let target=1;target<=stages;target++){
  const fight=rankedAction({state},{action:'fight',mode:'stage',target},now);
  assert.equal(fight.won,true,'the starter '+job+' clears stage '+target);
  state=fight.state;
 }
 return state;
}

sql.prepare('INSERT INTO nicknames VALUES(?,?,?)').run('honest','정직한기사','정직한기사');
sql.prepare('INSERT INTO nicknames VALUES(?,?,?)').run('forger','조작한기사','조작한기사');
sql.prepare('INSERT INTO nicknames VALUES(?,?,?)').run('unnamed-pal','x','x');
sql.prepare('DELETE FROM nicknames WHERE owner=?').run('unnamed-pal');

const honest=played('warrior',3);
assert.equal(honest.campaignCleared,3);
let started=performance.now();
const first=await adoptAdventureRecord(db,'honest',JSON.stringify(honest),now);
const cost=performance.now()-started;
assert.deepEqual({stage:first.stage},{stage:3});
assert.equal(row('honest').stage,3,'the ranking takes the stage the adventure cleared');
assert(row('honest').power>0&&row('honest').current_power===row('honest').power);
console.log('PASS a stored save registers the player and its cleared stage enters the ranking ('+cost.toFixed(0)+' ms)');

// The same player is not replayed again at once: a character in its first few hundred stages after 5 minutes,
// any other after 30.
const later=played('warrior',5);
assert.equal(await adoptAdventureRecord(db,'honest',JSON.stringify(later),now+4*60000),null);
assert.equal(row('honest').stage,3);
assert.equal((await adoptAdventureRecord(db,'honest',JSON.stringify(later),now+5*60000)).stage,5);
const grown={...later,maxStage:Math.max(300,Number(later.maxStage)||0)};
assert.equal(await adoptAdventureRecord(db,'honest',JSON.stringify(grown),now+9*60000),null);
assert.notEqual(await adoptAdventureRecord(db,'honest',JSON.stringify(grown),now+10*60000),null);
assert.equal(await adoptAdventureRecord(db,'honest',JSON.stringify(grown),now+39*60000),null,'a grown waits 30 minutes');
assert.notEqual(await adoptAdventureRecord(db,'honest',JSON.stringify(grown),now+40*60000),null);
assert.equal(row('honest').stage,5);
console.log('PASS one replay a minute per player; the next save after that moves the ranking on');

// An edited save claiming a far stage with a starter character is held to what its power can reach.
const forged=played('mage',1);forged.campaignCleared=900;forged.maxStage=901;forged.stage=901;
const refused=await adoptAdventureRecord(db,'forger',JSON.stringify(forged),now);
assert(refused.stage<30,'a starter character cannot reach far stages ('+refused.stage+')');
assert.equal(row('forger').stage,refused.stage);
console.log('PASS a save claiming a stage its character cannot reach is held to its power ('+refused.stage+')');

// Lower progress never lowers the board; test saves and players without a name are ignored.
const back=played('warrior',2);
await adoptAdventureRecord(db,'honest',JSON.stringify(back),now+60*60000);
assert.equal(row('honest').stage,5);
assert.equal(await adoptAdventureRecord(db,'unnamed-pal',JSON.stringify(honest),now),null);
assert.equal(await adoptAdventureRecord(db,'forger',JSON.stringify({...honest,testOnly:true}),now+999999),null);
assert.equal(await adoptAdventureRecord(db,'forger','not json',now+2999999),null);
console.log('PASS the best stage is kept; test saves, unnamed players and broken data are ignored');

// A top stage the replay loses still lets a slightly lower, winnable stage count.
sql.prepare('INSERT INTO nicknames VALUES(?,?,?)').run('wall','벽앞의기사','벽앞의기사');
let wall=rankedAction(null,{action:'economyStarter',job:'archer'},now),reached=0;
for(let target=1;target<=60;target++){
 const fight=rankedAction({state:structuredClone(wall)},{action:'fight',mode:'stage',target},now);
 if(!fight.won)break;wall=fight.state;reached=target;
}
assert(reached>=2&&reached<60,'the starter archer meets a wall before stage 60 (reached '+reached+')');
// The stage the adventure cleared counts at once: the replay is of the stage below it, which the player has outgrown.
const claim={...structuredClone(wall),campaignCleared:reached,maxStage:reached+1,stage:reached+1};
assert.equal((await adoptAdventureRecord(db,'wall',JSON.stringify(claim),now)).stage,reached);
console.log('PASS the cleared stage counts at once ('+reached+')');
// A claim past the wall gains at most one stage over what the character can win.
sql.prepare('INSERT INTO nicknames VALUES(?,?,?)').run('wall3','벽너머기사','벽너머기사');
const past=(await adoptAdventureRecord(db,'wall3',JSON.stringify({...structuredClone(wall),campaignCleared:reached+6,maxStage:reached+7,stage:reached+7}),now)).stage;
assert(past<=reached+1,'a claim six stages past the wall gains at most one ('+past+')');
console.log('PASS a claim past the wall gains at most one stage ('+past+' for a wall at '+reached+')');
// A realistic player: the stage it cleared counts; a claim far beyond its power stops where its damage runs out.
sql.prepare('INSERT INTO nicknames VALUES(?,?,?)').run('real','실전기사','실전기사');
const real=JSON.parse(readFileSync(new URL('./evidence/player-stage53.json',import.meta.url),'utf8'));
assert.equal((await adoptAdventureRecord(db,'real',JSON.stringify(real),now)).stage,real.campaignCleared);
sql.prepare('INSERT INTO nicknames VALUES(?,?,?)').run('real2','부풀린기사','부풀린기사');
const inflated=(await adoptAdventureRecord(db,'real2',JSON.stringify({...real,campaignCleared:120,maxStage:121,stage:121}),now)).stage;
assert(inflated<=real.campaignCleared+1,'an inflated claim never ranks above the real reach ('+inflated+')');
console.log('PASS the evidence player ranks its cleared stage '+real.campaignCleared+'; an inflated claim of 120 gets '+inflated);


// Ten difficulties: the board follows the campaign to stage 3,000. A finished version 9 save (Nightmare 300,
// grown with every currency at 100,000) claims Hell, Eternal and then Celestial stages; each counts once its replay wins.
assert.equal(campaignEnd(),3000,'the server reads the last stage from the game rules');
sql.prepare('INSERT INTO nicknames VALUES(?,?,?)').run('late','후반기사','후반기사');
const veteran=JSON.parse(readFileSync(new URL('./evidence/player-stage1200-v9.json',import.meta.url),'utf8'));
assert.equal((await adoptAdventureRecord(db,'late',JSON.stringify(veteran),now)).stage,1200);
const hell={...structuredClone(veteran),campaignCleared:1500,maxStage:1501,stage:1501};
assert.equal((await adoptAdventureRecord(db,'late',JSON.stringify(hell),now+31*60000)).stage,1500);
// Late stages need a later build: the same knight with every constellation star engraved (300).
const lateBuild={...structuredClone(veteran),constellation:300,constellationStars:Array(15).fill(20)};
const eternal={...structuredClone(lateBuild),campaignCleared:2700,maxStage:2701,stage:2701};
assert.equal((await adoptAdventureRecord(db,'late',JSON.stringify(eternal),now+62*60000)).stage,2700);
// Past the old 2,700 check of the ranking table (drizzle 0019 moves it to 3,000).
const celestial={...structuredClone(lateBuild),campaignCleared:3000,maxStage:3000,stage:3000,campaignCompleted:true};
// What the replay wins past the old 2,700 check must be stored.
const celestialStage=(await adoptAdventureRecord(db,'late',JSON.stringify(celestial),now+93*60000)).stage;
assert(celestialStage>2700&&celestialStage<=3000,'Celestial stage '+celestialStage);
assert.equal(row('late').stage,celestialStage);
const beyond={...structuredClone(lateBuild),campaignCleared:9999,maxStage:9999,stage:9999};
assert.equal((await adoptAdventureRecord(db,'late',JSON.stringify(beyond),now+124*60000)).stage<=3000,true,'nothing ranks past the last stage');
console.log('PASS rankings accept the new difficulties up to stage 3,000 and no further');
// The save allowance lets the same player carry on into Hell: thirty new stages in one upload are kept as played.
{
 const {limitUpload}=await import('../dist/server/progress-limits.js');
 const before=rankedAction({state:structuredClone(veteran)},{action:'economyMigrate'},now);
 assert.equal(before.maxStage,1201,'a finished Nightmare save opens Hell 1');
 const next={...structuredClone(before),stage:1231,maxStage:1231,campaignCleared:1230};
 const {trimmed}=limitUpload(before,next,null,now-3600000,now);
 assert(!trimmed.includes('maxStage')&&next.maxStage===1231,'Hell stages are saved ('+trimmed.join()+')');
 console.log('PASS the save allowance keeps stages played past 1,200');
}
