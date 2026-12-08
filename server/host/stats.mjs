// Operator's play report (PostgreSQL). Read only: it adds no tracking and changes nothing. Every number comes from what
// the server already keeps for its own rules:
//   player_visit_origin / player_visits  the Korean day an account was first seen and every day it was seen (400 days)
//   player_limits                        play time per day (activity.days[day].t, seconds, 40 days)
//   player_saves                         the stored game: highest stage, main quest step, class
// Run it inside the game server's container, on one server:
//
//   docker compose exec api node stats.mjs           the report, in Korean
//   docker compose exec api node stats.mjs --json    the same numbers as JSON
//
// Only totals are printed: no account id, name or address.
import {fileURLToPath} from 'node:url';
import {createPool} from './d1-postgres.mjs';

// The main quests in the game's order (Q in web/game/game-core.js). The save keeps the index of the current one;
// host.test.mjs checks this list against the game it is given.
export const MAIN_QUESTS=['몬스터 10마리 처치','장비 10회 제작','공격력 Lv.10 달성','STAGE 5 도달','장비 30회 제작','몬스터 50마리 처치',
 'STAGE 10 도달','공격속도 Lv.10 달성','장비 100회 제작','STAGE 20 도달','모루 Lv.3 달성','몬스터 200마리 처치','STAGE 30 도달',
 '공격력 Lv.30 달성','모루 Lv.5 달성','STAGE 50 도달','장비 500회 제작','몬스터 1,000마리 처치','STAGE 75 도달','모루 Lv.8 달성',
 'STAGE 100 도달','모루 Lv.10 달성'];
const CLASSES={warrior:'전사',shadow:'암살자',paladin:'성기사',mage:'마법사',archer:'궁수'};
export const RETURN_DAYS=[1,3,7,14,30];
// An account not seen for this many days counts as having left.
export const AWAY_DAYS=3;
const STAGE_BANDS=[[1,5],[6,10],[11,20],[21,40],[41,60],[61,100],[101,300],[301,1000],[1001,Infinity]];
const DAY=86400000,KST=9*3600000,BATCH=200;
export const koreaDay=now=>new Date(Math.floor((now+KST)/DAY)*DAY).toISOString().slice(0,10);
const shift=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const isDay=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value);
const share=(part,whole)=>whole?Math.round(part/whole*1000)/10:null;
const parse=text=>{try{const value=JSON.parse(text);return value&&typeof value==='object'&&!Array.isArray(value)?value:null}catch{return null}};

// Rows of a table in pages (keyset on owner), so a large table is never held at once.
async function* pages(client,sql,size=BATCH){
 let after='';
 for(;;){
  const {rows}=await client.query(sql,[after,size]);
  if(!rows.length)return;
  yield* rows;after=rows.at(-1).owner;
  if(rows.length<size)return;
 }
}

