// Omega execution of an explicitly reviewed structured engineering plan.
// No model provider required. This is NOT arbitrary natural-language planning.
import {readFileSync,writeFileSync,renameSync,appendFileSync,mkdirSync,existsSync,lstatSync,realpathSync,openSync,fsyncSync,closeSync,constants,fstatSync,writeSync} from 'node:fs';
import {resolve,join,relative,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {AgentWorkflowRunner,OmegaRuntime,ToolRegistry,defineWorkflow,inputStep,outputStep,tool,toolStep} from '../goal/node_modules/@future-agi/omega-core/dist/index.js';
import {openStore} from './store.mjs';
import {openScope,installation} from './scope.mjs';
import {filePath} from './file-adapter.mjs';
const digest=x=>createHash('sha256').update(x).digest('hex');
const assert=(p,m)=>{if(!p)throw Error(m)};
const idOK=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(x);
const validLines=x=>Array.isArray(x)&&x.length>0&&x.length<=200&&x.every(l=>typeof l==='string'&&!/[\r\n\0]/.test(l)&&l.length<=10000);
function planFrom(path,allowed){
 const bytes=readFileSync(path);assert(bytes.length<=256*1024,'Plan too large');const p=JSON.parse(bytes);
 assert(idOK(p.id)&&typeof p.label==='string'&&p.label.length<=120&&typeof p.goal==='string'&&p.goal.length>0&&p.goal.length<=1000,'Bad plan identity');
 assert(Array.isArray(p.steps)&&p.steps.length>=1&&p.steps.length<=32,'Plan needs 1–32 steps');
 assert(p.steps.every(s=>idOK(s.id)&&allowed.includes(s.file)&&validLines(s.old)&&validLines(s.new)&&JSON.stringify(s.old)!==JSON.stringify(s.new)),'Invalid patch step');
 assert(new Set(p.steps.map(s=>s.id)).size===p.steps.length,'Duplicate step IDs');
 return{plan:p,hash:digest(bytes)};
}
function target(text,oldLines,newLines){
 const sep=text.includes('\r\n')?'\r\n':'\n';assert(!/[\r\n]/.test(text.replaceAll(sep,'')),'Mixed line endings');
 const lines=text.split(sep),matches=[];for(let i=0;i<=lines.length-oldLines.length;i++)if(oldLines.every((l,j)=>lines[i+j]===l))matches.push(i);
 assert(matches.length===1,'Exact original text missing or ambiguous');const i=matches[0];
 return [...lines.slice(0,i),...newLines,...lines.slice(i+oldLines.length)].join(sep);
}
function includesUnique(text,seq){const lines=text.replaceAll('\r\n','\n').split('\n');let n=0;for(let i=0;i<=lines.length-seq.length;i++)if(seq.every((l,j)=>lines[i+j]===l))n++;return n===1}
function atomicJSON(path,obj){const file=path+'.tmp';writeFileSync(file,JSON.stringify(obj,null,2),{mode:0o600});renameSync(file,path)}
function writeExisting(path,text,expected){
 const fd=openSync(path,constants.O_RDWR|(constants.O_NOFOLLOW||0));try{
  const st=fstatSync(fd);assert(st.isFile()&&st.nlink===1&&st.size<=262144,'Unsafe file identity');
  assert(digest(readFileSync(fd))===expected,'File changed before write');
  const b=Buffer.from(text);assert(b.length<=262144,'File too large');let off=0;
  while(off<b.length){const n=writeSync(fd,b,off,b.length-off,off);assert(n>0,'Incomplete write');off+=n;}
  ftruncateSync(fd,b.length);fsyncSync(fd);
 }finally{closeSync(fd)}
}
import {ftruncateSync} from 'node:fs';
export async function runProject(base,planFile,checkFile,{resume=false,interruptAfter=null}={}){
 const {root,vault,allowed}=openScope(base);const {plan,hash}=planFrom(planFile,allowed);
 // Proposed plans carry exact baseline hashes. Reject stale approval before any first-run write.
 if(!resume&&plan.snapshot!==undefined){
  assert(plan.snapshot&&typeof plan.snapshot==='object'&&!Array.isArray(plan.snapshot)&&Object.keys(plan.snapshot).length===allowed.length,'Invalid proposal baseline');
  for(const file of allowed){assert(/^[a-f0-9]{64}$/.test(plan.snapshot[file]||'')&&digest(readFileSync(filePath(root,file)))===plan.snapshot[file],'Proposal baseline changed; regenerate and review');}
 }
 const checker=resolve(checkFile),checksRoot=join(base,'checks');
 assert(relative(checksRoot,checker)&&!relative(checksRoot,checker).startsWith('..')&&!isAbsolute(relative(checksRoot,checker))&&checker.endsWith('.mjs'),'Reviewer must be a reviewed .mjs file in checks/');
 assert(realpathSync.native(checker)===checker&&lstatSync(checker).isFile()&&!lstatSync(checker).isSymbolicLink(),'Checker identity invalid');
 const checkerHash=digest(readFileSync(checker)),runs=join(vault,'project-runs'),dir=join(runs,plan.id);mkdirSync(runs,{recursive:true,mode:0o700});mkdirSync(dir,{recursive:true,mode:0o700});
 assert(realpathSync.native(dir)===dir,'Invalid run path');
 const metadata=join(dir,'plan.json'),cp=join(dir,'checkpoint.json'),resultPath=join(dir,'result.json');
 if(existsSync(metadata)){const m=JSON.parse(readFileSync(metadata));assert(resume&&m.hash===hash&&m.checkerHash===checkerHash&&m.checker===checker,'Run exists; resume requires unchanged reviewed plan and checker');}
 else{assert(!resume,'No run to resume');atomicJSON(metadata,{id:plan.id,label:plan.label,goal:plan.goal,hash,checker,checkerHash,steps:plan.steps.map(s=>({id:s.id,file:s.file}))});}
 const registry=new ToolRegistry();
 const event=(s,phase)=>({hook_event_name:phase==='pre'?'PreToolUse':'PostToolUse',cwd:root,session_id:'omega-'+plan.id,turn_id:s.id,tool_use_id:s.id,tool_name:'apply_patch',tool_input:{command:'*** Begin Patch\n*** Update File: '+s.file+'\n@@\n'+s.old.map(l=>'-'+l).join('\n')+'\n'+s.new.map(l=>'+'+l).join('\n')+'\n*** End Patch\n'},tool_response:{success:true}});
 const runLog=(o)=>appendFileSync(join(dir,'events.jsonl'),JSON.stringify({at:new Date().toISOString(),...o})+'\n',{mode:0o600});
 for(const [index,s] of plan.steps.entries())registry.register(tool({name:'apply_'+index,description:'Apply reviewed project step '+s.id,inputSchema:{},execute:async()=>{
  const store=openStore(base);try{
   // Never proceed to later dependent steps after an earlier failure or rewind.
   for(const prev of plan.steps.slice(0,index)){
    const v=store.observation('omega','pre',event(prev,'pre'));assert(v.call==='captured'&&v.feature===plan.id&&['ready','historical'].includes(v.group),'Earlier step not verified');
    const b=readFileSync(filePath(root,prev.file),'utf8');assert(includesUnique(b,prev.new),'Earlier step drifted; stop and review');
   }
   if(store.status().project.active!==plan.id)store.selectFeature(plan.id,plan.label);
   const seen=store.observation('omega','pre',event(s,'pre'));
   const path=filePath(root,s.file);assert(lstatSync(path).nlink===1,'File has multiple links');
   const raw=readFileSync(path);assert(!raw.includes(0),'Binary file');const current=new TextDecoder('utf-8',{fatal:true}).decode(raw);
   if(seen.call==='captured'){
    assert(seen.feature===plan.id&&['ready','historical'].includes(seen.group)&&includesUnique(current,s.new),'Verified step drifted or was rewound');
    runLog({step:s.id,action:'already captured',file:s.file});return {step:s.id,alreadyVerified:true};
   }
   assert(seen.call==='unseen'||seen.call==='pending','Unverified prior step; manual review required');
   if(seen.call==='unseen'){const predicted=target(current,s.old,s.new);assert(store.receive('omega','pre',event(s,'pre'))==='pending','Capture precondition refused');const pending=store.observation('omega','pre',event(s,'pre')).pending?.[0];assert(pending?.beforeHash===digest(readFileSync(path))&&pending.expected===digest(predicted),'Pre-write state changed');writeExisting(path,predicted,pending.beforeHash);}
   else{
    // Only our own stable reviewed Omega step can recover a pending receipt; no native-agent backfill.
    // If exact new bytes already exist, post capture below independently checks entire predicted hash.
    const pending=seen.pending?.[0];assert(pending?.rel===s.file,'Pending receipt unavailable');
    const currentHash=digest(raw);if(currentHash===pending.beforeHash){const predicted=target(current,s.old,s.new);assert(digest(predicted)===pending.expected&&digest(readFileSync(path))===currentHash,'Pending prediction mismatch');writeExisting(path,predicted,pending.beforeHash);}
    else assert(currentHash===pending.expected,'Pending write is ambiguous; manual review required');
   }
   assert(store.receive('omega','post',event(s,'post'))==='captured','Postcondition did not match captured bytes');
   runLog({step:s.id,action:'verified write',file:s.file});
   if(interruptAfter===s.id){writeFileSync(join(dir,'interrupt-ready'),'committed');await new Promise(()=>setInterval(()=>{},1000));}
   return {step:s.id,verified:true};
  }finally{store.close()}
 }}));
 registry.register(tool({name:'verify_project',description:'Execute the independently reviewed acceptance checker; not chosen by model or plan',inputSchema:{},execute:async()=>{
  assert(digest(readFileSync(checker))===checkerHash,'Verifier changed');
  const evidence=openStore(base);try{for(const step of plan.steps){const v=evidence.observation('omega','pre',event(step,'pre'));assert(v.call==='captured'&&['ready','historical'].includes(v.group)&&v.feature===plan.id,'Incomplete or reverted capture evidence');}}finally{evidence.close()}
  const r=spawnSync(process.execPath,[checker],{cwd:root,encoding:'utf8',timeout:30000,maxBuffer:262144,env:{PATH:process.env.PATH||'',SystemRoot:process.env.SystemRoot||'',TEMP:process.env.TEMP||'',TMP:process.env.TMP||''}});
  const verdict={ok:r.status===0&&!r.error&&!r.signal,exitCode:r.status,output:String((r.stdout||'')+(r.stderr||'')).slice(-4000)};
  runLog({action:'independent verification',...verdict});return verdict;
 }}));
 const workflow=defineWorkflow({id:'project-'+hash.slice(0,20),name:'Reviewed engineering plan',steps:[inputStep(),...plan.steps.map((s,i)=>toolStep('step_'+i,'apply_'+i,{arguments:{}})),toolStep('verify','verify_project',{arguments:{}}),outputStep('final',{inputFrom:'nodes.verify.content'})]}).workflow;
 const trace={record(e){appendFileSync(join(dir,'omega-trace.jsonl'),JSON.stringify(e)+'\n',{mode:0o600})}};
 const runner=new AgentWorkflowRunner({runtime:new OmegaRuntime({tools:registry,trace,autoTracing:false}),onEvent:e=>{if(e.kind==='workflow.checkpointed'){atomicJSON(cp,{checkpoint:e.checkpoint});runLog({action:'checkpoint',phase:e.checkpoint.phase,next:e.checkpoint.nextNodeIds});}}});
 let r;
 if(resume){
  assert(existsSync(cp),'No durable checkpoint found; manual review');const saved=JSON.parse(readFileSync(cp,'utf8')).checkpoint;
  r=await runner.resume(workflow,{input:saved.state.input},{checkpoint:saved});
 }else r=await runner.run(workflow,{input:{project:plan.id,goal:plan.goal}});
 // Runtime success alone is not engineering success.
 const ok=r.status==='succeeded'&&r.output?.ok===true;atomicJSON(resultPath,{ok,run:r});
 runLog({action:'run completed',ok,traceId:r.traceId});
 return {ok,status:r.status,traceId:r.traceId,output:r.output};
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(import.meta.filename)){
 const [mode,plan,checker,approved]=process.argv.slice(2);assert(['start','resume'].includes(mode)&&approved==='--approve','Usage: node app/project-workflow.mjs start|resume PLAN.json checks/REVIEWED.mjs --approve');
 const r=await runProject(installation,resolve(plan),resolve(checker),{resume:mode==='resume'});console.log(JSON.stringify(r,null,2));if(!r.ok)process.exitCode=1;
}
