/* Profile, accessible graphic switches, and isolated test sessions. */
'use strict';
const CLIENT_VERSION='2.20.1';
const GAME_NOTICES=[
 {id:'layout-audit-2201',date:'2026.11.05',tag:'오류 수정',title:'이미지 잘림과 메뉴 배치 수정',body:'직업·스킨 미리보기와 장비 77종의 이미지 비율을 수정했습니다. 장신구 슬롯과 전투력, 유물 소개, 잠긴 스킬 표시를 정리하고 도감의 마지막 줄이 보상 버튼에 가려지지 않도록 개선했습니다. 상세창을 닫고 탭을 이동할 때 버튼이 반응하지 않던 문제도 수정했습니다.'},
 {id:'ui-renewal-2200',date:'2026.11.05',tag:'UI 개편',title:'새로운 모험 화면과 메뉴',body:'전투 화면, 상단 정보, 하단 메뉴, 기능 탭, 팝업과 상세 카드를 새롭게 정리했습니다. 하위 탭을 상단에 배치하고 버튼과 글자, 여백을 통일했습니다. 캐릭터 체력은 머리 위에서 확인할 수 있으며 대지 가르기 효과음은 직전보다 25% 낮췄습니다.'},
 {id:'guild-roster-2191',date:'2026.11.05',tag:'업데이트',title:'기사단 명부와 새 길드 회관',body:'길드 화면에 정보·길드원·임무·상점 탭을 추가했습니다. 길드원 직업·레벨·전투력·역할·기여도를 확인하고 정렬하거나 상세 정보를 열 수 있습니다. 길드장 공지와 활동 기록, 기부에 따른 길드 경험치를 표시합니다. 테스트 단원은 실제 유저와 구분합니다. 자동전투·보스도전·배속 버튼은 직전 크기보다 20% 확대했습니다.'},
 {id:'online-layout-2190',date:'2026.11.05',tag:'업데이트',title:'거점 테스트와 작은 전투 버튼',body:'길드 가입·기부·상점, 훈련 아레나, 월드 보스 테스트 도전을 열었습니다. 현재 테스트 상대와 이 기기의 기록으로 플레이하며 실제 서버 공유는 연결 전입니다. 명장 세트 효과의 세로 줄바꿈을 수정하고 제작 기록 탭을 제거했습니다. 전투 제어 버튼의 보이는 지름을 50% 줄이고 대지 가르기 음량을 25% 낮췄습니다.'},
 {id:'earth-impact-2185',date:'2026.11.05',tag:'사운드 수정',title:'대지 가르기 충격음 교체',body:'대지 가르기를 강한 첫 충격과 잔향이 있는 기존 게임용 효과음으로 교체하고, 중저음 균형을 조정했습니다. 다른 스킬과 배경음 설정은 유지됩니다.'},
 {id:'warrior-recordings-2184',date:'2026.11.05',tag:'사운드 수정',title:'분쇄 연격과 대지 가르기 원음 교체',body:'분쇄 연격은 실제 금속 무기의 연속 충돌 녹음으로, 대지 가르기는 돌이 바닥에 부딪혀 깨지는 녹음 기반 효과음으로 교체했습니다. 전자음이나 합성 레이어 없이 원래 속도로 재생합니다.'},
 {id:'earth-cleave-impact-2183',date:'2026.11.05',tag:'사운드 수정',title:'대지 가르기 — 강한 충격과 잔향',body:'대지 가르기의 짧은 돌 마찰음을 강한 첫 타격과 잔향이 있는 기존 게임용 폭발 효과음으로 교체했습니다. 원본 전체를 한 번 재생하며, 다른 스킬과 배경음 설정은 유지됩니다.'},
 {id:'earth-cleave-stage-music-2182',date:'2026.11.05',tag:'사운드 수정',title:'대지 가르기 타격음과 스테이지 배경음',body:'워리어 대지 가르기의 저음 위주 효과음을 중음역이 뚜렷한 지면 충격음으로 교체했습니다. 자동 배경음은 스테이지 보스에서도 모험 음악을 이어서 재생하며, 보스 러시·던전·무한의 탑에서 전투 음악으로 전환합니다.'},
 {id:'normal-attacks-2181',date:'2026.11.05',tag:'사운드',title:'직업마다 달라진 일반 공격',body:'워리어·섀도우·성기사·마도사·아처의 일반 공격을 각각 기존 게임용 효과음으로 교체했습니다. 치명타에서도 직업별 소리가 유지되며 공격 한 번에 원본 효과음 한 번만 재생됩니다. 기사 정보 → 설정의 일반 공격 버튼에서 현재 직업의 소리를 미리 들어보세요.'},
 {id:'game-skill-audio-2180',date:'2026.11.05',tag:'사운드',title:'다섯 직업, 20개의 게임 효과음',body:'모든 직업의 스킬 사운드를 Flare·Heroes of Hawks Haven·Summoning Wars 및 공개 게임 효과음으로 교체했습니다. 스킬마다 완성된 원본 한 개를 사용하고 음량만 맞췄습니다. 원래 속도로 재생되며 기사 정보 → 설정에서 현재 직업의 네 스킬을 미리 들을 수 있습니다.'},
 {id:'balance-audio-2170',date:'2026.11.05',tag:'업데이트',title:'장비의 개성과 성장의 선택',body:'신규 기사는 일반 장비와 분산된 세트로 시작합니다. 세트 15종에 치명타·생명력·공격속도·스킬 피해 특성을 나누고 장비 상세에서 교체 전후 능력을 비교할 수 있습니다. 성장 강화는 누적 효과와 실제 일괄 비용을 표시하며 신규 기사 미션의 목표를 높였습니다. 월 출석은 간결하게, VIP 선물은 좌우 스와이프로 볼 수 있습니다. 지정된 16개 직업 스킬과 아처 일반 공격을 교체하고, 이전 대검 강타음을 모루로 옮겼습니다. 보상은 피아노 없이 더 선명한 동전 소리로 재생됩니다. 기존 장비와 수령 기록은 유지됩니다.'},
 {id:'warrior-forge-2161',date:'2026.11.05',tag:'업데이트',title:'대검의 울림과 실제 모루 소리',body:'워리어 스킬 4개의 사운드를 모두 새 검 타격과 바람 가르기 녹음으로 교체했습니다. 모루는 실제 대장장이의 망치·모루 녹음만 사용하고 섞여 있던 둔탁한 충격음을 제거했습니다. 제작음의 금속 울림을 더 선명하게 키웠으며 제작 중에도 전투 효과음은 계속 재생됩니다.'},
 {id:'audio-2160',date:'2026.11.05',tag:'업데이트',title:'새 배경음과 스킬별 전투 사운드',body:'모험·메뉴·보스전 배경음을 새 곡으로 교체했습니다. 검 타격과 마법 소리를 바꾸고 재생 음량을 20% 낮췄습니다. 5개 직업의 20개 스킬에 각각 다른 소리를 연결하고 연속 타격음의 중첩을 줄였습니다. 기사 정보 → 설정에서 현재 직업의 스킬 소리도 미리 들어볼 수 있습니다.'},
 {id:'audio-2150',date:'2026.11.05',tag:'업데이트',title:'새로운 선율과 전투의 소리',body:'BGM 세 곡을 녹음 악기 기반의 새로운 곡으로 교체했습니다. 검 베기·금속 타격·화살·원소 마법·모루·보상 효과음을 새로 구성하고 타격 시점에 맞췄습니다. 기사 정보 → 설정에서 배경음과 효과음 볼륨을 따로 조절하고 미리 들어볼 수 있습니다.'},
 {id:'bgm-2140',date:'2026.11.05',tag:'업데이트',title:'성운의 모루에 흐르는 세 가지 선율',body:'모험의 별빛을 따라, 메뉴·모루의 달빛 아래 모루, 보스·던전·무한의 탑의 성운의 시련을 추가했습니다. 기사 정보 → 설정에서 배경음을 켜고 볼륨이나 곡을 선택하세요. 자동 모드는 장면에 맞춰 부드럽게 전환하며 화면을 벗어나면 멈춥니다. 기존 소리 설정은 유지됩니다.'},
 {id:'wardrobe-honors-211',date:'2026.11.04',tag:'업데이트',title:'한눈에 보는 스킨과 빛나는 칭호',body:'기본복부터 이벤트 스킨까지 현재 직업의 스킨 7종을 한 목록에 모았습니다. 운명의 별 칭호 확률을 1%로 높이고, 날개·보석 장식과 별빛 연출을 추가했습니다. VIP 칭호도 같은 장식으로 표시됩니다. 이벤트 기간은 출시 전에는 소모되지 않고 정식 출시일부터 30일간 계산됩니다.'},
 {id:'wheels-2100',date:'2026.11.04',tag:'업데이트',title:'상시 스킨 소환과 한 달 한정 룰렛',body:'상점에서 기본복을 제외한 현재 직업의 희귀·영웅·전설·신화·천상 스킨 5종을 다시 소환할 수 있습니다. 천공 불사조는 별도의 추가 이벤트 스킨이며 메인 화면의 한정 룰렛에서 정식 출시일부터 30일간 참여합니다. 출시 전에는 타이머가 흐르지 않습니다. 원형 판의 보상 그림을 눌러 이름과 확률을 확인하세요. 두 소환의 보장 횟수는 따로 관리됩니다. 이미 보유한 스킨과 레벨은 유지되며, 이벤트 스킨과 칭호도 종료 후 계속 착용할 수 있습니다.'},
 {id:'class-touch-291',date:'2026.11.04',tag:'버그 수정',title:'직업 선택 터치 수정',body:'섀도우·마도서 등 확대된 캐릭터 미리보기의 투명 영역이 직업 선택 버튼을 가리던 문제를 수정했습니다. 처음 직업을 고를 때와 캐릭터의 직업 화면 모두 적용됩니다.'},
 {id:'honors-290',date:'2026.11.04',tag:'업데이트',title:'하나의 불사조, 다섯 직업의 모습',body:'룰렛은 현재 직업의 천공 불사조 스킨 1종, 전용 칭호 1종, 재화·아이템 8종으로 구성됩니다. VIP는 누적 1,000만 원까지 16등급으로 확장하고 승급 선물은 최대 10종으로 늘렸습니다. 도전과제·스테이지·VIP·룰렛 칭호를 모아 장착하세요. 기존 보유 스킨과 레벨, 룰렛 보장 진행, 승급 선물 수령 기록은 이어집니다.'},
 {id:'cleanup-240',date:'2026.11.04',tag:'업데이트',title:'세 개의 거점과 고대 유물',body:'콘텐츠 거점은 길드 회관·아레나·월드 보스만 남기고, 모험 시설은 던전에 모았습니다. 환생을 종료하고 기존 성장 보너스는 보존했습니다. 고대 유물 8종은 STAGE 10부터 80까지 해금됩니다. 공지 아래 보물상자에서 오프라인 보상과 빠른 전투를 이용하세요. 전투 캐릭터는 30% 작게, 몬스터와 보스는 20% 크게 조정하고 마도서·섀도우 스킨을 새롭게 꾸몄습니다.'},
 {id:'quality-230',date:'2026.11.03',tag:'업데이트',title:'여섯 등급의 스킨과 새로운 스킬 연출',body:'기본·희귀·영웅·전설·신화·천상, 직업마다 6종씩 총 30종 스킨을 만나세요. 전용 스킬 20종의 일러스트와 타격 애니메이션을 새로 적용했습니다. 콘텐츠 메뉴의 이미지 비율과 스킨 선택 화면도 정리했습니다. 기존 보유 스킨, 강화 레벨, 직업별 장착 기록은 그대로 이어집니다.'},
 {id:'classes-220',date:'2026.11.03',tag:'업데이트',title:'다섯 직업의 모험이 시작됩니다',body:'워리어·섀도우·성기사·마도서·아처 중 첫 직업을 선택하세요. 직업마다 4개 전용 스킬과 기본·희귀·영웅·전설 스킨이 있습니다. 스킨은 직업의 무기와 스킬을 유지합니다. 클래스별 공격 프레임과 타격 이펙트가 적용됩니다. 기존 레벨·장비·재화와 보유 스킨은 유지·이전됩니다.'},
 {id:'town-214',date:'2026.11.03',tag:'업데이트',title:'성운의 거점과 새 스킨 목록',body:'하단 콘텐츠 메뉴에서 온라인·모험 시설을 한 번에 찾으세요. 우편함은 목록과 전체 수령으로 정리했습니다. 다섯 직업과 직업별 4단계 스킨, 전용 스킬을 추가했습니다. 선택한 스킨은 전투에도 반영됩니다. 모루는 메인 화면의 모루 그림을 누르면 열립니다.'},
 {id:'profile-212',date:'2026.11.03',tag:'업데이트',title:'기사 정보와 플레이 설정 개편',body:'전투 캐릭터 크기를 조정했습니다. 상단 초상화를 누르면 실제 전투 능력치를 확인할 수 있습니다. ON/OFF 설정과 테스트 전용 GM 도구를 추가했습니다.'},
 {id:'worlds-211',date:'2026.11.03',tag:'콘텐츠',title:'8개 지역과 12종의 동료',body:'지역에 맞는 배경, 일반 몬스터 24종과 보스 8종을 만나 보세요. 장비 77종과 펫 12종에 각각 다른 외형이 적용됩니다. 스테이지 이름을 누르면 지역 지도가 열립니다.'},
 {id:'storage-21',date:'2026.11.03',tag:'플레이 안내',title:'진행 기록과 서비스 안내',body:'같은 계정으로 접속하면 서버에 저장한 모험을 이어갑니다. 서버 기록이 없을 때는 저장 관리에서 기기 백업이나 파일을 복구할 수 있습니다.'}
];
// Release builds disable the test tab and all developer actions here.
const TEST_TOOLS_ENABLED = true;
let testSession=null,profileNameDraft=null;
const SETTINGS_ALLOWED=new Set(['auto','autoBoss','autoSkills','autoEquip','autoForge','effects','sound','music','haptics','powerSaving']);
function safeText(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function validNickname(value,minLength=1){const n=String(value||'').normalize('NFKC').trim().replace(/\s+/gu,' ');return /^[\p{L}\p{N} _-]{1,12}$/u.test(n)&&Array.from(n).length>=minLength?n:null}
function extendProfileSave(a){
 a.nickname=validNickname(a.nickname)||'성운기사';
 a.localId=/^NK-[A-Z0-9]{8}$/.test(a.localId||'')?a.localId:'NK-'+Math.random().toString(36).slice(2,10).padEnd(8,'0').toUpperCase();
 a.soundVolume=Number.isFinite(a.soundVolume)?Math.max(0,Math.min(100,Math.round(a.soundVolume))):55;
 a.musicVolume=Number.isFinite(a.musicVolume)?Math.max(0,Math.min(100,Math.round(a.musicVolume))):45;
 a.musicTrack=['auto','starlit-path','moonlit-forge','astral-trial'].includes(a.musicTrack)?a.musicTrack:'auto';
 a.readNotices=Array.isArray(a.readNotices)?a.readNotices.filter(id=>GAME_NOTICES.some(n=>n.id===id)):[];
 for(const key of ['music','haptics','powerSaving'])a[key]=a[key]===true;
 delete a.darkMode;
 return a;
}
function saveTarget(){return testSession?KEY+'_test_session':KEY}
function switchFace(on){return `<span class="switch-face ${on?'is-on':'is-off'}" aria-hidden="true"><span class="switch-word">${on?'ON':'OFF'}</span><span class="switch-thumb"><i></i><i></i><i></i></span></span>`}
function settingRow(key,label,detail='',icon='settings'){
 const on=!!s[key];return `<button class="setting-row" role="switch" aria-checked="${on}" aria-label="${label}" onclick="setPreference('${key}')">${art(icon,'setting-icon')}<span class="setting-copy"><b>${label}</b>${detail?`<small>${detail}</small>`:''}</span>${switchFace(on)}</button>`;
}
function paintBattleSwitch(id,label,on){const el=$(id);el.innerHTML=`<span>${label}</span>${switchFace(on)}`;el.setAttribute('role','switch');el.setAttribute('aria-checked',String(on));el.setAttribute('aria-label',label)}
function setPreference(key){
 if(!SETTINGS_ALLOWED.has(key))return false;
 if(key==='autoForge')forgeNextAt=Date.now()+3000;
 if(key==='haptics'&&(typeof navigator==='undefined'||!('vibrate' in navigator))){notice('이 기기에서는 진동을 지원하지 않습니다');return false}
 s[key]=!s[key];applyPreferences();save();paint();
 if(key==='sound'&&s.sound){wakeAudio();playSound('reward')}if(key==='music'&&s.music)wakeAudio();
 if(key==='haptics'&&s.haptics)navigator.vibrate(35);
 return true;
}
function applyPreferences(){document.body.classList.toggle('power-saving',!!s.powerSaving);document.body.classList.toggle('low-motion',!s.effects);syncMusic()}
function profileTabs(active){return `<nav class="profile-tabs" aria-label="기사 정보 탭">${[['stats','상세 스펙'],['identity','내 정보'],['settings','설정']].map(([id,label])=>`<button aria-pressed="${active===id}" class="${active===id?'active':''}" onclick="profileTab('${id}')">${label}</button>`).join('')}</nav>`}
function profileTab(name){if(name==='settings'){openMenu('settings');return}profileNameDraft=null;view='profile';tab=['stats','identity','settings'].includes(name)?name:'stats';$('content').scrollTop=0;render()}
function statSection(title,rows){return `<section class="spec-section"><h3><span><ui-mark data-shape=spark aria-hidden=true></ui-mark></span> ${title}</h3><dl>${rows.map(([label,value,note])=>`<div><dt>${Object.hasOwn(ADVENTURE_TERMS,label)?termButton(label,label):label}${note?`<small>${note}</small>`:''}</dt><dd>${value}</dd></div>`).join('')}</dl></section>`}
// A fixed reference target keeps the rating stable across screens and encounters.
function skillDamageFactor(){
 return (1+s.relics[2]*.03)*(1+petSpecial('skill'))*(1+setBonuses().skill)*
  weaponModifier('fire')*(1+skinBonus('skill'))*(s.classId==='mage'?1.1:1);
}
const ratingNumberFormat=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:0});
function ratingText(value){return ratingNumberFormat.format(value)}
// Sustained single-target adventure damage at 1x against a fixed 15% armor reference.
function combatPowerFactors(){
 const attack=Math.max(1,power());
 // Auto-combat polls every 100 ms. Average half a tick of waiting to keep small speed gains continuous.
 const cadence=1.15/attackSpeed()+.05,pierce=penetrationMultiplier(.15);
 const critical=1+criticalChance()*criticalDamageBonus();
 const basic=adventureBasicMultiplier()*weaponModifier('storm');
 let freeTime=1,skillRate=0,boost=0,armorBreak=0;
 const dots={burn:{uptime:0,rate:0},poison:{uptime:0,rate:0}};
 for(const [slot,k] of s.slots.entries()){
  if(k<0||!slotOpen(slot)||!skillUnlocked(k))continue;
  const rule=SKILL_RULES[k],meta=skillMeta(k);
  if(meta.status==='heal'&&meta.target!=='all')continue;
  // Skills occupy an attack opportunity. A longer cast also delays the next basic attack.
  const lock=Math.max(cadence,.680,.270+rule.hits*.070);
  // A ready skill waits for the next available attack opportunity.
  const casts=Math.min(1/(rule.cd+cadence/2),freeTime/lock);
  freeTime=Math.max(0,freeTime-casts*lock);
  if(meta.target!=='self'){
   const execute=meta.status==='execute'?1+.35*.6:1;
   skillRate+=casts*skillDamage(k,s.skills[k],true)/attack*meta.factor*execute;
  }
  if(meta.status==='boost')boost+=casts*(k===9?4:6);
  if(meta.status==='break')armorBreak+=casts*6;
  if(dots[meta.status]){
   const dot=dots[meta.status],uptime=casts*4;
   dot.uptime+=uptime;
   dot.rate+=uptime*skillDotRatio(k,s.skills[k],true);
  }
 }
 const armorFactor=pierce+(1.25-pierce)*Math.min(1,armorBreak);
 const direct=(freeTime/cadence*basic+skillRate)*critical*armorFactor*(1+.5*Math.min(1,boost));
 // Reapplications refresh the same status. Its ticks cannot stack or critically strike.
 const ongoing=Object.values(dots).reduce((sum,dot)=>sum+dot.rate/Math.max(1,dot.uptime),0);
 return {offense:direct+ongoing*pierce,effectiveHp:health()/weaponModifier('frost')};
}
function combatPower(attack=power(),factors=combatPowerFactors()){
 const dps=attack*factors.offense;
 if(dps<=0)return 0;
 const hp=factors.effectiveHp;
 // Effective health adds at most 5% of damage output, with diminishing returns.
 return Math.round(100*dps*(1+.05*hp/(hp+6*dps)))/100;
}
function detailedStats(){
 const sets=setBonuses(),pct=n=>(n*100).toFixed(1)+'%',goldFactor=(1+growthBonus(2))*(1+s.relics[3]*.03)*(1+s.legacyGrowth[1]*.05)*(1+petHoldingBonus())*(1+petSpecial('gold'))*(1+(typeof guildPerk==='function'?guildPerk().gold||0:0));
 return {attack:power(),hp:health(),defense:armor(),speed:attackSpeed(),crit:criticalChance(),goldFactor,sets,pct};
}
function statsPane(){const v=detailedStats(),p=v.pct;
 return `<div class="spec-identity">${faceControl()}<div><strong>${safeText(s.nickname)}</strong>${profileTitleControl()}<span>Lv.${s.level} · STAGE ${stageText(s.stage)}</span></div><b>${ratingText(combatPower(v.attack))}<small>전투력</small></b></div>`+
 statSection('기본 능력',[
 ['최대 체력',num(v.hp)],['공격력',num(v.attack)],['방어력',num(v.defense),'받는 피해 '+(100*armorMitigation(v.defense)).toFixed(1)+'% 감소'],['공격속도',v.speed.toFixed(2)+'×'],['초당 공격 횟수',(v.speed/1.15).toFixed(2)+'회','기본 속도 기준 · 배속 제외']
 ])+statSection('전투 · 획득 효과',[
 ['방어 관통력',p(armorPenetration()),'대상 방어로 막히는 피해의 일부를 회복'],['치명타 확률',p(v.crit)],['치명타 피해',criticalDamageText(100*criticalDamageBonus()),'일반 피해에 더해지는 비율'],['스킬 피해 보너스','+'+p(skillDamageFactor()-1)],['골드 획득 배율',v.goldFactor.toFixed(2)+'×'],['현재 지역 처치 골드',num(campaignKillGold())],['오프라인 보상 최대 시간',Math.min(24,8+s.legacyGrowth[3]*.3+s.relics[6]*.1).toFixed(1)+'시간']
 ])+statSection('수집 · 장착 효과',[
 ['세트 공격력','+'+p(v.sets.attack)],['세트 체력','+'+p(v.sets.hp)],['세트 공격속도','+'+p(v.sets.speed)],['세트 치명타 확률','+'+p(v.sets.critical)+'p'],['세트 치명타 피해','+'+p(v.sets.critDamage)],['세트 스킬 피해','+'+p(v.sets.skill)],['장비 도감','+'+p(collectionBonus())],['스킨 보유 효과',outfitEffectText(holdingOutfitStats())],['스킨 착용 효과',outfitEffectText(wornOutfitStats())],['동료 보유 효과','공격력·골드 +'+p(petHoldingBonus())],['동행 동료',s.activePet>=0?COMPANIONS[s.activePet][0]+' Lv.'+s.pets[s.activePet]:'미장착']
 ])+`<p class="profile-footnote">방어율 15% 기준, 전투력은 예상 초당 피해에 생존 보너스(최대 5%)를 더합니다.<br>방어력에 따른 피해 감소는 최대 40%입니다.</p><button class="gold-button profile-wide" onclick="navigate('character','equipment')">장비 관리로 이동</button>`;
}
function profilePopup(){const active=['stats','identity','settings'].includes(tab)?tab:'stats';return profileTabs(active)+(active==='identity'?identityPane():active==='settings'?settingsPane():statsPane())}
function identityPane(){return `<div class="identity-heading">${faceControl()}<div><strong>${safeText(s.nickname)}</strong>${profileTitleControl()}<span>Lv.${s.level} · 성운의 기사</span><small>로컬 ID ${safeText(s.localId)}</small></div><button class="edit-name" onclick="openNameEditor()" aria-label="기사 이름 변경"><ui-mark data-shape=edit aria-hidden=true></ui-mark></button></div><div class="profile-body"><div class="profile-character">${wornCostumeSprite()}<small>${safeText(wornCostumeName())}</small><button class="gold-button purple" onclick="navigate('character','costume')">꾸미기</button></div><div class="profile-links"><span class="server-status"><i></i> ${testSession?'테스트 세션':'계정 모험'}</span><small>이 기기에서 플레이 중</small>${[
 ['servers','서버 선택','dungeon'],['notices','게임 공지','quests'],['support','도움말 · 지원','mail'],['saveManager','저장 관리','inventory']
 ].map(([key,label,icon])=>`<button onclick="${key==='notices'?'openGameNotices()':`openMenu('${key}')`}">${art(icon)}<span>${label}</span>${key==='notices'&&hasUnreadNotices()?'<i class="notice-pip"></i>':'<span class="link-arrow"><ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></span>'}</button>`).join('')}</div></div><div class="local-account-note"><b>기기 저장 방식</b><p>이 기기의 저장 ID입니다. 기기 간 자동 동기화는 지원하지 않습니다.</p></div>`}
