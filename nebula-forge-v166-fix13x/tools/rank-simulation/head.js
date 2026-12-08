export function rankedAction(record, command, wallNow=Date.now()) {
 // Each execution has fresh rule globals. Timers and randomness are local to the simulation.
 const BrowserDate=globalThis.Date;
 const economy=command.action==='economy'||command.action==='economyBaseline'||command.action==='economyMigrate'||command.action==='economyLegacyGift'||command.action==='economySkinInventory'||command.action==='economyWheelCoins';
 const secureRandom=()=>globalThis.crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;
 let now=wallNow,seed=(record?.seed??(economy?0:globalThis.crypto.getRandomValues(new Uint32Array(1))[0]))>>>0;
 const Math=Object.create(globalThis.Math);
 Math.random=economy?secureRandom:()=>((seed=(globalThis.Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 class Date extends BrowserDate {
  constructor(...args){super(...(args.length?args:[now]))}
  static now(){return now}
 }
 const nothing=()=>{},getComputedStyle=()=>({getPropertyValue:()=>''});
 const fake=()=>({style:{setProperty:nothing,removeProperty:nothing},dataset:{},classList:{add:nothing,remove:nothing,toggle:nothing,contains:()=>false},children:[],querySelector:()=>element,querySelectorAll:()=>[],insertBefore:nothing,appendChild:nothing,append:nothing,prepend:nothing,insertAdjacentHTML:nothing,remove:nothing,setAttribute:nothing,getAttribute:()=>'',removeAttribute:nothing,addEventListener:nothing,removeEventListener:nothing,getBoundingClientRect:()=>({width:390,height:700,top:0,left:0,right:390,bottom:700}),focus:nothing,matches:()=>false,closest:()=>null,getContext:()=>({clearRect:nothing,setTransform:nothing})});
 const element=fake(),elements=new Map();
 const document={getElementById(id){if(!elements.has(id))elements.set(id,fake());return elements.get(id)},querySelector:()=>element,querySelectorAll:()=>[],createElement:fake,addEventListener:nothing,documentElement:element,body:element,hidden:false};
 const navigator={language:'ko-KR'},location={href:'https://game.invalid/',search:'',protocol:'https:'},window={document,navigator,location,addEventListener:nothing,matchMedia:()=>({matches:true,addEventListener:nothing})};
 const matchMedia=window.matchMedia,performance={now:()=>now},localStorage={getItem:()=>null,setItem:nothing,removeItem:nothing};
 const requestAnimationFrame=()=>0,cancelAnimationFrame=nothing,ResizeObserver=class{observe(){}},Image=class{},addEventListener=nothing;
 const fetch=undefined,Audio=undefined,confirm=()=>true;
 const saveGuard={usesServer:()=>false};
 let serial=0;const jobs=new Map();
 const setTimeout=(fn,ms=0)=>{const id=++serial;jobs.set(id,{at:now+ms,fn});return id},clearTimeout=id=>jobs.delete(id);
 const setInterval=()=>0,clearInterval=nothing;
 const enemySound={forCreature:nothing,forEncounter:nothing,play:nothing};

 const warriorMotion={visible:()=>false,capable:()=>false,invalidate:nothing,hitReaction:nothing};
 const actorMotion={body:()=>null,advanceWave:()=>0,contact:()=>false,hurt:nothing,planMelee:nothing,isArmed:()=>false};
 const bossTechniques={start:nothing,clear:nothing},rangedCombat={enemyStyle:()=>null,enemyHit:nothing,heroHit:nothing,clear:nothing};
 const adventureFx={deathAnchor:()=>null,ready:()=>false,defeat:nothing};
