// An honest device for the server pace tests: the shipped combat and economy on a virtual clock, in the
// same code paths a signed-in player runs (rewards the server pays are left to the server).
// Based on the long-run campaign driver; rendering, sound and network are omitted.
const vm=require('node:vm');
const {ctx}=require('./harness.cjs');

function install(){
 const config=honestConfig;
 // A second device in the same process starts from the game's own functions, not from the first one's wrappers.
 const own=globalThis.honestOriginals||={Date,random:Math.random,setTimeout,clearTimeout,power,health,attackSpeed,criticalChance,criticalDamageMultiplier};
 const RealDate=own.Date;
 let clock=config.start;
 let random=Number(config.seed||1);
 Date=class extends RealDate{
  constructor(...args){super(...(args.length?args:[clock]))}
  static now(){return clock}
 };
 Math.random=()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return random/4294967296};
 // Timers are shared by every device of the process: a new device first lets the previous one's pending callbacks
 // finish (a spawn or a stage change left half done would otherwise hold the next device's combat forever).
 const queue=own.queue||=new Map();let seq=own.seq||0;
 const settle=()=>{for(let round=0;round<50&&queue.size;round++)for(const [id,job] of [...queue]){queue.delete(id);try{job.fn()}catch{}}queue.clear()};
 setTimeout=(fn,ms=0)=>{queue.set(own.seq=++seq,{fn,at:clock+ms});return seq};
 clearTimeout=id=>queue.delete(id);
 const silent=()=>{};
 save=paint=paintBattle=paintTactics=paintHeroHealth=paintStageBossHUD=silent;
 render=renderScreen=notice=banner=emitEffect=playSound=damageText=silent;
 animateClassAttack=launchClassProjectile=spawnClassFx=animateEnemy=silent;
 paintJourneyPanel=showDefeatFeedback=openMenu=rewardNotice=silent;
 // A signed-in device: gems, tickets and coins come from the server, never from local grants.
 saveGuard.usesServer=()=>true;saveGuard.canTransact=()=>false;saveGuard.command=()=>Promise.resolve(null);
 scheduleEarnedClaims=silent;
 const cache=new Map(),cached=(name,get)=>()=>{if(!cache.has(name))cache.set(name,get());return cache.get(name)};
 power=cached('attack',own.power);health=cached('health',own.health);attackSpeed=cached('speed',own.attackSpeed);
 criticalChance=cached('crit',own.criticalChance);criticalDamageMultiplier=cached('critDamage',own.criticalDamageMultiplier);
 const refresh=()=>cache.clear();
 function begin(state){
  settle();
  s=migrate(JSON.parse(JSON.stringify(state)));
  s.auto=true;s.autoBoss=true;s.autoSkills=true;s.speed=config.speed||2;s.sound=false;s.effects=false;
  s.guidance.status='done';s.journey.status='done';
  dungeonRun=null;refresh();unlockClassSkills();heroCurrentHp=health();s.enemyHp=maxHp();combatTimer=0;
  queue.clear();cur=s.stage;preset();
 }
 function preset(){unlockClassSkills();refresh();applySkillPreset(s.stage%10===0?'boss':'hunt')}
 // Items are made by the server (POST /api/forge/craft). The device keeps room in the bag and names how much ore
 // it sends to the forge; the test sends the command and hands back the server's record (forged).
 function forgeOrder(){
  if(s.gear.length>215){
   const spare=s.gear.filter(g=>!g.locked&&s.equipped[g.p]!==g.id);
   spare.sort((a,b)=>Number(b.r===10)-Number(a.r===10)||a.r-b.r);
   for(const g of spare.slice(0,s.gear.length-180))salvage(g.id);
   refresh();
  }
  return Math.max(0,Math.min(100,Math.floor(s.ore),GEAR_CAPACITY-s.gear.length));
 }
 function forged(server){
  for(const key of ['gear','ore','crafted','forgeLevel','forgeExp','forgeBoosts','unlocked','equipped','economyClaims'])if(key in server)s[key]=JSON.parse(JSON.stringify(server[key]));
  refresh();equipBest();refresh();
  if(s.gear.length>215)for(const g of [...s.gear])if(g.r<=2&&s.equipped[g.p]!==g.id)salvage(g.id);
  refresh();
 }
 // Spend everything the way a careful player does: the cheapest useful stat, gear slots, skills, relics.
 // (Ore goes to the server's forge when the device saves: forgeOrder and forged.)
 function grow(){
  refresh();
  const weights=[3,.8,.7,1.45,.7],parts=[4,1,2,3,5,6];
  for(let i=0;i<2000;i++){
   const candidates=[];
   for(let k=0;k<5;k++)if(!growthAtLimit(k)&&statCost(k)<=s.gold)candidates.push({score:statCost(k)/weights[k],stat:k});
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
  levelAllSkills(true);refresh();
  for(const i of [0,2,1,3,4,6,5,7]){relicLevel(i,true);refresh()}
 }
 let cur=1,active=0,nextManage=0,dungeons=[];
 function step(){
  clock+=50;active+=50;
  for(const [id,job] of queue)if(job.at<=clock){queue.delete(id);job.fn()}
  if(active%100===0){
   if(dungeonRun){dungeonRun.time-=.1;if(dungeonRun.time<=0){finishDungeon(false);refresh()}}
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
  if(s.stage!==cur){cur=s.stage;preset()}
 }
 return {
  begin,forgeOrder,forged,
  // Play for a number of seconds. With grow, resources are spent every two minutes of play.
  advance(seconds,{growth=false}={}){
   for(let t=0;t<seconds*1000;t+=50){
    if(growth&&active>=nextManage){grow();nextManage=active+120000;if(!s.autoBoss)s.autoBoss=true}
    if(dungeons.length&&!dungeonRun&&!stageBossActive()&&heroCurrentHp>0){
     const i=dungeons.shift();s.dungeonSelected[i]=s.dungeonLevel[i];dungeon(i);
    }
    const was=dungeonRun;step();if(was&&!dungeonRun)refresh();
   }
  },
  queueDungeons(list){dungeons.push(...list)},
  // Away from the game: the clock moves and the launch credits the offline bank, which is then collected.
  away(seconds){
   if(dungeonRun){finishDungeon(false);refresh()}
   queue.clear();s.last=clock;clock+=seconds*1000;resetDay();
   accrueOffline((clock-s.last)/1000);claimOffline();refresh();heroCurrentHp=health();
  },
  skip(seconds){clock+=seconds*1000},
  now(){return clock},
  state(){s.last=clock;return JSON.parse(JSON.stringify(s))},
  // Take the server's copy of the values only the server changes.
  adopt(server,keys){for(const key of keys)if(key in server)s[key]=JSON.parse(JSON.stringify(server[key]));refresh()},
  edit(code){const out=(0,eval)(code);refresh();return out},
  call(fn,...args){const out=globalThis[fn](...args);refresh();return out}
 };
}
module.exports=function honestPlayer(config){
 ctx.honestConfig=config;
 return vm.runInContext('('+install.toString()+')()',ctx);
};
