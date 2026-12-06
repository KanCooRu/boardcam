const assert=require('node:assert/strict');
const {run}=require('./harness.cjs');
function check(label,code){assert.equal(run('(()=>{'+code+'})()'),true,label);console.log('PASS',label)}
check('new character previews and confirms once; existing save locks current class',`
 s=starter();previewClass('archer');confirmFirstClass('archer');if(s.classId)return false;
 cancelClassChoice();if(s.classId||pendingClassChoice)return false;
 confirmFirstClass('archer');if(!classPicker(true).includes('nicknameInput')||!chooseClass('archer')||s.classId!=='archer')return false;
 const before=JSON.stringify(s);if(chooseClass('warrior')||before!==JSON.stringify(s))return false;
 s=migrate(JSON.parse(before));return s.classId==='archer'&&!chooseClass('mage')&&!classPicker().includes('class-selector');`);
check('skill and companion summon controls live in the shop and mission links route correctly',`
 s.maxStage=16;
 if(SCREEN_TABS.skills.some(([key])=>key==='summon')||petsScreen().includes('animatePetSummon('))return false;
 playerMissionGo('petDraw');if(activeScreen!=='shop'||screenTab!=='summon'||!shopScreen().includes("startQuotedDraw('pet',10,"))return false;
 navigate('skills','summon');if(activeScreen!=='shop'||shopSummonKind!=='skill'||!shopScreen().includes("startQuotedDraw('skill',10,"))return false;
 playerMissionGo('skillDraw');return activeScreen==='shop'&&shopSummonKind==='skill';`);
check('legacy equipped and purchased skins convert to level appearances without changing money, runes or claimed records',`
 const raw=JSON.parse(JSON.stringify(s));delete raw.weaponSkinVersion;
 raw.gems=4511;raw.weapons.archer.runes.fire=3;raw.weapons.archer.skin=2;raw.weapons.archer.plus=31;
 raw.weapons.archer.owned=[1,2,3,4,5];delete raw.weapons.archer.peakPlus;
 raw.weapons.mage.plus=1;raw.weapons.mage.skin=5;raw.weapons.mage.owned=[5];
 raw.unlocked['0_8']=true;raw.discoveryClaimed['0_8']=true;
 s=migrate(raw);
 for(let pass=0;pass<2;pass++){
  const w=currentWeapon(),mage=s.weapons.mage;
  if(w.plus!==25||w.peakPlus!==25||w.skin!==6||'owned' in w||w.runes.fire!==3||
     mage.skin!==0||mage.peakPlus!==1||'owned' in mage||s.gems!==4511)return false;
  if(!s.discoveryClaimed['0_8']||!s.unlocked['0_3']||!weaponRecordDetail(8).includes('수령 완료'))return false;
  s=migrate(JSON.parse(JSON.stringify(s)));
 }
 return true;`);
check('every class previews all seven appearances and the codex shares the read-only gallery',`
 const unique=new Set();
 for(const c of CLASSES){
  s=starter();chooseClass(c.id);
  const grid=weaponSkinGrid();
  if((grid.match(/class="skin-specimen/g)||[]).length!==7||(grid.match(/aria-current="true"/g)||[]).length!==1||
     /<button|onclick=|착용|룰렛|미보유|공격력|신화|천상/.test(grid)||
     !weaponSkins().includes(grid)||!weaponCodex().includes(grid)||!weaponScreen().includes('무기 모습'))return false;
  for(let id=0;id<=6;id++){
   const name=weaponSkinName(id,c.id);
   if(!grid.includes(name)||!grid.includes(weaponArtSource(c.id,id)))return false;
   if(id>0){if(unique.has(name)||!grid.includes('+'+WEAPON_APPEARANCE_LEVELS[id]))return false;unique.add(name)}
  }
 }
 return unique.size===30;`);
