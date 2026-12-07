// Hand-written web code lives under web/ only. Page-loaded scripts and stylesheets are edited in web/client/ and
// the build copies them to dist/client/ under the same name. This fails when someone edits the dist copy, or adds a
// new script or stylesheet straight into dist/client/ (it would be silently lost or never rebuilt).
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.join(__dirname,'..'),client=path.join(root,'dist/client'),sources=path.join(root,'web/client');
execFileSync(process.env.PYTHON||'python3',['tools/build-web.py','--check'],{cwd:root,stdio:'pipe'});
console.log('PASS dist/client matches a fresh build of web/');
const stray=fs.readdirSync(client).filter(name=>/\.(?:js|css)$/.test(name)&&!/^game-bundle-[0-9a-f]{16}\.(?:js|css)$/.test(name)&&!fs.existsSync(path.join(sources,name)));
assert.deepEqual(stray,[],'scripts or styles written straight into dist/client: '+stray.join(', '));
console.log('PASS every script and stylesheet in dist/client has its source in web/client');
const page=fs.readFileSync(path.join(root,'web/index.html'),'utf8');
const loaded=[...page.matchAll(/<(?:script src|link rel="stylesheet" href)="\.\/([^"?\/]+)/g)].map(m=>m[1]);
const unused=fs.readdirSync(sources).filter(name=>!loaded.includes(name));
assert.deepEqual(unused,[],'web/client files the page never loads: '+unused.join(', '));
console.log('PASS every file in web/client is loaded by the page');
