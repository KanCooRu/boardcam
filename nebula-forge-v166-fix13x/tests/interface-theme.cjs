const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {run} = require('./harness.cjs');
const assets = path.join(__dirname, '../dist/client/assets');

function hydrate(key, skillSurface = false) {
  return run(`(() => {
    const el = document.createElement('span');
    const classes = new Set();
    el.classList.add = name => classes.add(name);
    el.dataset.art = ${JSON.stringify(key)};
    el.closest = () => ${skillSurface};
    let layer = el;
    el.appendChild = child => { layer = child; };
    hydrateArt({querySelectorAll: () => [el]});
    return {mask:layer.style.maskImage, image:layer.style.backgroundImage,
      size:layer.style.backgroundSize, maskSize:layer.style.maskSize,
      position:layer.style.backgroundPosition, maskPosition:layer.style.maskPosition,
      gearIllustration:classes.has('gear-illustration'), maskedContainer:!!el.style.maskImage, fitted:classes.has('atlas-fit')};
  })()`);
}
const catalog=run('CATALOG_ART');
function checkCatalogFile(name) {
  assert.ok(fs.existsSync(path.join(assets,'ui-regalia',name+'.webp')),name);
}
function checkCatalogMarkup(markup,names) {
  for(const name of names){
    assert.ok(markup.includes('./assets/ui-regalia/'+name+'.webp'),name);
    checkCatalogFile(name);
  }
}
for (const [key,[sheet,...bounds]] of Object.entries(run('HD_ART'))) {
  const shape = hydrate(key);
  assert.equal(hydrate(key,true).mask, undefined, 'Skill panel ' + key);
  if (Object.hasOwn(catalog,key)) {
    assert.equal(shape.mask,undefined,key);
    assert.equal(shape.image,'url("./assets/ui-regalia/'+catalog[key]+'.webp")');
    checkCatalogFile(catalog[key]);
    continue;
  }
  if (/^(?:s|cast)\d+$/.test(key) || ['scenes-hd','summon-book-hd'].includes(sheet)) {
    assert.equal(shape.mask, undefined, key);
    continue;
  }
  if (/^(equipment|masterwork)_/.test(key)) {
    assert.ok(shape.gearIllustration && shape.fitted, 'Equipment illustration and aspect fit ' + key);
    assert.equal(shape.maskedContainer, false, 'Outer equipment tile retains its overlays: ' + key);
    const [kind,group,index] = key.split('_');
    const gradeArt=kind==='equipment',file=gradeArt?'part':'masterwork';
    assert.equal(sheet,(gradeArt?'gear-grade-':'gear-masterwork-')+group,key);
    assert.equal(shape.mask,undefined,'Native alpha: '+key);
    assert.deepEqual(bounds,[1024,gradeArt?768:512,index%4*256,Math.floor(index/4)*256,256,256],key);
    assert.ok(fs.existsSync(path.join(assets,'equipment',file+'-'+group+'.webp')),key);
    continue;
  }
  if (/^relic[0-7]$/.test(key)||key==='relicSanctum') {
    const sanctum=key==='relicSanctum', index=Number(key.slice(5));
    assert.equal(sheet,sanctum?'relic-sanctum':'relic-treasures',key);
    assert.deepEqual(bounds,sanctum?[414,480,0,0,414,480]:[1024,512,index%4*256,Math.floor(index/4)*256,256,256],key);
    assert.ok(shape.fitted,key);
    assert.equal(shape.mask,undefined,key);
    assert.ok(fs.existsSync(path.join(assets,'relics',sanctum?'sanctum.webp':'treasures.webp')),key);
    continue;
  }
  assert.ok(fs.existsSync(path.join(assets,'ui-masks',sheet+'.png')), key);
  assert.ok(shape.mask.endsWith(sheet+'.png")'), key);
  assert.equal(shape.maskSize,shape.size,key);
  assert.equal(shape.maskPosition,shape.position,key);
  if (shape.fitted) assert.equal(shape.maskedContainer,false,key);
}
const growth=run('growthScreen()');
checkCatalogMarkup(growth,['attack','speed','gold','hp','crit','penetration','crit-damage'].map(stat=>'stat-'+stat));
assert.doesNotMatch(growth,/skill-sigil/);
checkCatalogMarkup(run('sevenAttendance()'),['small-gem','small-ore','summonTicket','relicShard','passBundle']);
checkCatalogMarkup(run('monthAttendance()'),['small-gem','stone','shard','relicShard','rouletteCoin']);
checkCatalogMarkup(run(`buildNavigation(); $('bottomNav').innerHTML`),run('PRIMARY_NAV').map(k=>'small-'+k));
const shortcut=run("$('sideNav').innerHTML").match(/<button[^>]*id="royalEventButton"[^>]*>[\s\S]*?<\/button>/)[0];
checkCatalogMarkup(shortcut,['rouletteCoin']);
assert.match(shortcut,/onclick="openMenu\('royalEvent'\)">\s*<span class="roulette-medallion" aria-hidden="true"><img class="roulette-face" [^>]*><\/span>\s*<small>이벤트 룰렛<\/small>\s*(<i class=\"reward-indicator\" data-reward-key=\"royalEvent\"[^>]*><\/i>)?\s*<\/button>/);
checkCatalogMarkup(run("art('rouletteCoin')"),['rouletteCoin']);
assert.equal(hydrate('forge').image,'url("./assets/ui-regalia/anvil-hd.webp")');
checkCatalogMarkup(run("screenTab='craft';forgeScreen()"),['anvil-hd']);
// Records track a slot and grade while owned items carry their own set and masterwork artwork.
assert.equal(run(`(() => {
  for(let p=1;p<PARTS.length;p++){
    const worn=equippedItem(p);
    for(let r=0;r<RAR.length;r++){
      for(const [id,set] of [['bag',5],['worn',13]]){
        s.gear.push({...worn,p,r,id:id+'-'+p+'-'+r,set});
      }
      const equipped=s.gear.at(-1);s.equipped[p]=equipped.id;
      const icon=gearArt(equipped);
      if(!equipmentScreen().includes(icon)||!collectionScreen().includes(icon))return false;
      tab=String(p);if(!collectionPartPopup().includes(icon))return false;
      tab=String(p*RAR.length+r);if(!collectionItemPopup().includes(icon))return false;
      s.equipped[p]=worn.id;if(r>0&&!collectionItemPopup().includes(gearArt(s.gear.at(-2))))return false;
    }
  }
  const mw=masterworkSample(2,2);mw.id='codex-masterwork';
  s.gear.push(mw);s.equipped[2]=mw.id;tab=String(2*RAR.length+mw.r);
  if(!collectionItemPopup().includes(gearArt(mw)))return false;
  s.gear=[];s.equipped={};s.unlocked={'3_7':true};
  if(!collectionScreen().includes(gearArt({p:3,r:7})))return false;
  tab=String(3*RAR.length+4);return collectionItemPopup().includes(gearArt({p:3,r:4}));
})()`),true);
run("s=starter();s.classId='warrior';s.costumes=[0];s.wear=0;unlockClassSkills()");
{const markup=run('collectionScreen()+weaponCodex()+weaponRecordDetail(4)');
 assert.ok(markup.includes('./assets/weapon-forge/warrior-0.webp'),'weapon codex uses the current weapon art');
 assert.ok(!markup.includes('ui-regalia/weapon-'),'old toy weapon icons are gone');}
for(const name of Object.values(catalog))checkCatalogFile(name);
for(const key of run('[...entryArtKeys]'))checkCatalogMarkup(run(`art('${key}')`),[key]);
for(const key of run('Object.keys(HAVEN_COINS)'))checkCatalogMarkup(run(`havenCoin('${key}')`),['haven-'+key]);
for(const set of run('Object.keys(SET_GEAR_STYLES)')){
  checkCatalogMarkup(run(`gearArt({p:1,set:${set},r:1,plus:0})+setEmblem(${set})`),['helmet-'+set,'set-'+set]);
  assert.match(run(`gearArt({p:2,set:${set},r:1,plus:0})`),new RegExp('data-set="'+set+'"'));
}
for(const rune of run('Object.keys(WEAPON_ELEMENTS)'))checkCatalogMarkup(run(`runeArt('${rune}')`),[rune]);
for(const job of run('Object.keys(WEAPON_NAMES)')){
  for(let skin=0;skin<7;skin++){
    const src=run(`weaponIcon('${job}',${skin})`).match(/src="([^"]+)"/)[1];
    assert.equal(src,run(`weaponArtSource('${job}',${skin})`),job+' '+skin);
    assert.ok(fs.existsSync(path.join(__dirname,'../dist/client',src.split('?')[0])),src);
  }
}
console.log('Growth, navigation, rewards, codex, weapon and set identity, and legacy atlas rendering passed.');

// No inactive button should paint over the pass illustration.
for (const mode of ['growth','season']) {
  run("s=starter();seasonPassTrack='free'");
  run(mode==='growth' ? 's.maxStage=8' : 's.season.points=0');
  const banner=()=>run(`passHero('${mode}')`);
  assert.ok(banner().includes(mode==='season'?'다음 레벨까지 100P':'다음 보상 STAGE '));
  assert.doesNotMatch(banner(), /onclick="claimAllPass/);
  run(mode==='growth' ? 's.maxStage=300' : 's.season.points=3000');
  assert.match(banner(), /onclick="claimAllPass/);
  assert.equal(run(`claimAllPass('${mode}')`), true);
  assert.match(banner(), /모든 구간 달성/);
  assert.equal(run(`claimAllPass('${mode}')`), false);
}
run("s=starter();seasonPassTrack='premium';s.season.points=3000");
assert.doesNotMatch(run("passHero('season')"), /onclick="claimAllPass/);
