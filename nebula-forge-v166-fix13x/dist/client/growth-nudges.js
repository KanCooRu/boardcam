'use strict';
// Growth nudges on the device: what changed after crafting, the way back after a lost boss, a mark when gold is
// waiting to be spent, and a banner for each milestone. Nothing here changes rewards or the rules the server
// checks; the only game state it touches is the automatic boss challenge the player had switched on.

// 1. Craft comparison ---------------------------------------------------------------------------------------------
// The equipped items just before a craft, so the result can show old against new (auto equip has already swapped).
let craftBefore=null;
function wornSnapshot(){
 const worn={},items={};
 for(let p=1;p<PARTS.length;p++){const g=equippedItem(p);worn[p]=g?.id||null;items[p]=g?{...g}:null}
 return {owner:s,at:Date.now(),worn,items,power:Math.round(combatPower())};
}
runResultAction=actionLayer('runResultAction','growth-nudges',runResultAction,prev=>function(action,receipt=null){
 if(!receipt&&s&&(action?.kind==='forge'||action?.kind==='masterwork'))craftBefore=wornSnapshot();
 return prev.apply(this,arguments);
});
function gearDelta(next,old){
 const a=gearStat(next),b=old?gearStat(old):{...a,value:0},value=a.value-b.value;
 return {label:a.label,text:signedNumber(value,a.digits)+(a.unit||''),up:value>=0};
}
function craftCompareRows(items){
 const before=craftBefore?.owner===s&&Date.now()-craftBefore.at<180000?craftBefore:null;
 const ids=new Set(items.map(g=>g.id)),owned=new Map(s.gear.map(g=>[g.id,g])),rows=[];
 for(let p=1;p<PARTS.length;p++){
  const worn=equippedItem(p),fresh=items.filter(g=>g.p===p&&!g.salvaged&&owned.has(g.id)).map(g=>owned.get(g.id));
  if(!fresh.length)continue;
  // Worn now and came from this batch: swapped in (by auto equip, or by the button below).
  if(worn&&ids.has(worn.id)&&before&&before.worn[p]!==worn.id){rows.push({p,old:before.items[p],next:worn,worn:true});continue}
  const best=fresh.reduce((a,g)=>!a||gearValue(g)>gearValue(a)?g:a,null);
  if(best&&best.id!==worn?.id&&gearValue(best)>gearValue(worn))rows.push({p,old:worn,next:best,worn:false});
 }
 // One item and nothing better: still show it against the worn one, so the choice is the player's.
 if(!rows.length&&items.length===1){
  const g=owned.get(items[0].id);
  if(g&&!items[0].salvaged&&g.p>0&&s.equipped[g.p]!==g.id)rows.push({p:g.p,old:equippedItem(g.p),next:g,worn:false});
 }
 return rows.slice(0,4);
}
function craftCompareHTML(items){
 if(!Array.isArray(items)||!items.length||!s)return '';
 const rows=craftCompareRows(items);
 if(!rows.length)return '';
 const gain=craftBefore?.owner===s?Math.round(combatPower())-craftBefore.power:0;
 return '<section class="craft-compare" aria-label="장비 비교"><header><b>장비 비교</b>'+(gain>0?'<span class="cc-gain">전투력 ▲ '+ratingText(gain)+'</span>':'')+'</header>'+
  rows.map(({p,old,next,worn})=>{
   const d=gearDelta(next,old);
   return '<div class="cc-row"><span class="cc-art cc-old">'+(old?gearArt(old):'<i class="cc-empty"></i>')+'</span><i class="cc-arrow" aria-hidden="true"></i>'+
    '<span class="cc-art rar'+next.r+'">'+gearArt(next)+'</span><div class="cc-text"><small>'+PARTS[p]+' · <span class="rar'+next.r+'">'+RAR[next.r]+'</span></small><b>'+safeText(equipmentTitle(next))+'</b>'+
    '<em class="'+(d.up?'positive':'negative')+'">'+safeText(d.label)+' '+d.text+(d.up?' ▲':' ▼')+'</em></div>'+
    (worn?'<span class="cc-done">장착됨</span>':'<button type="button" class="gold-button cc-equip" onclick="equipFromCompare(\''+safeText(next.id)+'\')">장착</button>')+'</div>';
  }).join('')+'</section>';
}
function equipFromCompare(id){
 const g=s.gear.find(x=>x.id===id);
 if(!g||g.p===0)return false;
 equip(id);
 if(typeof refreshForgeReceipt==='function')refreshForgeReceipt();
 return true;
}
lootUI=actionLayer('lootUI','growth-nudges',lootUI,prev=>function(items=lastLoot,...rest){
 return craftCompareHTML(items)+prev.call(this,items,...rest);
});