function openNameEditor(){profileNameDraft=s.nickname;openMenu('editName')}
function nameEditor(){return nicknameField(profileNameDraft??s.nickname)+'<button class="gold-button profile-wide" onclick="saveNickname()">이름 저장</button>'}
function saveNickname(){return submitNickname(null)}
const BASIC_PREFERENCES = [
 ['music','배경음'], ['sound','효과음'], ['powerSaving','절전 모드'],
 ['effects','전투 연출'], ['haptics','진동']
];
const SETTINGS_MARKS = {
 music:'<path d="M9 17V6l11-2v11M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
 sound:'<path d="M4 9h4l5-4v14l-5-4H4zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
 powerSaving:'<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M10 2h4M13 8l-3 5h4l-3 5"/>',
 effects:'<path d="m13 2 2.2 6.6L22 11l-6.8 2.4L13 20l-2.2-6.6L4 11l6.8-2.4zM4 2v4M2 4h4"/>',
 haptics:'<rect x="8" y="4" width="8" height="16" rx="2"/><path d="m5 7-2 3 2 4-2 3m16-10 2 3-2 4 2 3"/>'
};
function basicPreference(key,label){
 const icon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+SETTINGS_MARKS[key]+'</svg>';
 return `<button type="button" class="pref-switch" role="switch" aria-checked="${!!s[key]}" aria-label="${label}" data-pref="${key}" onclick="setPreference('${key}')">${icon}<strong>${label}</strong>${switchFace(s[key])}</button>`;
}
function settingsLink(label,viewName){
 return `<button type="button" class="pref-link" onclick="openMenu('${viewName}')">${label}<span aria-hidden="true"><ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></span></button>`;
}
function settingsIsTest(){return TEST_TOOLS_ENABLED && view==='settings' && tab==='test'}
function selectSettingsTab(name){
 if(view!=='settings' || (name==='test' && !TEST_TOOLS_ENABLED))return;
 tab=name==='test'?'test':'';render();$('content').scrollTop=0;
 $('content').querySelector('.pref-tabs [aria-pressed="true"]')?.focus();
}
function settingsPane(){
 const test=settingsIsTest();
 const main=test
  ? `<div class="pref-tools">${settingsLink(testSession?'GM 도구 · 테스트 진행 중':'GM 테스트 모드','gm')}${settingsLink('효과음 미리듣기','testSounds')}${settingsLink('진단 정보','testDiagnostics')}</div>`
  : `<div class="pref-list">${BASIC_PREFERENCES.map(([key,label])=>basicPreference(key,label)).join('')}</div><div class="pref-shortcuts">${settingsLink('음량 · 배경음 선택','audioOptions')}${settingsLink('플레이 관리','playOptions')}</div>`;
 const tabs=TEST_TOOLS_ENABLED?`<nav class="pref-tabs" aria-label="설정 구분"><button type="button" aria-pressed="${!test}" onclick="selectSettingsTab('basic')">설정</button><button type="button" aria-pressed="${test}" onclick="selectSettingsTab('test')">테스트</button></nav>`:'';
 return `<section class="pref-sheet" data-page="${test?'test':'basic'}"><div class="pref-frame">${main}${test?'':'<nav class="policy-links" aria-label="게임 운영 안내"><a href="./operating-info.html#terms">이용약관</a><a href="./operating-info.html#privacy">개인정보 처리방침</a></nav>'}<small class="pref-version">버전 ${CLIENT_VERSION}</small></div>${tabs}</section>`;
}
function playOptions(){
 const auto=[['auto','자동 전투','equipment'],['autoBoss','보스 자동 도전','dungeon'],['autoSkills','스킬 자동 사용','skills'],['autoForge','자동 제작','forgeIcon'],['autoEquip','좋은 장비 자동 장착','gear2']];
 return '<div class="switch-list">'+auto.map(([key,label,icon])=>settingRow(key,label,'',icon)).join('')+'</div>'+
 `${testSession?`<div class="kv"><span>전투 엔진</span><b>${enemyUnity.engine}</b></div>`:''}<div class="action-row"><button class="gold-button purple" onclick="toggleBattleSpeed()">전투 속도 ×${s.speedPref||s.speed}</button><button class="gold-button purple" onclick="toggleFullscreen()">전체 화면</button></div><button class="settings-link" onclick="openMenu('saveManager')">저장 · 백업 관리 <span><ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></span></button><button class="settings-link" onclick="startPlayerJourney()">첫 모험 안내 · ${guidance().status==='paused'?'이어하기':'다시 보기'} <span><ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></span></button>`;
}
settingsUI=function(){return settingsPane()};
EXTRA_POPUPS.settings=['설정',settingsPane];
EXTRA_POPUPS.playOptions=['플레이 관리',playOptions];
EXTRA_POPUPS.audioOptions=['음량 · 배경음 선택',()=>soundSettings()+musicSettings()];
if(TEST_TOOLS_ENABLED){
 EXTRA_POPUPS.testSounds=['효과음 미리듣기',()=>settingRow('sound','효과음','','skills')+soundPreviewTools()];
 EXTRA_POPUPS.testDiagnostics=['진단 정보',()=>'<div class="diagnostic-copy">'+safeText(diagnosticText())+'</div><button class="gold-button profile-wide" onclick="copyDiagnostics()">진단 정보 복사</button><div class="diagnostic-copy" id="diagnosticCopy" hidden></div>'];
}

