const assert=require('node:assert/strict');
const {run,ctx}=require('./harness.cjs');
let jobs=new Map(),serial=0,passed=0;
ctx.setTimeout=(fn,ms)=>{jobs.set(++serial,{fn,ms});return serial};ctx.clearTimeout=id=>jobs.delete(id);
run('let tacticNow=1793892000000;Date.now=()=>tacticNow;Math.random=()=>.99;');
function reset(){run("s=starter();s.classId='warrior';s.costumes=[0];s.wear=0;s.stage=41;s.maxStage=49;s.auto=false;s.effects=false;s.powerSaving=false;s.speed=1;unlockClassSkills();for(const k of classSkillIds())s.skills[k]=1;s.slots=classSkillIds().slice(0,4);cooldowns.fill(0);heroCurrentHp=health();dungeonRun=null;enemyRespawnUntil=0;stageBossResolving=false;forgeBusy=false;cancelCombatAnimation();activeScreen='home';view='';document.hidden=false;tacticNow+=100000;ensureEncounter();tacticNow+=1000;");jobs.clear()}
function test(name,code){reset();if(typeof code==='function')code();else assert.equal(run(code),true,name);passed++;console.log('PASS',name)}
function finishAttack(){for(const j of run('Array.from(classAttackTimers)').map(id=>jobs.get(id)).filter(Boolean).sort((a,b)=>a.ms-b.ms))j.fn()}
test('60 skills, twelve per profession, only its starter granted even at stage 1200',`SK.length===60&&CLASSES.every(c=>{s=starter();s.maxStage=1200;s.classId=c.id;unlockClassSkills();return classSkillIds().length===12&&classSkillIds().filter(k=>skillUnlocked(k)).length===1})`);
test('each class can draw its free common AoE and use two slots',`CLASSES.every(c=>{s=starter();s.classId=c.id;s.maxStage=1;unlockClassSkills();practiceDraw();applySkillPreset('hunt');return s.slots.length===4&&s.slots.filter(k=>k>=0).length===2&&s.slots.some(k=>k>=0&&skillMeta(k).target==='all')})`);
test('single damage and selected target have independent health',`(()=>{const e=ensureEncounter(),a=e.foes[0].hp,b=e.foes[1].hp;applyDamage(100);if(e.foes[0].hp!==a-100||e.foes[1].hp!==b)return false;chooseEnemy(1);applyDamage(40);return e.foes[0].hp===a-100&&e.foes[1].hp===b-40&&s.enemyHp===b-40})()`);
test('AoE affects all three live enemies exactly once',`(()=>{const e=ensureEncounter();e.foes.forEach(f=>f.kind='normal');const hp=e.foes.map(f=>f.hp);combatImpact(100,false,combatEncounter(),combatSerial,'quake',true,23);return e.foes.length===3&&e.foes.every((f,i)=>f.hp===hp[i]-100)&&e.foes.every(f=>statusOn(f.status,'stun'))})()`);
test('nine individual kills advance only one stage and never duplicate rewards',`(()=>{const stage=s.stage,start=s.kills,gold=s.gold;for(let wave=0;wave<3;wave++){const e=ensureEncounter();tacticNow+=1000;hurtFoe(1e20,false,0);const once=s.kills;hurtFoe(1e20,false,0);if(s.kills!==once)return false;hurtFoe(1e20,false,1);hurtFoe(1e20,false,2);if(wave<2&&s.stage!==stage)return false;tacticNow+=1000;}return s.stage===stage+1&&s.kills===start+9&&s.gold>gold&&s.stageKills===0})()`);
test('simultaneous final AoE cannot hit next stage',`(()=>{s.stageKills=6;s.tactics.encounter=null;const e=ensureEncounter(),start=s.kills;tacticNow+=1000;combatImpact(1e20,false,combatEncounter(),combatSerial,'quake',true,23);const next=ensureEncounter();return s.stage===42&&s.kills===start+3&&next.foes.every(f=>f.hp===f.max)})()`);
test('old ten-kill progress maps proportionally; triple saves retain health',`(()=>{const raw=JSON.parse(JSON.stringify(s));delete raw.tactics;raw.stageKills=9;const old=migrate(raw);hurtFoe(50,false,1);const r=migrate(JSON.parse(JSON.stringify(s)));return old.stageKills===8&&r.tactics.encounter.foes[1].hp===s.tactics.encounter.foes[1].hp})()`);
test('loadout and upgraded new skills persist for every class',`CLASSES.every(c=>{s.classId=c.id;unlockClassSkills();applySkillPreset('hunt');const ids=classSkillIds().slice(8);for(const k of ids)s.skills[k]=1;s.slots=ids;s.skills[ids[0]]=7;rememberClass();const r=migrate(JSON.parse(JSON.stringify(s)));return JSON.stringify(r.slots)===JSON.stringify(ids)&&r.skills[ids[0]]===7&&JSON.stringify(r.classLoadouts[c.id].slots)===JSON.stringify(ids)})`);
test('cooldown survives slot swaps, presets, and reload',()=>{assert.equal(run('performClassAttack(20,true)'),true);finishAttack();assert.equal(run(`(()=>{const deadline=s.tactics.ready[20];setSlot(0,20);applySkillPreset('boss');setSlot(3,20);const old=JSON.stringify(s);s=migrate(JSON.parse(old));cancelCombatAnimation();return s.tactics.ready[20]===deadline&&!performClassAttack(20,true)})()`),true)});
test('confirmed class remains locked through presets and reload',`(()=>{const saved=JSON.stringify(s);if(chooseClass('mage')||JSON.stringify(s)!==saved)return false;applySkillPreset('hunt');s=migrate(JSON.parse(JSON.stringify(s)));return s.classId==='warrior'&&!chooseClass('mage')&&s.slots.every(k=>k===-1||skillBelongs(k))})()`);
test('equipping an existing skill swaps slots without duplicates',`(()=>{const a=s.slots[0],b=s.slots[1];setSlot(1,a);return s.slots[1]===a&&s.slots[0]===b&&new Set(s.slots).size===4})()`);
test('skill presets are kept per profession',`(()=>{setSlot(0,20);const slots=JSON.stringify(s.slots);setPresetSlot(1,0,21);applyPreset('skill',1);applyPreset('skill',0);const same=JSON.stringify(s.slots)===slots&&presetSlots(1)[0]===21;s=starter();chooseClass('archer');s.maxStage=49;for(const k of classSkillIds())s.skills[k]=1;applyPreset('skill',1);return same&&s.slots.some(k=>skillBelongs(k))&&s.slots.every(k=>k===-1||skillBelongs(k))&&Object.keys(s.tactics.skillPresets).join()==='archer'})()`);
test('recommendation equips owned skills in unlocked slots for every class',`CLASSES.every(c=>{
 s=starter();s.classId=c.id;s.maxStage=1;unlockClassSkills();practiceDraw();
 s.skills[(classIndex(c.id)*4+4)%20]=100;
 if(!autoEquipSkills())return false;
 return s.slots.slice(0,2).every(k=>skillBelongs(k)&&s.skills[k]>0)&&s.slots[0]!==s.slots[1]&&s.slots.slice(2).every(k=>k===-1);
})`);
test('recommendation fills the preset in use without touching the others or refreshing cooldowns',`(()=>{
 applyPreset('skill',2);const other=JSON.stringify(presetSlots(1)),expected=JSON.stringify(cleanSlots(suggestedLoadout('survive')));s.tactics.ready[22]=tacticNow+12000;
 if(!autoEquipSkills()||JSON.stringify(s.slots)!==expected||cooldowns[0]!==12)return false;
 s=migrate(JSON.parse(JSON.stringify(s)));autoEquipSkills();
 return JSON.stringify(s.slots)===expected&&JSON.stringify(presetSlots(2))===expected&&JSON.stringify(presetSlots(1))===other&&s.tactics.ready[22]===tacticNow+12000;
})()`);
test('presets without a purpose recommend for field and boss stages',`(()=>{
 applyPreset('skill',3);autoEquipSkills();if(JSON.stringify(s.slots)!==JSON.stringify(suggestedLoadout('hunt')))return false;
 s.stage=50;autoEquipSkills();return JSON.stringify(s.slots)===JSON.stringify(suggestedLoadout('boss'))&&JSON.stringify(presetSlots(3))===JSON.stringify(s.slots);
})()`);
test('editing the equipped slots edits the preset in use; other presets keep their skills',`(()=>{
 s.maxStage=60;for(const k of classSkillIds())s.skills[k]=1;applyPreset('skill',1);const pick=classSkillIds().find(k=>!s.slots.includes(k)),field=JSON.stringify(presetSlots(0));
 setSlot(0,pick);const kept=presetSlots(1)[0]===pick;
 applyPreset('skill',0);const back=JSON.stringify(s.slots)===field;applyPreset('skill',1);
 return kept&&back&&s.slots[0]===pick&&JSON.stringify(presetSlots(0))===field&&s.tactics.skillPresets.warrior.assign.hunt===1;
})()`);
test('old 사냥/보스/생존 sets become presets 1-3 and the equipped set stays in use',`(()=>{
 const raw=JSON.parse(JSON.stringify(s));raw.slots=[2,0,21,-1];raw.classLoadouts.warrior.slots=[...raw.slots];
 raw.tactics={...raw.tactics,selectedPreset:'boss',presets:{warrior:{hunt:[1,3,20,22],boss:[0,2,21,23]}},content:{rush:'survive',trial:'hunt'}};delete raw.tactics.skillPresets;delete raw.tactics.petPresets;
 s=migrate(raw);const book=skillBook(),names=book.list.map(p=>p.name).join();
 const ok=names==='사냥,보스,생존,프리셋 4,프리셋 5'&&JSON.stringify(presetSlots(0))==='[1,3,20,22]'&&JSON.stringify(presetSlots(1))==='[2,0,21,-1]'&&book.assign.hunt===1
  &&book.assign.rush===2&&book.assign.trial===0&&book.assign.worldBoss===1&&book.assign.arena===1&&JSON.stringify(s.slots)==='[2,0,21,-1]'&&JSON.stringify(presetSlots(2))===JSON.stringify(cleanSlots(suggestedLoadout('survive')));
 const custom=JSON.parse(JSON.stringify(raw));custom.tactics.selectedPreset='custom';custom.slots=[23,22,-1,-1];custom.classLoadouts.warrior.slots=[...custom.slots];
 s=migrate(custom);const c=skillBook(),kept=JSON.stringify(presetSlots(3))==='[23,22,-1,-1]';
 const fresh=JSON.parse(JSON.stringify(raw));fresh.tactics.selectedPreset='custom';fresh.tactics.presets={};
 s=migrate(fresh);const f=skillBook();
 return ok&&c.assign.hunt===3&&kept&&f.assign.hunt===0&&JSON.stringify(presetSlots(0))==='[2,0,21,-1]';
})()`);
test('presets can be renamed, copied and kept through a reload',`(()=>{
 renamePreset('skill',1,'  <b>광역 보스  전용 세트 ');const name=skillBook().list[1].name;renamePreset('skill',1,'   ');
 s.pets={0:3,4:2};s.activePet=4;syncContentSkills();copyCurrentToPreset('skill',4);copyCurrentToPreset('pet',3);renamePreset('pet',3,'보스용');
 s=migrate(JSON.parse(JSON.stringify(s)));
 return name==='b광역 보스 전'&&skillBook().list[1].name===name&&JSON.stringify(presetSlots(4))===JSON.stringify(s.slots)&&presetPet(3)===4&&petBook().list[3].name==='보스용'&&presetPet(0)===4;
})()`);
test('each content uses its own skill and companion presets; hunting returns on exit and reload',`(()=>{
 s.maxStage=60;for(const k of classSkillIds())s.skills[k]=1;s.pets={0:3,2:4,5:1};s.activePet=0;applyPreset('skill',0);syncContentSkills();
 const field=JSON.stringify(s.slots);setPresetSlot(2,0,23);setPresetSlot(2,1,22);setPresetPet(1,2);setPresetPet(2,5);
 assignPreset('skill','rush',2);assignPreset('pet','rush',1);assignPreset('pet','trial',2);assignPreset('skill','arena',2);assignPreset('pet','arena',1);
 if(JSON.stringify(contentSlots('arena'))!==JSON.stringify(presetSlots(2))||contentPet('arena')!==2||contentPet('worldBoss')!==0)return false;
 if(JSON.stringify(contentSlots('worldBoss'))!==JSON.stringify(presetSlots(1)))return false;
 const wb=withContentLoadout('arena',()=>[JSON.stringify(s.slots),s.activePet]);if(wb[0]!==JSON.stringify(presetSlots(2))||wb[1]!==2||JSON.stringify(s.slots)!==field||s.activePet!==0)return false;
 const results=[];
 for(const [mode,content] of [['daily','material'],['rush','rush'],['trial','trial']]){
  dungeonRun={mode,i:mode==='daily'?0:2,n:1,hp:1,maxHp:1,time:30,damage:0};syncContentSkills();
  const inside=JSON.stringify(s.slots)===JSON.stringify(contentSlots(content))&&s.activePet===contentPet(content);
  const reloaded=migrate(JSON.parse(JSON.stringify(s)));
  challengeResult=mode==='trial'?{mode,settling:true}:null;dungeonRun=null;syncContentSkills();
  const held=mode!=='trial'||JSON.stringify(s.slots)===JSON.stringify(contentSlots(content))&&s.activePet===5;
  if(challengeResult)challengeResult.settling=false;syncContentSkills();challengeResult=null;
  results.push(inside&&held&&JSON.stringify(reloaded.slots)===field&&reloaded.activePet===0&&!reloaded.tactics.fieldSlots&&JSON.stringify(s.slots)===field&&s.activePet===0&&!s.tactics.fieldSlots);
 }
 const rush=JSON.stringify(presetSlots(2));
 return results.every(Boolean)&&JSON.stringify(s.classLoadouts.warrior.slots)===field&&rush===JSON.stringify(contentSlots('rush'))&&presetSlots(2)[0]===23&&presetPet(0)===0;
})()`);
test('a battle-time slot edit in a dungeon edits that content\'s preset, not hunting',`(()=>{
 s.maxStage=60;for(const k of classSkillIds())s.skills[k]=1;syncContentSkills();const field=JSON.stringify(s.slots);assignPreset('skill','rush',2);
 dungeonRun={mode:'rush',i:2,n:1,hp:1,maxHp:1,time:30,damage:0};syncContentSkills();
 applyPreset('skill',4);const stay=JSON.stringify(s.slots)===JSON.stringify(presetSlots(2));
 const pick=classSkillIds().find(k=>!s.slots.includes(k));setSlot(0,pick);dungeonRun=null;syncContentSkills();
 return stay&&presetSlots(2)[0]===pick&&JSON.stringify(presetSlots(0))===field&&JSON.stringify(s.slots)===JSON.stringify(presetSlots(4))&&skillBook().assign.hunt===4;
})()`);
test('break counters armor; expired statuses stop applying',`(()=>{const f=ensureEncounter().foes[0];f.kind='guard';if(damageFactor(0,0)!==.75)return false;putStatus(0,20);if(damageFactor(0,0)!==1.25)return false;tacticNow+=6001;return damageFactor(0,0)===.75})()`);
test('guard and weaken reduce real incoming attacks',`(()=>{const e=ensureEncounter();e.foes.forEach(f=>{f.kind='normal';f.nextAttack=tacticNow});heroCurrentHp=100000;applyEnemyCombatTick(.25,1);const base=100000-heroCurrentHp;heroCurrentHp=100000;e.foes.forEach(f=>{f.nextAttack=tacticNow;f.status.weaken={until:tacticNow+1000}});applySupport(27);applyEnemyCombatTick(.25,1);return Math.abs((100000-heroCurrentHp)/base-.55*.65)<1e-8})()`);
test('stun blocks attacks and healer restores living ally',`(()=>{const e=ensureEncounter();e.foes.forEach(f=>{f.nextAttack=tacticNow;f.status.stun={until:tacticNow+1000}});const hp=heroCurrentHp;applyEnemyCombatTick(.25,1);if(heroCurrentHp!==hp)return false;e.foes[1].kind='healer';e.foes[1].status={};e.foes[1].nextHeal=tacticNow;e.foes[0].hp-=100;const hurt=e.foes[0].hp;applyEnemyCombatTick(.25,1);return e.foes[0].hp>hurt&&e.foes[0].hp<=e.foes[0].max})()`);
test('boss control is shorter and uses one target',`(()=>{s.stage=50;s.enemyHp=maxHp();stageBossTick();putStatus(0,23);return !ensureEncounter()&&bossStatus().status.stun.until===tacticNow+560})()`);
test('poison has four ticks and cannot spill into replacement wave',`(()=>{const e=ensureEncounter(),hp=e.foes[0].hp;putStatus(0,24);const d=e.foes[0].status.poison.damage;for(let n=0;n<5;n++){tacticNow+=1000;tickTactics()}if(e.foes[0].hp!==hp-d*4)return false;s.stageKills=8;s.tactics.encounter=null;const last=ensureEncounter().foes[0];tacticNow+=1000;last.hp=1;last.status={poison:{until:tacticNow+2000,next:tacticNow,damage:99},burn:{until:tacticNow+2000,next:tacticNow,damage:99}};tickTactics();return s.stage===42&&ensureEncounter().foes.every(f=>f.hp===f.max)})()`);
test('late basic and combo impacts cannot be cancelled by the next attack',()=>{
 for(const speed of [1,2]){
  reset();run('s.speed='+speed);
  for(const k of [-1,1]){
   const hp=run('ensureEncounter().foes[0].hp');
   assert.equal(run('performClassAttack('+k+')'),true);
   const impacts=run('Array.from(classAttackTimers)').map(id=>jobs.get(id)).filter(Boolean).sort((a,b)=>a.ms-b.ms);
   run('tacticNow+=2000');
   for(const callback of impacts){
    assert.equal(run('hit()'),false,'wait for every outstanding damage tick');
    callback.fn();
   }
   assert(run('ensureEncounter().foes[0].hp')<hp);
  }
  assert.equal(run('hit()'),true);
 }
});
test('late combo does not follow a replacement wave',()=>{assert.equal(run('performClassAttack(3,true)'),true);const callbacks=run('Array.from(classAttackTimers)').map(id=>jobs.get(id));run('hurtFoe(1e20,false,0);hurtFoe(1e20,false,1);hurtFoe(1e20,false,2);tacticNow+=1000;ensureEncounter()');callbacks.forEach(j=>j.fn());assert.equal(run('ensureEncounter().foes.every(f=>f.hp===f.max)'),true)});
test('completed legacy tutorial does not reappear',`migrate({...s,guidance:undefined,journey:{status:'done',step:6}}).guidance.status==='done'`);
test('routing and waiting cannot buy missing craft or growth resources',`(()=>{
 s=starter();chooseClass('warrior');s.auto=false;s.ore=s.gold=0;startPlayerJourney();
 guideAction();tacticNow+=4000;advanceQuickGuide();
 if(guidance().step!==0||s.crafted||s.ore!==0)return false;
 s.ore=1;forgeCraft(1);advanceQuickGuide();tacticNow+=1500;advanceQuickGuide();
 dismissPopup();guideAction();tacticNow+=2000;advanceQuickGuide();
 return guidance().step===1&&s.stats[0]===1&&s.gold===0;
})()`);
test('every class earns and equips its first area skill from real controls; manual and auto casts respect combat and the 1.5s guide delay',()=>{
 function control(html,id){
  const button=(html.match(/<button\b[^>]*>/g)||[]).find(tag=>tag.includes('data-guide="'+id+'"')&&!tag.includes('disabled'));
  assert.ok(button,'enabled '+id+' button');
  return button.match(/onclick="([^"]+)"/)[1];
 }
 for(const job of ['warrior','shadow','paladin','mage','archer'])for(const automatic of [false,true]){
  ctx.job=job;ctx.automatic=automatic;
  run(`cancelResultAction();cancelCombatAnimation();dismissPopup();s=starter();chooseClass(job);s.auto=false;s.effects=false;
   s.speed=1;s.autoSkills=true;heroCurrentHp=health();enemyRespawnUntil=0;s.guidance.step=2;s.guidance.status='active';
   paint();guideAction()`);
  assert.equal(run("activeScreen==='shop'&&screenTab==='summon'&&dailySkillAvailable()"),true,job);
  assert.equal(run("classSkillIds().some(k=>skillUnlocked(k)&&skillMeta(k).target==='all')"),false);
  const slots=run('JSON.stringify(s.slots)'),funds=run('JSON.stringify([s.gems,s.summonTickets])');
  const summon=control(run('shopScreen()'),'summon');
  assert.equal(run(summon),true);
  const reveal=jobs.get(run('resultTimer'));assert.ok(reveal);reveal.fn();
  jobs.get(run('resultUnlockTimer')).fn();
  assert.equal(run('JSON.stringify([s.gems,s.summonTickets])'),funds);
  assert.equal(run('JSON.stringify(s.slots)'),slots);
  assert.equal(run("classSkillIds().filter(k=>skillUnlocked(k)&&skillMeta(k).target==='all').length"),1);
  run("dismissPopup();guideAction()");
  assert.equal(run("activeScreen==='skills'&&JSON.stringify(s.slots)===JSON.stringify(presetSlots(contentPresetIndex('hunt')))"),true);
  const equip=control(run('skillsScreen()'),'hunt');
  assert.equal(run(equip),true);
  assert.equal(run("JSON.stringify(presetSlots(contentPresetIndex('hunt')))===JSON.stringify(s.slots)&&JSON.stringify(presetSlots(1))===JSON.stringify(cleanSlots(suggestedLoadout('boss')))"),true,'the hunting set fills the preset in use only');
  run('advanceQuickGuide();tacticNow+=1499;advanceQuickGuide()');
  assert.equal(run('guidance().step'),2);
  run('tacticNow++;advanceQuickGuide();guideAction()');
  assert.equal(run("guidance().step===3&&activeScreen==='home'&&guidance().areaUses===0"),true);
  const slot=run("s.slots.findIndex(k=>k>=0&&skillMeta(k).target==='all')");
  assert.ok(slot>=0&&slot<2);
  run('s.tactics.encounter=null;ensureEncounter();paintSkillButtons()');
  const castAction=control(run("$('skillbuttons').innerHTML"),'cast');
  assert.equal(castAction,'cast('+slot+')');
  const act=automatic?`cast(s.slots.findIndex((k,i)=>slotOpen(i)&&cooldowns[i]<=0&&autoSkillUsable(k)),true)`:castAction;
  assert.equal(run(act),false,'wave entry is still gated');
  assert.equal(run('guidance().areaUses'),0);
  run('tacticNow=ensureEncounter().readyAt');
  const foes=run('ensureEncounter().foes'),hp=foes.map(f=>f.hp);
  assert.equal(run(act),true,job+' '+(automatic?'auto':'manual')+' area cast');
  assert.equal(run('guidance().areaUses'),1);
  assert.equal(run(castAction),false,'a repeated press during the same attack is ignored');
  finishAttack();
  assert.ok(foes.every((f,i)=>f.hp<hp[i]),job+' area attack hits all three targets');
  run('advanceQuickGuide();tacticNow+=1499;advanceQuickGuide()');
  assert.equal(run('guidance().step'),3);
  run('tacticNow++;advanceQuickGuide()');
  assert.equal(run("guidance().step===4&&guidance().status==='active'&&QUICK_GUIDE.length===7"),true);
 }
});
test('all difficulty boundaries advance exactly once after the last triple',`[9,299,599,899,1199].every(stage=>{s.stage=stage;s.stageKills=6;s.maxStage=stage;s.tactics.encounter=null;s.autoBoss=true;enemyRespawnUntil=0;const e=ensureEncounter();tacticNow+=1000;combatImpact(1e20,false,combatEncounter(),combatSerial,'quake',true,23);return s.stage===stage+1&&s.stageKills===0&&!isDuoBattle()})`);
test('cooldown display uses real seconds and class lock survives presets',`(()=>{s.speed=2;s.tactics.ready[0]=tacticNow+3500;paintCooldowns();if($('cool0').textContent!==4)return false;s.tactics.classReadyAt=tacticNow+18000;applySkillPreset('hunt');paintCooldowns();return $('cool0').textContent===18&&cooldowns[0]===36})()`);
test('pair-save migration preserves progress, inventory and loadouts',`(()=>{const raw=JSON.parse(JSON.stringify(s));raw.stageKills=5;raw.tactics.version=1;raw.gold=12345;const next=migrate(raw);return next.stageKills===7&&next.tactics.encounter===null&&next.gold===12345&&JSON.stringify(next.slots)===JSON.stringify(raw.slots)&&next.tactics.version===2})()`);
test('all three targets can be selected without damaging their neighbors',`(()=>{const e=ensureEncounter(),hp=e.foes.map(f=>f.hp);chooseEnemy(2);applyDamage(50);return combatTargetNode()===$('mobThree')&&e.foes.every((f,i)=>f.hp===hp[i]-(i===2?50:0))})()`);
test('entry gates both sides and AoE until the final monster arrives',`(()=>{s.tactics.encounter=null;const e=ensureEncounter(),hp=heroCurrentHp,start=s.kills,foeHp=e.foes[0].hp;e.foes.forEach(f=>f.nextAttack=tacticNow);if(performClassAttack(23,true))return false;applyDamage(100);applyEnemyCombatTick(.25,1);combatImpact(100,false,combatEncounter(),combatSerial,'quake',true,23);if(heroCurrentHp!==hp||e.foes[0].hp!==foeHp||s.kills!==start)return false;tacticNow+=739;if(performClassAttack(23,true))return false;tacticNow++;return performClassAttack(23,true)})()`);
test('reloading during entry preserves the remaining gate',`(()=>{s.tactics.encounter=null;const e=ensureEncounter();tacticNow+=200;s=migrate(JSON.parse(JSON.stringify(s)));const restored=ensureEncounter();return restored.readyAt===e.readyAt&&!encounterReady(restored)&&restored.foes.length===3})()`);
test('entry speeds up with x2 but reduced effects do not change combat timing',`(()=>{s.speed=2;s.tactics.encounter=null;const e=ensureEncounter();if(e.readyAt-tacticNow!==370)return false;s.effects=false;tacticNow+=369;if(encounterReady())return false;tacticNow++;return encounterReady()})()`);
test('all campaign waves use the role belonging to their painted species', `(()=>{
 const observed=new Map();
 for(let stage=1;stage<=CAMPAIGN_LIMIT;stage++){
  if(stage%10===0)continue;
  s.stage=stage;
  for(const kills of [0,3,6]){
   s.stageKills=kills;s.tactics.encounter=null;
   const e=ensureEncounter();if(!e||e.foes.length!==3)return false;
   for(const f of e.foes){
    const region=CAMPAIGN_CREATURE_REGIONS[campaignPosition(stage).area],artKey='creature_'+region+'_'+f.species;
    const mob=BIOMES[region].mobs[f.species];
    if(!HD_ART[artKey]||!FOE_ROLES[f.kind]||f.kind!==mob.kind||f.max!==maxEncounterHp(stage,mob.kind))return false;
    if(observed.has(artKey)&&observed.get(artKey)!==f.kind)return false;
    observed.set(artKey,f.kind);
   }
  }
 }
 return observed.size===30&&observed.get('creature_0_1')==='guard'&&observed.get('creature_0_2')==='normal'&&observed.get('creature_1_2')==='healer';
})()`);
test('legacy wave recovers species roles without respawning dead enemies or resetting damage',`(()=>{
 s.stage=1;s.stageKills=0;s.tactics.encounter=null;
 const e=ensureEncounter();e.foes[0].hp=0;s.stageKills=1;e.target=1;
 const old=e.foes[1];old.kind='healer';old.max=80;old.hp=20;
 const loaded=migrate(JSON.parse(JSON.stringify(s))),wave=loaded.tactics.encounter,f=wave.foes[1];
 return wave.foes[0].hp===0&&loaded.stageKills===1&&wave.target===1&&f.kind==='guard'&&f.hp===Math.ceil(f.max/4)&&loaded.enemyHp===f.hp;
})()`);
test('all 60 skills resolve their own cue at impact, including self casts',()=>{
 const start=run('playSound');
 ctx.heard=[];
 try{
  run("playSound=(type,options)=>{const id=chooseSound(type,options);if(id)heard.push(id)}");
  for(let k=0;k<60;k++){
   reset();ctx.heard.length=0;
   run(`s.classId=CLASSES[skillOwnerIndex(${k})].id;s.skills[${k}]=1;s.slots[0]=${k}`);
   assert.equal(run('cast(0)'),true);
   finishAttack();
   const hits=ctx.heard.filter(x=>x==='hit'+k);
   if(k>=2&&k<20)assert.deepEqual(ctx.heard.filter(x=>/^skill/.test(x)),['skill'+k]);
   else{assert.equal(ctx.heard[0],'cast'+k);assert.ok(hits.length>0);assert.equal(new Set(ctx.heard).size,2)}
  }
 }finally{ctx.playSound=start}
});
test('trial skill timers pause with an in-flight hit and never overwrite campaign cooldowns or peak power',()=>{
 run("dungeonRun={mode:'trial',n:1,bosses:0,hp:1e7,maxHp:1e7,damage:0,time:90,buffs:{attack:2,cooldown:2},weakness:'fire'};s.rankPower=1;recordPower()");
 assert.equal(run('s.rankPower'),1);
 assert.equal(run('performClassAttack(1)'),true);
 const timer=run('classAttackTimers[0]'),inFlight=jobs.get(timer).fn;
 const cool=run('tacticsState().ready[1]-tacticNow');
 assert.equal(cool,run('SKILL_RULES[1].cd*500'));
 assert.equal(run('s.tactics.ready[1]||0'),0);
 run("tacticNow+=40;dungeonRun.exitPending=true;beginTrialCombatPause(dungeonRun);tacticNow+=15000;paintCooldowns()");
 assert.equal(run('cooldowns[1]'),(cool-40)/1000);
 const hp=run('dungeonRun.hp');
 assert.equal(run('applyHeroDamage(500)'),0);inFlight();
 assert.equal(run('dungeonRun.hp'),hp);
 run('dungeonRun.exitPending=false;endTrialCombatPause(dungeonRun)');
 assert.equal(run('tacticsState().ready[1]-tacticNow'),cool-40);
 finishAttack();
 assert(run('dungeonRun.hp')<hp);
 run('cancelCombatAnimation();dungeonRun=null;paintCooldowns()');
 assert.equal(run('cooldowns[1]'),0);
});
console.log(JSON.stringify({passed}));
