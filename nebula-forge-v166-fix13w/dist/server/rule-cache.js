// Lean rule calls. An upload is checked by the game's own rules (rank-simulation.js); with this switch on, the
// server asks them in a way that gives the same answers with less work:
//  - one rule call reviews the spend and the pace of an upload (uploadPace) instead of two, and both read the
//    stored record through one migration;
//  - while a rule measures one unchanging character, its attack and health are worked out once (command.lean);
//  - the second "is the stored record canonical" check is skipped when the checks changed nothing, so the record is
//    byte for byte the upload the first check already passed;
//  - an arena duel asks for the opponent's arena sheet alone.
// Nothing is remembered between requests, accounts or moments, so no lever can answer from an older record.
//
// NEBULA_RULE_CACHE=off    every check the long way (the code path of the release before these levers).
// NEBULA_RULE_CACHE=check  every answer both ways; a difference is logged and fails the request (500). Any test
//                          can be run under it; tests/lean-rules.mjs does so for a corpus of records.
const MODES=new Set(['on','off','check']);
let mode=MODES.has(globalThis.process?.env?.NEBULA_RULE_CACHE)?globalThis.process.env.NEBULA_RULE_CACHE:'on';
let forced=null,compared=0,differences=0;
export const leanRules=()=>forced??mode!=='off';
export function setLeanRules(next){mode=next===false?'off':next===true?'on':MODES.has(next)?next:'on';return mode}
export const leanReport=()=>({mode,compared,differences});
const shown=attempt=>attempt.error?'throws '+(attempt.error.code||attempt.error.status||'')+' '+attempt.error.message:JSON.stringify(attempt.value);
// run() must work from its arguments alone (it is called twice in check mode) and return plain data.
export function leanAnswer(label,run){
 if(mode!=='check'||forced!==null)return run();
 // Both attempts draw the same numbers where a rule draws any (a new game's device id), so only the levers differ.
 const own=Object.getOwnPropertyDescriptor(crypto,'getRandomValues');let drawn=0;
 const draw=list=>{for(let i=0;i<list.length;i++)list[i]=Math.imul(++drawn,2654435761)>>>0;return list};
 const attempt=lean=>{
  forced=lean;drawn=0;
  let swapped=false;
  try{Object.defineProperty(crypto,'getRandomValues',{value:draw,configurable:true,writable:true});swapped=true}catch{}
  try{return {value:run()}}catch(error){return {error}}
  finally{
   forced=null;
   if(swapped){if(own)Object.defineProperty(crypto,'getRandomValues',own);else delete crypto.getRandomValues}
  }
 };
 const plain=attempt(false),quick=attempt(true);
 compared++;
 if(shown(plain)!==shown(quick)){
  differences++;
  const a=shown(plain),b=shown(quick);let at=0;while(at<a.length&&a[at]===b[at])at++;
  const text='[lean] '+label+' differs at '+at+': plain …'+a.slice(Math.max(0,at-60),at+80)+' | lean …'+b.slice(Math.max(0,at-60),at+80);
  // Written past console.error as well: tests silence that while they send records the server is meant to refuse.
  console.error(text);globalThis.process?.stderr?.write?.(text+'\n');throw Error(text);
 }
 if(plain.error)throw plain.error;
 return plain.value;
}
