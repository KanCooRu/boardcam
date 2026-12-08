'use strict';

// CC0 field / studio recordings, edited and layered for each creature family.
// Ben Jaszczak & Brian Nelson (Medieval Weapon Textures / Impacts), Wareya (RPG Foley),
// Joseph Sardin & Axeline T. (BigSoundBank), StarNinjas (book pages), HaelDB (voices).
// Credit links are available under Settings > Audio. All phases have two recorded performances.
window.enemySound=(()=>{
 const cues={
  beast:[[[0.0,0.39669],[0.44069,0.41356]],[[0.89825,0.19669],[1.13894,0.19503]],[[1.37797,0.47031],[1.89228,0.45009]]],
  boar:[[[2.38638,0.31797],[2.74834,0.31962]],[[3.11197,0.17584],[3.33181,0.17606]],[[3.55187,0.43769],[4.03356,0.43297]]],
  wing:[[[4.51053,0.25956],[4.81409,0.25991]],[[5.118,0.22206],[5.38406,0.21866]],[[5.64672,0.40694],[6.09766,0.40463]]],
  insect:[[[6.54628,0.20031],[6.79059,0.20009]],[[7.03469,0.13153],[7.21022,0.13769]],[[7.39191,0.34469],[7.78059,0.30691]]],
  wood:[[[8.1315,0.34513],[8.52063,0.37044]],[[8.93506,0.20191],[9.18097,0.19116]],[[9.41612,0.49941],[9.95953,0.48981]]],
  venom:[[[10.49334,0.30978],[10.84713,0.33597]],[[11.22709,0.24072],[11.51181,0.2305]],[[11.78631,0.4745],[12.30481,0.47369]]],
  stone:[[[12.8225,0.23178],[13.09828,0.22978]],[[13.37206,0.39878],[13.81484,0.40409]],[[14.26294,0.42919],[14.73612,0.45656]]],
  blade:[[[15.23669,0.27366],[15.55434,0.29734]],[[15.89569,0.16653],[16.10622,0.16606]],[[16.31628,0.50072],[16.861,0.50769]]],
  axe:[[[17.41269,0.32625],[17.78294,0.34534]],[[18.17228,0.19434],[18.41062,0.19156]],[[18.64619,0.3425],[19.03269,0.3435]]],
  polearm:[[[19.42019,0.19009],[19.65428,0.21356]],[[19.91184,0.17884],[20.13469,0.17672]],[[20.35541,0.338],[20.73741,0.34219]]],
  scythe:[[[21.12359,0.3265],[21.49409,0.33247]],[[21.87056,0.24694],[22.1615,0.25047]],[[22.45597,0.50797],[23.00794,0.50781]]],
  bow:[[[23.55975,0.21731],[23.82106,0.21597]],[[24.08103,0.15378],[24.27881,0.15184]],[[24.47466,0.28406],[24.80272,0.32506]]],
  cannon:[[[25.17178,0.62894],[25.84472,0.63853]],[[26.52725,0.4695],[27.04075,0.46678]],[[27.55153,0.58406],[28.17959,0.5255]]],
  fire:[[[28.74909,0.30841],[29.1015,0.33334]],[[29.47884,0.38841],[29.91125,0.40275]],[[30.358,0.49197],[30.89397,0.49791]]],
  frost:[[[31.43587,0.34681],[31.82669,0.36288]],[[32.23356,0.35416],[32.63172,0.31962]],[[32.99534,0.44809],[33.48744,0.47128]]],
  storm:[[[34.00272,0.41656],[34.46328,0.41153]],[[34.91881,0.48469],[35.4475,0.48725]],[[35.97875,0.50813],[36.53088,0.50803]]],
  spirit:[[[37.08291,0.40131],[37.52822,0.40656]],[[37.97878,0.39131],[38.41409,0.38472]],[[38.84281,0.53112],[39.41794,0.52259]]],
  rift:[[[39.98453,0.41791],[40.44644,0.415]],[[40.90544,0.46787],[41.41731,0.46275]],[[41.92406,0.57309],[42.54116,0.57234]]],
  warden:[[[43.1575,0.33716],[43.53866,0.32869]],[[43.91134,0.40581],[44.36116,0.39609]],[[44.80125,0.59153],[45.43678,0.58603]]],
  dragon:[[[46.06681,0.56166],[46.67247,0.55856]],[[47.27503,0.45797],[47.777,0.45181]],[[48.27281,0.69297],[49.00978,0.68928]]],
  antler:[[[49.74306,0.34309],[50.13016,0.34297]],[[50.51713,0.15516],[50.71628,0.15806]],[[50.91834,0.43253],[51.39487,0.43059]]],
  radiant:[[[51.86947,0.33609],[52.24956,0.33034]],[[52.62391,0.39313],[53.06103,0.39309]],[[53.49813,0.51772],[54.05984,0.52006]]],
  skitter:[[[54.62391,0.16975],[54.83766,0.16634]],[[55.048,0.13928],[55.23128,0.13862]],[[55.41391,0.27556],[55.73347,0.27681]]]
 };
 const field=[
  ['beast','boar','skitter','antler'],['venom','insect','wood','wood'],
  ['insect','beast','blade','stone'],['venom','venom','blade','venom'],
  ['fire','beast','insect','fire'],['beast','wing','warden','frost'],
  ['blade','stone','polearm','spirit'],['beast','axe','spirit','blade'],
  ['wing','radiant','polearm','radiant'],['rift','insect','spirit','rift']
 ];
 const tower=[
  'axe','bow','boar','polearm','fire','beast','blade','cannon','stone',
  'polearm','radiant','beast','wood','spirit','venom','scythe','venom','antler',
  'warden','rift','fire','polearm','rift','antler','scythe','cannon','dragon'
 ];
 const phaseNumber={release:0,impact:1,death:2};
 const performances=new Map();
 const enemyVoices=new WeakSet();
 let buffer=null,pending=null,retryAt=0;

 function forCreature(region,species){return field[region]?.[species]||'beast'}
 function forEncounter(encounter){
  if(!encounter)return 'beast';
  if(encounter.mini)return tower[Number(encounter.id)]||'warden';
  const art=/^creature_(\d+)_(\d+)$/.exec(encounter.art||'');
  return art?forCreature(+art[1],+art[2]):forCreature(encounter.region,encounter.boss?3:encounter.variant);
 }
 function warm(){
  if(!s?.sound||document.hidden||!soundContext||soundContext.state==='closed'||buffer||Date.now()<retryAt)return;
  if(pending)return pending;
  const context=soundContext;
  pending=fetch('./assets/enemy-foley-v69.mp3')
   .then(response=>{if(!response.ok)throw Error('Enemy sound bank unavailable');return response.arrayBuffer()})
   .then(bytes=>new Promise((resolve,reject)=>context.decodeAudioData(bytes,resolve,reject)))
   .then(decoded=>{buffer=decoded;retryAt=0})
   .catch(()=>{retryAt=Date.now()+15000})
   .finally(()=>{pending=null});
  return pending;
 }
 function play(profile,phase,boss=false){
  if(!s?.sound||!soundContext||soundContext.state!=='running'||document.hidden||soundVolume()<=0)return false;
  const clips=cues[profile]?.[phaseNumber[phase]];
  if(!clips)return false;
  if(!buffer){warm();return false}
  const now=soundContext.currentTime;
  const bus=soundBus();
  // A busy pack can share an impact while a rare enemy's attack and death retain room.
  const limit=phase==='impact'&&!boss?3:6;
  if(sfx.voices.length>=20||sfx.voices.filter(voice=>enemyVoices.has(voice)).length>=limit)return false;
  const key=profile+'/'+phase,previous=performances.get(key);
  const elapsed=previous?.ctx===soundContext?now-previous.time:Infinity;
  if(elapsed>=0&&elapsed<(phase==='release'?.055:.075))return false;
  const take=previous?1-previous.take:0;
  performances.set(key,{take,time:now,ctx:soundContext});
  bus.gain.setValueAtTime(soundVolume()*.65,now);
  const gain=boss?(phase==='release'?1.06:.94):(phase==='release'?.83:.72);
  playSoundClip(buffer,clips[take],now,gain,1,bus);
  enemyVoices.add(sfx.voices[sfx.voices.length-1]);
  return true;
 }
 return {forCreature,forEncounter,play,warm};
})();
