// Explicitly choose fixture files. Never scans or installs hooks. Fresh setup only.
import {join} from 'node:path';
import {existsSync,writeFileSync,lstatSync,realpathSync} from 'node:fs';
import {filePath} from './app/file-adapter.mjs';
const files=process.argv.slice(2),base=import.meta.dirname,root=join(base,'project'),vault=join(base,'private');
if(!files.length||files.length>16||new Set(files).size!==files.length)throw Error('Provide 1–16 exact relative paths in the contained disposable project.');
for(const p of [root,vault])if(!lstatSync(p).isDirectory()||lstatSync(p).isSymbolicLink()||realpathSync.native(p)!==p)throw Error('Unsafe directory');
if(existsSync(join(vault,'journal-v06.sqlite')))throw Error('Existing journal: extract a fresh copy to choose a different scope.');
for(const f of files){if(!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,150}$/.test(f))throw Error('Invalid path');filePath(root,f)}
const dest=join(vault,'scope.json');if(lstatSync(dest).isSymbolicLink()||lstatSync(dest).nlink!==1)throw Error('Unsafe scope file');
writeFileSync(dest,JSON.stringify({files,label:'Disposable project'},null,2)+'\n',{mode:0o600});console.log('Allowed files:',files.join(', '));console.log('No hooks installed. Review node propose-hooks.mjs codex next.');
