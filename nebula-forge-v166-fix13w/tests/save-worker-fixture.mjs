import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

export function saveRequests(db,env={}){
 const site='https://save.test';
 // A D1 batch is one SQLite transaction; production SQL and constraints run unmodified.
 function statement(sql,args=[]){
  const q=db.prepare(sql);
  const execute=()=>{
   const returnsRows=q.columns().length>0,results=returnsRows?q.all(...args):[];
   const changes=returnsRows?db.prepare('SELECT changes() AS n').get().n:q.run(...args).changes;
   return {success:true,results,meta:{changes:Number(changes)}};
  };
  return {bind:(...values)=>statement(sql,values),first:async()=>q.get(...args)??null,
   run:async()=>execute(),all:async()=>({results:q.all(...args)}),execute};
 }
 const storage={prepare:sql=>statement(sql),async batch(stmts){
  db.exec('BEGIN');
  try{const results=stmts.map(st=>st.execute());db.exec('COMMIT');return results}
  catch(error){db.exec('ROLLBACK');throw error}
 }};
 return async function request(owner,method='GET',payload,opts={}){
  const headers={...opts.headers};if(owner)headers['oai-authenticated-user-id']=owner;
  if(method!=='GET'){
   if(opts.origin!==null)headers.Origin=opts.origin??site;
   headers['Content-Type']=opts.type??'application/json; charset=utf-8';
  }
  const body=payload===undefined?undefined:opts.raw?payload:JSON.stringify(payload);
  // The per-account request budgets are switched off here: these tests send a day of play in a moment.
  // tests/security-api.mjs checks the budgets themselves.
  const res=await worker.fetch(new Request(site+(opts.path||'/api/save'),{method,headers,body}),{DB:storage,RATE_LIMIT:'off',...env,...opts.env});
  return {status:res.status,body:await res.json(),headers:res.headers};
 }
}
export async function expectStatus(code,promise){
 const result=await promise;
 assert.equal(result.status,code,`Expected ${code}, got ${result.status}: ${String(result.body.error||'').slice(0,150)}`);
 return result;
}
