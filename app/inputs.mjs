import {join,isAbsolute,normalize,relative,sep} from 'node:path';
import {createHash} from 'node:crypto';
export const digest=s=>createHash('sha256').update(s).digest('hex');
export function check(ok,code='unsupported'){if(!ok)throw Error(code)}
function equalPath(a,b){const norm=p=>process.platform==='win32'?p.toLowerCase():p;return norm(normalize(a))===norm(normalize(b))}
export function target(root,s,allowed,absoluteOnly=false){
 check(typeof s==='string'&&s.length<=1024&&!/[\0\r\n]/.test(s));
 const cleaned=s.replaceAll('\\','/');
 check(!cleaned.split('/').some((p,i)=>p==='..'||(p==='.'&&i!==0)));
 for(const name of allowed){
  if(!absoluteOnly&&[name,'./'+name].includes(cleaned))return name;
  if(isAbsolute(s)&&equalPath(s,join(root,name)))return name;
 }
 throw Error('unsupported');
}
function hunk(lines){
 check(lines.length>1&&lines.every(x=>/^[ +\-]/.test(x)));
 const old=lines.filter(x=>x[0]!=='+').map(x=>x.slice(1));
 const next=lines.filter(x=>x[0]!=='-').map(x=>x.slice(1));
 check(old.length&&next.length&&lines.some(x=>x[0]==='-')&&lines.some(x=>x[0]==='+'));
 return text=>{
  const sep=text.includes('\r\n')?'\r\n':'\n';check(!text.replaceAll(sep,'').match(/[\r\n]/));
  const src=text.split(sep),where=[];
  for(let i=0;i+old.length<=src.length;i++){if(src[i]===old[0]&&old.every((x,j)=>src[i+j]===x))where.push(i);check(where.length<=1,'ambiguous')}
  check(where.length===1,'no-match');return [...src.slice(0,where[0]),...next,...src.slice(where[0]+old.length)].join(sep);
 };
}
function parsePatch(root,command,allowed){
 check(typeof command==='string'&&command.length<=1000000&&!command.includes('\0'));
 const lines=command.replaceAll('\r\n','\n').split('\n');if(lines.at(-1)==='')lines.pop();
 check(lines.shift()==='*** Begin Patch'&&lines.pop()==='*** End Patch');const edits=[];
 while(lines.length){
  const path=lines.shift()?.match(/^\*\*\* Update File: (.+)$/);check(path);
  const rel=target(root,path[1],allowed);check(!edits.some(x=>x.rel===rel));
  const hunks=[];
  while(lines.length&&!lines[0].startsWith('*** ')){
   check(lines.shift()==='@@');const content=[];
   while(lines.length&&!lines[0].startsWith('*** ')&&lines[0]!=='@@')content.push(lines.shift());
   hunks.push(hunk(content));
  }
  check(hunks.length>0);edits.push({rel,predict:text=>hunks.reduce((t,f)=>f(t),text)});
  check(edits.length<=8);
 }
 check(edits.length>0);return edits;
}
export function identify(host,phase,e,root){
 check(['codex','claude','omega'].includes(host)&&['pre','post','failure'].includes(phase));
 check(e&&typeof e.cwd==='string'&&isAbsolute(e.cwd)&&equalPath(e.cwd,root));
 check(e.hook_event_name===({pre:'PreToolUse',post:'PostToolUse',failure:'PostToolUseFailure'})[phase]);
 const ids=[e.session_id,e.tool_use_id];if(host!=='claude')ids.push(e.turn_id);
 check(ids.every(x=>typeof x==='string'&&x.length>0&&x.length<=256),'missing-id');
 const key=digest(JSON.stringify([host,root,...ids]));
 // Claude only groups by invocation until real turn IDs are verified.
 const group=digest(JSON.stringify([host,root,e.session_id,host!=='claude'?e.turn_id:e.tool_use_id]));return {key,group};
}
export function normalizeEdit(host,e,root,allowed){
 const p=e.tool_input;check(p&&typeof p==='object');
 if(host!=='claude'){check(e.tool_name==='apply_patch');return {fingerprint:digest(p.command??''),edits:parsePatch(root,p.command,allowed)}}
 check(['Edit','Write'].includes(e.tool_name));const rel=target(root,p.file_path,allowed,true);
 if(e.tool_name==='Write'){check(typeof p.content==='string');return {fingerprint:digest(JSON.stringify(['Write',rel,p.content])),edits:[{rel,predict:()=>p.content}]}}
 const a=p.old_string,b=p.new_string;check(typeof a==='string'&&a.length>0&&typeof b==='string'&&a!==b&&!p.replace_all);
 return {fingerprint:digest(JSON.stringify(['Edit',rel,a,b])),edits:[{rel,predict:text=>{const i=text.indexOf(a);check(i>=0&&text.lastIndexOf(a)===i,'ambiguous');return text.slice(0,i)+b+text.slice(i+a.length)}}]};
}
export function success(host,e){
 const r=e.tool_response;
 if(r==null||e.is_error||e.error||r.is_error||r.isError||r.error||r.success===false||r.ok===false||r.cancelled||r.canceled)return false;
 for(const value of [r.exit_code,r.exitCode,r.metadata?.exit_code])if(value!=null&&value!==0)return false;
 if(host==='claude')return typeof r==='object'&&(r.success===true||Array.isArray(r.structuredPatch)||r.type==='update');
 const output=typeof r==='string'?r:(r.output??r.stdout??r.content?.[0]?.text);
 return r.success===true||r.ok===true||r.exit_code===0||r.metadata?.exit_code===0||
  (typeof output==='string'&&/^Success\. Updated the following files:/m.test(output)&&!/\b(failed|error|cancelled|canceled|denied)\b/i.test(output))
}