// Each coupon has a stable ID so formatting changes cannot grant the same reward twice.
const REWARD_CODES = new Map([
 ['26111101', {id:'folzun-first-gift', rewards:{gems:100}}],
 // Test code (remove before the public launch): anyone who knows it can use it once per account.
 ['T1E0S2T9', {id:'test-t1e0s2t9', rewards:{gold:1000000,gems:10000}}],
 // Test code (remove before the public launch): the T1E0S2T9 gift plus 100,000 of every other resource.
 ['TEST4567', {id:'test-test4567', rewards:{gold:1000000,gems:10000,ore:100000,stones:100000,starIron:100000,forgeGuards:100000,
  shards:100000,petShards:100000,relicShards:100000,summonTickets:100000,petTickets:100000,rouletteCoins:100000,eventCoins:100000,
  passCoins:100000,tickets:100000}}]
]);

function rewardCodePane(){
 return `<form id="rewardCodeForm" onsubmit="event.preventDefault();submitRewardCode(this)">
  <label class="field-label" for="rewardCodeNumber">보상 코드</label>
  <input class="profile-input" id="rewardCodeNumber" name="code" type="text" inputmode="text" autocapitalize="characters" spellcheck="false" enterkeyhint="done" maxlength="24" autocomplete="off" placeholder="코드 8자리" aria-describedby="rewardCodeHint rewardCodeStatus">
  <p class="small" id="rewardCodeHint">보상코드는 계정당 1회 보상 받을 수 있습니다. (중복 사용불가)</p>
  <button class="gold-button profile-wide" type="submit">보상 받기</button>
  <p id="rewardCodeStatus" role="status" aria-live="polite" aria-atomic="true"></p>
 </form>`;
}

