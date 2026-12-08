const HD_ART={"s0":["skills-hd",1254,1254,3,3,308,308],"s1":["skills-hd",1254,1254,317,3,307,308],"s2":["skills-hd",1254,1254,630,3,307,308],"s3":["skills-hd",1254,1254,943,3,308,308],"s4":["skills-hd",1254,1254,3,317,308,307],"s5":["skills-hd",1254,1254,317,317,307,307],"s6":["skills-hd",1254,1254,630,317,307,307],"s7":["skills-hd",1254,1254,943,317,308,307],"s8":["skills-hd",1254,1254,3,630,308,307],"s9":["skills-hd",1254,1254,317,630,307,307],"s10":["skills-hd",1254,1254,630,630,307,307],"s11":["skills-hd",1254,1254,943,630,308,307],"s12":["skills-hd",1254,1254,3,943,308,308],"ore":["skills-hd",1254,1254,317,943,307,308],"stone":["skills-hd",1254,1254,630,943,307,308],"relicShard":["skills-hd",1254,1254,943,943,308,308],"dungeon0":["scenes-hd",1254,1254,3,3,621,621],"dungeon1":["scenes-hd",1254,1254,630,3,621,621],"dungeon2":["scenes-hd",1254,1254,3,630,621,621],"summonBook":["summon-book-hd",1254,1254,0,0,1254,1254],"gear0":["items-hd",1254,1254,3,3,308,308],"gear1":["items-hd",1254,1254,317,3,307,308],"gear2":["items-hd",1254,1254,630,3,307,308],"gear3":["items-hd",1254,1254,943,3,308,308],"gear4":["items-hd",1254,1254,3,317,308,307],"gear5":["items-hd",1254,1254,317,317,307,307],"gear6":["items-hd",1254,1254,630,317,307,307],"forge":["items-hd",1254,1254,943,317,308,307],"relic0":["relic-treasures",1024,512,0,0,256,256],"relic1":["relic-treasures",1024,512,256,0,256,256],"relic2":["relic-treasures",1024,512,512,0,256,256],"relic3":["relic-treasures",1024,512,768,0,256,256],"expedition":["items-hd",1254,1254,3,943,308,308],"mine":["items-hd",1254,1254,317,943,307,308],"tower":["items-hd",1254,1254,630,943,307,308],"pet":["items-hd",1254,1254,943,943,308,308],"coin":["ui-hd",1254,1254,3,3,308,308],"gem":["ui-hd",1254,1254,317,3,307,308],"summonTicket":["ui-hd",1254,1254,630,3,307,308],"rouletteCoin":["ui-hd",1254,1254,943,3,308,308],"pass":["ui-hd",1254,1254,3,317,308,307],"ticket":["ui-hd",1254,1254,317,317,307,307],"quests":["ui-hd",1254,1254,630,317,307,307],"event":["ui-hd",1254,1254,943,317,308,307],"attendance":["ui-hd",1254,1254,3,630,308,307],"ranking":["ui-hd",1254,1254,317,630,307,307],"vip":["ui-hd",1254,1254,630,630,307,307],"dungeon":["ui-hd",1254,1254,943,630,308,307],"costume":["ui-hd",1254,1254,3,943,308,308],"settings":["ui-hd",1254,1254,317,943,307,308],"shop":["ui-hd",1254,1254,630,943,307,308],"mail":["ui-hd",1254,1254,943,943,308,308],"equipment":["items-hd",1254,1254,3,3,308,308],"forgeIcon":["items-hd",1254,1254,943,317,308,307],"skills":["summon-book-hd",1254,1254,0,0,1254,1254],"explore":["items-hd",1254,1254,3,943,308,308],"growth":["skills-hd",1254,1254,317,630,307,307],"relics":["items-hd",1254,1254,630,630,307,307],"relicCore":["skills-hd",1254,1254,317,943,307,308],"shard":["skills-hd",1254,1254,943,943,308,308],"inventory":["items-hd",1254,1254,317,3,307,308],"guild":["ui-hd",1254,1254,317,630,307,307],"lock":["items-hd",1254,1254,317,3,307,308],"cast0":["skills-hd",1254,1254,3,3,308,308],"cast1":["skills-hd",1254,1254,3,317,308,307],"cast2":["skills-hd",1254,1254,317,317,307,307],"cast3":["skills-hd",1254,1254,3,943,308,308],"relic4":["relic-treasures",1024,512,0,256,256,256],"relic5":["relic-treasures",1024,512,256,256,256,256],"relic6":["relic-treasures",1024,512,512,256,256,256],"relic7":["relic-treasures",1024,512,768,256,256,256],"relicSanctum":["relic-sanctum",414,480,0,0,414,480]};
function hydrateArt(root=document){
 const aliases={mission:'quests',crown:'vip',collection:'inventory',chest:'offlineChest'};
 for(const el of root.querySelectorAll('[data-art]')){
  const key=el.dataset.art;
  const catalogName=CATALOG_ART[key];
  if(typeof catalogName==='string'){
   el.dataset.icon=key;
   el.classList.add('catalog-icon');
   el.style.backgroundImage='url("'+catalogPath(catalogName)+'")';
   el.removeAttribute('data-art');continue;
  }
  if(/^tower_mini_\d{2}$/.test(key)){
   el.dataset.icon=key;el.classList.add('hd');el.style.backgroundImage='url("./assets/tower-minis/'+key.slice(-2)+'.webp")';
   el.style.backgroundSize='contain';el.style.backgroundPosition='center';el.style.maskImage='none';el.removeAttribute('data-art');continue;
  }
  const skillSurface=el.closest?.('[data-surface="skills"],#skillbuttons,.skill-sigil,.skill-tile,.class-skill-preview');
  const asset=HD_ART[key] || (!skillSurface && HD_ART[aliases[key]]);
  el.dataset.icon=key;
  if(asset){
   const [sheet,w,h,x,y,cw,ch]=asset;
   el.classList.add('hd');
   const size=(w/cw*100)+'% '+(h/ch*100)+'%';
   const position=(w===cw?0:x/(w-cw)*100)+'% '+(h===ch?0:y/(h-ch)*100)+'%';
   const isGear=/^(?:equipment|masterwork)_\d+_\d+$/.test(key);
   let paint=el;
   const relicSheet=sheet==='relic-treasures'||sheet==='relic-sanctum';
   if(isGear||relicSheet){
    paint=document.createElement('span');paint.className='atlas-cell';
    const fit=sheet==='relic-sanctum'?94:100;
    paint.style.width=(cw/Math.max(cw,ch)*fit)+'%';paint.style.height=(ch/Math.max(cw,ch)*fit)+'%';
    el.classList.add('atlas-fit');el.appendChild(paint);
   }
   paint.style.backgroundImage='var(--'+sheet+')';paint.style.backgroundSize=size;paint.style.backgroundPosition=position;
   // A menu icon's alpha mask clips every animated descendant of the actor.
   // Battle paintings have their own transparent edges at every pose.
   if(el.classList.contains('mob')&&el.closest?.('#battle')){
    paint.style.removeProperty('mask-image');el.classList.remove('ui-cutout');
   }else if(!skillSurface && sheet!=='scenes-hd' && sheet!=='summon-book-hd' && !/^(?:s|cast)\d+$/.test(key)){
    if(!isGear&&!relicSheet){
     paint.style.maskImage='url("./assets/ui-masks/'+sheet+'.png")';
     paint.style.maskSize=size;paint.style.maskPosition=position;paint.style.maskRepeat='no-repeat';
    }
    el.classList.add(isGear?'gear-illustration':'ui-cutout');
   }else if(!skillSurface && sheet==='summon-book-hd'){el.classList.add('book-outline')}
  }else{
   const z=ART[key]||ART.gem;
   el.style.backgroundSize=(1672/z[2]*100)+'% '+(941/z[3]*100)+'%';
   el.style.backgroundPosition=(z[0]/(1672-z[2])*100)+'% '+(z[1]/(941-z[3])*100)+'%';
  }
  el.removeAttribute('data-art');
 }
 if(root===document||root.id==='screenContent'||root.id==='content')paintTransactionControls(root);
 if(typeof paintFeatureLocks==='function'&&typeof featureOpen==='function'){
  paintFeatureLocks(root);
  if(root.id==='screenContent')paintFeatureLocks($('screenTabs'));
 }
}