check('weapon summons, equip actions and skin stat bonuses are gone from player entry points',`
 s=starter();chooseClass('mage');s.gems=6000;openShopSummons('skill');
 if(openShopSummons('weapon')||Object.hasOwn(SHOP_SUMMONS,'weapon')||typeof wearWeaponSkin!=='undefined'||
    'weaponSkinDetail' in EXTRA_POPUPS||beginResultAction({kind:'weaponSkin',n:1})||s.gems!==6000)return false;
 selectShopSummon('weapon');
 if(shopSummonKind!=='skill'||/무기 스킨|weaponSummon/.test(shopScreen())||/무기 스킨/.test(statsPane())||
    royalDrawPool().some(row=>row.kind==='weaponSkin')||/룰렛|착용/.test(weaponSkins()))return false;
 for(const level of [0,5,10,15,20,23,25]){
  s.weapons.mage=readWeapon({plus:level});
  if(['attack','critical','critDamage','penetration','speed','skill','health'].some(stat=>skinBonus(stat)!==0))return false;
 }
 return s.gems===6000;`);

check('guard exchange requires confirmation for each 1,500 diamonds and has no daily cap',String.raw`
 s=starter();s.gems=9000;activeScreen='shop';screenTab='exchange';
 const card=shopScreen().split('<div class="shelf-cell">').find(text=>text.includes('<strong>파괴 방지권</strong>'));
 if(!card?.includes(art(RESOURCE_ART.forgeGuards))||!card.includes(art('gem','shelf-gem')+'1,500'))return false;
 const handler=card.match(/onclick="([^"]+)"/)[1];
 if(!eval(handler)||s.gems!==9000||s.forgeGuards!==0||$('diamondPurpose').textContent!=='파괴 방지권 1장')return false;
 cancelDiamondUse();if(acceptDiamondUse()||s.gems!==9000||s.forgeGuards!==0)return false;
 for(let i=1;i<=6;i++){
  if(!eval(handler))return false;
  acceptDiamondUse();acceptDiamondUse();
  if(s.forgeGuards!==i||s.gems!==9000-1500*i)return false;
 }
 return !eval(handler)&&!diamondRequest&&migrate(JSON.parse(JSON.stringify(s))).forgeGuards===6;`);

check('guard art uses the same dedicated asset in enhancement, exchange, missions, roulette, pass and mail',`
 const path='./assets/reward-icons/forge-guard.webp';
 const image=art(RESOURCE_ART.forgeGuards);
 if(FORGE_GUARD_ICON!==path||!image.includes('src="'+path+'"')||!image.includes('data-icon="forgeGuards"'))return false;
 const mail={id:'guard-test',title:'방지권 지급',sender:'대장간',date:'2026.11.24',body:'',rewards:{forgeGuards:1}};
 MAIL_DEFINITIONS.push(mail);
 try{
  s=starter();chooseClass('warrior');s.maxStage=51;s.weapons.warrior=readWeapon({plus:15});
  s.forgeGuards=2;openWeaponRitual('weaponEnhance');
  const pages=[ritualContent('weaponEnhance')];
  navigate('shop','exchange');pages.push(shopScreen());
  openMissions('weekly');pages.push(questsPopup());
  openMenu('royalRates');pages.push(royalRatesUI());
  const slots=eventWheelSlots(),index=slots.findIndex(slot=>slot.id==='forgeGuard');
  if(index<0)return false;
  openMenu('royalSlot',index);pages.push(royalSlotPopup(),slots[index].image,atelierRewardArt(slots[index]));
  passMode='season';seasonPassTrack='free';pages.push(passTrack('season'));
  // The mailbox list shows one gift box per reward mail; the reward pictures are inside the mail.
  openMenu('mail');const list=mailUI();if(!list.includes('mail-gift')||list.includes('mail-mini-reward'))return false;openMenu('mailDetail',mail.id);pages.push(mailDetail());
  if(!claimMailById(mail.id)||claimMailById(mail.id)||s.forgeGuards!==3)return false;
  pages.push(mailDetail());
  return pages.every(html=>html.includes(image));
 }finally{MAIL_DEFINITIONS.pop()}
`);
