// Nine difficulties (balance version 10): Hell to Eternal follow Nightmare, stages 1-1,200 are unchanged,
// and saves from before keep their records, unlocks and the nightmare pilgrimage.
const assert=require('node:assert/strict');
const {run}=require('./harness.cjs');
function check(label,body){
 run("s=starter();s.classId='warrior';s.wear=0;s.costumes=[0];dungeonRun=null;unlockClassSkills();initializeEconomyClaims(s);view='';tab=''");
 assert.equal(run('(()=>{'+body+'})()'),true,label);
 console.log('PASS',label);
}
check('ten difficulties of 300 stages end at 3,000',`
 if(CAMPAIGN_DIFFICULTIES.length!==10||CAMPAIGN_LIMIT!==3000||CAMPAIGN_NIGHTMARE_END!==1200)return false;
 const names=CAMPAIGN_DIFFICULTIES.map(d=>d.name).join();
 if(names!=='노말,하드,엑스퍼트,나이트메어,헬,인페르노,카오스,어비스,이터널,셀레스티얼')return false;
 if(new Set(CAMPAIGN_DIFFICULTIES.map(d=>d.color)).size!==10)return false;
 const p=campaignPosition(1201),q=campaignPosition(2700),c=campaignPosition(3000);
 return p.name==='헬'&&p.local===1&&p.area===0&&q.name==='이터널'&&q.local===300&&q.area===9&&c.name==='셀레스티얼'&&c.local===300&&campaignPosition(9999).absolute===3000&&stageText(1500)==='헬 300'&&stageText(2701)==='셀레스티얼 1';`);
check('stages 1-1,200 keep the monsters of balance version 9, except the gentler 11-49 of version 13',`
 // Sums and samples taken from the version 9 build. Stages 11-49 count with their version 9 values
 // (the same table, NORMAL_HP_ANCHORS); every other stage must still be exactly what it was.
 const oldAttack=n=>n<=9?OPENING_ENEMY_ATTACK[n-1]*MONSTER_DIFFICULTY:Math.ceil(6*Math.pow(baselineMonsterHp(n,NORMAL_HP_ANCHORS)/65,.44))*MONSTER_DIFFICULTY;
 let h=0,a=0;for(let n=1;n<=1200;n++){const gentle=n>10&&n<50;
  if(gentle&&!(campaignEnemyHp(n)<campaignEnemyHp(n,NORMAL_HP_ANCHORS)))return false;
  h+=(gentle?campaignEnemyHp(n,NORMAL_HP_ANCHORS):campaignEnemyHp(n))/1e6;a+=gentle?oldAttack(n):campaignEnemyAttack(n)}
 const samples=[1,100,300,600,900,1199,1200].map(n=>campaignEnemyHp(n));
 return Math.abs(h-25088930.690964013)<1e-3&&Math.abs(a-31972177.8)<1e-3&&JSON.stringify(samples)==='[91,27540000,324000000,11664000000,48600000000,90453172721,136080000000]';`);
check('later difficulties rise smoothly: every stage tougher than the one before, no jump above 10%',`
 for(let n=1201;n<=3000;n++){
  if(campaignStageHealth(n)<=campaignStageHealth(n-1))return false;
  if(campaignStageHealth(n)>campaignStageHealth(n-1)*1.1)return false;
 }
 for(let n=1210;n<=3000;n+=10)if(campaignEnemyHp(n)<=campaignEnemyHp(n-10))return false;
 for(let t=4;t<9;t++){const first=t*300+1;if(campaignStageHealth(first)/campaignStageHealth(first-1)>1.1)return false}
 return campaignEnemyHp(3000)>campaignEnemyHp(2700)&&campaignEnemyHp(2700)>2*campaignEnemyHp(1200)&&campaignEnemyAttack(2700)>campaignEnemyAttack(1200);`);
check('stage rewards keep rising in the new difficulties without touching diamonds',`
 const gold=[1200,1500,1800,2100,2400,2700].map(n=>campaignKillGoldBase(n)),xp=[1200,2700].map(n=>4+Math.floor(campaignEconomyStage(n)/4));
 for(let i=1;i<gold.length;i++)if(gold[i]<=gold[i-1])return false;
 return xp[1]>xp[0]&&campaignMaterialStack(2700)>campaignMaterialStack(1200);`);
