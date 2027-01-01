import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync,existsSync,readdirSync} from 'node:fs';
import {filePath,startCapture,finishCapture,previewFileUndo,applyFileUndo,previewReceiptUndo,applyVerifiedBytes} from './file-adapter.mjs';
import {check,digest,identify,normalizeEdit,success} from './inputs.mjs';
import {openScope,installation} from './scope.mjs';
const ttl=600000, reviewTTL=300000;
const safeCode=e=>['unsupported','missing-id','ambiguous','no-match','identity','mismatch','failed','unverified','no-change','changed','expired','conflict','unavailable','pending','no_change','interleaved','incomplete'].includes(e.message)?e.message:'unverified';
export function openStore(base=installation,clock=Date.now){
 const {root,vault,allowed,label}=openScope(base);const journal=join(vault,'journal-v06.sqlite');
 if(existsSync(journal))check(lstatSync(journal).isFile()&&!lstatSync(journal).isSymbolicLink()&&lstatSync(journal).nlink===1,'identity');
 const db=new DatabaseSync(journal);
 db.exec(`PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON; PRAGMA synchronous=FULL;
 CREATE TABLE IF NOT EXISTS groups(id INTEGER PRIMARY KEY, g TEXT UNIQUE, host TEXT, state TEXT, t INTEGER, files TEXT NOT NULL DEFAULT '[]', payload TEXT, feature TEXT NOT NULL DEFAULT 'unassigned');
 CREATE TABLE IF NOT EXISTS calls(k TEXT PRIMARY KEY, g TEXT NOT NULL, state TEXT, t INTEGER, payload TEXT);
 CREATE TABLE IF NOT EXISTS audit(n INTEGER PRIMARY KEY,t INTEGER,host TEXT,phase TEXT,event TEXT,ref TEXT,group_ref TEXT);
 CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);
 CREATE TABLE IF NOT EXISTS features(id TEXT PRIMARY KEY,label TEXT NOT NULL,created INTEGER NOT NULL);`);
 db.prepare("INSERT OR IGNORE INTO features VALUES('unassigned','Unassigned',?)").run(clock());
 const setting=k=>db.prepare('SELECT value FROM settings WHERE key=?').get(k)?.value;
 const setSetting=(k,v)=>db.prepare('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k,v);
 const active=()=>setting('active-feature')||'unassigned';
 const config=JSON.stringify(allowed);const saved=db.prepare("SELECT value FROM settings WHERE key='scope'").get();if(saved)check(saved.value===config,'identity');else db.prepare("INSERT INTO settings VALUES('scope',?)").run(config);
 function inspect(rel){
  check(allowed.includes(rel));const p=filePath(root,rel),s=lstatSync(p,{bigint:true});
  check(s.nlink===1n&&s.isFile()&&realpathSync.native(p)===join(root,...rel.split('/')),'identity');return String(s.dev)+':'+String(s.ino);
 }
 const row=g=>db.prepare('SELECT * FROM groups WHERE g=?').get(g);
 const recent=()=>db.prepare('SELECT * FROM groups ORDER BY id DESC LIMIT 1').get();
 const audit=(host,phase,event,k='',g='')=>{db.prepare('INSERT INTO audit(t,host,phase,event,ref,group_ref) VALUES(?,?,?,?,?,?)').run(clock(),host,phase,event,k.slice(0,12),g.slice(0,12));return event};
 const setCall=(k,state,data=null)=>db.prepare('UPDATE calls SET state=?,payload=? WHERE k=?').run(state,data?JSON.stringify(data):null,k);
 const setGroup=(g,state,files,data=null)=>db.prepare('UPDATE groups SET state=?,files=?,payload=? WHERE g=?').run(state,JSON.stringify([...new Set(files)]),data?JSON.stringify(data):null,g);
 function block(g,state){const r=row(g);if(r)setGroup(g,state,JSON.parse(r.files));db.prepare("UPDATE calls SET state=?,payload=NULL WHERE g=? AND state='pending'").run(state,g)}
 function transact(fn){db.exec('BEGIN IMMEDIATE');try{
  for(const c of db.prepare("SELECT k,g FROM calls WHERE state='pending' AND t<=?").all(clock()-ttl)){block(c.g,'expired');audit('system','cleanup','expired',c.k,c.g)}
  const x=fn();db.exec('COMMIT');return x
 }catch(e){db.exec('ROLLBACK');throw e}}
 function receive(host,phase,e){
  return transact(()=>{
   let ids;try{ids=identify(host,phase,e,root)}catch(err){return audit(host,phase,safeCode(err))}
   const {key:k,group:g}=ids,record=status=>audit(host,phase,status,k,g);let c=db.prepare('SELECT * FROM calls WHERE k=?').get(k),r=row(g);
   if(c&&(phase==='pre'||c.state!=='pending'))return record('duplicate');
   if(!c&&phase!=='pre') {if(r?.state==='ready'||r?.state==='pending')block(g,'incomplete');return record('unpaired')}
   if(!c){
    if(!r){
     const older=recent();
     if(older?.state==='pending'){block(older.g,'overlap');db.prepare("INSERT INTO groups(g,host,state,t,feature) VALUES(?,?,?,?,?)").run(g,host,'overlap',clock(),active());db.prepare("INSERT INTO calls(k,g,state,t) VALUES(?,?,?,?)").run(k,g,'overlap',clock());return record('overlap')}
     db.exec("UPDATE groups SET state='historical' WHERE state='ready'");
     db.prepare("INSERT INTO groups(g,host,state,t,feature) VALUES(?,?,?,?,?)").run(g,host,'new',clock(),active());r=row(g);
    }
    db.prepare("INSERT INTO calls(k,g,state,t) VALUES(?,?,?,?)").run(k,g,'new',clock());
   }
   try{
    check(recent()?.g===g,'incomplete');r=row(g);
    if(phase==='failure')throw Error('failed');
    const {edits,fingerprint}=normalizeEdit(host,e,root,allowed);
    if(phase==='pre'){
     if(db.prepare("SELECT k FROM calls WHERE state='pending'").get()){block(g,'overlap');setCall(k,'overlap');return record('overlap')}
     check(['new','ready'].includes(r.state),'incomplete');
     check(db.prepare("SELECT COUNT(*) AS n FROM groups WHERE payload IS NOT NULL").get().n<64,'unavailable');
     check((db.prepare('SELECT COALESCE(SUM(length(payload)),0) AS n FROM groups').get().n+db.prepare('SELECT COALESCE(SUM(length(payload)),0) AS n FROM calls').get().n)<24*1024*1024,'unavailable');
     const prior=r.payload?JSON.parse(r.payload):[];
     const pending=edits.map(edit=>{
      const identity=inspect(edit.rel),start=startCapture(root,edit.rel,k);check(inspect(edit.rel)===identity,'identity');
      const old=prior.find(x=>x.receipt.rel===edit.rel);if(old)check(old.receipt.afterHash===start.beforeHash&&old.identity===identity,'interleaved');
      const source=Buffer.from(start.before,'base64');check(!source.subarray(0,3).equals(Buffer.from([239,187,191])));
      const predicted=edit.predict(source.toString('utf8'));check(predicted.length>0&&Buffer.byteLength(predicted)<=262144&&!predicted.includes('\0'));check(digest(predicted)!==start.beforeHash,'no-change');
      return {identity,start,expected:digest(predicted)};
     });
     setCall(k,'pending',{pending,fingerprint,prior});setGroup(g,'pending',[...JSON.parse(r.files),...edits.map(x=>x.rel)]);return record('pending');
    }
    check(r.state==='pending','incomplete');const {pending,fingerprint:original,prior}=JSON.parse(c.payload);check(fingerprint===original,'mismatch');check(success(host,e),'failed');
    const verified=pending.map(({identity,start,expected})=>{check(identity===inspect(start.rel),'identity');const receipt=finishCapture(root,start);check(identity===inspect(start.rel),'identity');check(receipt.beforeHash!==receipt.afterHash,'no-change');check(receipt.afterHash===expected,'mismatch');return {receipt,identity}});
    for(const x of verified){const index=prior.findIndex(y=>y.receipt.rel===x.receipt.rel);if(index<0)prior.push(x);else{const old=prior[index].receipt;prior[index]={identity:x.identity,receipt:{...x.receipt,before:old.before,beforeHash:old.beforeHash}}}}
    setGroup(g,'ready',prior.map(x=>x.receipt.rel),prior);for(const x of verified)setSetting('identity:'+x.receipt.rel,x.identity);setCall(k,'captured');return record('captured');
   }catch(err){const code=safeCode(err);block(g,code);setCall(k,code);return record(code)}
  })
 }
 function latest(g){const r=recent();check(r?.state==='ready',r?.state==='pending'?'pending':'unavailable');check(!g||r.g===g,'changed');return {r,entries:JSON.parse(r.payload)}}
 let ticket=null;
 function preview(g){ticket=null;return transact(()=>{
  try{
   const {r,entries}=latest(g);const plans=[];
   for(const {receipt,identity} of entries){check(identity===inspect(receipt.rel),'identity');const plan=previewFileUndo(root,receipt);if(plan.status!=='ready'){audit(r.host,'preview',plan.status,'',r.g);return {status:plan.status,rel:receipt.rel,reason:plan.reason??'Every captured file must have a verified inverse.'}}const current=readFileSync(join(root,receipt.rel));check(digest(current)===plan.expected&&identity===inspect(receipt.rel),'changed');plans.push({receipt,identity,plan,current:current.toString('utf8'),candidate:Buffer.from(plan.bytes,'base64').toString('utf8')})}
   const id=randomUUID();ticket={id,g:r.g,plans,expires:clock()+reviewTTL,version:db.prepare('SELECT MAX(n) AS n FROM audit').get().n};audit(r.host,'preview','ready','',r.g);ticket.version=db.prepare('SELECT MAX(n) AS n FROM audit').get().n;
   return {id,status:'ready',group:r.g,expires:ticket.expires,files:plans.map(p=>({rel:p.receipt.rel,current:p.current,candidate:p.candidate,preserved:p.plan.preservedNewerEdits,expected:p.plan.expected,merged:p.plan.mergedHash}))}
  }catch(e){return {status:safeCode(e)}}
 })}
 function confirm(id){if(!ticket||ticket.id!==id)return {status:'expired'};if(ticket.kind==='feature')return confirmFeature(id);const t=ticket;ticket=null;return transact(()=>{
  const applied=[],attempted=[];
  try{
   check(clock()<t.expires,'expired');const {r}=latest(t.g);check(t.version===db.prepare('SELECT MAX(n) AS n FROM audit').get().n,'changed');
   // Preflight every file before touching any file. No all-files atomic filesystem primitive exists.
   for(const {receipt,identity,plan} of t.plans){check(identity===inspect(receipt.rel),'identity');const fresh=previewFileUndo(root,receipt);check(fresh.status==='ready'&&fresh.expected===plan.expected&&fresh.mergedHash===plan.mergedHash,'changed')}
   for(const {receipt,identity,plan} of t.plans){check(identity===inspect(receipt.rel),'identity');attempted.push(receipt.rel);const x=applyFileUndo(root,receipt,plan);check(x.status==='verified'&&digest(readFileSync(join(root,receipt.rel)))===plan.mergedHash,'unverified');applied.push(receipt.rel);setSetting('identity:'+receipt.rel,inspect(receipt.rel))}
   for(const {receipt,plan} of t.plans)check(digest(readFileSync(join(root,receipt.rel)))===plan.mergedHash,'unverified');
   setGroup(t.g,'restored',JSON.parse(r.files));audit(r.host,'confirm','verified','',t.g);return {status:'verified',applied};
  }catch(e){const code=safeCode(e);if(attempted.length){block(t.g,'partial');audit('dashboard','confirm','partial','',t.g);return {status:'partial',applied,attempted,reason:code,warning:'Review every attempted file manually; no automatic retries or rollback.'}}audit('dashboard','confirm',code,'',t.g);return {status:code,applied:[]}}
 })}
 function cancel(id){if(!ticket||ticket.id!==id)return {status:'expired'};ticket=null;return {status:audit('dashboard','cancel','cancelled')}}
 function selectFeature(id,label=id){return transact(()=>{
  check(typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id),'unsupported');
  check(typeof label==='string'&&label.length>0&&label.length<=120,'unsupported');
  check(!db.prepare("SELECT k FROM calls WHERE state='pending'").get(),'pending');
  const old=db.prepare('SELECT * FROM features WHERE id=?').get(id);
  if(!old)db.prepare('INSERT INTO features VALUES(?,?,?)').run(id,label,clock());
  setSetting('active-feature',id);ticket=null;audit('operator','feature','selected','',id);return {status:'selected',id,label:old?.label||label};
 })}
 function projectRuns(){
  const d=join(vault,'project-runs');if(!existsSync(d)||lstatSync(d).isSymbolicLink()||!lstatSync(d).isDirectory())return [];
  const runs=[];for(const id of readdirSync(d).filter(x=>/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(x)).slice(0,64)){
   try{const p=join(d,id),meta=join(p,'plan.json'),out=join(p,'result.json'),events=join(p,'events.jsonl');
    if(realpathSync.native(p)!==p||lstatSync(meta).isSymbolicLink()||lstatSync(meta).size>1048576)continue;
    const m=JSON.parse(readFileSync(meta,'utf8'));const readSafe=f=>existsSync(f)&&!lstatSync(f).isSymbolicLink()&&lstatSync(f).isFile()&&lstatSync(f).size<4*1024*1024;
    const log=readSafe(events)?readFileSync(events,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line)):[];
    const final=readSafe(out)?JSON.parse(readFileSync(out,'utf8')):null;
    const verifiedSteps=[...new Set(log.filter(e=>e.action==='verified write'||e.action==='already captured').map(e=>e.step))];
    const featureRows=db.prepare('SELECT state FROM groups WHERE feature=?').all(id);
    const invalid=featureRows.some(r=>!['ready','historical'].includes(r.state));
    runs.push({id,label:m.label,goal:m.goal,stepCount:m.steps.length,verifiedSteps:verifiedSteps.length,checkpoints:log.filter(e=>e.action==='checkpoint').length,status:invalid?'history changed / review':final?(final.ok?'acceptance passed at completion':'acceptance failed'):'incomplete / checkpoint available if saved',traceId:final?.run?.traceId||null});
   }catch{runs.push({id,status:'unreadable / review'});}
  }return runs;
 }
 function featureState(){const rows=db.prepare('SELECT * FROM features ORDER BY created,id').all();return {active:active(),runs:projectRuns(),features:rows.map(f=>({...f,groups:db.prepare('SELECT id,g,host,state,t,files,feature FROM groups WHERE feature=? ORDER BY id').all(f.id).map(g=>({...g,files:JSON.parse(g.files)}))}))}}
 function observation(host,phase,e){return transact(()=>{const {key:k,group:g}=identify(host,phase,e,root);const c=db.prepare('SELECT state,payload FROM calls WHERE k=?').get(k);const r=row(g);let pending=null;if(host==='omega'&&c?.state==='pending'){const p=JSON.parse(c.payload).pending;pending=p.map(x=>({rel:x.start.rel,beforeHash:x.start.beforeHash,expected:x.expected}));}return {call:c?.state||'unseen',group:r?.state||'unseen',feature:r?.feature||null,pending};})}
 function buildFeature(id){
  check(id!=='unassigned'&&db.prepare('SELECT id FROM features WHERE id=?').get(id),'unavailable');
  check(!db.prepare("SELECT k FROM calls WHERE state='pending'").get(),'pending');
  const rows=db.prepare('SELECT * FROM groups WHERE feature=? ORDER BY id DESC').all(id);
  check(rows.length>0,'unavailable');
  // An incomplete captured group makes the feature untrustworthy. Restored turns are excluded.
  check(rows.every(r=>['ready','historical','restored'].includes(r.state)),'incomplete');
  const chosen=rows.filter(r=>r.state!=='restored');check(chosen.length>0,'unavailable');
  const files=new Map;
  for(const r of chosen){
   check(r.payload,'incomplete');
   for(const {receipt} of JSON.parse(r.payload)){
    let f=files.get(receipt.rel);
    if(!f){const identity=inspect(receipt.rel);check(setting('identity:'+receipt.rel)===identity,'identity');
     const current=readFileSync(join(root,receipt.rel));f={rel:receipt.rel,identity,current,virtual:current,preserved:false};files.set(receipt.rel,f);}
    const p=previewReceiptUndo(receipt,f.virtual);
    if(p.status!=='ready')throw Error(p.status);
    f.virtual=Buffer.from(p.bytes,'base64');f.preserved||=p.preservedNewerEdits;
   }
  }
  const plans=[...files.values()].map(f=>({rel:f.rel,identity:f.identity,current:f.current.toString('utf8'),candidate:f.virtual.toString('utf8'),preserved:f.preserved,expected:digest(f.current),merged:digest(f.virtual),bytes:f.virtual.toString('base64')}));
  check(plans.every(p=>p.expected!==p.merged),'no-change');
  const later=db.prepare('SELECT id,feature,files FROM groups WHERE id>? AND feature<>? AND state<>?').all(chosen.at(-1).id,id,'restored').filter(r=>JSON.parse(r.files).some(f=>files.has(f))).map(r=>({turn:r.id,feature:r.feature,sharedFiles:JSON.parse(r.files).filter(f=>files.has(f))}));
  return {feature:id,turns:chosen.map(r=>r.g),turnCount:chosen.length,files:plans,impact:later};
 }
 function previewFeature(id){ticket=null;return transact(()=>{
  try{const p=buildFeature(id),reviewId=randomUUID();audit('operator','feature-preview','ready','',id);
   ticket={kind:'feature',id:reviewId,feature:id,plan:p,expires:clock()+reviewTTL,version:db.prepare('SELECT MAX(n) AS n FROM audit').get().n};
   return {...p,id:reviewId,status:'ready',files:p.files.map(({bytes,identity,...f})=>f)};
  }catch(e){const code=safeCode(e);audit('operator','feature-preview',code,'',id);return {status:code,reason:'Feature cannot be safely recovered from verified history.'}}
 })}
 function confirmFeature(id){const t=ticket;ticket=null;return transact(()=>{
  const applied=[],attempted=[];
  try{
   check(t?.kind==='feature'&&t.id===id&&clock()<t.expires,'expired');
   check(t.version===db.prepare('SELECT MAX(n) AS n FROM audit').get().n,'changed');
   const p=buildFeature(t.feature);check(JSON.stringify(p)===JSON.stringify(t.plan),'changed');
   for(const f of p.files){check(inspect(f.rel)===f.identity&&digest(readFileSync(join(root,f.rel)))===f.expected,'changed')}
   for(const f of p.files){check(inspect(f.rel)===f.identity,'identity');attempted.push(f.rel);applyVerifiedBytes(root,f.rel,f.expected,f.bytes,f.merged);applied.push(f.rel);setSetting('identity:'+f.rel,inspect(f.rel));}
   for(const f of p.files)check(digest(readFileSync(join(root,f.rel)))===f.merged,'unverified');
   for(const g of p.turns)setGroup(g,'restored',JSON.parse(row(g).files));
   audit('operator','feature-confirm','verified','',t.feature);
   return {status:'verified',applied,turnCount:p.turnCount,feature:t.feature};
  }catch(e){if(attempted.length){for(const g of t.plan.turns)block(g,'partial');audit('operator','feature-confirm','partial','',t.feature);return {status:'partial',attempted,applied,warning:'Manual review required; no automatic retry.'}}const code=safeCode(e);audit('operator','feature-confirm',code,'',t?.feature||'');return {status:code,applied:[]}}
 })}
 function status(){return transact(()=>({label,allowed,coverage:'Observed supported edits only. Shell writes, creates/deletes and unobserved tools are not covered.',groups:db.prepare('SELECT id,g,host,state,t,files,feature FROM groups ORDER BY id DESC LIMIT 50').all().map(x=>({...x,files:JSON.parse(x.files)})),events:db.prepare('SELECT * FROM audit ORDER BY n DESC LIMIT 50').all(),project:featureState()}))}
 return {receive,observation,selectFeature,previewFeature,confirmFeature,featureState,preview,confirm,cancel,status,close:()=>db.close()}
}
