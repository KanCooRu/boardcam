// Sign-in checks, against a key pair made on the spot and a local stand-in for Google's key list.
import assert from 'node:assert/strict';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {createSign} from 'node:crypto';
import {mkdtempSync,readFileSync} from 'node:fs';
import os from 'node:os';import path from 'node:path';
const dir=mkdtempSync(path.join(os.tmpdir(),'auth-'));
const make=name=>{execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',`${dir}/${name}.key`,'-out',`${dir}/${name}.crt`,'-days','2','-subj','/CN=test'],{stdio:'ignore'});
 return {key:readFileSync(`${dir}/${name}.key`,'utf8'),cert:readFileSync(`${dir}/${name}.crt`,'utf8')}};
const good=make('good'),other=make('other');
// The stand-in for Google's key list; "listed" changes when Google replaces its keys.
let listed={k1:good.cert},fetches=0;
const server=http.createServer((req,res)=>{fetches++;res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'public, max-age=600'});res.end(JSON.stringify(listed))}).listen(0,'127.0.0.1');
await new Promise(r=>server.once('listening',r));
process.env.FIREBASE_CERTS_URL='http://127.0.0.1:'+server.address().port+'/';
const {firebaseUser,guestFromCookie,newGuestCookie}=await import('../host/auth.mjs');
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const token=(claims,{key=good.key,kid='k1',alg='RS256'}={})=>{const head=b64({alg,kid,typ:'JWT'})+'.'+b64(claims);return head+'.'+createSign('RSA-SHA256').update(head).sign(key,'base64url')};
const now=Math.floor(Date.now()/1000),P='my-game';
const claims={aud:P,iss:'https://securetoken.google.com/'+P,sub:'user-123',iat:now-10,auth_time:now-10,exp:now+3600};
assert.equal(await firebaseUser(token(claims),P),'user-123','a valid token names its user');
assert.equal(await firebaseUser(token({...claims,exp:now-1}),P),null,'expired');
assert.equal(await firebaseUser(token({...claims,aud:'someone-else'}),P),null,'made for another project');
assert.equal(await firebaseUser(token({...claims,iss:'https://securetoken.google.com/other'}),P),null,'wrong issuer');
assert.equal(await firebaseUser(token({...claims,sub:''}),P),null,'no user');
assert.equal(await firebaseUser(token({...claims,iat:now+4000}),P),null,'issued in the future');
assert.equal(await firebaseUser(token(claims,{key:other.key}),P),null,'signed with a key Google does not list');
assert.equal(await firebaseUser(token(claims,{kid:'unknown'}),P),null,'unknown key id');
const forged=token(claims).split('.');forged[1]=b64({...claims,sub:'admin'});
assert.equal(await firebaseUser(forged.join('.'),P),null,'payload changed after signing');
assert.equal(await firebaseUser(b64({alg:'none',kid:'k1'})+'.'+b64(claims)+'.',P),null,'unsigned token');
assert.equal(await firebaseUser('not-a-token',P),null);
const secret='test-secret-test-secret-test-secret',guest=newGuestCookie(secret,false);
assert.equal(guestFromCookie(guest.cookie.split(';')[0],secret),guest.id,'a guest cookie names its guest');
assert.equal(guestFromCookie(guest.cookie.split(';')[0],secret+'x'),null,'another secret does not accept it');
assert.equal(guestFromCookie('nebula_guest=00000000-0000-4000-8000-000000000000.'+'A'.repeat(43),secret),null,'a made-up id is refused');
// Claims of the wrong kind: a time written as text would otherwise compare as "not expired".
assert.equal(await firebaseUser(token({...claims,exp:String(now+3600)}),P),null,'expiry written as text');
assert.equal(await firebaseUser(token({...claims,exp:'never'}),P),null,'expiry that is not a time');
assert.equal(await firebaseUser(token({...claims,iat:undefined}),P),null,'no issue time');
assert.equal(await firebaseUser(token({...claims,auth_time:'now'}),P),null,'sign-in time written as text');
assert.equal(await firebaseUser(token({...claims,exp:now+86400*365}),P),null,'a token that claims to live a year');
assert.equal(await firebaseUser(token({...claims,sub:{id:'user-123'}}),P),null,'user id that is not text');
assert.equal(await firebaseUser(token({...claims,sub:'a b'}),P),null,'user id with a space');
assert.equal(await firebaseUser(token({...claims,sub:'x'.repeat(200)}),P),null,'user id far too long');
assert.equal(await firebaseUser(token({...claims,extra:'x'.repeat(6000)}),P),null,'a token far larger than Firebase makes is not parsed');
assert.equal(await firebaseUser(token(claims,{alg:'HS256'}),P),null,'another signing method');
assert.equal(await firebaseUser(token(claims)+'.extra',P),null,'four parts');
assert.equal(await firebaseUser(token(claims).replace('.','. '),P),null,'characters no token has');
// Made-up key ids must not turn into a fetch each: the list is asked again at most once a minute.
const before=fetches;
for(let i=0;i<20;i++)assert.equal(await firebaseUser(token(claims,{kid:'made-up-'+i}),P),null);
assert.ok(fetches-before<=1,'20 unknown key ids caused '+(fetches-before)+' fetches');
// Google replaces its keys: a token signed with a key first listed after start is accepted once the list is read again.
listed={k2:other.cert};
const rotated=token(claims,{key:other.key,kid:'k2'});
assert.equal(await firebaseUser(rotated,P),null,'within the minute the earlier list still stands');
const realNow=Date.now;Date.now=()=>realNow()+61000;
try{
 assert.equal(await firebaseUser(rotated,P,realNow()),'user-123','after key rotation the new key is found without a restart');
 assert.equal(await firebaseUser(token(claims),P,realNow()),null,'and the retired key signs nothing');
}finally{Date.now=realNow}
// A certificate past its own dates is not a key.
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',`${dir}/old.key`,'-out',`${dir}/old.crt`,'-days','1','-subj','/CN=test'],{stdio:'ignore'});
listed={k2:other.cert,k3:readFileSync(`${dir}/old.crt`,'utf8')};
Date.now=()=>realNow()+1.5*86400000;   // a day and a half later: that certificate has run out, the two-day ones have not
try{assert.equal(await firebaseUser(token(claims,{key:readFileSync(`${dir}/old.key`,'utf8'),kid:'k3'}),P,realNow()),null,'a key whose certificate has run out')}finally{Date.now=realNow}
// The guest cookie is not readable by scripts and stays on this site.
assert.match(guest.cookie,/HttpOnly/);assert.match(guest.cookie,/SameSite=Lax/);assert.ok(!/Secure/.test(guest.cookie));
assert.match(newGuestCookie(secret,true).cookie,/; Secure/);
assert.equal(guestFromCookie('nebula_guest='+guest.id+'.'+guest.cookie.split(';')[0].split('.')[1].slice(0,-1)+'_',secret),null,'a signature changed by one character');
server.close();
console.log('PASS sign-in: valid Firebase tokens are accepted; expired, foreign, forged, mistyped, oversized and unsigned ones are refused; key rotation is followed; guest cookies cannot be made up');
