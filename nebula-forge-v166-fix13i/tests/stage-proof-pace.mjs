// A player who cleared stage 53 in ordinary play (campaign-longrun career, mage, seed 7, 60 min/day)
// must have stages 51-52 accepted by the server's replay, which once timed out at 90 seconds.
// Inflated claims must still fail.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {rankedAction}=await import(new URL('../dist/server/rank-simulation.js',import.meta.url));
const save=JSON.parse(readFileSync(new URL('./evidence/player-stage53.json',import.meta.url),'utf8'));
const now=Date.UTC(2026,10,30,3);
const fight=target=>rankedAction({state:rankedAction({state:JSON.parse(JSON.stringify(save))},{action:'economyMigrate'},now)},{action:'fight',mode:'stage',target},now);
for(const target of [51,52]){
 let wins=0;for(let i=0;i<5;i++)if(fight(target).won)wins++;
 assert.equal(wins,5,`stage ${target} replay must succeed for a player who cleared it`);
}
for(const target of [60,70])assert.equal(fight(target).won,false,`stage ${target} is beyond this player`);
console.log('stage proof pace ok');
