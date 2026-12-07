// Arsenal stage 2: the blacksmith Bron (craft, refine, recolour, awaken) and the three material dungeons.
// Like the rest of the arsenal these are server commands on the same ledger (economyClaims.arsenal): the server
// rolls every result and checks every cost. The weapon's enhancement stays the class weapon's anvil enhancement.
'use strict';

// Tables ---------------------------------------------------------------------------------------------------
// Rarer than the plan's first draft so the forge never outpaces expedition drops (legend about 7.5%).
const SMITH_CRAFT={blueprint:40,ingot:20,crystal:10,gold:50000,odds:[0,62,30,7.5,.5]};
const SMITH_REFINE_STONE=[5,10,20,40],SMITH_REFINE_GOLD=[10000,40000,90000,160000];
// Each refine may lift the stigma tier: chance in %, and the refines at one tier that make it certain.
const SMITH_TIER_UP=[8,3,.8],SMITH_TIER_PITY=[30,100,300];
const SMITH_RECOLOR=10;
// Awakening: the class weapon's anvil enhancement, a same-type weapon of this grade or better, cores, gold.
const SMITH_AWAKEN=[{plus:15,grade:2,core:1,gold:200000},{plus:20,grade:3,core:3,gold:1000000}];
// The second awakening's own effect, by specialty.
const SMITH_AWAKEN_TWO={
 area:'광역 스킬 피해 +15%',bleed:'출혈 중 치명타 시 출혈이 한 번 더 터짐',pen:'5번째 타격이 뒤의 적까지 관통 (공격력 100%)',
 crit:'치명타 확률 +5%p',speed:'연속 10타마다 2초간 공격속도 +30%',leech:'체력 30% 이하일 때 흡혈 2배',
 stun:'기절한 적에게 피해 +20%',dr:'보스의 큰 공격을 받으면 3초간 피해 감소 2배',holy:'스킬 사용 시 체력 3% 회복',
 skill:'스킬 피해 +10% (주변으로 번짐)',cdr:'쿨타임 감소 +5%',element:'속성 스킬 피해 +12%',
 boss:'보스에게 3번째 명중마다 강한 화살 (공격력 120%)',pierce:'관통 화살 피해 +30%',multi:'다발 화살이 적을 0.5초 기절'
};
const MATERIAL_DUNGEONS=[
 {key:'molten',name:'용광 심연',stage:60,time:60,phases:[5,5,5,5],region:4,mobs:['슬래그 꼬마','용암 덩어리','쇳물 정령','심연의 용광 거인'],
  note:'60초 동안 몰려오는 적을 쓰러뜨립니다',reward:'운철 주괴'},
 {key:'crystal',name:'원소 결정굴',stage:70,time:60,phases:[20],region:5,mobs:['원소 결정 골렘'],
  note:'요일마다 색이 바뀌는 결정 골렘 · 주말은 색 선택',reward:'원소 결정 · 별빛 정제석'},
 {key:'armory',name:'거인의 병기고',stage:80,time:75,phases:[3,3,4,4,6],region:6,mobs:['녹슨 병기 1층','병기 수호병 2층','쇠사슬 감시자 3층','거인의 방패 4층','거인의 갑주'],
  note:'5층을 올라 설계도 조각을 얻습니다',reward:'설계도 조각 · 각성의 핵'}
];
// The server's power check (materialRatio) decides whether a run can be won; MATERIAL_MIN_MS only stops a finish
// from being claimed in the same moment as the start. A strong character clears every floor in under two seconds.
const MATERIAL_LEVELS=10,MATERIAL_DAILY=5,MATERIAL_MIN_MS=3000,MATERIAL_STALE_MS=20*60000;
const MATERIAL_OFFSET=[0,100,240,420,640,900,1200,1540,1920,2340];
// The crystal golem's colour by weekday (Monday to Friday); the weekend lets the player choose.
const MATERIAL_DAY_COLOR=[null,0,1,2,3,4,null];
// A golem is weak to one colour: two lines of it on the equipped weapon double the crystals.
const MATERIAL_WEAK={0:1,1:0,2:4,3:2,4:3};

