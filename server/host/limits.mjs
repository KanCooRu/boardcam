// Request budgets shared by every process of one server. The first process (the one that starts the others)
// keeps the counters; each worker asks it before answering a request. A client therefore gets one budget
// per server however its requests are spread over the processes. Two servers behind a balancer each keep
// their own counters; the limit across servers is the rate rule at Cloudflare (README, step 6).
import cluster from 'node:cluster';

// A set of token buckets: name -> {tokens, at}.
export function createBuckets(){
 const buckets=new Map();
 return {
  // Takes one from each [key, per second, burst] or from none. Returns 0, or the seconds to wait.
  take(asks,now=Date.now()){
   const found=[];let wait=0;
   for(const [key,rate,burst] of asks){
    const b=buckets.get(key)||{tokens:burst,at:now};
    b.tokens=Math.min(burst,b.tokens+Math.max(0,now-b.at)/1000*rate);b.at=now;buckets.set(key,b);
    if(b.tokens<1)wait=Math.max(wait,Math.ceil((1-b.tokens)/rate));
    found.push(b);
   }
   if(wait)return wait;
   for(const b of found)b.tokens-=1;
   return 0;
  },
  sweep(now=Date.now(),idle=3600000){for(const [key,b] of buckets)if(now-b.at>idle)buckets.delete(key)},
  get size(){return buckets.size}
 };
}
// In the first process: answer the workers.
export function serveBudgets(){
 const buckets=createBuckets();
 setInterval(()=>buckets.sweep(),300000).unref();
 cluster.on('message',(worker,message)=>{
  if(message?.type!=='budget'||!Array.isArray(message.asks))return;
  try{worker.send({type:'budget',id:message.id,wait:buckets.take(message.asks)})}catch{}
 });
 return buckets;
}
// In a worker: ask the first process. If it does not answer in time, a counter of this process decides,
// so a stuck first process never stops the game.
export function askBudgets(timeoutMs=250){
 const local=createBuckets(),waiting=new Map();let next=0;
 setInterval(()=>local.sweep(),300000).unref();
 if(cluster.isWorker)process.on('message',message=>{
  if(message?.type!=='budget')return;
  const entry=waiting.get(message.id);if(!entry)return;
  waiting.delete(message.id);clearTimeout(entry.timer);entry.resolve(message.wait);
 });
 return function take(asks){
  if(!cluster.isWorker||!process.connected)return Promise.resolve(local.take(asks));
  return new Promise(resolve=>{
   const id=++next;
   const timer=setTimeout(()=>{waiting.delete(id);resolve(local.take(asks))},timeoutMs);
   waiting.set(id,{resolve,timer});
   try{process.send({type:'budget',id,asks})}catch{waiting.delete(id);clearTimeout(timer);resolve(local.take(asks))}
  });
 };
}
// Requests of one player are answered one after the other inside this process, and only a few may wait.
// (Across servers the database lock in main.mjs keeps the order.) Without this, one player sending many
// writes at once would hold every lock connection of the process.
export function createQueues(maxWaiting=6){
 const tails=new Map(),waiting=new Map();
 return function inOrder(owner,work){
  const count=waiting.get(owner)||0;
  if(count>=maxWaiting)return Promise.reject(Object.assign(Error('too many requests waiting'),{status:429}));
  waiting.set(owner,count+1);
  const run=(tails.get(owner)||Promise.resolve()).then(()=>work());
  const tail=run.catch(()=>{}).finally(()=>{
   const left=waiting.get(owner)-1;
   if(left>0)waiting.set(owner,left);else waiting.delete(owner);
   if(tails.get(owner)===tail)tails.delete(owner);
  });
  tails.set(owner,tail);
  return run;
 };
}
