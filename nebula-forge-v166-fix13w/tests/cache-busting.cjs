// A changed script or stylesheet must never be read from an old cache beside a new page.
// The host serves files without a hash in their name for an hour ("public, max-age=3600"), so every local
// script and stylesheet the built page loads is either a bundle named after its content or carries ?v=<content hash>.
// (fix13w shipped a changed save-guard.js under the unchanged address save-guard.js?v=167: a returning player's
// new page ran the old script, and crafting and arena duels did nothing until the cache ran out.)
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert');
const client=path.join(__dirname,'../dist/client'),html=fs.readFileSync(path.join(client,'index.html'),'utf8');
const refs=[...html.matchAll(/<script src="(\.\/[^"]+)"><\/script>|<link rel="stylesheet" href="(\.\/[^"]+)">/g)].map(m=>m[1]||m[2]);
assert(refs.length>=6,'the page loads its bundles and save-guard.js');
assert(refs.some(ref=>ref.startsWith('./save-guard.js?')),'save-guard.js is loaded by the page');
for(const ref of refs){
 const [name,query='']=ref.slice(2).split('?'),file=path.join(client,name);
 assert(fs.existsSync(file),'the page loads a file that is not there: '+ref);
 const text=fs.readFileSync(file),hash=crypto.createHash('sha256').update(text).digest('hex');
 const bundle=/^game-bundle-([0-9a-f]{16})\.(?:js|css)$/.exec(name);
 if(bundle){assert.strictEqual(bundle[1],hash.slice(0,16),'bundle name does not match its content: '+name);continue}
 assert.strictEqual(query,'v='+hash.slice(0,12),name+' changed without a new address; run python3 tools/build-web.py');
}
// The bundles on disk are exactly the ones the page names: a stale bundle left behind would be shipped for nothing.
const named=new Set(refs.map(ref=>ref.slice(2).split('?')[0]));
for(const name of fs.readdirSync(client))if(/^game-bundle-[0-9a-f]{16}\.(?:js|css)$/.test(name))assert(named.has(name),'stale bundle in dist/client: '+name);
console.log('cache busting: '+refs.length+' local scripts and stylesheets carry their content hash');