check('a finished version 9 save opens Hell 1 and keeps records, clears and the pilgrimage',`
 const old={...JSON.parse(JSON.stringify(s)),stage:1200,maxStage:1200,campaignCleared:1200,campaignCompleted:true,campaignVersion:2,campaignBalanceVersion:9,
  enemyHp:12345,nightmareTour:{rounds:7,step:4,day:''},relics:[40,40,40,40,40,40,40,40]};
 const a=migrate(JSON.parse(JSON.stringify(old)));
 if(a.campaignBalanceVersion!==11||a.stage!==1201||a.maxStage!==1201||a.campaignCleared!==1200||a.campaignCompleted)return false;
 if(a.nightmareTour.rounds!==7||a.nightmareTour.step!==4||JSON.stringify(a.relics)!=='[40,40,40,40,40,40,40,40]')return false;
 s=a;if(!nightmareTourOpen()||nightmareTourTarget()!==1050)return false;
 const again=migrate(JSON.parse(JSON.stringify(a)));
 return again.stage===1201&&again.maxStage===1201&&again.campaignCleared===1200;`);
check('a version 9 save in progress keeps its stage, records and the wounded monster',`
 const old={...JSON.parse(JSON.stringify(s)),stage:705,maxStage:740,campaignCleared:739,campaignVersion:2,campaignBalanceVersion:9,enemyHp:777,stageKills:3};
 const a=migrate(JSON.parse(JSON.stringify(old)));
 if(a.stage!==705||a.maxStage!==740||a.campaignCleared!==739||a.enemyHp!==777||a.stageKills!==3)return false;
 const back={...JSON.parse(JSON.stringify(s)),stage:1100,maxStage:1200,campaignCleared:1200,campaignVersion:2,campaignBalanceVersion:9};
 const b=migrate(back);
 // An old save from before difficulties still ends at the old last stage.
 const legacy=migrate({classId:'warrior',stage:5000,maxStage:5000});
 return b.stage===1100&&b.maxStage===1201&&legacy.maxStage===1201&&legacy.campaignCleared===1200&&legacy.legacyStageBest===5000;`);
check('clearing Nightmare 300 opens Hell and the pilgrimage; Eternal 300 opens Celestial; Celestial 300 completes the campaign',`
 s.stage=s.maxStage=1200;s.campaignCleared=1199;s.autoBoss=true;s.stageKills=0;
 if(nightmareTourOpen())return false;
 advanceCampaign(1200);
 if(s.stage!==1201||s.maxStage!==1201||s.campaignCompleted||!nightmareTourOpen()||nightmareTourTarget()!==930)return false;
 s.stage=s.maxStage=2700;s.campaignCleared=2699;s.stageKills=0;
 advanceCampaign(2700);
 if(s.campaignCompleted||s.stage!==2701||s.campaignCleared!==2700)return false;
 s.stage=s.maxStage=3000;s.campaignCleared=2999;s.stageKills=0;
 advanceCampaign(3000);
 return s.campaignCompleted&&s.stage===3000&&s.campaignCleared===3000&&migrate(JSON.parse(JSON.stringify(s))).campaignCompleted;`);
check('the pilgrimage reward is still checked by the shared claim rule after Nightmare 300',`
 s.campaignCleared=1350;s.maxStage=1351;s.campaignCompleted=false;s.nightmareTour={rounds:0,step:10,day:''};
 const paid=runEconomyRule(s,'claim',{source:'nightmare',id:1},Math.random,Date.now());
 if(paid.rewards.gems!==NIGHTMARE_TOUR_GEMS)return false;
 s.campaignCleared=1199;s.nightmareTour={rounds:1,step:10,day:''};
 try{runEconomyRule(s,'claim',{source:'nightmare',id:2},Math.random,Date.now());return false}catch(error){return true}`);
