'use strict';
// A server action tapped while the connection is down keeps retrying on its own. The player must be told so
// at once (not only see the action's own "제작 중…" label), exactly once per outage, and the action must
// finish by itself when the connection returns.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../dist/client/save-guard.js'),'utf8');
const WAITING='서버 연결이 끊겼습니다. 연결되면 자동으로 이어서 처리합니다.';
const firstDay=Date.UTC(2026,10,1,16,0);
function device(){
 let clock=firstDay,serial=0,revision=7,data=JSON.stringify({stage:3,level:8,gold:12,stats:[],gear:[]});
 const timers=new Map(),notices=[],requests=[],nodes=new Map(),map=new Map();
 const server={offline:false,status:0};
 const later=(fn,delay)=>{const id=++serial;timers.set(id,{fn,at:clock+(delay||0)});return id};
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 async function advance(ms){
  const end=clock+ms;
  for(;;){const next=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;timers.delete(next[0]);clock=next[1].at;next[1].fn();await settle();await settle()}
  clock=end;await settle();await settle();
 }
 async function fetch(url,options={}){
  const method=options.method||'GET';requests.push(method+' '+url);
  if(server.offline)throw new TypeError('Failed to fetch');
  if(server.status)return Response.json({error:'요청을 처리할 수 없습니다.'},{status:server.status});
  if(url==='/api/nickname')return Response.json({name:'별빛기사'});
  if(url==='/api/save'){
   if(method==='POST'){const body=JSON.parse(options.body);data=body.data;revision++}
   return Response.json({revision,data,updatedAt:firstDay});
  }
  assert.equal(url,'/api/forge/craft');
  const body=typeof options.body==='string'?JSON.parse(options.body):{};
  if(body._progress?.data)data=body._progress.data;
  revision++;return Response.json({revision,data,updatedAt:firstDay,result:{crafted:1}});
 }
 class GameDate extends Date{constructor(...a){super(...(a.length?a:[clock]))}static now(){return clock}}
 const element=tag=>({tagName:tag.toUpperCase(),children:[],textContent:'',append(...items){this.children.push(...items);for(const i of items)if(i?.id)nodes.set(i.id,i)},appendChild(i){this.append(i)},replaceChildren(...items){this.children=[];this.append(...items)},remove(){},setAttribute(k,v){this[k]=v},showModal(){},close(){}});
 const localStorage={get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>{map.set(k,String(v))},removeItem:k=>map.delete(k)};
 const location={href:'https://game.test/',reload(){}},document={hidden:false,addEventListener(){},querySelectorAll:()=>[],getElementById:id=>nodes.get(id)||null,createElement:element,body:element('body')};
 let painted=0;
 const ctx=vm.createContext({localStorage,sessionStorage:localStorage,AbortController,setTimeout:later,clearTimeout:id=>timers.delete(id),setInterval:later,clearInterval:id=>timers.delete(id),console,Date:GameDate,JSON,KEY:'main',testSession:null,
  fetch,document,location,confirm:()=>true,alert(){},crypto:globalThis.crypto,TextEncoder,window:{location,addEventListener(){},confirm:()=>true,alert(){}},
  notice:message=>notices.push(message),starter:()=>JSON.parse(data),migrate:x=>x,validateImport:x=>x,paintTransactionControls:()=>{painted++},paint(){},
  attendanceDay:()=>new Date(clock+9*3600000).toISOString().slice(0,10)});
 vm.runInContext(source,ctx);
 const guard=vm.runInContext('saveGuard',ctx);
 return {guard,ctx,notices,requests,server,advance,settle,painted:()=>painted,start:()=>guard.boot(()=>{ctx.s=guard.readLocal()})};
}
(async()=>{
 const d=device();
 await d.start();await d.advance(50);
 assert.equal(d.guard.usesServer(),true,'the device plays on a server save');
 assert.equal(typeof d.guard.waitingForServer,'function','the wait box can ask whether the connection is the reason');
 assert.equal(d.guard.waitingForServer(),false);

 // The connection drops, then the player taps "craft".
 d.server.offline=true;d.notices.length=0;
 let settled=false,result;
 const job=d.guard.command('craft',{count:1}).then(value=>{settled=true;result=value});
 await d.advance(100);
 assert.deepEqual(d.notices.filter(m=>m===WAITING),[WAITING],'told at the first lost answer, not after 30 seconds');
 assert.equal(d.guard.waitingForServer(),true,'the wait box may now say it waits for the connection');
 assert.equal(d.guard.isBusy(),true);assert.equal(settled,false);
 const paintsAtFirstFailure=d.painted();assert.ok(paintsAtFirstFailure>0,'transaction controls are repainted when the outage starts');

 // It keeps retrying the same request quietly: no second message during the same outage.
 await d.advance(20000);
 assert.equal(d.notices.filter(m=>m===WAITING).length,1,'said once per outage');
 assert.ok(d.requests.filter(r=>r==='POST /api/forge/craft').length>=4,'retried on its own');
 assert.equal(settled,false);

 // The connection returns: the same action completes without another tap.
 d.server.offline=false;
 await d.advance(6000);await job;
 assert.equal(settled,true);assert.deepEqual(JSON.parse(JSON.stringify(result)),{crafted:1});
 assert.equal(d.guard.waitingForServer(),false);assert.equal(d.guard.isBusy(),false);
 assert.equal(d.guard.canTransact(true),true,'the next action is allowed again');

 // A refusal from a reachable server is not an outage: its own reason is shown instead.
 d.notices.length=0;d.server.status=422;
 assert.equal(await d.guard.command('craft',{count:1}),null);
 assert.deepEqual(d.notices,['요청을 처리할 수 없습니다.']);assert.equal(d.guard.waitingForServer(),false);
 d.server.status=0;

 // A second outage is announced again.
 d.server.offline=true;d.notices.length=0;
 const again=d.guard.command('craft',{count:1});await d.advance(100);
 assert.deepEqual(d.notices.filter(m=>m===WAITING),[WAITING]);
 d.server.offline=false;await d.advance(6000);assert.deepEqual(JSON.parse(JSON.stringify(await again)),{crafted:1});

 // The craft/summon wait box swaps its label while the connection is the reason, and gets it back afterwards.
 const ui=fs.readFileSync(path.join(__dirname,'../web/game/first-adventure.js'),'utf8'),reveal=fs.readFileSync(path.join(__dirname,'../web/game/reward-reveal.js'),'utf8');
 const painter=ui.slice(ui.indexOf('function paintTransactionControls'),ui.indexOf('function askDiamondUse'));
 const box={dataset:{label:'장비 제작 중…'},textContent:'장비 제작 중…'};let waiting=true;
 const run=new Function('$','saveGuard','document',painter+';paintTransactionControls()');
 const env=[id=>id==='resultActivity'?box:null,{canTransact:()=>false,transactionMessage:()=>'',waitingForServer:()=>waiting},{}];
 run(...env);assert.equal(box.textContent,'서버 연결을 기다리는 중…');
 waiting=false;run(...env);assert.equal(box.textContent,'장비 제작 중…');
 assert.equal((reveal.match(/activity\.dataset\.label=activity\.textContent/g)||[]).length,2,'both wait labels (direct and ritual) are remembered');
 console.log('connection-lost message: ok');
})().catch(error=>{console.error(error);process.exit(1)});
