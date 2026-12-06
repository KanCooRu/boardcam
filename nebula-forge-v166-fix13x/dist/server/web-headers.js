// The security headers of the game's pages, in one place for every way the game is served
// (the production host in server/host and the local preview in tools/preview.mjs).
//
// The page keeps its scripts and tap handlers inline (thousands of onclick attributes), so the policy has to
// allow inline script. What it still stops: scripts, frames and connections to any other site, plugins,
// a <base> or form pointed elsewhere, and the game being framed by another site (clickjacking).
// firebase: {authDomain} when players sign in with Firebase; null otherwise.
export function contentSecurityPolicy({firebase=null}={}){
 const google=firebase?{
  script:' https://www.gstatic.com https://apis.google.com',
  connect:' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://firebaseinstallations.googleapis.com',
  frame:"'self' https://"+String(firebase.authDomain||'').replace(/[^A-Za-z0-9.-]/g,'')+' https://accounts.google.com'
 }:{script:'',connect:'',frame:"'none'"};
 return [
  "default-src 'self'",
  // 'wasm-unsafe-eval' lets the optional Unity battle renderer compile its WebAssembly; eval stays off.
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'"+google.script,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:"+google.connect,
  "worker-src 'self' blob:",
  'frame-src '+google.frame,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "manifest-src 'self'"
 ].join('; ');
}
// https: the page is reached over HTTPS (adds Strict-Transport-Security). policy: 'enforce', 'report' or 'off'.
export function pageHeaders({firebase=null,https=false,policy='enforce'}={}){
 const headers={
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'strict-origin-when-cross-origin',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()',
  // Popups stay allowed to talk back: the Google sign-in window needs it.
  'Cross-Origin-Opener-Policy':'same-origin-allow-popups'
 };
 if(policy!=='off')headers[policy==='report'?'Content-Security-Policy-Report-Only':'Content-Security-Policy']=contentSecurityPolicy({firebase});
 if(https)headers['Strict-Transport-Security']='max-age=31536000';
 return headers;
}
// Files in dist/client that are for development and review, not for players. The host answers 404 for them
// unless it is told to serve them (INTERNAL_FILES=serve in server/.env).
const INTERNAL_NAMES=new Set(['campaign-review.html','campaign-stage-days.csv','ui-style-guide.html','NebulaCombat-Unity.zip',
 'battle-motion.mp4','ranged-combat.mp4','stage-monster-attacks.mp4','warrior-wolf-motion.mp4']);
const INTERNAL_TYPES=new Set(['map','sqlite','sqlite3','db','sql','env','bak','old','orig','log','zip','tar','gz','csv','md','sh','py','ps1','pem','key','crt','license','txt']);
export function internalFile(pathname){
 const parts=String(pathname).split('/').filter(Boolean);
 if(!parts.length)return false;
 // Hidden files, generated test pages (_name.html) and the Unity project download.
 if(parts.some(part=>part.startsWith('.')||part.startsWith('_'))||parts[0]==='unity-download')return true;
 const name=parts.at(-1),type=name.includes('.')?name.split('.').pop().toLowerCase():'';
 if(parts.length===1&&INTERNAL_NAMES.has(name))return true;
 return name!=='robots.txt'&&INTERNAL_TYPES.has(type);
}
