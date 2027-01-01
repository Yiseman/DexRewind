import {join,resolve,isAbsolute} from 'node:path';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {filePath} from './file-adapter.mjs';
import {check} from './inputs.mjs';
export const installation=resolve(import.meta.dirname,'..');
export function openScope(base=installation){
 const root=join(base,'project'),vault=join(base,'private');
 for(const p of [root,vault])check(lstatSync(p).isDirectory()&&!lstatSync(p).isSymbolicLink()&&realpathSync.native(p)===p,'identity');
 const configPath=join(vault,'scope.json');check(lstatSync(configPath).isFile()&&!lstatSync(configPath).isSymbolicLink(),'identity');
 const config=JSON.parse(readFileSync(configPath,'utf8'));check(Array.isArray(config.files)&&config.files.length>0&&config.files.length<=16);
 const allowed=[...new Set(config.files)];for(const f of allowed){check(typeof f==='string'&&/^[A-Za-z0-9][A-Za-z0-9._/-]{0,150}$/.test(f)&&!isAbsolute(f));filePath(root,f)}
 return {root,vault,allowed,label:String(config.label??'Scoped fixture').slice(0,80)};
}
