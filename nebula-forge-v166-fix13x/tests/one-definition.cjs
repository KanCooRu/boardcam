// One definition per global function. All page scripts share one global scope, so a second `function NAME(` in a
// later file, or a top-level `NAME=function...`, silently replaces the first one and whatever it did is lost. A file
// that needs to add to an existing function registers a layer instead: NAME=actionLayer('NAME','owner',NAME,prev=>...).
// This reads every page script in load order and fails on a repeated declaration or a replacement outside actionLayer().
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
// Node ships acorn internally; loading it from there avoids adding a package just for this check.
const acorn=vm.runInNewContext('const exports={},module={exports};'+process.binding('natives')['internal/deps/acorn/acorn/dist/acorn']+';exports',{});
const page=fs.readFileSync(path.join(root,'web/index.html'),'utf8');
const files=[...page.matchAll(/<!-- include (game\/[\w.-]+\.js) -->|<script src="\.\/([^"?\/]+\.js)/g)].map(m=>m[1]?'web/'+m[1]:'web/client/'+m[2]);
assert.ok(files.length>100,'expected the page to load over 100 scripts, found '+files.length);
const declared={},assigned=[],layered={},popups=[];
const isLayer=node=>node.type==='CallExpression'&&node.callee.type==='Identifier'&&node.callee.name==='actionLayer';
// Popups live in one table, EXTRA_POPUPS: {key:[title,draw]}. Collect every registration with the name of a draw
// function it stores directly, to check each key is registered once and never holds a version that a layer replaces.
const popupEntry=(key,value,file,at)=>popups.push({key,file,at,draw:value&&value.type==='ArrayExpression'&&value.elements[1]&&value.elements[1].type==='Identifier'?value.elements[1].name:null});
const popupObject=(object,file,at)=>{for(const p of object.properties)if(p.type==='Property'&&!p.computed)popupEntry(p.key.name??p.key.value,p.value,file,at)};
let order=0;
for(const file of files){
 const tree=acorn.parse(fs.readFileSync(path.join(root,file),'utf8'),{ecmaVersion:'latest'});
 for(const statement of tree.body){
  if(statement.type==='VariableDeclaration')for(const d of statement.declarations)if(d.id.name==='EXTRA_POPUPS'&&d.init?.type==='ObjectExpression')popupObject(d.init,file,++order);
  if(statement.type==='FunctionDeclaration')(declared[statement.id.name]||(declared[statement.id.name]=[])).push(file);
  if(statement.type!=='ExpressionStatement')continue;
  const list=statement.expression.type==='SequenceExpression'?statement.expression.expressions:[statement.expression];
  for(const e of list){
   order++;
   if(e.type==='AssignmentExpression'&&e.left.type==='Identifier'){
    if(isLayer(e.right))(layered[e.left.name]||(layered[e.left.name]=[])).push({file,at:order});else assigned.push({name:e.left.name,file});
   }
   if(e.type==='AssignmentExpression'&&e.left.type==='MemberExpression'&&e.left.object.name==='EXTRA_POPUPS')popupEntry(e.left.computed?e.left.property.value:e.left.property.name,e.right,file,order);
   if(e.type==='CallExpression'&&e.callee.type==='MemberExpression'&&e.callee.object.name==='Object'&&e.callee.property.name==='assign'&&e.arguments[0]?.name==='EXTRA_POPUPS')for(const a of e.arguments.slice(1))if(a.type==='ObjectExpression')popupObject(a,file,order);
  }
 }
}
const twice=Object.entries(declared).filter(([,where])=>where.length>1).map(([name,where])=>name+' ('+where.join(', ')+')');
assert.deepEqual(twice,[],'functions declared more than once: '+twice.join('; '));
console.log('PASS each of',Object.keys(declared).length,'global functions is declared once');
const replaced=assigned.filter(a=>declared[a.name]).map(a=>a.name+' in '+a.file);
assert.deepEqual(replaced,[],'functions replaced outside actionLayer(): '+replaced.join('; '));
console.log('PASS no global function is replaced outside actionLayer()');
const seen={};for(const p of popups)(seen[p.key]||(seen[p.key]=[])).push(p.file);
const again=Object.entries(seen).filter(([,where])=>where.length>1).map(([key,where])=>key+' ('+where.join(', ')+')');
assert.deepEqual(again,[],'popups registered more than once (only the last one counts): '+again.join('; '));
console.log('PASS each of',Object.keys(seen).length,'popups is registered once');
const stale=popups.filter(p=>p.draw&&(layered[p.draw]||[]).some(l=>l.at>p.at)).map(p=>p.key+' holds '+p.draw+' before a later layer');
assert.deepEqual(stale,[],'popups that would skip later layers (register ()=>NAME() instead): '+stale.join('; '));
console.log('PASS no popup keeps an old version of a layered function');
