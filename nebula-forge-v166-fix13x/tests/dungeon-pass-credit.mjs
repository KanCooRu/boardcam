import assert from 'node:assert/strict';
import {rankedAction} from '../dist/server/rank-simulation.js';

// The day's star-iron allowance holds nine armory runs. A player who saved up passes and plays more runs in one
// day is paid for each pass spent (passes are sold by the server, so a fall in the stock is a run played).
const now=Date.UTC(2026,10,24,3);
const state=rankedAction(null,{action:'register',job:'warrior'},now).state;
Object.assign(state,{stage:400,maxStage:400,campaignCleared:399,level:300,armoryPass:20,goldPass:5,libraryPass:0});
state.dungeonLevel=[60,60,60];
const pace=next=>rankedAction({state:structuredClone(state)},{action:'progressPace',next,elapsed:60},now);
const same=pace(structuredClone(state));
const spent=pace({...structuredClone(state),armoryPass:8,goldPass:4});
const extra=(spent.starIron.credit||0)-(same.starIron.credit||0);
assert.ok(extra>0&&extra%12===0,'twelve spent armory passes are credited, one run each');
assert.ok(extra<=same.starIron.hold/9*12,'a pass pays no more than one of the day\'s runs');
assert.ok((spent.stones.credit||0)>(same.stones.credit||0),'armory stones are credited too');
assert.ok((spent.gold.credit||0)>(same.gold.credit||0),'a spent mine pass credits gold');
// A stock that rises is no run and earns no credit.
const risen=pace({...structuredClone(state),armoryPass:25});
assert.equal(risen.starIron.credit||0,same.starIron.credit||0);
console.log('dungeon pass credit: OK');
