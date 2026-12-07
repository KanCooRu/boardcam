const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {run}=require('./harness.cjs');
// Inspect the same battle loop without exposing a reward settlement API in the shipped game.
const source=fs.readFileSync(path.join(__dirname,'../web/client/party-raid.js'),'utf8');
run(source.slice(0,source.indexOf('EXTRA_POPUPS.partyRaidHelp')).replace('const partyRaid=','const testedRaid=').replace('inBattle:()=>!!run',"make,step,settle,mountBattle(){dialog=document.createElement('dialog');run=make();return run}"));
for(const job of ['warrior','shadow','paladin','mage','archer']){
 const report=run(`(()=>{s=starter();chooseClass('${job}');const o=onlineState(),peers=['shadow','archer','warrior','mage'].map((job,i)=>({job,name:'기사'+i,outfit:'0',level:1,weapon:0})),r=testedRaid.make(peers);
 if(new Set(r.members.map(m=>m.post)).size!==5)throw Error('overlapping party');
 const start=[o.raidCoins,s.gold,s.stones];let warned=false,hurt=false;
 while(!r.result){testedRaid.step(r,50);warned||=!!r.warning;hurt||=r.members.some(m=>m.hp<100)}
 const loot=testedRaid.settle(r);
 return JSON.stringify({win:r.result,unique:r.members.length,landed:r.members.every(m=>m.hit>0),warned,hurt,loot,
  delta:[o.raidCoins-start[0],s.gold-start[1],s.stones-start[2]],twice:testedRaid.settle(r),tier:migrate(JSON.parse(JSON.stringify(s))).partyRaid.clears})})()`);
 const r=JSON.parse(report);assert.deepEqual([r.win,r.unique,r.landed,r.warned,r.hurt,r.delta,r.twice,r.tier],['done',5,true,true,true,[30,800,15],null,1],job);
}
// A raid the player stands through is not settled before its minute ends.
assert.equal(run("(()=>{const r=testedRaid.make();while(r.time<59950){r.members[0].hp=100;testedRaid.step(r,50)}return r.members.length===1&&r.result===null&&testedRaid.settle(r)===null})()"),true);
// The player who falls does not get back up: the raid ends there, early, and is settled once.
assert.equal(run("(()=>{s=starter();chooseClass('warrior');const r=testedRaid.make();while(!r.result)testedRaid.step(r,50);return r.fell===true&&r.time<60000&&r.members[0].hp===0&&!!testedRaid.settle(r)&&testedRaid.settle(r)===null})()"),true);
assert.equal(run("(()=>{const old={count:{kills:720},claimed:['kills-45','kills-150','kills-360','kills-720'],spent:3};const j=normalizeWheelJournal(old),round=normalizeWheelJournal(j);return j.claimed.length===4&&j.carried.length===4&&j.spent===3&&JSON.stringify(j)===JSON.stringify(round)})()"),true);
assert.equal(run("(()=>{s=starter();chooseClass('mage');const rows=wheelMissionRows();return rows.length===19&&new Set(rows.map(r=>r.label)).size===19&&rows.every(r=>r.goal>2)})()"),true);
assert.equal(run(`(()=>{s.gear=[{id:'sword',p:0,r:4,set:1},{id:'a',p:1,r:3,set:0},{id:'b',p:1,r:3,set:0},{id:'c',p:1,r:4,set:1},{id:'worn',p:2,r:1,set:3},{id:'locked',p:2,r:4,set:0,locked:true}];s.equipped={2:'worn'};s.showcase[1]=998;view='showcasePicker';
 toggleShowcaseAll();const count=showcaseSelection.size;toggleShowcaseAll();if(showcaseSelection.size)return false;toggleShowcaseAll();return count===1&&registerShowcase(showcaseSelection)===1&&s.showcase[1]===1000&&registerShowcase(['sword','worn','locked'])===0})()`),true);
console.log('PASS five professions, boss warnings, damage, first-clear payout, failure, save compatibility, unique missions, protected shelf and cap');

// The raid pays PARTY_RAID_DAILY prizes a Korean day. The lobby shows the server ledger's count and closes the entry at the cap.
{const lobby=JSON.parse(run(`(()=>{s=starter();chooseClass('warrior');s.maxStage=61;const day=today(),out={};
 const lobbyHTML=testedRaid.lobby;out.open=lobbyHTML();
 s.economyClaims={version:1,paid:{},partyRaid:{period:day,claims:{count:7}}};out.seven=lobbyHTML();out.left7=partyRaidLeft();
 s.economyClaims.partyRaid.claims.count=10;out.full=lobbyHTML();out.left0=partyRaidLeft();
 let said='';const told=notice;notice=text=>{said=text};out.started=testedRaid.start();notice=told;out.said=said;
 s.economyClaims.partyRaid.period='2000-01-01';out.nextDay=partyRaidLeft();
 // Without a server the device keeps the same count: the eleventh raid of a day pays nothing.
 s.economyClaims=undefined;const o=onlineState(),coins=o.raidCoins;let paid=0;
 for(let i=0;i<12;i++){const r=testedRaid.make();r.result='done';if(testedRaid.settle(r))paid++}
 out.localPaid=paid;out.localCoins=onlineState().raidCoins-coins;out.localLeft=partyRaidLeft();
 return JSON.stringify(out)})()`));
 assert.match(lobby.open,/오늘 남은 보상<\/b><strong>10 \/ 10회/);assert.match(lobby.open,/레이드 입장/);
 assert.match(lobby.seven,/<strong>3 \/ 10회/);assert.equal(lobby.left7,3);
 assert.match(lobby.full,/<strong>0 \/ 10회/);assert.match(lobby.full,/오늘 보상 완료/);assert.match(lobby.full,/disabled/);assert.equal(lobby.left0,0);
 assert.equal(lobby.started,false);assert.match(lobby.said,/하루 10회/);assert.equal(lobby.nextDay,10);
 assert.deepEqual([lobby.localPaid,lobby.localCoins,lobby.localLeft],[10,300,0]);
 console.log('PASS the raid lobby shows the prizes left today, closes at ten and reopens the next day');
}