function smithMats(book){
 const m=book.mats;
 m.core=Number.isSafeInteger(m.core)?m.core:0;
 for(const c of STIGMA_COLORS)m.crystal[c[0]]=Number.isSafeInteger(m.crystal[c[0]])?m.crystal[c[0]]:0;
 for(const k of [0,1,2])m.blueprint[k]=Number.isSafeInteger(m.blueprint[k])?m.blueprint[k]:0;
 return m;
}
function materialBook(book,now){
 const day=arsenalDay(now);
 if(!book.md||typeof book.md!=='object')book.md={day,used:[0,0,0],stars:{},cleared:{}};
 if(book.md.day!==day){book.md.day=day;book.md.used=[0,0,0]}
 return book.md;
}
function materialEntries(book,m,now=Date.now()){
 const md=book.md;
 return MATERIAL_DAILY-(md&&md.day===arsenalDay(now)?md.used[m]||0:0);
}
function materialStage(m,lvl){return Math.min(CAMPAIGN_LIMIT,MATERIAL_DUNGEONS[m].stage+MATERIAL_OFFSET[lvl])}
function materialPhases(m,lvl){
 const hp=campaignEnemyHp(materialStage(m,lvl))*(1+lvl*.08);
 return MATERIAL_DUNGEONS[m].phases.map(n=>Math.ceil(hp*n));
}
function materialTotalHp(m,lvl){return materialPhases(m,lvl).reduce((n,x)=>n+x,0)}
// The server's measure of the stored character against a level: winnable from 1, three stars from 2.5.
function materialRatio(m,lvl){return combatPower()*MATERIAL_DUNGEONS[m].time*1.5/Math.max(1,materialTotalHp(m,lvl))}
function materialStars(ratio){return ratio>=2.5?3:ratio>=1.6?2:ratio>=1?1:0}
function materialOpen(state,m,lvl){
 const x=MATERIAL_DUNGEONS[m];
 if(!x||!Number.isInteger(lvl)||lvl<0||lvl>=MATERIAL_LEVELS)return false;
 if((state.maxStage||1)<=x.stage)return false;
 return lvl===0||(arsenalOf(state).md?.cleared?.[x.key]||0)>=lvl;
}
function materialColor(now,pick){
 const fixed=MATERIAL_DAY_COLOR[new Date(now).getUTCDay()];
 return fixed??(Number.isInteger(pick)&&pick>=0&&pick<STIGMA_COLORS.length?pick:0);
}
function materialRecommended(m,lvl){
 return Math.ceil(power()*materialTotalHp(m,lvl)/(MATERIAL_DUNGEONS[m].time*.6)/Math.max(1,combatPower()));
}
// The reward of one clear (also a sweep). `run` carries the choices made at the entrance.
function materialLoot(state,book,run,random){
 const m=smithMats(book),f=run.lvl/(MATERIAL_LEVELS-1),out={m:run.m,lvl:run.lvl};
 if(run.m===0){out.ingot=Math.round(8+32*f)+Math.floor(random()*3);m.ingot+=out.ingot}
 if(run.m===1){
  const weapon=arsenalEquipped(state).weapon,weak=MATERIAL_WEAK[run.color];
  const double=!!weapon&&(weapon.l||[]).filter(line=>line[2]===weak).length>=2;
  out.color=run.color;out.crystal=Math.round(6+24*f)*(double?2:1);out.stone=Math.round(3+12*f);out.double=double;
  m.crystal[STIGMA_COLORS[run.color][0]]+=out.crystal;m.stone+=out.stone;
 }
 if(run.m===2){
  out.type=run.type;out.blueprint=Math.round(2+6*f);m.blueprint[run.type]+=out.blueprint;
  out.core=random()<.1?1:0;m.core+=out.core;
 }
 return out;
}