// A valid code puts a gift in the mailbox. Taking it from the mail is the one-time coupon claim
// (the server's 'coupon' rule), so a code still pays once per account however often it is typed.
function redeemRewardCode(raw){
 const code=String(raw).normalize('NFKC').replace(/[\s-]/g,'').toUpperCase();
 if(!code)return '보상 코드를 입력하세요.';
 if(!/^[0-9A-Z]{8}$/.test(code))return '영문·숫자 8자리 코드를 입력하세요.';
 const coupon=REWARD_CODES.get(code);
 if(!coupon)return '등록되지 않은 코드입니다. 코드를 확인해 주세요.';
 const used=Array.isArray(s.redeemedRewardCodes)?s.redeemedRewardCodes:[];
 const inbox=Array.isArray(s.couponInbox)?s.couponInbox:[];
 if(used.includes(coupon.id)||inbox.includes(coupon.id))return '이미 사용한 코드입니다. 우편함을 확인해 주세요.';
 s.couponInbox=[...inbox,coupon.id];extendMailbox(s);save();
 if(!storageOK){s.couponInbox=inbox;extendMailbox(s);return '저장에 실패했습니다. 다시 시도해 주세요.'}
 paint();
 return {...coupon,mailed:true};
}

function submitRewardCode(form){
 const input=form.elements.code;
 const result=redeemRewardCode(input.value);
 if(result?.then)return result.then(value=>showRewardCodeResult(form,input,value));
 return showRewardCodeResult(form,input,result);
}
function showRewardCodeResult(form,input,result){
 const status=form.querySelector('[role="status"]');
 if(typeof result==='string'){
  status.textContent=result;
  return;
 }
 input.value='';
 input.blur();
 status.innerHTML='<strong>우편함으로 보상을 보냈습니다.</strong>'+rewardsHTML(result.rewards)+'<button type="button" class="muted-button profile-wide" onclick="openMenu(\'mail\')">우편함 열기</button>';
 hydrateArt(status);
 paint();
 if(result.mailed){couponMailedResult=result;openMenu('couponMailed');playSound?.('reward')}
}
EXTRA_POPUPS.rewardCode=['보상 코드',rewardCodePane];
// A small window right after a code is accepted, so the player knows where the gift went.
let couponMailedResult=null;
EXTRA_POPUPS.couponMailed=['보상 코드',()=>{const r=couponMailedResult;if(!r)return '<p>우편함을 확인해 주세요.</p>';
 return '<div class="coupon-mailed"><span class="coupon-mailed-icon">'+art('mail')+'</span><h3>보상을 우편함으로 보냈습니다</h3><p>우편함에서 보상을 받아 주세요.</p>'+rewardsHTML(r.rewards)+
  '<div class="action-row"><button class="gold-button" onclick="openMenu(\'mail\')">우편함 열기</button><button class="muted-button" onclick="dismissPopup()">확인</button></div></div>'}];