// 2. The way back after a lost boss -------------------------------------------------------------------------------
// A lost boss turns the automatic challenge off. When the player had it on, the boss is tried again as soon as
// combat power has risen 5% since the loss, or after a wait that doubles with each loss at the same boss (1 to 8
// minutes). Switching the automatic challenge by hand ends this.
// owner: the save waiting for a retry; who: the save of the last loss, which keeps counting losses at one boss.
const bossRetry={owner:null,who:null,stage:0,power:0,at:0,tries:0};
const BOSS_RETRY_WAIT=[60,120,240,480],BOSS_RETRY_GAIN=1.05;
retreatBoss=actionLayer('retreatBoss','growth-nudges',retreatBoss,prev=>function(...args){
 const wasAuto=!!s?.autoBoss,stage=s?.stage,boss=typeof stageBossActive==='function'&&stageBossActive();
 const result=prev.apply(this,args);
 if(result!==false&&boss&&s){
  const same=bossRetry.who===s&&bossRetry.stage===stage;
  Object.assign(bossRetry,{owner:wasAuto?s:null,who:s,stage,power:combatPower(),at:Date.now(),tries:same?bossRetry.tries+1:0});
  // The help was drawn inside the retreat; draw it again with the retry line.
  if(typeof paintJourneyPanel==='function')paintJourneyPanel();
 }
 return result;
});
function bossRetryWait(){return BOSS_RETRY_WAIT[Math.min(bossRetry.tries,BOSS_RETRY_WAIT.length-1)]*1000}
function bossRetryPending(){return !!s&&bossRetry.owner===s&&!s.autoBoss}
function checkBossRetry(now=Date.now()){
 if(!bossRetryPending())return false;
 if(dungeonRun||view||activeScreen!=='home'||typeof canChallengeStageBoss!=='function'||!canChallengeStageBoss())return false;
 const stronger=combatPower()>=bossRetry.power*BOSS_RETRY_GAIN,waited=now-bossRetry.at>=bossRetryWait();
 if(!stronger&&!waited)return false;
 s.autoBoss=true;bossRetry.owner=null;
 if(typeof defeatHelp!=='undefined'&&defeatHelp)defeatHelp.visible=false;
 retryBoss();
 milestoneBand(stronger?'강해졌습니다 · 보스에 다시 도전':'보스에 다시 도전합니다','retry');
 save();paint();
 return true;
}
toggleBoss=actionLayer('toggleBoss','growth-nudges',toggleBoss,prev=>function(...args){bossRetry.owner=null;return prev.apply(this,args)});
setPreference=actionLayer('setPreference','growth-nudges',setPreference,prev=>function(key,...args){if(key==='autoBoss')bossRetry.owner=null;return prev.call(this,key,...args)});
// The help after a lost boss points at growth first, with an arrow, and says when the boss is tried again.
defeatHelpHTML=actionLayer('defeatHelpHTML','growth-nudges',defeatHelpHTML,prev=>function(){
 const html=prev();
 if(!html||!defeatHelp?.boss)return html;
 const minutes=Math.max(1,Math.round(bossRetryWait()/60000));
 const line=bossRetryPending()?'5% 강해지면 바로 · '+minutes+'분 뒤 자동 재도전':'강화 후 보스 도전을 누르세요';
 return '<div class="defeat-help boss-defeat-help"><div class="bdh-text"><strong>보스 패배</strong><small>'+line+'</small></div><nav aria-label="패배 후 성장">'+
  '<button class="gold-button bdh-grow" onclick="closeDefeatHelp(\'growth\')">강화하고 다시 도전<i class="bdh-arrow" aria-hidden="true"></i></button>'+
  '<button onclick="closeDefeatHelp(\'equipment\')">장비</button>'+
  '<button onclick="closeDefeatHelp()" aria-label="패배 안내 닫기"><ui-mark data-shape=close aria-hidden=true></ui-mark></button></nav></div>';
});

