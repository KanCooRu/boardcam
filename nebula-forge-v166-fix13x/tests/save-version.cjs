// What the device writes is what the server's reading of it leaves alone.
// save() stamped saveVersion 9 while migrate() stamps 10, so every honest upload differed from its own migration:
// the server logged "[limits] upload read through the migration: saveVersion" for each save of each player and
// stored a re-serialised record instead of the upload.
const assert=require('assert'),path=require('path'),{pathToFileURL}=require('url');
const {run,storage}=require('./harness.cjs');
(async()=>{
 const {rankedAction}=await import(pathToFileURL(path.join(__dirname,'../dist/server/rank-simulation.js')).href);
 const now=Date.now();
 const drift=raw=>rankedAction({state:JSON.parse(raw)},{action:'canonicalUpload'},now).drift;
 // A new game written by the device's own save().
 run('s=migrate(JSON.parse(JSON.stringify(s)));saveGuard.locked=()=>false;saveGuard.write=(key,raw)=>{globalThis.__written=raw;return true};save()');
 const fresh=run('globalThis.__written');
 assert(typeof fresh==='string'&&fresh.length>1000,'save() wrote the record');
 assert.strictEqual(JSON.parse(fresh).saveVersion,run('migrate(JSON.parse(globalThis.__written)).saveVersion'),'save() and migrate() write the same saveVersion');
 assert.deepStrictEqual(drift(fresh),[],'a new game saved by the device is canonical');
 // Long-lived records loaded and saved again by the device.
 const fs=require('fs');
 for(const file of ['player-stage53.json','player-stage1200-v9.json']){
  const record=fs.readFileSync(path.join(__dirname,'evidence',file),'utf8');
  run('s=migrate('+record+');heroCurrentHp=health();save()');
  assert.deepStrictEqual(drift(run('globalThis.__written')),[],file+' saved by the device is canonical');
 }
 // A record written by the previous build (saveVersion 9) is still read, and reported as an old record.
 const old=JSON.parse(fresh);old.saveVersion=9;
 assert.deepStrictEqual(drift(JSON.stringify(old)),['saveVersion'],'an upload from a tab still on the previous build is recognised');
 console.log('save version: device saves are canonical for the server');
})().catch(error=>{console.error(error);process.exit(1)});
