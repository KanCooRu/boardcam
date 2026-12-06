// save-guard: when the server stores a lower dungeon level than the device sent (an allowance trim),
// the device keeps the levels it cleared, while other server corrections (gems) still apply.
const assert=require('node:assert/strict');
const {session}=require('./save-protection.cjs');
const day=Date.UTC(2026,10,1,16,0);
let revision=1,data=JSON.stringify({stage:5,level:8,gold:12,gems:300,stats:[],gear:[],nickname:'별빛기사',dungeonLevel:[300,120,40]});
const server={async fetch(url,options={}){
 if(url==='/api/nickname')return Response.json({name:'별빛기사'});
 const record=()=>({revision,data,updatedAt:day});
 if((options.method||'GET')==='GET')return Response.json(record());
 const body=JSON.parse(options.body),game=JSON.parse(body.data);
 if(body.baseRevision!==revision)return Response.json(record(),{status:409});
 game.dungeonLevel=game.dungeonLevel.map(n=>Math.min(n,130));game.gems=300; // trimmed like an exhausted allowance
 data=JSON.stringify(game);revision++;return Response.json(record());
}};
(async()=>{
 const t=session(new Map(),{clock:day,server});await t.start();
 const s=t.state();
 s.dungeonLevel=[301,140,41];s.gems=999;t.guard.write('main',JSON.stringify(s));
 await t.advance(11000);
 assert.equal(revision,2,'uploaded once');
 assert.deepEqual(JSON.parse(data).dungeonLevel,[130,130,41]);
 assert.deepEqual(s.dungeonLevel,[301,140,41],'device keeps cleared levels');
 assert.equal(s.gems,300,'server correction of other fields still applies');
 console.log('PASS a trimmed upload never lowers the device dungeon level',JSON.stringify(s.dungeonLevel));
})().catch(e=>{console.error(e);process.exitCode=1});
