import {createServer} from 'node:http';import {readFileSync,mkdtempSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join,dirname} from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';import {randomUUID} from 'node:crypto';import {spawn} from 'node:child_process';import {setTimeout as sleep} from 'node:timers/promises';
import {World,APPS} from './engine.mjs';
import {interpretIntent,configuredProvider} from './planner.mjs';
const folder=dirname(fileURLToPath(import.meta.url));
const seed={date:'2027-01-08',trailer:true,brand:'Studio X'};
export function makeApp({dir=mkdtempSync(join(tmpdir(),'dexrewind-ui-')),provider=null,seedDemo=true}={}){
 let activeDir=dir;let world=new World(join(activeDir,'world.db'));let busy=false;let status='idle';let previewMap=new Map;let needsResume=false;let crashEvidence=null;
 if(seedDemo&&world.latest().rev===0){
  world.revise(seed,'Prepare Friday launch with trailer');for(let app of APPS)world.reconcile(app);
  world.human('tasks.human_note','Editor assigned by Maya');world.revise({...seed,date:'2027-01-11',trailer:false},'Move to Monday without trailer');for(let app of APPS)world.reconcile(app);
 }
 function state(){const active=[...previewMap.entries()].find(([,p])=>p.expires>Date.now());return {needsResume,crashEvidence,pending:active?{id:active[0],...active[1]}:null,latest:world.latest(),verified:world.verify(),history:world.history().slice(-100),intents:world.intentHistory(),busy,status,modelEnabled:!!provider}}
 async function run(){
  busy=true;status='reconciling';
  try{
   const p=spawn(process.execPath,[join(folder,'workflow.mjs'),activeDir,needsResume?'resume':'normal'],{cwd:folder,stdio:['ignore','ignore','pipe']});
   let stderr='';p.stderr.on('data',x=>{stderr+=String(x).slice(0,1000)});
   const code=await new Promise((resolve,reject)=>{p.once('error',reject);p.once('exit',resolve)});
   if(code!==0)throw new Error('Omega worker did not complete: '+stderr.slice(-500));
   const verification=world.verify();if(needsResume&&crashEvidence)crashEvidence={...crashEvidence,resumed:true,verified:verification.ok,finalRev:verification.rev};needsResume=false;status=verification.ok?'verified':'needs review';return verification;
  }catch(e){status='interrupted';throw e}finally{busy=false}
 }
 async function crashDrill(){
  if(busy)throw new Error('Worker is busy.');
  busy=true;status='starting crash drill';previewMap.clear();needsResume=false;crashEvidence=null;
  // Fresh disposable workspace; existing sandbox still remains untouched on disk.
  world.close();activeDir=mkdtempSync(join(tmpdir(),'dexrewind-drill-'));world=new World(join(activeDir,'world.db'));
  world.revise(seed,'Initial Friday launch with trailer');
  const child=spawn(process.execPath,[join(folder,'workflow.mjs'),activeDir,'crash'],{cwd:folder,stdio:['ignore','ignore','pipe']});
  let diag='';child.stderr.on('data',x=>{diag+=String(x).slice(0,1000)});
  const terminated=new Promise(resolve=>{child.once('exit',(code,signal)=>resolve({code,signal}));child.once('error',error=>resolve({error:String(error)}))});
  try{
   const started=Date.now();
   while(!existsSync(join(activeDir,'ready'))){
    if(child.exitCode!==null||child.signalCode!==null||Date.now()-started>30000)throw new Error('Worker did not reach the committed interruption point: '+diag.slice(-300));
    await sleep(50);
   }
   const saved=JSON.parse(readFileSync(join(activeDir,'checkpoint.json'),'utf8'));
   const crashPoint=world.snapshot();
   const killRequested=child.kill('SIGKILL');if(!killRequested)throw new Error('Worker was not killed');
   const exit=await terminated;
   if(exit.signal!=='SIGKILL')throw new Error('Unexpected worker termination: '+JSON.stringify(exit));
   needsResume=true;status='interrupted';
   crashEvidence={signal:exit.signal,initialRev:world.latest().rev,checkpointNext:saved.checkpoint.nextNodeIds,committedBeforeCrash:crashPoint,agentWritesBeforeCrash:world.history().filter(x=>x.actor==='agent').length,resumed:false};
   return state();
  }catch(e){if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');status='failed drill';throw e}
  finally{busy=false}
 }
 function respond(res,code,obj){res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
 async function body(req){
  if(!String(req.headers['content-type']).startsWith('application/json')||req.headers['x-dexrewind']!=='local')throw new Error('Invalid request origin or type.');
  let b='';for await(const c of req){b+=c;if(b.length>10000)throw new Error('Request too large.')}
  return JSON.parse(b||'{}')
 }
 const server=createServer(async(req,res)=>{
  try{
   const path=new URL(req.url,'http://127.0.0.1').pathname;
   if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host||''))return respond(res,403,{error:'Local host required.'});
   if(req.method==='GET'&&path==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(readFileSync(join(folder,'index.html')))}
   if(req.method==='GET'&&path==='/api/state')return respond(res,200,state());
   if(req.method!=='POST')return respond(res,404,{error:'Not found'});
   // No external pages are allowed to call a state-changing endpoint.
   const origin=req.headers.origin;
   if(origin&&!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin))return respond(res,403,{error:'Local origin required.'});
   const data=await body(req);
   if(path==='/api/crash-drill'){const snapshot=await crashDrill();return respond(res,200,{...snapshot,busy:false});}
   if(path==='/api/preview'){
    if(busy)throw new Error('Wait until the current worker finishes.');
    const kind=data.kind;let p,source,modelTrace;
    if(kind==='undo'){p=world.previewUndo();source='Undo last AI instruction'}
    else if(kind==='revise'){
     let proposed=data.goal;source='Structured revision';
     if(data.text){
      if(!provider)throw new Error('No AI provider configured. Use the date, trailer and brand fields.');
      const intentVersion=world.latest().rev;
      const interpretation=await interpretIntent(data.text,world.latest().goal,provider);
      if(interpretation.kind==='clarify')return respond(res,200,{clarify:interpretation.message});
      if(world.latest().rev!==intentVersion||busy)throw new Error('The goal changed during interpretation. Preview again.');
      proposed=interpretation.goal;source=data.text;modelTrace=interpretation.trace;
     }
     p={...world.plan(proposed),kind:'revise',...(modelTrace?{modelTrace}: {})};
    }else throw new Error('Unknown operation');
    previewMap.clear();const id=randomUUID();previewMap.set(id,{...p,source,expires:Date.now()+300000});
    return respond(res,200,{...p,id,source});
   }
   if(path==='/api/cancel'){
    if(busy)throw new Error('Wait until the worker finishes.');
    previewMap.delete(data.id);return respond(res,200,{cancelled:true});
   }
   if(path==='/api/apply'){
    if(busy)throw new Error('Worker is busy.');
    const p=previewMap.get(data.id);if(!p||p.expires<Date.now())throw new Error('Preview expired. Preview again.');
    previewMap.clear();
    world.commitPreview(p);const result=await run();return respond(res,200,{result,...state()});
   }
   if(path==='/api/human'){
    if(busy)throw new Error('Worker is busy.');
    // Only synthetic fields accepted; this is a demo human-edit control.
    const permitted=['calendar.organizer_note','tasks.human_note','documents.human_note','calendar.launch_date'];
    if(!permitted.includes(data.key)||typeof data.value!=='string'||data.value.length>300)throw new Error('Invalid demo edit.');
    world.human(data.key,data.value);previewMap.clear();return respond(res,200,state());
   }
   if(path==='/api/reconcile'){
    if(busy)throw new Error('Worker is busy.');const result=await run();return respond(res,200,{result,...state()});
   }
   respond(res,404,{error:'Not found'});
  }catch(e){respond(res,400,{error:String(e.message||e)})}
 });
 server.on('close',()=>world.close());
 return {server,dir};
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
 const app=makeApp({provider:configuredProvider()});
 app.server.listen(Number(process.env.PORT)||8765,'127.0.0.1',()=>console.log('DexRewind sandbox listening at http://127.0.0.1:'+app.server.address().port));
}