// 3. Gold waiting to be spent ----------------------------------------------------------------------------------------
// When the gold on hand buys ten levels of a main stat, the growth menu and its tab carry a small 강화 mark.
function goldWaiting(){
 if(!s||typeof growthOffers!=='function')return false;
 for(const i of [0,1,2,3])if(GROWTH_RULES[i]&&!growthAtLimit(i)&&growthOffers(i,10).has(10))return true;
 return false;
}
function markGrowth(el,on){
 if(!el)return;
 let chip=el.querySelector('.grow-chip');
 if(on&&!chip){chip=document.createElement('i');chip.className='grow-chip';chip.textContent='강화';chip.setAttribute('aria-hidden','true');el.appendChild(chip)}
 if(chip)chip.hidden=!on;
 el.classList.toggle('can-grow',on);
}
function paintGrowthMarks(){
 if(typeof document==='undefined'||!document.querySelector)return;
 const on=goldWaiting()&&!dungeonRun;
 markGrowth(document.querySelector('#bottomNav [data-screen="character"]'),on);
 markGrowth(document.querySelector('#screenTabs [data-guide="tab-growth"]'),on&&activeScreen==='character'&&screenTab!=='growth');
}

// 4. Milestones ------------------------------------------------------------------------------------------------------
// Every tenth stage cleared, every fifth level, each anvil level and each star heritage rank: a gold band over
// the field. Records reached all at once (time away) show only the highest; nothing shows when a save loads.
let milestoneSeen=null,milestoneQueue=[],milestoneTimer=0,milestoneBox=null;
function milestoneBand(text,kind='mark'){
 if(typeof document==='undefined'||!document.body?.appendChild)return;
 milestoneQueue.push({text,kind});
 if(!milestoneTimer)nextMilestone();
}
function nextMilestone(){
 const item=milestoneQueue.shift();
 if(!item){milestoneTimer=0;milestoneBox?.classList.remove('show');return}
 if(!milestoneBox){
  milestoneBox=document.createElement('div');milestoneBox.id='milestoneBand';milestoneBox.setAttribute('role','status');milestoneBox.setAttribute('aria-live','polite');
  milestoneBox.innerHTML='<p><i class="mb-star" aria-hidden="true"></i><span></span></p>';document.body.appendChild(milestoneBox);
 }
 milestoneBox.dataset.kind=item.kind;
 milestoneBox.querySelector('span').textContent=item.text;
 if(typeof fitBand==='function')fitBand(milestoneBox);
 // Over the upper field, clear of the stage line and the condition band below it.
 const field=document.getElementById('battle')?.getBoundingClientRect?.();
 if(field&&field.height&&activeScreen==='home')milestoneBox.style.top=Math.round(field.top+field.height*.5)+'px';else milestoneBox.style.top='';
 milestoneBox.classList.remove('show');void milestoneBox.offsetWidth;milestoneBox.classList.add('show');
 milestoneTimer=setTimeout(()=>{milestoneBox.classList.remove('show');milestoneTimer=setTimeout(nextMilestone,260)},2000);
}
function milestoneMarks(){
 return {owner:s,cleared:Math.floor(Number(s.campaignCleared)||0),level:Math.floor(Number(s.level)||1),forge:Math.floor(Number(s.forgeLevel)||1),
  heritage:typeof heritageRank==='function'?heritageRank():0};
}
function checkMilestones(){
 if(!s)return;
 const now=milestoneMarks();
 if(!milestoneSeen||milestoneSeen.owner!==s){milestoneSeen=now;return}
 const was=milestoneSeen;milestoneSeen=now;
 if(now.heritage>was.heritage)milestoneBand('별의 계승 · '+heritageTitle(now.heritage)+' 달성','heritage');
 if(Math.floor(now.cleared/10)>Math.floor(was.cleared/10)&&now.cleared>0)milestoneBand(stageText(Math.floor(now.cleared/10)*10)+' 클리어','stage');
 if(Math.floor(now.level/5)>Math.floor(was.level/5))milestoneBand('Lv.'+Math.floor(now.level/5)*5+' 달성','level');
 if(now.forge>was.forge)milestoneBand('모루 Lv.'+now.forge+' 달성','forge');
}

// 5. The main quest stays in view during the first adventure --------------------------------------------------------
// While the pointing hand leads, its bubble says the step, so the adventure screen keeps the main quest line.
function guideKeepsQuest(){
 const g=typeof guidance==='function'&&s?guidance():null;
 return !!g&&g.status==='active'&&!g.completeAt&&!guideWaiting()&&!retryGuideReward;
}
quickGuideHTML=actionLayer('quickGuideHTML','growth-nudges',quickGuideHTML,prev=>function(){
 return activeScreen==='home'&&!view&&guideKeepsQuest()?'':prev();
});

paint=actionLayer('paint','growth-nudges',paint,prev=>function(...args){
 const result=prev.apply(this,args);
 try{paintGrowthMarks();checkMilestones()}catch{}
 return result;
});
if(typeof setInterval==='function')setInterval(()=>{try{if(s&&!document.hidden)checkBossRetry()}catch{}},1000);
