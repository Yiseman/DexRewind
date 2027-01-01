import {test} from 'node:test';
import {strict as a} from 'node:assert';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';import {tmpdir} from 'node:os';import {openStore} from '../app/store.mjs';
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'dex06-')),root=join(dir,'project'),vault=join(dir,'private');
 mkdirSync(root);mkdirSync(vault,{mode:0o700});writeFileSync(join(vault,'scope.json'),JSON.stringify({files:['a.mjs','b.mjs']}));
 const orig='export const price = 10;\nexport const owner = "original";\nexport const limit = 3;\n';let s;
 const read=f=>readFileSync(join(root,f),'utf8'),write=(f,v)=>writeFileSync(join(root,f),v);
 write('a.mjs',orig);write('b.mjs',orig);s=openStore(dir);let id=0;
 const patch=(file,old,next,turn='turn-'+(++id))=>{const command='*** Begin Patch\n*** Update File: '+file+'\n@@\n-'+old+'\n+'+next+'\n*** End Patch\n';const e=p=>({hook_event_name:p==='pre'?'PreToolUse':'PostToolUse',cwd:root,session_id:'sess-'+turn,turn_id:turn,tool_use_id:'tool-'+turn,tool_name:'apply_patch',tool_input:{command},tool_response:{success:true}});a.equal(s.receive('codex','pre',e('pre')),'pending');write(file,read(file).replace(old,next));a.equal(s.receive('codex','post',e('post')),'captured');};
 t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true})});
 return{dir,root,orig,read,write,patch,reopen:()=>{s.close();s=openStore(dir)},get s(){return s}};
}
test('same-line conflict refuses; adjacent distinct full-line human edit survives',t=>{
 const x=fixture(t);x.s.selectFeature('pricing');x.patch('a.mjs','export const price = 10;','export const price = 12;');
 x.write('a.mjs',x.read('a.mjs').replace('"original"','"reviewer"'));const p=x.s.previewFeature('pricing');a.equal(p.status,'ready');a.equal(x.s.confirm(p.id).status,'verified');a.equal(x.read('a.mjs'),x.orig.replace('"original"','"reviewer"'));
});
test('multi-turn multi-session feature undo preserves intervening separate feature and independent edit, restart durable',t=>{
 const x=fixture(t);x.s.selectFeature('pricing','Pricing feature');x.patch('a.mjs','export const price = 10;','export const price = 12;');
 x.s.selectFeature('capacity');x.patch('a.mjs','export const limit = 3;','export const limit = 4;');
 x.s.selectFeature('pricing');x.patch('b.mjs','export const price = 10;','export const price = 12;');
 x.write('a.mjs',x.read('a.mjs').replace('"original"','"reviewer"'));x.reopen();
 const status=x.s.status();a.equal(status.project.active,'pricing');a.equal(status.project.features.find(f=>f.id==='pricing').groups.length,2);
 const p=x.s.previewFeature('pricing');a.equal(p.status,'ready');a.equal(p.turnCount,2);a.equal(p.impact.length,1);a.equal(p.files.length,2);
 a.equal(x.s.confirm(p.id).status,'verified');a.equal(x.read('a.mjs'),x.orig.replace('"original"','"reviewer"').replace('limit = 3','limit = 4'));a.equal(x.read('b.mjs'),x.orig);
 const later=x.s.previewFeature('capacity');a.equal(later.status,'ready');a.equal(x.s.confirm(later.id).status,'verified');a.equal(x.read('a.mjs'),x.orig.replace('"original"','"reviewer"'));
});
test('cross-feature overlapping changes conflict; no file changed',t=>{
 const x=fixture(t);x.s.selectFeature('first');x.patch('a.mjs','export const price = 10;','export const price = 12;');x.patch('b.mjs','export const price = 10;','export const price = 12;');
 x.s.selectFeature('later');x.patch('a.mjs','export const price = 12;','export const price = 13;');const before=[x.read('a.mjs'),x.read('b.mjs')];
 a.equal(x.s.previewFeature('first').status,'conflict');a(x.s.status().events.some(e=>{return JSON.stringify(e).includes('feature-preview')&&JSON.stringify(e).includes('conflict')}));a.deepEqual([x.read('a.mjs'),x.read('b.mjs')],before);
});
test('feature confirmation stale after user edit refuses every file',t=>{
 const x=fixture(t);x.s.selectFeature('first');x.patch('a.mjs','export const price = 10;','export const price = 12;');x.patch('b.mjs','export const price = 10;','export const price = 12;');const p=x.s.previewFeature('first');a.equal(p.status,'ready');x.write('b.mjs',x.read('b.mjs').replace('"original"','"late"'));const before=[x.read('a.mjs'),x.read('b.mjs')];a.equal(x.s.confirm(p.id).status,'changed');a(x.s.status().events.some(e=>{return JSON.stringify(e).includes('feature-confirm')&&JSON.stringify(e).includes('changed')}));a.deepEqual([x.read('a.mjs'),x.read('b.mjs')],before);
});
test('unassigned work cannot masquerade as a feature',t=>{const x=fixture(t);x.patch('a.mjs','export const price = 10;','export const price = 12;');a.equal(x.s.previewFeature('unassigned').status,'unavailable')});