// Commands -------------------------------------------------------------------------------------------------
// craft {type,color} · refine {id,line} · recolor {id,line,color} · awaken {id,fodder}
// mstart {m,lvl,color?,type?} · mfinish {run,win} · msweep {m,lvl,color?,type?}
function smithLine(item,line){
 if(!Number.isInteger(line)||line<0||line>=(item.l||[]).length)throw Error('성흔 줄을 고르세요');
 return item.l[line];
}
function smithPay(state,gold){
 if(!(state.gold>=gold))throw Error('골드가 부족합니다');
 state.gold-=gold;
}
function smithCommand(state,book,input,random,now,meta){
 const m=smithMats(book);
 switch(input.op){
  case 'craft':{
   const {type,color}=input;
   if(!Number.isInteger(type)||type<0||type>2||!Number.isInteger(color)||color<0||color>=STIGMA_COLORS.length)throw Error('제작할 무기를 고르세요');
   const job=ARSENAL_JOBS.includes(state.classId)?state.classId:'';
   if(!job)throw Error('직업을 먼저 고르세요');
   if(arsenalWeaponCount(book)>=ARSENAL_CAPACITY)throw Error('무기 가방이 가득 찼습니다');
   const key=STIGMA_COLORS[color][0];
   if(m.blueprint[type]<SMITH_CRAFT.blueprint||m.ingot<SMITH_CRAFT.ingot||m.crystal[key]<SMITH_CRAFT.crystal)throw Error('재료가 부족합니다');
   smithPay(state,SMITH_CRAFT.gold);
   m.blueprint[type]-=SMITH_CRAFT.blueprint;m.ingot-=SMITH_CRAFT.ingot;m.crystal[key]-=SMITH_CRAFT.crystal;
   const item=makeArsenalWeapon(book,job,type,weightedIndex(SMITH_CRAFT.odds,random),random,now);
   item.l[0][2]=color;
   const maker=String(meta.server?meta.maker||'':state.nickname||'').replace(/[\u0000-\u001f<>&"']/g,'').slice(0,16);
   if(maker)item.mk=maker;
   book.items[item.id]=item;
   return {op:'craft',item,announce:item.g>=3?[{id:item.id,name:arsenalName(item)}]:[]};
  }
  case 'refine':{
   const item=arsenalItem(book,input.id),line=smithLine(item,input.line);
   const st=item.st,stone=SMITH_REFINE_STONE[st],gold=SMITH_REFINE_GOLD[st];
   if(m.stone<stone)throw Error('별빛 정제석이 부족합니다');
   smithPay(state,gold);m.stone-=stone;
   const others=item.l.filter(row=>row!==line).map(row=>row[0]);
   const fresh=rollStigmaLine(st,random,line[2],others);
   line[0]=fresh[0];line[1]=fresh[1];
   // Tier up: by chance, or certainly after the pity count at this tier. Values keep their place in the range.
   let up=false;
   if(st<3){
    item.rp=(Number.isSafeInteger(item.rp)?item.rp:0)+1;
    if(item.rp>=SMITH_TIER_PITY[st]||random()*100<SMITH_TIER_UP[st]){
     up=true;item.st=st+1;item.rp=0;
     for(const row of item.l){
      const [lo,hi]=STIGMA_STATS[row[0]][3][st],[nlo,nhi]=STIGMA_STATS[row[0]][3][st+1];
      const at=hi>lo?(row[1]-lo)/(hi-lo):1;row[1]=Math.round(nlo+(nhi-nlo)*Math.min(1,Math.max(0,at)));
     }
    }
   }
   return {op:'refine',id:item.id,line:input.line,up,item};
  }
  case 'recolor':{
   const item=arsenalItem(book,input.id),line=smithLine(item,input.line),color=input.color;
   if(!Number.isInteger(color)||color<0||color>=STIGMA_COLORS.length)throw Error('색을 고르세요');
   if(line[2]===color)throw Error('이미 그 색입니다');
   const key=STIGMA_COLORS[color][0];
   if(m.crystal[key]<SMITH_RECOLOR)throw Error('원소 결정이 부족합니다');
   m.crystal[key]-=SMITH_RECOLOR;line[2]=color;
   return {op:'recolor',id:item.id,item};
  }
  case 'awaken':{
   const item=arsenalItem(book,input.id);
   if(!arsenalIsWeapon(item))throw Error('무기만 각성할 수 있습니다');
   const step=item.aw||0,need=SMITH_AWAKEN[step];
   if(!need)throw Error('이미 2차 각성을 마쳤습니다');
   if((state.weapons?.[item.job]?.plus||0)<need.plus)throw Error('모루에서 무기를 +'+need.plus+'까지 강화하세요');
   if(input.fodder===item.id)throw Error('재료 무기를 고르세요');
   const fodder=arsenalItem(book,input.fodder);
   if(!arsenalIsWeapon(fodder)||fodder.job!==item.job||fodder.t!==item.t||fodder.g<need.grade)throw Error('같은 종류의 '+ARSENAL_GRADES[need.grade].name+' 이상 무기가 필요합니다');
   if(fodder.lk||arsenalWorn(book,fodder.id))throw Error('장착 중이거나 잠긴 무기는 재료로 쓸 수 없습니다');
   if(m.core<need.core)throw Error('각성의 핵이 부족합니다');
   smithPay(state,need.gold);m.core-=need.core;
   delete book.items[fodder.id];item.aw=step+1;
   return {op:'awaken',id:item.id,step:item.aw,item};
  }
  case 'mstart':{
   const {m:d,lvl}=input;
   if(!Number.isInteger(d)||!materialOpen(state,d,lvl))throw Error('아직 열리지 않은 재료 던전입니다');
   const md=materialBook(book,now);
   // A run left open (the page closed mid-fight) can no longer be settled: like a loss it gives its entry back.
   const open=book.mrun;
   if(open&&Number.isInteger(open.m)&&md.day===arsenalDay(open.at))md.used[open.m]=Math.max(0,(md.used[open.m]||0)-1);
   book.mrun=null;
   if(md.used[d]>=MATERIAL_DAILY)throw Error('오늘 입장 횟수를 모두 썼습니다 · 매일 09:00 충전');
   const type=Number.isInteger(input.type)&&input.type>=0&&input.type<=2?input.type:0;
   md.used[d]++;
   let id='';for(let i=0;i<4;i++)id+=Math.floor(random()*0x10000).toString(16).padStart(4,'0');
   book.mrun={id,m:d,lvl,color:materialColor(now,input.color),type,at:now};
   return {op:'mstart',run:id,m:d,lvl,color:book.mrun.color,left:MATERIAL_DAILY-md.used[d]};
  }
  case 'mfinish':{
   const run=book.mrun;
   if(!run||run.id!==input.run)throw Error('이미 정산된 재료 던전입니다');
   book.mrun=null;
   const elapsed=now-run.at,x=MATERIAL_DUNGEONS[run.m],md=materialBook(book,now);
   const stars=materialStars(materialRatio(run.m,run.lvl));
   const win=input.win===true&&elapsed>=MATERIAL_MIN_MS&&elapsed<=MATERIAL_STALE_MS&&stars>0;
   if(!win){
    // A lost run gives its entry back on the day it was spent.
    if(md.day===arsenalDay(run.at))md.used[run.m]=Math.max(0,md.used[run.m]-1);
    return {op:'mfinish',win:false,m:run.m,lvl:run.lvl,left:MATERIAL_DAILY-md.used[run.m]};
   }
   const loot=materialLoot(state,book,run,random);
   const best=md.stars[x.key]||(md.stars[x.key]=Array(MATERIAL_LEVELS).fill(0));
   best[run.lvl]=Math.max(best[run.lvl]||0,stars);
   md.cleared[x.key]=Math.max(md.cleared[x.key]||0,Math.min(MATERIAL_LEVELS-1,run.lvl+1));
   return {op:'mfinish',win:true,m:run.m,lvl:run.lvl,stars,loot,left:MATERIAL_DAILY-md.used[run.m]};
  }
  case 'msweep':{
   const {m:d,lvl}=input,x=MATERIAL_DUNGEONS[d];
   if(!Number.isInteger(d)||!materialOpen(state,d,lvl))throw Error('아직 열리지 않은 재료 던전입니다');
   const md=materialBook(book,now);
   if((md.stars[x.key]?.[lvl]||0)<3)throw Error('별 3개로 깬 단계만 소탕할 수 있습니다');
   if(md.used[d]>=MATERIAL_DAILY)throw Error('오늘 입장 횟수를 모두 썼습니다 · 매일 09:00 충전');
   md.used[d]++;
   const type=Number.isInteger(input.type)&&input.type>=0&&input.type<=2?input.type:0;
   const loot=materialLoot(state,book,{m:d,lvl,color:materialColor(now,input.color),type},random);
   return {op:'msweep',win:true,m:d,lvl,stars:3,loot,left:MATERIAL_DAILY-md.used[d]};
  }
  default:return undefined;
 }
}
arsenalCommand=actionLayer('arsenalCommand','smithy',arsenalCommand,prev=>function(state,book,input,random,now,meta={}){
 const result=smithCommand(state,book,input,random,now,meta);
 return result===undefined?prev(state,book,input,random,now,meta):result;
});

// Effects: the first awakening multiplies the specialty (arsenal.js); the second adds the type's own effect.
arsenalEffects=actionLayer('arsenalEffects','smithy',arsenalEffects,prev=>function(state=s){
 const fx=prev(state);
 if(fx.smith)return fx;
 fx.smith=true;
 const {weapon}=arsenalEquipped(state);
 if(weapon&&weapon.aw>=2){
  const key=ARSENAL_TYPES[weapon.job][weapon.t][2];
  fx.flags['aw2_'+key]=true;
  if(key==='area')fx.area+=15;if(key==='crit')fx.crit+=5;if(key==='skill')fx.skill+=10;
  if(key==='cdr')fx.cdr+=5;if(key==='element')fx.element+=12;
 }
 return fx;
});
applyDamage=actionLayer('applyDamage','smithy',applyDamage,prev=>function(d,crit=false){
 if(arsenalFight.busy||!s?.classId)return prev(d,crit);
 const fx=arsenalEffects(),f=fx.flags,now=Date.now();
 if(!f.aw2_stun&&!f.aw2_pen&&!f.aw2_boss&&!f.aw2_speed&&!f.aw2_bleed&&!f.aw2_multi&&!f.aw2_leech&&!f.aw2_pierce)return prev(d,crit);
 if(f.aw2_stun&&now<arsenalFight.stunned)d=Math.floor((Number(d)||0)*1.2);
 const result=prev(d,crit);
 if(result===false||!(d>0))return result;
 const hits=arsenalFight.hits,attack=power(),random=Math.random;
 if(hits>0){
  if(f.aw2_pen&&hits%5===0)arsenalExtra(attack);
  if(f.aw2_boss&&hits%3===0&&arsenalBossTarget())arsenalExtra(attack*1.2);
  if(f.aw2_speed&&hits%10===0)arsenalFight.surge=now+2000;
  if(f.aw2_bleed&&crit&&random()<fx.bleed/100)arsenalExtra(attack*.6);
  if(f.aw2_pierce&&random()<fx.pierce/100)arsenalExtra(attack*.15);
  if(f.aw2_multi&&random()<fx.multi/100)arsenalFight.stunned=Math.max(arsenalFight.stunned,now+500);
 }
 if(f.aw2_leech&&fx.leech&&heroCurrentHp/Math.max(1,health())<=.3)arsenalHeal(d*fx.leech/100/Math.max(1,health()));
 return result;
});
attackSpeed=actionLayer('attackSpeed','smithy',attackSpeed,prev=>function(...args){const v=prev.apply(this,args);return Date.now()<(arsenalFight.surge||0)?v*1.3:v});
applyHeroDamage=actionLayer('applyHeroDamage','smithy',applyHeroDamage,prev=>function(amount,source){
 if(!s?.classId)return prev(amount,source);
 const fx=arsenalEffects(),now=Date.now();
 if(!fx.flags.aw2_dr)return prev(amount,source);
 const boss=arsenalBossTarget(),taken=now<(arsenalFight.wall||0)?amount*(1-Math.min(40,fx.dr)/100):amount;
 const actual=prev(taken,source);
 if(boss&&amount>=health()*.1)arsenalFight.wall=now+3000;
 return actual;
});
cast=actionLayer('cast','smithy',cast,prev=>function(i,...rest){
 const before=cooldowns[i],ok=prev(i,...rest);
 if(s?.classId&&cooldowns[i]>before&&arsenalEffects().flags.aw2_holy)arsenalHeal(.03);
 return ok;
});