check('the world map lists ten difficulties and travels to an opened Eternal region',`
 s.maxStage=3000;s.campaignCleared=2999;s.stage=2950;
 openMenu('worldMap');
 const html=worldMapPopup();
 if((html.match(/selectAtlasDifficulty\\(/g)||[]).length!==10||!html.includes('2,999 / 3,000'))return false;
 selectAtlasDifficulty(8);
 if(!worldMapPopup().includes('late-difficulty')||!regionDetailPopup.call(null).length)return false;
 return travelToRegion(9)&&s.stage===8*300+9*30+1;`);
check('relic and companion levels open five at a time per cleared difficulty, never lowering a level',`
 s.relicShards=1e6;s.petShards=1e6;s.maxStage=301;s.campaignCleared=0;s.pets={0:1};
 if(difficultyLevelCap()!==15)return false;
 relicLevel(0,true);if(s.relics[0]!==15)return false;
 s.campaignCleared=1200;if(difficultyLevelCap()!==35)return false;
 relicLevel(0,true);if(s.relics[0]!==35)return false;
 for(let i=0;i<40;i++)levelPet(0);if(s.pets[0]!==35)return false;
 s.campaignCleared=2700;relicLevel(0,true);
 if(s.relics[0]!==50||difficultyLevelCap()!==50)return false;
 const kept=migrate({...JSON.parse(JSON.stringify(s)),campaignCleared:10,maxStage:11,stage:11});
 return kept.relics[0]===50&&kept.pets[0]===35;`);
check('constellation engraving spends one starlight; starlight refills one a day up to sixty, a new account starts with thirty',`
 s.campaignCleared=300;s.maxStage=301;s.starIron=1e9;s.stones=1e9;s.constellationChargeDay=today();s.constellationCharge=30;
 if(!engraveConstellation(40)||constellationLevel()!==30||constellationCharge()!==0)return false;
 if(engraveConstellation(1)||!constellationBlock().includes('별빛'))return false;
 const day=new Date(Date.parse(today())-3*86400000).toISOString().slice(0,10);
 s.constellationChargeDay=day;
 if(constellationCharge()!==3||!engraveConstellation(5)||constellationLevel()!==33)return false;
 s.constellationChargeDay='2020-01-01';
 if(constellationCharge()!==60)return false;
 const fresh=migrate({classId:'warrior'});
 // A version 9 account that began 40 days ago has never seen starlight: it starts with 30 plus 40.
 const older=migrate({classId:'warrior',joinedAt:Date.now()-40*86400000,campaignCleared:300,maxStage:301});
 const veteran=migrate({classId:'warrior',joinedAt:Date.now()-90*86400000});
 return fresh.constellationCharge===30&&older.constellationCharge===60&&veteran.constellationCharge===60;`);
check('the field shows the later difficulty while the stage is in it',`
 const field=$('battle');
 paintDifficultyField(campaignPosition(1500));if(field.dataset.difficulty!=='hell')return false;
 paintDifficultyField(campaignPosition(2700));if(field.dataset.difficulty!=='eternal')return false;
 paintDifficultyField(campaignPosition(2850));if(field.dataset.difficulty!=='celestial')return false;
 paintDifficultyField(campaignPosition(500));if(field.dataset.difficulty!==undefined)return false;
 paintDifficultyField(campaignPosition(1900));paintDifficultyField(null);return field.dataset.difficulty===undefined;`);
check('a save that had finished Eternal 300 continues at Celestial 1 with its records',`
 const old={...JSON.parse(JSON.stringify(s)),stage:2700,maxStage:2700,campaignCleared:2700,campaignCompleted:true,campaignVersion:2,campaignBalanceVersion:10,stageKills:0};
 const a=migrate(old);
 if(a.campaignBalanceVersion!==11||a.stage!==2701||a.maxStage!==2701||a.campaignCleared!==2700||a.campaignCompleted)return false;
 const mid={...JSON.parse(JSON.stringify(s)),stage:2500,maxStage:2600,campaignCleared:2599,campaignVersion:2,campaignBalanceVersion:10,enemyHp:55};
 const b=migrate(mid);
 return b.stage===2500&&b.maxStage===2600&&b.enemyHp===55&&!b.campaignCompleted;`);
