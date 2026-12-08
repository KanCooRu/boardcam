/* Launch gift: a mail every knight takes once while the launch window is open, and a promotion code for the
   same window. The server pays both through its claim rules (economy-rules.js 'mail' and 'coupon'): once per
   account, only inside the window and only after a job is chosen. The rewards are growth goods only. */
'use strict';
// Korean time 2026-12-08 00:00 to 2027-04-01 00:00.
const LAUNCH_WINDOW=Object.freeze({from:Date.UTC(2026,11,7,15),until:Date.UTC(2027,2,31,15)});
const LAUNCH_GIFT_REWARDS=Object.freeze({gold:30000,ore:300,stones:300,gems:1500});
MAIL_DEFINITIONS.push({id:'launch-gift',title:'출시 기념 선물',sender:'아르데온 운영팀',window:LAUNCH_WINDOW,
 body:'아르데온: 별의 계승자 출시를 기념해 모든 기사님께 성장 지원 선물을 보내 드립니다. 골드와 성운석으로 장비를 만들고, 다이아로 스킬을 뽑아 첫 모험을 힘차게 시작해 보세요. 2027년 3월 31일까지 받을 수 있습니다.',
 rewards:LAUNCH_GIFT_REWARDS});
REWARD_CODES.set('STARHEIR',{id:'launch-starheir',window:LAUNCH_WINDOW,rewards:{gems:300,gold:10000}});
