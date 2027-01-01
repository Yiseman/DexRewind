// Rewind a captured AI edit in a disposable project; regular text files only.
// No auto-hook installation. No arbitrary project scanning.
import {existsSync,lstatSync,realpathSync,readFileSync,writeFileSync,mkdtempSync,renameSync,rmSync,openSync,fstatSync,fsyncSync,closeSync,constants} from 'node:fs';
import {join,resolve,relative,isAbsolute,dirname,basename,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {strict as assert} from 'node:assert';
const LIMIT=256*1024;
const BLOCKED=/(^\.|\.pem$|\.key$|\.p12$|secret|credential|token|password)/i;
const hash=s=>createHash('sha256').update(s).digest('hex');
const dec=new TextDecoder('utf-8',{fatal:true});
export function filePath(root,rel){
 if(typeof rel!=='string'||!rel||isAbsolute(rel)||rel.includes('\\')||rel.split('/').some(p=>!p||p==='..'||p==='.'||BLOCKED.test(p)))throw new Error('Unsupported or out-of-scope path');
 const base=realpathSync(root);let p=base;
 for(const part of rel.split('/')){
  p=join(p,part);const st=lstatSync(p);
  if(st.isSymbolicLink())throw new Error('Symlinks are not supported');
 }
 if(relative(base,realpathSync(p))!==rel.split('/').join(sep))throw new Error('Resolved path outside scope');
 const st=lstatSync(p);if(!st.isFile()||st.size>LIMIT)throw new Error('Only bounded regular text files supported');
 return p;
}
function read(root,rel){
 const p=filePath(root,rel);const fd=openSync(p,constants.O_RDONLY|(constants.O_NOFOLLOW||0));try{
  const st=fstatSync(fd);if(!st.isFile()||st.size>LIMIT)throw new Error('Unsupported file size/type');
  const bytes=readFileSync(fd);if(bytes.length>LIMIT||bytes.includes(0))throw new Error('Binary or oversized file');
  dec.decode(bytes);return {p,bytes,hash:hash(bytes),mode:st.mode&0o777}
 }finally{closeSync(fd)}
}
function decode(s){const b=Buffer.from(s,'base64');if(b.length>LIMIT||b.includes(0))throw new Error('Invalid receipt content');dec.decode(b);return b}
function merge(current,after,before){
 const dir=mkdtempSync(join(tmpdir(),'dexrewind-merge-'));try{
  for(const [n,b] of [['current',current],['after',after],['before',before]])writeFileSync(join(dir,n),b,{mode:0o600});
  const r=spawnSync('git',['merge-file','-p','--',join(dir,'current'),join(dir,'after'),join(dir,'before')],{maxBuffer:4*LIMIT,windowsHide:true,encoding:null});
  if(r.error||r.signal||r.status===null||r.status>127||r.status<0)throw new Error('Git merge-file unavailable or failed');
  if(r.status>0)return {conflict:true};
  if(r.stdout.length>LIMIT)throw new Error('Merged file too large');
  dec.decode(r.stdout);return {conflict:false,bytes:r.stdout}
 }finally{rmSync(dir,{recursive:true,force:true})}
}
// The host must call start before an app-authorized edit and finish after it. 
// The fixture host explicitly supplies the session metadata; never guess attribution.
export function startCapture(root,rel,session){
 if(typeof session!=='string'||!session||session.length>120)throw new Error('Session id required');
 const x=read(root,rel);return {id:randomUUID(),rel,session,before:x.bytes.toString('base64'),beforeHash:x.hash};
}
export function finishCapture(root,start){
 const x=read(root,start.rel);
 if(hash(decode(start.before))!==start.beforeHash)throw new Error('Corrupted receipt');
 return {...start,after:x.bytes.toString('base64'),afterHash:x.hash,timestamp:new Date().toISOString()};
}
export function previewFileUndo(root,r){
 const current=read(root,r.rel), before=decode(r.before),after=decode(r.after);
 if(hash(before)!==r.beforeHash||hash(after)!==r.afterHash)throw new Error('Receipt hash mismatch');
 if(current.hash===r.beforeHash||r.beforeHash===r.afterHash)return {status:'no_change',rel:r.rel,expected:current.hash,receipt:r.id};
 if(current.hash===r.afterHash)return {status:'ready',rel:r.rel,expected:current.hash,receipt:r.id,bytes:before.toString('base64'),mergedHash:r.beforeHash,preservedNewerEdits:false};
 const m=merge(current.bytes,after,before);
 if(m.conflict)return {status:'conflict',rel:r.rel,expected:current.hash,receipt:r.id,reason:'Overlapping modifications; manual review required'};
 return {status:hash(m.bytes)===current.hash?'no_change':'ready',rel:r.rel,expected:current.hash,receipt:r.id,bytes:m.bytes.toString('base64'),mergedHash:hash(m.bytes),preservedNewerEdits:true};
}
// Only call after human approval of a preview. Compute it again; refuse stale or changed result.
export function applyFileUndo(root,r,preview){
 const fresh=previewFileUndo(root,r);
 if(preview.receipt!==r.id||preview.expected!==fresh.expected||preview.status!==fresh.status||preview.mergedHash!==fresh.mergedHash)throw new Error('File changed after preview; review again');
 if(fresh.status!=='ready')return fresh;
 const original=read(root,r.rel),b=decode(fresh.bytes);
 assert.equal(original.hash,fresh.expected);
 const tempfile=join(dirname(original.p),'.dexrewind-'+randomUUID()+'.tmp');
 const fd=openSync(tempfile,'wx',original.mode);try{writeFileSync(fd,b);fsyncSync(fd)}finally{closeSync(fd)}
 try{
  if(read(root,r.rel).hash!==fresh.expected)throw new Error('File changed during preparation; no overwrite');
  // Atomic rename within same directory. This is not an OS-wide lock: external edits racing
  // the final compare/rename window require a host-provided lock/conditional-write adapter.
  renameSync(tempfile,original.p);
  if(read(root,r.rel).hash!==fresh.mergedHash)throw new Error('Post-write verification failed');
  return {...fresh,status:'verified',verifiedHash:fresh.mergedHash};
 }finally{if(existsSync(tempfile))rmSync(tempfile)}
}
