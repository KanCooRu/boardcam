// Attendance days are recorded by the server: one row per account and Korean day on authenticated
// save and economy requests. Rewards are paid only for these days (see serverAttendance in economy-rules.js).
const KEEP_DAYS=400;
const koreaDay=now=>new Date(Math.floor((now+9*3600000)/86400000)*86400000).toISOString().slice(0,10);
const recorded=new Map();
export async function recordVisit(db,owner,now=Date.now()){
 const day=koreaDay(now);
 if(!owner||recorded.get(owner)===day)return;
 const oldest=koreaDay(now-KEEP_DAYS*86400000);
 await db.batch([
  db.prepare(`INSERT OR IGNORE INTO player_visit_origin(owner,first_day,legacy) SELECT ?,?,
   EXISTS(SELECT 1 FROM player_saves WHERE owner=?) OR EXISTS(SELECT 1 FROM account_backups WHERE owner=?)`).bind(owner,day,owner,owner),
  db.prepare('INSERT OR IGNORE INTO player_visits(owner,day) VALUES(?,?)').bind(owner,day),
  db.prepare('DELETE FROM player_visits WHERE owner=? AND day<?').bind(owner,oldest)
 ]);
 if(recorded.size>20000)recorded.clear();
 recorded.set(owner,day);
}
export async function readVisits(db,owner,now=Date.now()){
 const [origin,{results}]=await Promise.all([
  db.prepare('SELECT first_day AS first,legacy FROM player_visit_origin WHERE owner=?').bind(owner).first(),
  db.prepare('SELECT day FROM player_visits WHERE owner=? AND day>=? ORDER BY day').bind(owner,koreaDay(now-KEEP_DAYS*86400000)).all()
 ]);
 return {first:origin?.first??null,legacy:!!origin?.legacy,visits:results.map(row=>row.day)};
}
