import {rankedAction} from './rank-simulation.js';
import {trialReadAccess} from './trial-runs.js';

const WEEK_MS=7*86400000;
function previousWeek(key){
 return new Date(Date.parse(key+'T00:00:00Z')-WEEK_MS).toISOString().slice(0,10);
}
function validWeek(key,current){
 if(typeof key!=='string'||!/^\d{4}-\d\d-\d\d$/.test(key)||key>current)return false;
 const date=new Date(key+'T00:00:00Z');
 return date.getUTCDay()===1&&date.toISOString().slice(0,10)===key;
}
function publicName(value){
 const name=typeof value==='string'?value.normalize('NFKC').trim().replace(/\s+/gu,' '):'';
 return /^[\p{L}\p{N} _-]{1,12}$/u.test(name)?name:'모험가';
}
// fix13q: the podium draws each knight like the other rankings, from the same profile (job, outfit, face).
function displayRow(row,rank,owner){
 return {rank,name:publicName(row.name),score:row.best_score,floors:row.best_floors,isMe:row.owner===owner,
  job:row.job??null,outfit:row.outfit??null,portrait:row.portrait??null};
}
function personalRank(db,week,owner){
 // Only compare against the player's row. A player outside the first 50 still gets an exact rank.
 return db.prepare(`SELECT w.owner,n.name,w.best_score,w.best_floors,
  1+(SELECT COUNT(*) FROM trial_weekly AS ahead WHERE ahead.week_key=w.week_key AND
    (ahead.best_score>w.best_score OR (ahead.best_score=w.best_score AND
     (ahead.updated_at<w.updated_at OR (ahead.updated_at=w.updated_at AND ahead.owner<w.owner))))) AS rank,
  EXISTS(SELECT 1 FROM trial_rewards AS p WHERE p.owner=w.owner AND p.week_key=w.week_key) AS claimed,
  profile.job,profile.outfit,profile.portrait
  FROM trial_weekly AS w JOIN nicknames AS n ON n.owner=w.owner LEFT JOIN raid_profiles AS profile ON profile.owner=w.owner
  WHERE w.week_key=? AND w.owner=?`).bind(week,owner);
}
function countWeeks(db,selected,previous){
 return db.prepare('SELECT week_key,COUNT(*) AS participants FROM trial_weekly WHERE week_key IN (?,?) GROUP BY week_key')
  .bind(selected,previous);
}
function reply(status,body,headers){
 return Response.json(body,{status,headers:{'Cache-Control':'private, no-store',...headers}});
}

export async function trialRankingRoute(request,db){
 const access=await trialReadAccess(request);
 if(access.response)return access.response;
 const {owner,headers}=access;
 const now=Date.now(),current=rankedAction(null,{action:'trialDate'},now).weekKey,previous=previousWeek(current);
 const week=new URL(request.url).searchParams.get('week')??current;
 if(!validWeek(week,current))return reply(400,{error:'이번 주 또는 그 이전 주의 월요일을 선택해 주세요.'},headers);
 const rows=db.prepare(`SELECT w.owner,n.name,w.best_score,w.best_floors,profile.job,profile.outfit,profile.portrait
  FROM trial_weekly AS w JOIN nicknames AS n ON n.owner=w.owner LEFT JOIN raid_profiles AS profile ON profile.owner=w.owner WHERE w.week_key=?
  ORDER BY w.best_score DESC,w.updated_at ASC,w.owner ASC LIMIT 50`).bind(week);
 // Read the top 50, self rank, and participation counts from one database snapshot.
 const queries=[rows,personalRank(db,week,owner),countWeeks(db,week,previous)];
 if(week!==previous)queries.push(personalRank(db,previous,owner));
 const [leaders,player,counts,previousPlayer]=await db.batch(queries);
 const participants=new Map(counts.results.map(row=>[row.week_key,row.participants]));
 const own=player.results[0],prior=(previousPlayer||player).results[0];
 let last=null;
 if(prior){
  const participantCount=participants.get(previous),rank=prior.rank;
  const prize=rankedAction(null,{action:'trialAwardPreview',rank,participantCount},now);
  last={weekKey:previous,rank,participantCount,...prize,claimed:!!prior.claimed,eligible:!prior.claimed};
 }
 return reply(200,{
  weekKey:week,currentWeek:week===current,participantCount:participants.get(week)||0,
  top:leaders.results.map((row,i)=>displayRow(row,i+1,owner)),me:own?displayRow(own,own.rank,owner):null,previous:last
 },headers);
}
export async function resolveTrialClaim(db,owner,state,input,now){
 const week=input.weekKey,prior=previousWeek(rankedAction(null,{action:'trialDate'},now).weekKey);
 if(week!==prior)throw Error('지난주 순위 보상만 받을 수 있습니다.');
 const [own,total]=await db.batch([personalRank(db,prior,owner),countWeeks(db,prior,prior)]);
 const row=own.results[0];
 if(!row)throw Error('지난주 오늘의 탑 참가 기록이 없습니다.');
 if(row.claimed)throw Object.assign(Error('이미 받은 주간 순위 보상입니다.'),{status:409,code:'already_claimed'});
 const {state:updated,result}=rankedAction({state},{
  action:'trialAward',weekKey:prior,rank:row.rank,participantCount:total.results[0].participants
 },now);
 // The receipt nonce belongs only to this CAS attempt. A competing revision adds no claim.
 const statements=token=>[db.prepare(`INSERT INTO trial_rewards(owner,week_key,rank,claimed_at)
  SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM player_action_receipts
   WHERE owner=? AND request_id=? AND revision=? AND operation_id=?)`)
  .bind(owner,prior,row.rank,now,owner,token.id,token.revision,token.nonce)];
 return {state:updated,result,statements};
}