export async function report(client,{now=Date.now(),recentDays=14,batch=BATCH}={}){
 const today=koreaDay(now),since=shift(today,-29);
 const out={today,awayDays:AWAY_DAYS};

 // 1. Who came: accounts seen each day, and new accounts (legacy=1 marks accounts that already existed when the
 //    server began recording visits; their first day is not when they started, so they are left out of "new").
 const seen=new Map((await client.query('SELECT day,COUNT(*)::int AS n FROM player_visits WHERE day>=$1 GROUP BY day',[since])).rows.map(row=>[row.day,row.n]));
 const fresh=new Map((await client.query('SELECT first_day AS day,COUNT(*)::int AS n FROM player_visit_origin WHERE legacy=0 AND first_day>=$1 GROUP BY first_day',[since])).rows.map(row=>[row.day,row.n]));
 const last=n=>Array.from({length:n},(_,k)=>shift(today,-k));
 const sum=(map,days)=>days.reduce((total,day)=>total+(map.get(day)||0),0);
 out.visits={
  today:seen.get(today)||0,yesterday:seen.get(shift(today,-1))||0,
  // Whole days only: today is not over.
  average7:Math.round(sum(seen,last(8).slice(1))/7*10)/10,
  new:{today:fresh.get(today)||0,days7:sum(fresh,last(7)),days30:sum(fresh,last(30))},
  total:Number((await client.query('SELECT COUNT(*)::int AS n FROM player_visit_origin')).rows[0].n)
 };

 // 2. Who came back: of the accounts that started on a day, how many were seen again exactly N days later. A start
 //    day counts for N only once day N is over, so a half-finished day never lowers the rate.
 const back=RETURN_DAYS.map(n=>`COUNT(*) FILTER (WHERE EXISTS(SELECT 1 FROM player_visits v WHERE v.owner=o.owner
  AND v.day=to_char(o.first_day::date+${Number(n)},'YYYY-MM-DD')))::int AS d${Number(n)}`).join(',');
 const cohorts=(await client.query(`SELECT o.first_day AS day,COUNT(*)::int AS n,${back} FROM player_visit_origin o
  WHERE o.legacy=0 AND o.first_day>=$1 AND o.first_day<$2 GROUP BY o.first_day ORDER BY o.first_day`,[shift(today,-400),today])).rows.filter(row=>isDay(row.day));
 const closed=(row,n)=>shift(row.day,n)<today;
 out.returns=Object.fromEntries(RETURN_DAYS.map(n=>{
  const done=cohorts.filter(row=>closed(row,n)),started=done.reduce((total,row)=>total+row.n,0),came=done.reduce((total,row)=>total+row['d'+n],0);
  return ['d'+n,{started,returned:came,rate:share(came,started)}];
 }));
 out.cohorts=cohorts.filter(row=>row.day>=shift(today,-recentDays)).map(row=>({day:row.day,started:row.n,
  ...Object.fromEntries(RETURN_DAYS.filter(n=>n<=7).map(n=>['d'+n,closed(row,n)?share(row['d'+n],row.n):null]))}));

 // 3. How long they play: seconds the server counted per account and day (a save adds at most 15 minutes).
 const week=new Set(last(8).slice(1));
 let playSeconds=0,playDays=0;
 for await(const row of pages(client,'SELECT owner,state FROM player_limits WHERE owner>$1 ORDER BY owner LIMIT $2',batch)){
  const days=parse(row.state)?.activity?.days;
  if(!days||typeof days!=='object')continue;
  for(const [day,counts] of Object.entries(days)){
   const seconds=Number(counts?.t);
   if(week.has(day)&&Number.isFinite(seconds)&&seconds>0){playSeconds+=seconds;playDays++}
  }
 }
 out.play={minutesPerDay:playDays?Math.round(playSeconds/playDays/60*10)/10:null,accountDays:playDays};

 // 4. Where they stop: the stored game of every account, split by whether it was seen in the last AWAY_DAYS days.
 const lastSeen=new Map((await client.query('SELECT owner,MAX(day) AS day FROM player_visits GROUP BY owner')).rows.map(row=>[row.owner,row.day]));
 const away=day=>!day||day<=shift(today,-AWAY_DAYS);
 const band=stage=>STAGE_BANDS.findIndex(([low,high])=>stage>=low&&stage<=high);
 const groups={active:{players:0,stages:STAGE_BANDS.map(()=>0)},away:{players:0,stages:STAGE_BANDS.map(()=>0),quests:new Map()}};
 const classes=new Map();let unreadable=0;
 for await(const row of pages(client,'SELECT owner,data FROM player_saves WHERE owner>$1 ORDER BY owner LIMIT $2',batch)){
  const game=parse(row.data);
  if(!game){unreadable++;continue}
  const stage=Math.max(1,Math.floor(Number(game.maxStage)||1)),quest=Math.max(0,Math.floor(Number(game.quest)||0));
  const group=away(lastSeen.get(row.owner))?groups.away:groups.active;
  group.players++;group.stages[Math.max(0,band(stage))]++;
  if(group===groups.away)group.quests.set(quest,(group.quests.get(quest)||0)+1);
  const job=CLASSES[game.classId]?game.classId:'none';classes.set(job,(classes.get(job)||0)+1);
 }
 const bands=group=>STAGE_BANDS.map(([low,high],k)=>({stages:high===Infinity?low+'+':low+'-'+high,players:group.stages[k],rate:share(group.stages[k],group.players)}));
 out.progress={
  active:{players:groups.active.players,stages:bands(groups.active)},
  away:{players:groups.away.players,stages:bands(groups.away),
   quests:[...groups.away.quests].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,8).map(([step,players])=>({step,
    quest:step<MAIN_QUESTS.length?MAIN_QUESTS[step]:'메인 퀘스트 모두 완료',players,rate:share(players,groups.away.players)}))},
  classes:Object.fromEntries([...classes].sort((a,b)=>b[1]-a[1])),
  unreadable
 };
 return out;
}

