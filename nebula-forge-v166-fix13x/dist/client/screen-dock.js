'use strict';
// Screen frame: the page's tabs sit in one row at the bottom, right above the main menu. The old title row only
// repeated the tab and the menu button already lit, so it is hidden; the heading stays in the page for screen readers.
// A page without tabs (skills, the haven) shows no row at all: one button naming the page the main menu already
// lights would only take space.
//
// Help is not one button for the whole page: each section carries a small ? beside its own heading, and it opens
// only what that section needs. SECTION_HELP names, per page/tab, where the mark goes (selector, optionally the
// heading text it must contain) and which SCREEN_GUIDES rows it shows.
const SECTION_HELP={
 'character/growth':[['.growth-batch-line>span','character',['능력']]],
 'character/equipment':[['.codex-heading>h3','character',['장비','슬롯 강화']]],
 'character/relics':[['.tidy-line>span','character',['유물']]],
 'character/collection':[['.summary-strip','character',['진열장 등록']]],
 'character/constellation':[['.constellation-summary>div>span','character',['성좌']]],
 'skills/':[['.codex-heading>h3','skills',['장착','대상과 재사용']]],
 'forge/craft':[['.forge-showcase>strong','forge',['장비 제작','모루 경험치']]],
 'forge/weapon':[['.weapon-page h3','forge',['무기 숙련'],'무기 숙련']],
 'forge/masterwork':[['.masterwork-hero h3','forge',['명장 제작']]],
 'dungeon/challenges':[['.reset-line>span:not(.art)','dungeon',['입장 전','도전 중']]],
 'dungeon/content':[['.reset-line>span:not(.art)','dungeon',['입장 전','도전 중']]],
 'dungeon/regions':[['#screenContent>p.small','dungeon',['지역과 난이도']]],
 'dungeon/minigames':[['.mini-card h3','dungeon',['미니게임']]],
 'shop/diamonds':[['.shelf-head>h3','shop',['다이아 사용']]],
 'shop/summon':[['.skill-observatory h2','shop',['소환 순서']]],
 'content/':[['.haven-heading','content',['거점 개방']]],
 'popup/havenShop':[['','content',['성운의 상점']]]
};
function sectionHelpButton(key,i){
 return '<button type="button" class="section-help" aria-label="설명" onclick="event.stopPropagation();openMenu(\'sectionHelp\',\''+key+'#'+i+'\')"><b aria-hidden=true>?</b></button>';
}
function sectionHelpRows(id){
 const [key,i]=String(id).split('#'),entry=SECTION_HELP[key]?.[+i];
 if(!entry)return [];
 const [,page,names]=entry;
 return (SCREEN_GUIDES[page]||[]).filter(([name])=>names.includes(name));
}
EXTRA_POPUPS.sectionHelp=['안내',()=>sectionHelpRows(tab).map(([name,line])=>'<section class="guide-reading"><h3>'+name+'</h3><p>'+line+'</p></section>').join('')||'<p>안내가 없습니다.</p>'];
function placeSectionHelp(){
 const root=$('screenContent');if(!root)return;
 const key=activeScreen+'/'+((SCREEN_TABS[activeScreen]||[]).length?screenTab:'');
 (SECTION_HELP[key]||[]).forEach(([selector,,,text],i)=>{
  const anchor=[...root.querySelectorAll(selector)].find(el=>!text||el.textContent.includes(text));
  if(!anchor||anchor.querySelector('.section-help'))return;
  anchor.insertAdjacentHTML('beforeend',sectionHelpButton(key,i));
 });
}
const dockBeforeRender=renderScreen;
renderScreen=function(keepScroll=true){
 dockBeforeRender(keepScroll);
 if(activeScreen==='home')return;
 const bar=$('screenTabs');
 bar?.parentElement?.classList.toggle('dock-empty',!(SCREEN_TABS[activeScreen]||[]).length);
 placeSectionHelp();
};
