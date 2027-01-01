// Print a reviewable definition only. Never register a hook or trust a project.
import {join} from 'node:path';
import {realpathSync} from 'node:fs';
const host=process.argv[2];
if(!['codex','claude'].includes(host))throw Error('Use node propose-hooks.mjs codex or node propose-hooks.mjs claude');
const script=realpathSync.native(join(import.meta.dirname,'app','hook.mjs')).replaceAll('\\','/');
if(!/^[A-Za-z0-9_/.: -]+$/.test(script))throw Error('Use a simple path with no shell metacharacters');
const exe=process.execPath.replaceAll('\\','/');
const node=/^[A-Za-z0-9_/.:~-]+$/.test(exe)?exe:'node';
const hooks={};
for(const [event,phase] of Object.entries({PreToolUse:'pre',PostToolUse:'post',...(host==='claude'?{PostToolUseFailure:'failure'}:{})})){
 hooks[event]=[{matcher:host==='codex'?'^apply_patch$':'^(Edit|Write)$',hooks:[{type:'command',command:node+' --disable-warning=ExperimentalWarning "'+script+'" '+host+' '+phase,timeout:8}]}];
}
console.log(JSON.stringify({hooks},null,2));