// High skill IDs are learned after the original skill list initializes. The raid reads its own (boss) preset.
const rotations=JSON.parse(run(`(()=>{
 s=starter();chooseClass('warrior');s.maxStage=60;s.slots=[41,42,2,40];s.slots.forEach(id=>s.skills[id]=1);copyCurrentToPreset('skill',1);
 s.slots=[2,-1,-1,-1];
 const r=testedRaid.make(),before=s.slots.join();
 while(!r.result)testedRaid.step(r,50);
 return JSON.stringify({ids:r.skills.map(x=>x.id),casts:r.skills.map(x=>x.casts),time:r.time,damage:r.damage,unchanged:before===s.slots.join()});
})()`));
assert.deepEqual(rotations.ids,[41,42,2,40]);assert(rotations.casts.every(n=>n>=4));
assert.equal(run(`(()=>{const hunt=s.slots.join();assignPreset('skill','partyRaid',0);const r=testedRaid.make();assignPreset('skill','partyRaid',1);return s.slots.join()===hunt&&r.skills.every((x,i)=>(x?.id??-1)===presetSlots(0)[i])})()`),true);
// The raid takes its companion preset and skill hits while worn; the hunting companion stays.
assert.equal(run(`(()=>{s.pets={0:2,3:1};s.activePet=0;syncContentSkills();setPresetPet(2,3);assignPreset('pet','partyRaid',2);const r=testedRaid.make();const hit=withContentLoadout('partyRaid',()=>skillDamage(41));return r.pet===3&&s.activePet===0&&r.skills[0].hit===hit&&contentPet('hunt')===0})()`),true);
assert.equal(rotations.time,60000);assert(rotations.damage>0&&rotations.unchanged);
assert.equal(run(`(()=>{s.maxStage=1;s.slots=[41,-1,42,40];copyCurrentToPreset('skill',1);const r=testedRaid.make();return r.skills.length===4&&r.skills.slice(1).every(x=>x===null)})()`),true);

// Keep the real attack/resolve/timer loop. Only the field markup is substituted in this geometry-free harness.
const {ctx}=require('./harness.cjs'),glints=[],realContact=run('raidContactGlint');
ctx.raidContactGlint=(field,x,y,strong)=>{glints.push(strong);realContact(field,x,y,strong)};
function mountedRaidContact(crit,powerSaving){
 glints.length=0;
 const data=JSON.parse(run(`(()=>{
  s=starter();chooseClass('warrior');s.maxStage=51;s.effects=true;s.powerSaving=${powerSaving};s.sound=false;s.slots=[-1,-1,-1,-1];
  const r=testedRaid.mountBattle();r.fighter.crit=${crit};
  while(r.time<750)testedRaid.step(r,50);
  const point={time:r.time,damage:r.damage,hold:r.poseClock.held(r.time),start:r.poseClock.now(r.time)};
  testedRaid.step(r,50);point.during=r.poseClock.now(r.time);point.next=r.time;
  // The player stands through the minute here, so the settlement does not depend on when a fall would come.
  while(!r.result){r.members[0].hp=100;testedRaid.step(r,50)}
  return JSON.stringify({point,damage:r.damage,seconds:r.time/1000,loot:testedRaid.settle(r)});
 })()`));
 return {...data,strong:glints[0],count:glints.length};
}
try{
 const normal=mountedRaidContact(0,false),critical=mountedRaidContact(1,false),quiet=mountedRaidContact(1,true);
 assert.equal(normal.strong,false);assert.equal(critical.strong,true);assert.equal(quiet.count,0);
 assert.equal(normal.point.hold,false);assert.equal(critical.point.hold,true);assert.equal(quiet.point.hold,false);
 assert.equal(critical.point.start,critical.point.during);
 assert.equal(normal.point.during-normal.point.start,50);
 assert.equal(critical.point.next-critical.point.time,50);
 assert(critical.point.damage>normal.point.damage);
 assert.deepEqual([critical.seconds,critical.damage,critical.loot],[60,quiet.damage,quiet.loot]);
 console.log('PASS live raid contact, critical-only hold and motion-independent 60-second settlement');
}finally{ctx.raidContactGlint=realContact}