const pct=value=>value===null||value===undefined?'  -  ':(value.toFixed(1)+'%').padStart(6);
export function text(r){
 const lines=[],add=line=>lines.push(line);
 const v=r.visits;
 add(`아르데온: 별의 계승자 플레이 보고서 · ${r.today} (한국 날짜)`);
 add('');
 add('[접속]');
 add(`  오늘 ${v.today}명 · 어제 ${v.yesterday}명 · 지난 7일 하루 평균 ${v.average7}명 · 지금까지 ${v.total}명`);
 add(`  새로 시작: 오늘 ${v.new.today}명 · 7일 ${v.new.days7}명 · 30일 ${v.new.days30}명`);
 add('');
 add('[재방문] 시작한 날로부터 N일 뒤에 다시 들어온 비율 (그날이 끝난 사람만 셈)');
 add('  '+RETURN_DAYS.map(n=>{const x=r.returns['d'+n];return `${n}일 뒤 ${x.rate===null?'-':x.rate+'%'} (${x.returned}/${x.started})`}).join(' · '));
 add('  흔히 쓰는 기준: 1일 뒤 35~40%, 7일 뒤 12~15%, 30일 뒤 4~6%면 괜찮은 편');
 if(r.cohorts.length){
  add('  시작한 날      시작   1일 뒤  3일 뒤  7일 뒤');
  for(const c of r.cohorts)add(`  ${c.day}  ${String(c.started).padStart(5)}  ${pct(c.d1)}  ${pct(c.d3)}  ${pct(c.d7)}`);
 }
 add('');
 add('[플레이 시간]');
 add(r.play.minutesPerDay===null?'  지난 7일 기록 없음':`  들어온 날 하루 평균 ${r.play.minutesPerDay}분 (지난 7일, ${r.play.accountDays}명·일 기준)`);
 add('');
 const p=r.progress;
 add(`[진행] 최근 ${r.awayDays}일 안에 들어온 사람 ${p.active.players}명 · 그 전에 멈춘 사람 ${p.away.players}명`);
 add('  최고 스테이지    지금 하는 사람     멈춘 사람');
 p.active.stages.forEach((row,k)=>{const gone=p.away.stages[k];add(`  ${row.stages.padEnd(10)}  ${String(row.players).padStart(5)} ${pct(row.rate)}   ${String(gone.players).padStart(5)} ${pct(gone.rate)}`)});
 if(p.away.quests.length){
  add('  멈춘 사람이 붙잡혀 있던 메인 퀘스트');
  for(const q of p.away.quests)add(`   ${String(q.players).padStart(5)}명 ${pct(q.rate)}  ${q.step+1}번 ${q.quest}`);
 }
 const total=Object.values(p.classes).reduce((a,b)=>a+b,0);
 add('  직업: '+Object.entries(p.classes).map(([job,n])=>`${CLASSES[job]||'직업 선택 전'} ${n}명(${share(n,total)}%)`).join(' · '));
 if(p.unreadable)add(`  읽지 못한 저장본 ${p.unreadable}개`);
 return lines.join('\n');
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 if(args.some(arg=>arg!=='--json')){console.error('Usage: node stats.mjs [--json]');process.exit(2)}
 if(!process.env.DATABASE_URL){console.error('DATABASE_URL is not set (run this inside the api container).');process.exit(2)}
 const pool=createPool(process.env.DATABASE_URL,{max:1}),client=await pool.connect();
 try{const r=await report(client);console.log(args.includes('--json')?JSON.stringify(r,null,1):text(r))}
 catch(error){console.error(error.message);process.exitCode=1}
 finally{client.release();await pool.end()}
}