// fix13s: newest notice first, whatever order the files added them in.
function sortedNotices(){return GAME_NOTICES.map((n,i)=>[n,i]).sort((a,b)=>String(b[0].date).localeCompare(String(a[0].date))||a[1]-b[1]).map(x=>x[0])}
function hasUnreadNotices(){return GAME_NOTICES.some(n=>!s.readNotices?.includes(n.id))}
function openGameNotices(){s.readNotices=GAME_NOTICES.map(n=>n.id);save();openMenu('notices')}
function noticesPopup(){
 return sortedNotices().map((n,i)=>`<details class="news-entry" ${i===0?'open':''}><summary><time>${safeText(n.date)}</time> ${safeText(n.title)}</summary><p>${safeText(n.body)}</p></details>`).join('');
}
function serversPopup(){return `<button class="server-card selected" onclick="selectLocalServer()"><span class="server-orb"></span><span><b>계정 모험</b><small>${testSession?'테스트를 종료하고 돌아갑니다':saveGuard.status()}</small></span><strong>${testSession?'돌아가기':'접속 중'}</strong></button><button class="gold-button profile-wide" onclick="openMenu('saveManager')">저장 관리</button>`}
function selectLocalServer(){if(testSession)leaveTestMode();else notice(saveGuard.status())}
function supportPopup(){return `${[
 ['게임 기록은 어디에 저장되나요?','기기에 자동 저장하고 같은 계정의 서버 기록과 동기화합니다.'],
 ['다른 기기에서 이어 하고 싶어요.','새 기기에서 같은 계정으로 접속하면 마지막 서버 기록으로 이어집니다.'],
 ['소리가 나지 않아요.','배경음·효과음을 켜고 화면을 터치하세요. 기기 무음과 브라우저 소리 권한도 확인하세요.'],
 ['보스에 막혔어요.','자동 보스 도전을 끄면 직전 스테이지에서 강화 재료를 모을 수 있습니다.'],
 ['다이아 구매와 교환 코드는 어디에 있나요?','다이아는 상점에서, 코드는 전체 메뉴 → 보상 코드에서 확인하세요.'],
 ['문제를 전달하려면 어떻게 하나요?','오류가 난 화면과 진행 순서를 함께 적어 주세요.']
 ].map(([q,a])=>`<details class="help-item"><summary>${q}</summary><p>${a}</p></details>`).join('')}`}
