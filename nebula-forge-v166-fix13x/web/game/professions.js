/* Five professions, persistent class wardrobes and articulated combat. */
'use strict';
const CLASSES=[
 {id:'warrior',name:'워리어',role:'근접 · 대검',color:'#ffb765',tag:'검 끝에서 시작되는 전설',desc:'묵직한 대검과 충격파로 적을 압도합니다.',passive:'공격력 +8%',outfits:['수련용 전투복','붉은 망토 검객','서리의 수호자','용왕의 중갑','폭풍 군주의 갑주','성천 군주의 갑주']},
 {id:'shadow',name:'섀도우',role:'근접 · 쌍단검',color:'#ca9cff',tag:'달빛보다 빠른 그림자',desc:'빠른 쌍단검과 잔영으로 연속 공격합니다.',passive:'치명타 확률 +8%p',outfits:['그림자 수련복','밤길의 추적자','달그림자 자객','월식의 까마귀','혈월 군주의 암의','백야 황제의 암의']},
 {id:'paladin',name:'성기사',role:'근접 · 철퇴와 방패',color:'#ffe6a0',tag:'빛을 지키는 서약',desc:'방패로 버티며 신성한 일격과 회복을 사용합니다.',passive:'최대 체력 +20%',outfits:['순례자의 사슬옷','은빛 성전사','황금 사자 기사','여명의 성역','심판관의 성갑','태양 성역의 수호자']},
 {id:'mage',name:'마도서',role:'원거리 · 마도서와 지팡이',color:'#a69aff',tag:'별의 기록을 펼치다',desc:'불꽃·냉기·번개·유성의 주문을 펼칩니다.',passive:'스킬 피해 +10%',outfits:['견습 마법사의 옷','푸른 탑의 학자','비취 예언자의 예복','천체의 대현자','불사조의 대마도사','성천 황제의 법의']},
 {id:'archer',name:'아처',role:'원거리 · 활',color:'#93ecc5',tag:'바람을 꿰뚫는 한 발',desc:'관통 화살과 빗발치는 사격으로 적을 제압합니다.',passive:'공격속도 +12%',outfits:['초보 사냥꾼의 옷','숲의 순찰자','붉은 망토 사냥꾼','왕실의 명궁','비취 숲의 파수꾼','천공의 명사수']}
];
const CLASS_SKILLS=[
 ['대검 강타','cleave',3.8,7,1,'크게 휘두른 대검으로 일격을 가합니다.'],['분쇄 연격','cross',1.5,9,3,'세 번 이어지는 베기로 적을 몰아붙입니다.'],['대지 가르기','quake',6.4,12,1,'검을 내리쳐 지면에 충격파를 만듭니다.'],['검의 폭풍','storm',2.5,18,5,'다섯 겹의 검기로 전장을 휩씁니다.'],
 ['그림자 돌진','dash',4,7,1,'잔영을 남기며 쌍단검으로 파고듭니다.'],['쌍월 베기','cross',1.6,9,3,'서로 교차하는 단검으로 세 번 벱니다.'],['어둠의 낙인','mark',6.8,12,1,'달의 낙인을 터뜨려 피해를 줍니다.'],['월식 난무','storm',2.6,18,5,'다섯 번의 그림자 연격을 쏟아냅니다.'],
 ['성광 강타','holy',3.7,7,1,'철퇴에 빛을 실어 내려칩니다.'],['수호의 방패','shield',4,9,1,'방패 충격과 함께 4초간 받는 피해를 절반으로 줄입니다.'],['치유의 서약','heal',5.2,13,1,'빛의 일격을 가하고 최대 체력의 15%를 회복합니다.'],['천상의 심판','judgment',2.8,18,4,'네 줄기의 성스러운 빛이 적을 심판합니다.'],
 ['화염구','fire',4,7,1,'타오르는 화염 구체를 날려 폭발시킵니다.'],['빙결 서문','ice',4.6,9,1,'얼음 결정이 폭발하며 4초간 적의 피해를 절반으로 줄입니다.'],['번개 장절','lightning',2.3,12,3,'마도서를 펼쳐 세 줄기의 번개를 부릅니다.'],['유성의 종장','meteor',3.3,18,4,'네 개의 유성을 떨어뜨려 큰 피해를 줍니다.'],
 ['바람 화살','arrow',3.7,6,1,'바람을 두른 화살을 빠르게 발사합니다.'],['삼연 사격','volley',1.6,9,3,'세 발의 화살을 연속 발사합니다.'],['관통 사격','pierce',6.7,12,1,'힘을 모은 화살로 적을 관통합니다.'],['별빛 화살비','rain',2.4,18,5,'다섯 발의 화살이 전장에 쏟아집니다.']
];
const CLASS_RANKS=['기본','희귀','영웅','전설','신화','천상'];
const OUTFIT_STRIDE=6,COSTUME_RATES=[50,30,15,4,.9,.1];
TIER_NAMES.splice(0,TIER_NAMES.length,...CLASS_RANKS);
const CLASS_GATES=[1,1,10,30],LEGACY_SKILL_MAP=[0,1,2,3,12,14,15,16,13,8,10,4,7],LEGACY_COSTUME_MAP=[0,2,18,6,10,14,3,11];
SK.splice(0,SK.length,...CLASS_SKILLS.map(v=>[v[0],'']));
SKILL_RULES.splice(0,SKILL_RULES.length,...CLASS_SKILLS.map((v,k)=>({mult:v[2],cd:v[3],hits:v[4],tier:[0,0,1,2][k%4],effect:v[1]})));
SKILL_TYPES.splice(0,SKILL_TYPES.length,...CLASS_SKILLS.map((_,k)=>CLASSES[Math.floor(k/4)].name));
COSTUME_NAMES.splice(0,COSTUME_NAMES.length,...CLASSES.flatMap(c=>c.outfits));
COSTUME_TIERS.splice(0,COSTUME_TIERS.length,...CLASSES.flatMap(()=>[0,1,2,3,4,5]));
OUTFITS.splice(0,OUTFITS.length,...CLASSES.flatMap(c=>c.outfits.map((n,r)=>[n,c.role+' · '+CLASS_RANKS[r]+' 스킨',r===0?'모험의 첫걸음을 위한 단정한 기본복':'직업의 무기는 유지하고 스킨과 장식이 달라집니다.'])));
let classPreview='warrior',classPreviewTier=0,combatSerial=0,combatBusyUntil=0,classAttackTimers=[];
const classIndex=id=>CLASSES.findIndex(c=>c.id===id);
function currentClass(){return CLASSES[Math.max(0,classIndex(s?.classId))]}
function classOutfitIds(id=s?.classId){const c=Math.max(0,classIndex(id));return Array.from({length:OUTFIT_STRIDE},(_,i)=>c*OUTFIT_STRIDE+i)}
function extendClasses(a,raw=a){
 // Capture raw fields before normalizing: starter() intentionally passes the same object.
 raw={...raw};const modern=Number(raw.classVersion)>=1,version=Number(raw.classVersion)||0;
 const outfitId=old=>{if(!Number.isInteger(old))return -1;const legacy=version>=1?old:LEGACY_COSTUME_MAP[old];if(!Number.isInteger(legacy)||legacy<0||legacy>=(version>=2?30:20))return -1;return version>=2?legacy:Math.floor(legacy/4)*OUTFIT_STRIDE+legacy%4};
 a.classId=classIndex(raw.classId)>=0?raw.classId:null;a.classVersion=2;
 // The time of the last job change (class-change.js); only the server's rule writes it.
 a.classChangedAt=a.classId&&Number.isSafeInteger(raw.classChangedAt)&&raw.classChangedAt>0?raw.classChangedAt:0;
 const skills=recordMap(raw.skills),levels=recordMap(raw.costumeLevels);
 a.skills={};for(const [key,value]of Object.entries(skills)){const n=+key,k=modern?n:LEGACY_SKILL_MAP[n];if(Number.isInteger(k)&&k>=0&&k<SK.length&&Number.isFinite(+value)&&+value>0)a.skills[k]=Math.max(a.skills[k]||0,Math.floor(bounded(value,1,100)))}
 a.costumes=[];a.costumeLevels={};
 for(const old of Array.isArray(raw.costumes)?raw.costumes:[0]){const id=outfitId(old);if(id<0)continue;if(!a.costumes.includes(id))a.costumes.push(id);a.costumeLevels[id]=Math.max(a.costumeLevels[id]||0,Math.floor(bounded(levels[old]||1,1,5)))}
 a.classLoadouts={};for(const c of CLASSES){const i=classIndex(c.id),data=recordMap(raw.classLoadouts?.[c.id]);const valid=k=>Number.isInteger(k)&&skillOwnerIndex(k)===i&&a.skills[k];const used=new Set();const slots=Array.from({length:4},(_,slot)=>{const k=data.slots?.[slot];if(valid(k)&&!used.has(k)&&a.maxStage>=SLOT_GATES[slot]&&a.maxStage>=skillGate(k)){used.add(k);return k}return -1});const mapped=outfitId(data.wear),worn=Math.floor(mapped/OUTFIT_STRIDE)===i&&a.costumes.includes(mapped)?mapped:i*OUTFIT_STRIDE;a.classLoadouts[c.id]={slots,wear:worn}}
 const migratedWear=outfitId(raw.wear);if(a.costumes.includes(migratedWear))a.classLoadouts[CLASSES[Math.floor(migratedWear/OUTFIT_STRIDE)].id].wear=migratedWear;
 if(a.classId){const i=classIndex(a.classId),loadout=a.classLoadouts[a.classId];const slots=Array.isArray(raw.slots)?raw.slots:loadout.slots;const used=new Set();a.slots=Array.from({length:4},(_,slot)=>{const k=modern?slots[slot]:LEGACY_SKILL_MAP[slots[slot]];if(Number.isInteger(k)&&skillOwnerIndex(k)===i&&a.skills[k]&&!used.has(k)&&a.maxStage>=SLOT_GATES[slot]&&a.maxStage>=skillGate(k)){used.add(k);return k}return -1});a.wear=Math.floor(migratedWear/OUTFIT_STRIDE)===i&&a.costumes.includes(migratedWear)?migratedWear:i*OUTFIT_STRIDE;if(!a.costumes.includes(i*OUTFIT_STRIDE)){a.costumes.push(i*OUTFIT_STRIDE);a.costumeLevels[i*OUTFIT_STRIDE]=1}}
 else{a.slots=[-1,-1,-1,-1];a.wear=0;a.autoBeforeClass=typeof raw.autoBeforeClass==='boolean'?raw.autoBeforeClass:raw.auto!==false;a.auto=false}
 return a;
}
addSaveStep('classes',{start:function(prior){const a=prior;a.skills={};a.costumes=[];a.costumeLevels={};a.classId=null;a.classVersion=2;return extendClasses(a)},load:function(prior,data){return extendClasses(prior,data||{})}});
function rememberClass(){if(!s?.classId)return;s.classLoadouts[s.classId]={slots:[...s.slots],wear:s.wear}}
function cancelCombatAnimation(){combatSerial++;classAttackTimers.forEach(clearTimeout);classAttackTimers=[];combatBusyUntil=0;const h=$('heroActor');if(h){h.dataset.motion='idle';h.style.setProperty('--frame-x','0%')}const layer=$('classFx');if(layer)layer.innerHTML=''}
function chooseClass(id){
 const i=classIndex(id);if(i<0||s.classId||dungeonRun||forgeBusy||wheelBusy)return false;
 const hpRatio=health()?heroCurrentHp/health():1;recordPower();rememberClass();cancelCombatAnimation();s.classId=id;warmClassArt(id);warmSoundEffects(id);
 if(!s.costumes.includes(i*OUTFIT_STRIDE)){s.costumes.push(i*OUTFIT_STRIDE)}
 const loadout=s.classLoadouts[id];s.slots=[...loadout.slots];s.wear=s.costumes.includes(loadout.wear)?loadout.wear:i*OUTFIT_STRIDE;unlockClassSkills();rememberClass();
 s.auto=s.autoBeforeClass!==false;delete s.autoBeforeClass;cooldowns=[0,0,0,0];
 heroCurrentHp=Math.min(health(),Math.max(1,health()*Math.max(0,Math.min(1,hpRatio))));selectedCostume=s.wear;classPreview=id;classPreviewTier=0;dismissPopup();navigate('home');paint();save();showClassOnboarding();notice('전용 무기 지급 · 별철 '+WEAPON_START_IRON+'개');return true;
}
power=actionLayer('power','professions',power,prev=>function(){return Math.floor(prev()*(s.classId==='warrior'?1.08:1))});
health=actionLayer('health','professions',health,prev=>function(){return Math.floor(prev()*(s.classId==='paladin'?1.2:1))});
criticalChance=actionLayer('criticalChance','professions',criticalChance,prev=>function(){return Math.min(.68,prev()+(s.classId==='shadow'?.08:0))});
// combat-balance.js reads the speed before the archer bonus.
const beforeClassSpeed=attackSpeed;
attackSpeed=actionLayer('attackSpeed','professions',attackSpeed,prev=>function(){return prev()*(s.classId==='archer'?1.12:1)});
skillDamage=actionLayer('skillDamage','professions',skillDamage,prev=>function(k,...args){if(!SKILL_RULES[k])return 0;return Math.ceil(prev(k,...args)*(s.classId==='mage'?1.1:1))});
// Idle artwork head position in battlefield cqw, measured from the feet baseline.
// Includes the sprite's transparent padding and class scale, so health does not float
// above shorter silhouettes or cover taller prestige costumes.
const CLASS_HEALTH_ANCHORS={warrior:[31.784,31.784,32.002,32.331,32.831,32.831],shadow:[34.341,35.917,38.641,39.931,34.64,34.741],paladin:[32.659,32.44,32.549,32.44,33.449,33.295],mage:[32.808,36.45,37.43,40.231,36.614,37.901],archer:[32.549,32.549,33.206,32.659,33.372,33.604]};
const DISPLAY_FOOT_ANCHORS={"warrior":[[-45.37,-97.12],[-45.53,-96.82],[-46.17,-97.12],[-46.01,-97.13],[-49.01,-97.29],[-49.07,-97.3],[-48.93,-98.22]],"shadow":[[-45.53,-91.05],[-46.01,-86.94],[-45.53,-82.11],[-46.96,-78.03],[-47.81,-85.33],[-47.74,-85.14],[-50.71,-98.58]],"paladin":[[-50.32,-95.85],[-50.48,-95.54],[-50.16,-95.53],[-50.91,-95.22],[-50.11,-96.39],[-50.45,-96.17],[-52.68,-99.29]],"mage":[[-56.87,-90.73],[-57.03,-84.39],[-56.42,-78.59],[-48.48,-74.2],[-51.75,-88.71],[-54.4,-83.78],[-52.14,-98.58]],"archer":[[-49.68,-96.49],[-49.68,-96.82],[-51.12,-96.49],[-51.12,-96.5],[-49.42,-96.84],[-49.66,-96.17],[-49.82,-98.22]]};
function displayFootStyle(id,rank){const a=DISPLAY_FOOT_ANCHORS[id][rank];return `--foot-x:${a[0]}%;--foot-y:${a[1]}%`}
function classAtlas(id,rank){const prestige=rank>=4;return {image:'var(--atlas-'+id+(prestige?'-prestige':'')+')',size:prestige?'400% 200%':'400% 400%',scale:id==='mage'?1.28:id==='shadow'?1.31:1,y:prestige?(rank-4)*100:rank*100/3}}
function classSprite(id,rank=0,extra=''){const c=CLASSES[Math.max(0,classIndex(id))];rank=Math.max(0,Math.min(5,rank));const a=classAtlas(c.id,rank);return `<div class="class-sprite ${extra}" style="--class-atlas:${a.image};--atlas-size:${a.size};--rank-y:${a.y}%;--sprite-scale:${a.scale};${displayFootStyle(c.id,rank)}" role="img" aria-label="${c.name} ${CLASS_RANKS[rank]} 스킨"></div>`}
function costumeSprite(i,extra=''){i=Number.isInteger(i)&&i>=0&&i<30?i:0;return classSprite(CLASSES[Math.floor(i/OUTFIT_STRIDE)].id,i%OUTFIT_STRIDE,'paperdoll costume-sprite costume-'+i+' '+extra)}
function paintHeroCostume(){if(!s)return;const hero=$('heroActor'),c=currentClass(),rank=s.wear%OUTFIT_STRIDE,a=classAtlas(c.id,rank);hero.classList.remove('dressed-hero','attacking');hero.classList.add('class-hero');hero.dataset.profession=c.id;hero.dataset.costume=String(s.wear);hero.style.setProperty('--class-atlas',a.image);hero.style.setProperty('--atlas-size',a.size);hero.style.setProperty('--rank-y',a.y+'%');hero.style.setProperty('--sprite-scale',a.scale);$('battle').style.setProperty('--hero-health-height',CLASS_HEALTH_ANCHORS[c.id][rank]+'cqw');hero.style.filter='drop-shadow(0 7px 5px #1119)';hero.setAttribute('aria-label',c.name+' · '+COSTUME_NAMES[s.wear])}
const classArtCache=new Map();
function warmClassArt(id){if(classIndex(id)<0||typeof Image==='undefined'||typeof getComputedStyle==='undefined')return;for(const key of ['icons-'+id,'vfx-'+id,'atlas-'+id+'-prestige']){if(classArtCache.has(key))continue;const value=getComputedStyle(document.documentElement).getPropertyValue('--'+key).trim(),match=/^url\(["']?(.*?)["']?\)$/.exec(value);if(match){const img=new Image();img.src=match[1];classArtCache.set(key,img)}}}
function previewClass(id){if(nameBusy||s.classId||classIndex(id)<0)return;pendingClassChoice='';classPreview=id;classPreviewTier=0;warmClassArt(id);if(!s.classId)showClassOnboarding(true);else renderScreen(false)}
function previewClassRank(rank){if(nameBusy)return;classPreviewTier=Math.max(0,Math.min(5,rank));if(!s.classId)showClassOnboarding(true);else renderScreen(false)}
let pendingClassChoice='';
function confirmFirstClass(id){
 if(s.classId||id!==classPreview||classIndex(id)<0)return false;
 if(nameBusy)return false;
 if(pendingClassChoice===id)return submitNickname(id);
 pendingClassChoice=id;showClassOnboarding(true);
 $('classOnboarding').querySelector('#nicknameInput')?.focus();return true;
}
function cancelClassChoice(){if(nameBusy)return;pendingClassChoice='';showClassOnboarding(true)}
function classPicker(initial=false){
 const id=s.classId||classPreview,c=CLASSES[Math.max(0,classIndex(id))],ci=classIndex(c.id);
 const selecting=initial&&!s.classId;
 const hero=`<div class="class-preview-stage" style="--class-color:${c.color}">${skinFrame(classPreviewTier)}<div class="class-aura"></div>${classSprite(c.id,classPreviewTier)}<span class="class-preview-tag">${CLASS_RANKS[classPreviewTier]} 스킨 미리보기</span></div><div class="class-preview-title"><small>${c.role}</small><h3>${c.name}</h3></div><div class="class-ranks" aria-label="등급별 스킨 미리보기">${CLASS_RANKS.map((r,i)=>`<button class="${classPreviewTier===i?'selected':''}" onclick="previewClassRank(${i})">${r}</button>`).join('')}</div><div class="class-description"><p>${CLASS_APPROACH[c.id]}</p><span>직업 특성 · ${c.passive}</span></div>${classSkillIntroduction(c.id)}`;
 if(!selecting)return hero;
 const header='<div class="class-pick-header"><h2>첫 직업 선택</h2><p>직업은 나중에 캐릭터 › 직업에서 언제든 바꿀 수 있습니다.</p></div>';
 const choices='<div class="class-selector" role="group" aria-label="직업 선택">'+CLASSES.map(d=>`<button class="${d.id===c.id?'selected':''}" onclick="previewClass('${d.id}')" aria-pressed="${d.id===c.id}">${classSprite(d.id)}<b>${d.name}</b></button>`).join('')+'</div>';
 const confirm=pendingClassChoice===c.id;
 const action=confirm?`<div class="class-confirm" role="group" aria-label="직업 확정"><b>${c.name}로 모험을 시작할까요?</b><p>레벨·스테이지·스킨은 직업을 바꿔도 그대로입니다.</p>${nicknameField(profileNameDraft??accountName??'')}<div class="action-row"><button class="muted-button" onclick="cancelClassChoice()">다시 선택</button><button class="gold-button class-final-choice" onclick="confirmFirstClass('${c.id}')">모험 시작</button></div></div>`:`<button class="gold-button class-choose" onclick="confirmFirstClass('${c.id}')">${c.name}로 시작</button>`;
 return header+choices+hero+action;
}
function showClassOnboarding(force=false){const layer=$('classOnboarding');if(!layer)return;if(s.classId){if(!layer.hidden){layer.hidden=true;document.querySelectorAll('[data-class-blocked]').forEach(el=>{el.inert=false;el.removeAttribute('data-class-blocked')})}return}if(!force&&!layer.hidden&&layer.innerHTML)return;layer.innerHTML='<div class="class-onboarding-inner">'+classPicker(true)+'</div>';layer.hidden=false;if(layer.parentElement)for(const el of layer.parentElement.children)if(el!==layer&&!el.inert&&el.tagName!=='SCRIPT'){el.inert=true;el.setAttribute('data-class-blocked','true')}hydrateArt(layer);layer.querySelector('.class-selector .selected')?.focus()}
characterScreen=actionLayer('characterScreen','professions',characterScreen,prev=>function(){if(screenTab==='class')return classPicker();return prev()});
navigate=actionLayer('navigate','professions',navigate,prev=>function(page,sub){if(page==='character'&&(!sub||sub==='class'))classPreview=s.classId||'warrior';if(page==='character'&&sub==='costume')selectedCostume=s.wear;return prev(page,sub)});
function skillArt(k){if(!CLASS_SKILLS[k])return art('skills');const c=CLASSES[Math.floor(k/4)],slot=k%4;return `<span class="skill-sigil skill-painted" style="--sigil-color:${c.color};--skill-atlas:var(--icons-${c.id});--icon-x:${slot%2*100}%;--icon-y:${Math.floor(slot/2)*100}%" aria-hidden="true"></span>`}
function skillLock(){return '<span class="skill-lock" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 14V9a6 6 0 0 1 12 0v5"/><rect x="6" y="14" width="20" height="15" rx="3"/><path d="M16 20v4"/></svg></span>'}
art=actionLayer('art','professions',art,prev=>function(name,cls=''){const match=/^s(\d+)$/.exec(name);return match&&CLASS_SKILLS[+match[1]]?skillArt(+match[1]):prev(name,cls)});
skillLevel=actionLayer('skillLevel','professions',skillLevel,prev=>function(k,max=false){if(!skillUnlocked(k)){notice('현재 직업과 해금 스테이지를 확인하세요');return false}prev(k,max);return true});
function levelAllSkills(maximum=false){let count=0;for(let r=0;r<(maximum?100:1);r++){let done=0;for(const k of classSkillIds()){if(skillUnlocked(k)&&s.skills[k]&&s.skills[k]<100&&s.shards>=skillCost(k)){s.shards-=skillCost(k);s.skills[k]++;done++;count++}}if(!done)break}s.daily.upgrades=(s.daily.upgrades||0)+count;paint();save();if(!count)notice('강화 가능한 스킬이 없습니다')}

paint=actionLayer('paint','professions',paint,prev=>function(){if(s?.classId)unlockClassSkills();prev();if(s){paintHeroCostume();showClassOnboarding()}});
paintBattle=actionLayer('paintBattle','professions',paintBattle,prev=>function(){prev();if(s)paintHeroCostume()});
save=actionLayer('save','professions',save,prev=>function(){rememberClass();recordPower();prev()});
identityPane=actionLayer('identityPane','professions',identityPane,prev=>function(){return `<button class="class-profile-link" onclick="navigate('character','class')"><span>${currentClass().name} · ${currentClass().role}</span><b>직업 정보 <ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></b></button>`+prev()});
statsPane=actionLayer('statsPane','professions',statsPane,prev=>function(){return `<div class="class-profile-stat"><b>${currentClass().name}</b><span>${currentClass().passive}</span></div>`+prev()});

function motionAllowed(){return s.effects&&!s.powerSaving&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
function combatEncounter(){return {save:s,run:dungeonRun,stage:s.stage,count:s.battleCount||0,bosses:dungeonRun?.bosses||0}}
function sameEncounter(e){return s===e.save&&dungeonRun===e.run&&s.stage===e.stage&&(s.battleCount||0)===e.count&&(dungeonRun?.bosses||0)===e.bosses}
function animateClassAttack(effect,token,factor=1){
 const h=$('heroActor');if(!h)return;h.dataset.motion=currentClass().id;h.style.setProperty('--attack-duration',.65*factor+'s');h.style.setProperty('--frame-x','33.333333%');
 if(!motionAllowed()){h.dataset.motion='idle';h.style.setProperty('--frame-x','0%');return}
 const frame=(x,ms)=>classAttackTimers.push(setTimeout(()=>{if(token!==combatSerial)return;if(!motionAllowed()){h.style.setProperty('--frame-x','0%');h.dataset.motion='idle';return}h.style.setProperty('--frame-x',x+'%')},ms*factor));
 frame(66.666667,210);frame(100,390);frame(0,620);classAttackTimers.push(setTimeout(()=>{if(token===combatSerial)h.dataset.motion='idle'},650*factor));
}
// Each skill owns a painted four-frame sequence; shared mechanics never share visual identity.
const SKILL_VFX=CLASS_SKILLS.map((v,k)=>({id:k,atlas:CLASSES[Math.floor(k/4)].id,row:k%4,effect:v[1],travel:[4,12,16,17,18].includes(k),size:[62,65,78,82,60,66,73,80,68,72,70,82,73,78,76,86,59,70,72,82][k]}));
function spawnClassFx(effect,big=false,phase='impact',skillId=-1,echo=false,factor=1){
 if(!motionAllowed()||activeScreen!=='home'||view||document.hidden)return;const layer=$('classFx');if(!layer)return;
 const visual=SKILL_VFX[skillId>=0?skillId:classSkillIds().find(k=>CLASS_SKILLS[k][1]===effect)??classSkillIds()[0]];
 if(!visual)return;
 // A stationary melee wind-up sprite floats beside the waist, detached from the weapon.
 // Let the character's swing provide the wind-up; show the painted slash on impact only.
 if(phase==='charge'&&!visual.travel&&['cleave','cross','quake','storm','holy','shield'].includes(visual.effect))return;
 const node=document.createElement('div');node.className=`painted-impact effect-${visual.effect} phase-${phase} ${big?'skill-impact':'normal-impact'} ${echo?'impact-echo':''} ${visual.travel?'travelling':''}`;
 node.dataset.skill=String(visual.id);node.style.setProperty('--vfx-atlas','var(--vfx-'+visual.atlas+')');node.style.setProperty('--vfx-row',visual.row*100/3+'%');node.style.setProperty('--vfx-size',visual.size+'%');node.style.setProperty('--vfx-duration',(echo?.24:phase==='charge'?.27:.64)*factor+'s');
 const rect=$('battle').getBoundingClientRect(),hero=$('heroActor').getBoundingClientRect(),enemy=combatTargetNode().getBoundingClientRect();
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const source={x:clamp(hero.left-rect.left+hero.width*.67,rect.width*.15,rect.width*.65),y:clamp(hero.top-rect.top+hero.height*.43,rect.height*.2,rect.height*.74)};
 const target={x:clamp(enemy.left-rect.left+enemy.width*.5,rect.width*.35,rect.width*.84),y:clamp(enemy.top-rect.top+enemy.height*.48,rect.height*.25,rect.height*.70)};
 const descending=['meteor','judgment','rain','lightning'].includes(visual.effect);
 const anchor=phase==='charge'?(descending?{x:target.x,y:Math.max(40,target.y-rect.height*.15)}:source):skillId>=0&&skillMeta(skillId).target==='self'?{x:hero.left-rect.left+hero.width*.5,y:hero.top-rect.top+hero.height*.5}:target;
 node.style.left=anchor.x+'px';node.style.top=anchor.y+'px';
 node.style.setProperty('--flight-x',target.x-source.x+'px');node.style.setProperty('--flight-y',target.y-source.y+'px');
 node.innerHTML=phase==='charge'||echo?'<i class="painted-vfx-frame"></i>':'<i class="painted-vfx-frame frame-peak"></i><i class="painted-vfx-frame frame-spread"></i><i class="painted-vfx-frame frame-decay"></i>';layer.appendChild(node);setTimeout(()=>node.remove(),(phase==='charge'?285:echo?260:700)*factor);while(layer.children.length>6)layer.firstElementChild.remove();
}
function hit(){return performClassAttack()}
function cast(i,automatic=false){if(!Number.isInteger(i)||i<0||i>3||!s.classId)return false;const k=s.slots[i];if(!slotOpen(i)||!skillUnlocked(k)||!s.skills[k]){if(!automatic)notice('스킬 해금과 장착 상태를 확인하세요');return false}if(cooldowns[i]>0){if(!automatic)notice('재사용 대기 '+Math.ceil(cooldowns[i])+'초');return false}if(!performClassAttack(k,automatic))return false;cooldowns[i]=SKILL_RULES[k].cd;paintCooldowns();return true}
resetSave=actionLayer('resetSave','professions',resetSave,prev=>function(){cancelCombatAnimation();prev();classPreview='warrior';classPreviewTier=0;showClassOnboarding(true)});
load=actionLayer('load','professions',load,prev=>function(){cancelCombatAnimation();prev();unlockClassSkills();classPreview=s.classId||'warrior';classPreviewTier=0});
function initClassesCombat(){warmClassArt(s.classId||'warrior');unlockClassSkills();classPreview=s.classId||'warrior';showClassOnboarding();paint();save()}
// A delayed impact belongs to one encounter and must never follow a reset or travel.
travel=actionLayer('travel','professions',travel,prev=>function(d){cancelCombatAnimation();return prev(d)});
retryBoss=actionLayer('retryBoss','professions',retryBoss,prev=>function(){cancelCombatAnimation();return prev()});
retreatBoss=actionLayer('retreatBoss','professions',retreatBoss,prev=>function(){cancelCombatAnimation();return prev()});
resetTestCombat=actionLayer('resetTestCombat','professions',resetTestCombat,prev=>function(){cancelCombatAnimation();return prev()});
