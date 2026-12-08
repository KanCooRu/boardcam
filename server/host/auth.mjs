// Who is asking. The game server module trusts one request header for the player's identity; this file is
// the only place that fills it. Two ways: Firebase sign-in (production) or a signed guest cookie (testing).
import {createHmac,createVerify,randomUUID,timingSafeEqual,X509Certificate} from 'node:crypto';

export const OWNER_HEADER='oai-authenticated-user-id';
// Google publishes the keys that sign Firebase ID tokens here. (The address can be replaced only for tests.)
const CERTS_URL=process.env.FIREBASE_CERTS_URL||'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
// The key list is fetched only from Google over HTTPS. Another address is a test stand-in and is refused
// in production unless ALLOW_TEST_CERTS_URL=1 says it is meant (whoever serves the keys decides who is signed in).
if(process.env.FIREBASE_CERTS_URL&&process.env.NODE_ENV==='production'&&process.env.ALLOW_TEST_CERTS_URL!=='1')
 throw Error('FIREBASE_CERTS_URL replaces Google\'s signing keys and is for tests only. Remove it (or set ALLOW_TEST_CERTS_URL=1 on a test server).');
let certs={keys:new Map(),until:0,loading:null,fetchedAt:0};
const REFRESH_FOR_NEW_KEY_MS=60000;

async function googleKeys(unknownKey=false){
 // Google replaces its keys every few days. A token signed with a key this process has not seen makes it
 // fetch the list again, at most once a minute so that made-up key ids cannot turn into a flood of fetches.
 const wanted=unknownKey&&Date.now()-certs.fetchedAt>REFRESH_FOR_NEW_KEY_MS;
 if(Date.now()<certs.until&&!wanted)return certs.keys;
 certs.loading=certs.loading||(async()=>{
  try{
   const response=await fetch(CERTS_URL,{signal:AbortSignal.timeout(8000)});
   if(!response.ok)throw Error('certificate fetch '+response.status);
   const age=Number(/max-age=(\d+)/.exec(response.headers.get('cache-control')||'')?.[1]||3600);
   const now=Date.now(),keys=new Map();
   for(const [kid,pem] of Object.entries(await response.json())){
    const cert=new X509Certificate(pem);
    // A certificate past its own dates signs nothing.
    if(Date.parse(cert.validTo)<now||Date.parse(cert.validFrom)>now+300000)continue;
    keys.set(kid,cert.publicKey);
   }
   if(!keys.size)throw Error('certificate list is empty');
   certs={keys,until:now+Math.max(60,Math.min(age,21600))*1000,loading:null,fetchedAt:now};
  }catch(error){
   certs.loading=null;certs.fetchedAt=Date.now();
   if(!certs.keys.size)throw error;            // nothing to fall back on
   certs.until=Date.now()+60000;               // keep the old keys a little longer and try again
  }
  return certs.keys;
 })();
 return certs.loading;
}
const decode=part=>JSON.parse(Buffer.from(part,'base64url').toString('utf8'));
// Returns the Firebase user id of a valid ID token, or null. Checks follow Firebase's own list:
// algorithm, key id, signature, audience, issuer, subject, expiry and issue time.
// A Firebase ID token is about 1 KB; anything much longer is not one and is not parsed.
const MAX_TOKEN_LENGTH=4096;
export async function firebaseUser(token,project,now=Date.now()){
 if(typeof token!=='string'||token.length>MAX_TOKEN_LENGTH||!project)return null;
 const parts=token.split('.');
 if(parts.length!==3||parts.some(part=>!/^[A-Za-z0-9_-]+$/.test(part)))return null;
 let header,claims;
 try{header=decode(parts[0]);claims=decode(parts[1])}catch{return null}
 if(!header||!claims||typeof header!=='object'||typeof claims!=='object')return null;
 if(header.alg!=='RS256'||typeof header.kid!=='string'||header.kid.length>100)return null;
 let key=(await googleKeys()).get(header.kid);
 if(!key)key=(await googleKeys(true)).get(header.kid);
 if(!key)return null;
 if(!createVerify('RSA-SHA256').update(parts[0]+'.'+parts[1]).verify(key,parts[2],'base64url'))return null;
 const seconds=now/1000,number=value=>typeof value==='number'&&Number.isFinite(value);
 if(claims.aud!==project||claims.iss!=='https://securetoken.google.com/'+project)return null;
 if(typeof claims.sub!=='string'||!claims.sub||claims.sub.length>128||/[^\x21-\x7e]/.test(claims.sub))return null;
 // Times must be numbers: a text or missing time would otherwise compare as "not expired".
 if(!number(claims.exp)||!number(claims.iat)||!number(claims.auth_time))return null;
 if(!(claims.exp>seconds)||!(claims.iat<=seconds+300)||!(claims.auth_time<=seconds+300))return null;
 // Firebase tokens live one hour. A longer life is not a token Firebase made.
 if(claims.exp-claims.iat>3600+300)return null;
 return claims.sub;
}
// Guest cookie: a random id and its signature, so nobody can type in somebody else's id.
const sign=(id,secret)=>createHmac('sha256',secret).update(id).digest('base64url');
export function guestFromCookie(cookie,secret){
 const match=/(?:^|;\s*)nebula_guest=([a-f0-9-]{36})\.([A-Za-z0-9_-]{43})(?:;|$)/.exec(cookie||'');
 if(!match)return null;
 const expected=Buffer.from(sign(match[1],secret)),given=Buffer.from(match[2]);
 return expected.length===given.length&&timingSafeEqual(expected,given)?match[1]:null;
}
export function newGuestCookie(secret,secure){
 const id=randomUUID();
 return {id,cookie:`nebula_guest=${id}.${sign(id,secret)}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure?'; Secure':''}`};
}