function diagnosticText(){return `성운의 모루 ${CLIENT_VERSION}\n환경: ${testSession?'테스트 세션':'계정 모험'}\n저장 ID: ${s.localId}\n레벨: ${s.level} / 스테이지: ${stageText(s.stage)}\n자동 저장: ${storageOK?'정상':'확인 필요'}\n화면: ${activeScreen} / ${screenTab}`}
async function copyDiagnostics(){if(!TEST_TOOLS_ENABLED)return;try{await navigator.clipboard.writeText(diagnosticText());notice('진단 정보를 복사했습니다')}catch(e){const el=$('diagnosticCopy');el.hidden=false;el.textContent=diagnosticText();notice('아래 진단 정보를 길게 눌러 복사하세요')}}
function saveManager(){return `<div class="save-status"><span class="server-orb"></span><div><b>${testSession?'테스트 저장본 사용 중':storageOK?'자동 저장 사용 중':'자동 저장 확인 필요'}</b><small>${testSession?'본 플레이 기록은 보존됩니다':saveGuard.status()}</small></div></div><p class="small">서버 기록을 우선 복구합니다. 서버에 저장이 없을 때만 기기 백업이나 파일을 사용할 수 있습니다.</p><div class="save-actions"><button class="gold-button" onclick="saveNow()">지금 저장</button><button class="gold-button purple" onclick="exportSave()" ${testSession?'disabled':''}>저장 파일 내보내기</button><button class="gold-button purple" onclick="saveGuard.restoreBackup()" ${testSession?'disabled':''}>백업에서 복구</button><button class="gold-button purple" onclick="$('importFile').click()" ${testSession?'disabled':''}>저장 파일 가져오기</button></div>${testSession?'<p class="profile-footnote">테스트 중에는 내보내기·가져오기가 제한됩니다.</p>':''}<div class="danger-zone"><b>${testSession?'테스트 기록 초기화':'계정 모험 초기화'}</b><p>장비·재화·진행 기록을 처음 상태로 되돌립니다.</p><button onclick="resetSave()">진행 기록 초기화</button></div>`}
function saveNow(){
 if(saveGuard.locked())return false;
 save();
 if(!storageOK)return false;
 void saveGuard.sync(true);notice('기기에 저장했습니다');return true;
}
const normalExportSave=exportSave;
exportSave=function(){if(testSession){notice('테스트 저장본은 내보낼 수 없습니다');return false}save();normalExportSave()};
const normalValidateImport=validateImport;
validateImport=function(data){if(testSession)throw new Error('테스트 종료 후 저장 파일을 가져오세요');return normalValidateImport(data)};
const normalResetSave=resetSave;
resetSave=function(){normalResetSave();if(testSession)s.testOnly=true;applyPreferences();save()};
function gmPopup(){
 if(!testSession)return `<div class="gm-hero">${art('forgeIcon')}<h3>GM 테스트 모드</h3><p>현재 기록의 복사본으로 테스트합니다.</p></div><div class="test-explainer"><div><b>본 플레이 보존</b><span>테스트 변경 사항은 본 기록에 반영되지 않습니다.</span></div><div><b>수동 활성화</b><span>테스트에 들어온 후 GM 스위치를 켜세요.</span></div><div><b>종료 시 복귀</b><span>새로고침하거나 종료하면 원래 모험으로 돌아갑니다.</span></div></div><button class="gold-button profile-wide" onclick="enterTestMode()">테스트 모드 시작</button>`;
 return `<div class="gm-session-label"><i></i> 테스트 전용 · 본 기록 미반영</div><button class="setting-row gm-toggle" role="switch" aria-checked="${testSession.enabled}" aria-label="GM 기능 활성화" onclick="toggleGM()">${art('forgeIcon','setting-icon')}<span class="setting-copy"><b>GM 기능 활성화</b><small>현재 테스트 세션에서만 사용</small></span>${switchFace(testSession.enabled)}</button><button type="button" class="setting-row gm-toggle" style="min-height:44px" role="switch" aria-checked="${s.testUnlockAll===true}" aria-label="모든 기능 열기" onclick="toggleTestFeatureUnlocks()">${art('settings','setting-icon')}<span class="setting-copy"><b>모든 기능 열기</b><small>이 테스트에서 스테이지 제한 해제</small></span>${switchFace(s.testUnlockAll===true)}</button><fieldset class="gm-tools" ${testSession.enabled?'':'disabled'}><legend>테스트 도구</legend><div class="gm-action-grid">${[['resources','재화팩 지급','골드 100만 · 다이아 1만'],['equipment','장비 66종 지급','6부위 · 11등급'],['pets','펫 12종 지급','모든 동료 Lv.1'],['costumes','직업 스킨 30종 지급','모든 스킨 외형 테스트'],['skills','모든 스킬 습득','미습득 스킬 Lv.1'],['growth','성장 Lv.100','5개 기본 능력'],['heal','체력 회복','기사 HP 완전 회복']].map(([key,label,desc])=>`<button onclick="gmAction('${key}')"><b>${label}</b><small>${desc}</small></button>`).join('')}</div><h4>구매 혜택 테스트</h4><div class="gm-action-grid"><button onclick="enableTestSeasonPass()" ${hasPremiumSeasonPass()?'disabled':''}>${hasPremiumSeasonPass()?'유료 패스 적용 완료':'유료 시즌 패스 활성화'}</button></div><div class="gm-stage-input"><label for="gmVipLevel">VIP 등급</label><select id="gmVipLevel" data-live-input="true" onchange="setVipPreview(Number(this.value))">${VIP_LEVELS.map((_,i)=>`<option value="${i+1}" ${vipPreview===i+1?'selected':''}>VIP ${i+1}</option>`).join('')}</select><button class="gold-button" onclick="previewVipEntitlement();notice('테스트 VIP 적용')">적용</button></div><h4>지역 · 보스 이동</h4><div class="gm-region-grid">${BIOMES.map((b,i)=>`<div><button onclick="gmStage(${i*30+1})">${b.name}</button><button onclick="gmStage(${i*30+30})">보스</button></div>`).join('')}</div><div class="gm-stage-input"><label for="gmStageInput">스테이지 번호</label><input id="gmStageInput" data-live-input="true" type="number" min="1" max="${CAMPAIGN_LIMIT}" value="${s.stage}"><button class="gold-button" onclick="gmStage(Number($('gmStageInput').value))">이동</button></div><button class="gold-button purple profile-wide" onclick="gmAction('defeat')">현재 몬스터 처치</button></fieldset><button class="gm-exit" onclick="leaveTestMode()">테스트 종료 · 본 플레이로 복귀</button>`;
}
function resetTestCombat(){dungeonRun=null;cooldowns=[0,0,0,0];battleElapsed=0;battleSlowUntil=0;combatTimer=0;pendingOffline=null;lastLoot=s.lastLoot||[];s.enemyHp=maxHp();heroCurrentHp=health();forgeNextAt=Date.now()+3000}
function enterTestMode(){
 if(!TEST_TOOLS_ENABLED || testSession)return false;
 if(saveGuard.isBusy()){notice('서버 처리 완료 후 테스트 모드를 시작하세요');return false}
 if(dungeonRun||forgeBusy){notice('진행 중인 도전 또는 제작이 끝난 후 테스트를 시작하세요');return false}
 save();if(!storageOK){notice('본 기록을 저장할 수 없어 테스트를 시작하지 않았습니다');return false}testSession={saved:JSON.stringify(s),enabled:false};s=JSON.parse(testSession.saved);s.testOnly=true;s.testUnlockAll=false;s.auto=false;s.autoForge=false;resetTestCombat();navigate('home');$('testRibbon').hidden=false;save();paint();openMenu('gm');return true;
}
function toggleGM(){if(!TEST_TOOLS_ENABLED || !testSession)return false;testSession.enabled=!testSession.enabled;render();notice(testSession.enabled?'테스트 GM을 활성화했습니다':'테스트 GM을 비활성화했습니다');return true}
function toggleTestFeatureUnlocks(){
 if(!TEST_TOOLS_ENABLED||!testSession)return false;
 s.testUnlockAll=!s.testUnlockAll;
 if(!s.testUnlockAll)popupStack=[];
 save();paint();render();
 return true;
}
function gmAllowed(){return TEST_TOOLS_ENABLED && !!testSession?.enabled}
function gmAction(action){
 if(!gmAllowed())return false;
 if(action==='resources'){for(const [key,amount] of Object.entries({gold:1000000,gems:10000,ore:10000,stones:10000,shards:10000,relicShards:1000,summonTickets:100,petTickets:100,rouletteCoins:100,passCoins:100}))s[key]=Math.min(1e100,s[key]+amount)}
 else if(action==='equipment'){let added=0;for(let p=1;p<7;p++)for(let r=0;r<11;r++){const id='gm_gear_'+p+'_'+r;if(s.gear.some(g=>g.id===id))continue;if(s.gear.length>=GEAR_CAPACITY)break;s.gear.push({id,p,r,plus:0,set:regionalSetAt(),locked:false});s.unlocked[p+'_'+r]=true;added++}notice(`테스트 장비 ${added}종 지급 · 가방 ${s.gear.length}/${GEAR_CAPACITY}`)}
 else if(action==='pets'){COMPANIONS.forEach((_,i)=>s.pets[i]=s.pets[i]||1);if(s.activePet<0)s.activePet=0}
 else if(action==='costumes'){COSTUME_NAMES.forEach((_,i)=>{if(!s.costumes.includes(i)){s.costumes.push(i)}})}
 else if(action==='skills'){SK.forEach((_,i)=>s.skills[i]=s.skills[i]||1);s.maxStage=Math.max(30,s.maxStage)}
 else if(action==='growth'){s.stats=s.stats.map(v=>Math.max(v,100));heroCurrentHp=health()}
 else if(action==='heal')heroCurrentHp=health();
 else if(action==='defeat'){applyDamage(dungeonRun?dungeonRun.hp:s.enemyHp);}
 else return false;
 save();paint();if(action!=='equipment')notice('테스트 저장본에 적용했습니다');return true;
}
function gmStage(target){if(!gmAllowed()||!Number.isInteger(target)||target<1||target>CAMPAIGN_LIMIT){notice('GM 활성화 후 스테이지 1~'+CAMPAIGN_LIMIT+'을 선택하세요');return false}s.stage=target;s.maxStage=Math.max(s.maxStage,target);resetTestCombat();save();navigate('home');paint();notice('테스트 이동 · STAGE '+stageText(target));return true}
function leaveTestMode(){
 if(!testSession)return false;if(forgeBusy){notice('제작 연출이 끝난 후 종료하세요');return false}
 const original=testSession.saved;testSession=null;s=migrate(JSON.parse(original));try{localStorage.removeItem(KEY+'_test_session')}catch(e){}resetTestCombat();$('testRibbon').hidden=true;applyPreferences();navigate('home');save();paint();notice('테스트를 종료하고 본 플레이로 돌아왔습니다');return true;
}
const profilePriorMore=morePopup;
morePopup=function(){return `<div class="menu-profile-card" onclick="openMenu('profile','stats')" role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openMenu('profile','stats')}">${art('portrait')}<div><b>${safeText(s.nickname)}</b><span>Lv.${s.level} · 상세 스펙 보기</span></div><strong><ui-mark data-shape=chevron-right aria-hidden=true></ui-mark></strong></div><div class="menu-utilities">${[['profile','내 정보','portrait'],['notices','게임 공지','quests'],['servers','서버 선택','dungeon'],['support','도움말','mail']].map(([key,label,icon])=>`<button onclick="${key==='profile'?"openMenu('profile','identity')":key==='notices'?'openGameNotices()':`openMenu('${key}')`}">${art(icon)}${label}${key==='notices'&&hasUnreadNotices()?'<i class="notice-pip"></i>':''}</button>`).join('')}</div>`+profilePriorMore()};
Object.assign(EXTRA_POPUPS,{profile:['기사 정보',profilePopup],editName:['기사 이름 변경',nameEditor],notices:['공지',noticesPopup],servers:['서버',serversPopup],support:['도움말',supportPopup],saveManager:['저장 관리',saveManager]});
if(TEST_TOOLS_ENABLED)EXTRA_POPUPS.gm=['GM 테스트',gmPopup];
render=actionLayer('render','profile-and-settings',render,prev=>function(){if(document.activeElement?.dataset?.liveInput&&$('overlay').classList.contains('show')&&['editName','gm','support','online','guildNotice'].includes(view))return;prev()});
const profilePriorNotice=notice;
notice=function(text){profilePriorNotice(text);if(s?.haptics&&typeof navigator!=='undefined'&&navigator.vibrate)navigator.vibrate(20)};
function initProfile(){extendProfileSave(s);try{localStorage.removeItem(KEY+'_test_session')}catch(e){}applyPreferences();document.addEventListener('pointerdown',wakeAudio,{passive:true});document.addEventListener('visibilitychange',()=>{if(document.hidden)stopMusic();else wakeAudio()});document.addEventListener('change',e=>{if(e.target?.id==='importFile')setTimeout(()=>applyPreferences(),100)});save()}
