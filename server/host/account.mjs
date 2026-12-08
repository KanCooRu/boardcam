// Operator's account tool (PostgreSQL). Run it inside the game server's container, on one server:
//
//   docker compose exec api node account.mjs find <name>              who owns a name (and names that look like it)
//   docker compose exec api node account.mjs show <owner>             what is stored for an account, in short
//   docker compose exec api node account.mjs export <owner>           everything stored for an account, as JSON
//   docker compose exec api node account.mjs ban <owner> [reason]     close an account (403 within a minute)
//   docker compose exec api node account.mjs unban <owner>
//   docker compose exec api node account.mjs saves <owner>            the save versions kept for an account
//   docker compose exec api node account.mjs restore-save <owner> <revision> --yes
//   docker compose exec api node account.mjs delete <owner> --yes     remove an account and everything it wrote
//
// <owner> is the account id the server uses: "fb:<Firebase user id>" or "guest:<id>". "find" prints it.
// Nothing here is reachable from the internet; it needs a shell on the server.
import {fileURLToPath} from 'node:url';
import {createPool} from './d1-postgres.mjs';

const ident=name=>'"'+String(name).replace(/"/g,'""')+'"';
// Tables that hold rows of one account in a column named owner (everything except the name itself and the ban list).
const ownerTables=async client=>(await client.query(`SELECT table_name FROM information_schema.columns
 WHERE table_schema=current_schema() AND column_name='owner' AND table_name NOT IN ('nicknames','host_bans') ORDER BY table_name`)).rows.map(row=>row.table_name);
// Other columns that point at an account (the sender of a message, the blocked player, the arena opponent ...).
const references=async client=>(await client.query(`SELECT c.conrelid::regclass::text AS table_name,a.attname AS column_name
 FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=ANY(c.conkey)
 WHERE c.contype='f' AND c.confrelid='nicknames'::regclass AND a.attname<>'owner' ORDER BY 1,2`)).rows;

export async function find(client,name){
 const key=String(name).normalize('NFKC').trim().toLowerCase(),bare=key.replace(/[ _-]/g,'');
 return (await client.query(`SELECT owner,name FROM nicknames WHERE name_key=$1 OR REPLACE(REPLACE(REPLACE(name_key,' ',''),'_',''),'-','')=$2 ORDER BY name`,[key,bare])).rows;
}
export async function exportAccount(client,owner){
 const out={owner,exportedAt:new Date().toISOString(),tables:{}};
 out.tables.nicknames=(await client.query('SELECT * FROM nicknames WHERE owner=$1',[owner])).rows;
 for(const table of await ownerTables(client))out.tables[table]=(await client.query(`SELECT * FROM ${ident(table)} WHERE owner=$1`,[owner])).rows;
 for(const {table_name,column_name} of await references(client)){
  const rows=(await client.query(`SELECT * FROM ${ident(table_name)} WHERE ${ident(column_name)}=$1`,[owner])).rows;
  if(rows.length)out.tables[table_name+'.'+column_name]=rows;
 }
 out.tables.host_bans=(await client.query('SELECT * FROM host_bans WHERE owner=$1',[owner])).rows;
 return out;
}
export async function show(client,owner){
 const data=await exportAccount(client,owner),save=data.tables.player_saves?.[0];
 return {owner,name:data.tables.nicknames[0]?.name??null,banned:data.tables.host_bans.length>0,
  save:save?{revision:save.revision,updatedAt:new Date(Number(save.updated_at)).toISOString(),bytes:String(save.data||'').length}:null,
  rows:Object.fromEntries(Object.entries(data.tables).map(([table,rows])=>[table,rows.length]).filter(([,count])=>count))};
}
export async function ban(client,owner,reason){
 await client.query('INSERT INTO host_bans(owner,reason,banned_at) VALUES($1,$2,$3) ON CONFLICT(owner) DO UPDATE SET reason=excluded.reason',[owner,reason||null,Date.now()]);
}
export async function unban(client,owner){return (await client.query('DELETE FROM host_bans WHERE owner=$1',[owner])).rowCount}
export async function saves(client,owner){
 const current=(await client.query('SELECT revision,updated_at FROM player_saves WHERE owner=$1',[owner])).rows[0];
 const kept=(await client.query('SELECT revision,saved_at,length(data) AS bytes FROM player_save_history WHERE owner=$1 ORDER BY revision DESC',[owner])).rows;
 return {current:current?{revision:current.revision,savedAt:new Date(Number(current.updated_at)).toISOString()}:null,
  kept:kept.map(row=>({revision:row.revision,savedAt:new Date(Number(row.saved_at)).toISOString(),bytes:row.bytes}))};
}
// Puts a kept version back as the newest save. The player should have the game closed: a game that is
// still open holds the newer state and is told "saved elsewhere" at its next save.
// Rankings are not moved back; they follow the save again as the player plays.
export async function restoreSave(client,owner,revision){
 await client.query('BEGIN');
 try{
  const kept=(await client.query('SELECT data FROM player_save_history WHERE owner=$1 AND revision=$2',[owner,revision])).rows[0];
  if(!kept)throw Error('no kept save with revision '+revision+' for '+owner);
  const current=(await client.query('SELECT revision FROM player_saves WHERE owner=$1 FOR UPDATE',[owner])).rows[0];
  if(!current)throw Error(owner+' has no save');
  const next=Number(current.revision)+1,now=Date.now();
  await client.query('UPDATE player_saves SET revision=$2,data=$3,updated_at=$4,upload_hash=NULL WHERE owner=$1',[owner,next,kept.data,now]);
  await client.query('INSERT INTO player_save_history(owner,revision,data,saved_at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[owner,next,kept.data,now]);
  await client.query('COMMIT');return next;
 }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
}
// Removes the account: its name, save and kept saves, rankings, guild membership, messages it sent or
// received, reports, blocks, runs and receipts. A guild it led goes to the longest-serving 운영진, else
// the longest-serving member, as when a leader leaves in the game. One transaction: all or nothing.
export async function deleteAccount(client,owner){
 const removed={};
 const run=async(label,sql,args=[owner])=>{const count=(await client.query(sql,args)).rowCount;if(count)removed[label]=(removed[label]||0)+count};
 await client.query('BEGIN');
 try{
  if(!(await client.query('SELECT 1 FROM nicknames WHERE owner=$1 FOR UPDATE',[owner])).rows.length){
   // An account that never took a name can still have rows in tables without a link to the name.
   for(const table of await ownerTables(client))await run(table,`DELETE FROM ${ident(table)} WHERE owner=$1`);
   await client.query('COMMIT');return removed;
  }
  const member=(await client.query('SELECT guild_key,role FROM chat_members WHERE owner=$1',[owner])).rows[0];
  if(member?.guild_key){
   if(member.role==='leader'){
    const heir=(await client.query(`SELECT owner FROM chat_members WHERE guild_key=$1 AND owner<>$2
     ORDER BY CASE role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END,joined_at,owner LIMIT 1`,[member.guild_key,owner])).rows[0];
    if(heir){await client.query(`UPDATE chat_members SET role='leader' WHERE owner=$1 AND guild_key=$2`,[heir.owner,member.guild_key]);removed['guild handed to']=heir.owner}
   }
   // The guild's place in the power ranking is worked out again without this member.
   await client.query(`INSERT INTO guild_power_order(guild_key) VALUES($1)
    ON CONFLICT (guild_key) DO UPDATE SET arrival=nextval(pg_get_serial_sequence('guild_power_order','arrival'))`,[member.guild_key]);
  }
  await client.query('UPDATE chat_guilds SET founder=NULL WHERE founder=$1',[owner]);
  await run('chat_reports',`DELETE FROM chat_reports WHERE reporter=$1 OR message_id IN (SELECT id FROM chat_messages WHERE sender=$1 OR recipient=$1)`);
  await run('chat_messages','DELETE FROM chat_messages WHERE sender=$1 OR recipient=$1');
  for(const {table_name,column_name} of await references(client)){
   if(table_name==='chat_guilds'||table_name==='chat_messages')continue;
   await run(table_name,`DELETE FROM ${ident(table_name)} WHERE ${ident(column_name)}=$1`);
  }
  for(const table of await ownerTables(client))await run(table,`DELETE FROM ${ident(table)} WHERE owner=$1`);
  await run('nicknames','DELETE FROM nicknames WHERE owner=$1');
  await client.query('COMMIT');return removed;
 }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [command,target,...rest]=process.argv.slice(2),yes=rest.includes('--yes'),words=rest.filter(word=>word!=='--yes');
 const usage='Usage: node account.mjs find <name> | show|export|ban|unban|saves <owner> | restore-save <owner> <revision> --yes | delete <owner> --yes';
 if(!command||!target||!['find','show','export','ban','unban','saves','restore-save','delete'].includes(command)){console.error(usage);process.exit(2)}
 if(!process.env.DATABASE_URL){console.error('DATABASE_URL is not set (run this inside the api container).');process.exit(2)}
 const pool=createPool(process.env.DATABASE_URL,{max:1}),client=await pool.connect();
 const print=value=>console.log(JSON.stringify(value,null,1));
 try{
  if(command==='find'){const rows=await find(client,target);if(rows.length)print(rows);else console.log('No account has that name.')}
  else if(command==='show')print(await show(client,target));
  else if(command==='export')print(await exportAccount(client,target));
  else if(command==='ban'){await ban(client,target,words.join(' '));console.log('Closed: '+target+' (takes effect within a minute).')}
  else if(command==='unban')console.log(await unban(client,target)?'Reopened: '+target:'That account was not closed.');
  else if(command==='saves')print(await saves(client,target));
  else if(command==='restore-save'){
   const revision=Number(words[0]);
   if(!Number.isInteger(revision)){console.error(usage);process.exitCode=2}
   else if(!yes){print(await saves(client,target));console.log('Nothing was changed. Add --yes to put revision '+revision+' back.')}
   else console.log('Restored. The save is now revision '+await restoreSave(client,target,revision)+'.')
  }
  else if(command==='delete'){
   if(!yes){print(await show(client,target));console.log('Nothing was deleted. Add --yes to delete this account for good.')}
   else{print(await deleteAccount(client,target));console.log('Deleted: '+target+'. (Database backups keep it until they expire.)')}
  }
 }catch(error){console.error(error.message);process.exitCode=1}
 finally{client.release();await pool.end()}
}
