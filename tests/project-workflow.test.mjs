import {test} from 'node:test';
import {strict as a} from 'node:assert';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync,readdirSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';import {tmpdir} from 'node:os';import {spawn} from 'node:child_process';import {setTimeout as sleep} from 'node:timers/promises';
import {runProject} from '../app/project-workflow.mjs';import {openStore} from '../app/store.mjs';
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'dex-project06-')),root=join(dir,'project'),priv=join(dir,'private'),checks=join(dir,'checks');for(const p of [root,priv,checks])mkdirSync(p,{mode:0o700});
 const baseline={
 'policy.mjs':'export const max = 2;\nexport const contact = "original";\n',
 'inventory.mjs':'import {max} from "./policy.mjs";\nexport function reserve(stock, qty) { return {ok: false, remaining: stock}; }\n',
 'report.mjs':'export function summary(results) { return { accepted: 0, total: results.length }; }\n'};
 for(const [name,text] of Object.entries(baseline))writeFileSync(join(root,name),text);
 writeFileSync(join(priv,'scope.json'),JSON.stringify({label:'Independent inventory project',files:Object.keys(baseline)}));
 const plan={id:'stock-reservation',label:'Stock reservations',goal:'Reserve at most four available units and accurately report accepted reservations',steps:[
 {id:'policy',file:'policy.mjs',old:['export const max = 2;'],new:['export const max = 4;']},
 {id:'service',file:'inventory.mjs',old:['export function reserve(stock, qty) { return {ok: false, remaining: stock}; }'],new:['export function reserve(stock, qty) { const ok = Number.isInteger(qty) && qty > 0 && qty <= max && qty <= stock; return {ok, remaining: ok ? stock - qty : stock}; }']},
 {id:'report',file:'report.mjs',old:['export function summary(results) { return { accepted: 0, total: results.length }; }'],new:['export function summary(results) { return { accepted: results.filter(x=>x.ok).length, total: results.length }; }']}
 ]};
 const planFile=join(dir,'plan.json');writeFileSync(planFile,JSON.stringify(plan,null,2));const checker=join(checks,'acceptance.mjs');
 // Independent functional assertions; the plan can't modify this file.
 writeFileSync(checker,`import {strict as a} from 'node:assert';import {reserve} from '../project/inventory.mjs';import {summary} from '../project/report.mjs';import {contact,max} from '../project/policy.mjs';a.equal(max,4);const cases=[[9,4,true,5],[3,4,false,3],[10,5,false,10],[2,2,true,0],[100,0,false,100],[6,1.5,false,6]];let results=[];for(const [s,q,ok,remaining] of cases){const r=reserve(s,q);a.deepEqual(r,{ok,remaining});results.push(r)}a.deepEqual(summary(results),{accepted:2,total:6});a.equal(contact,'human');console.log('PASS: six inventory cases, accurate aggregate, human contact preserved');`);
 t.after(()=>{
  const evidence=process.env.DEXREWIND_TEST_EVIDENCE;
  const runs=join(priv,'project-runs');
  if(evidence&&existsSync(runs)){const folder=join(evidence,dir.split('/').at(-1));mkdirSync(folder,{recursive:true});for(const id of readdirSync(runs)){const dest=join(folder,id);mkdirSync(dest,{recursive:true});for(const name of ['events.jsonl','checkpoint.json','result.json']){const src=join(runs,id,name);if(existsSync(src))copyFileSync(src,join(dest,name));}}}
  rmSync(dir,{recursive:true,force:true});
 });return {dir,root,priv,planFile,checker,baseline,plan};
}
test('real Omega unfamiliar structured engineering plan: kill after committed first step, resume, functional acceptance, feature rewind',async t=>{
 const x=fixture(t);const script='import{runProject}from '+JSON.stringify(new URL('../app/project-workflow.mjs',import.meta.url).href)+';await runProject(process.argv[1],process.argv[2],process.argv[3],{interruptAfter:"policy"});';
 const child=spawn(process.execPath,['--input-type=module','-e',script,x.dir,x.planFile,x.checker],{stdio:['ignore','ignore','pipe']});let stderr='';child.stderr.on('data',c=>stderr+=c);
 const terminated=new Promise((r,j)=>{child.once('exit',(_,signal)=>r(signal));child.once('error',j)});t.after(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL')});
 const runDir=join(x.priv,'project-runs','stock-reservation');const ready=join(runDir,'interrupt-ready');
 for(let i=0;i<600&&!existsSync(ready);i++){if(child.exitCode!==null)throw Error(stderr);await sleep(50)}
 a(existsSync(ready),stderr);a.equal(readFileSync(join(x.root,'policy.mjs'),'utf8'),x.baseline['policy.mjs'].replace('max = 2','max = 4'));
 a.equal(readFileSync(join(x.root,'inventory.mjs'),'utf8'),x.baseline['inventory.mjs']);
 a(child.kill('SIGKILL'));a.equal(await terminated,'SIGKILL');
 writeFileSync(join(x.root,'policy.mjs'),readFileSync(join(x.root,'policy.mjs'),'utf8').replace('"original"','"human"'));
 const r=await runProject(x.dir,x.planFile,x.checker,{resume:true});a.equal(r.ok,true,JSON.stringify(r));a(r.traceId);a.match(r.output.output,/PASS: six inventory cases/);
 const events=readFileSync(join(runDir,'events.jsonl'),'utf8').trim().split('\n').map(l=>JSON.parse(l));a.equal(events.filter(e=>e.action==='verified write').length,3);a(events.some(e=>e.action==='already captured'&&e.step==='policy'));
 const s=openStore(x.dir);try{const p=s.status().project;const goal=p.runs.find(g=>g.id==='stock-reservation');a.equal(goal.verifiedSteps,3);a.equal(goal.status,'acceptance passed at completion');a(goal.checkpoints>1);
 const preview=s.previewFeature('stock-reservation');a.equal(preview.status,'ready');a.equal(preview.turnCount,3);a.equal(preview.files.length,3);a.equal(s.confirm(preview.id).status,'verified');
 for(const [name,contents] of Object.entries(x.baseline))a.equal(readFileSync(join(x.root,name),'utf8'),name==='policy.mjs'?contents.replace('"original"','"human"'):contents);
 a.equal(s.status().project.runs[0].status,'history changed / review');
 }finally{s.close()}
});
test('independent acceptance failure is not a successful goal even if Omega executed all steps',async t=>{
 const x=fixture(t);const r=await runProject(x.dir,x.planFile,x.checker);a.equal(r.ok,false);a.equal(r.output.ok,false);a.notEqual(r.output.exitCode,0);
 const s=openStore(x.dir);try{a.equal(s.status().project.runs[0].status,'acceptance failed')}finally{s.close()}
});
test('revision of an interrupted engineering goal: undo partial feature, execute independently checked replacement plan',async t=>{
 const x=fixture(t);const script='import{runProject}from '+JSON.stringify(new URL('../app/project-workflow.mjs',import.meta.url).href)+';await runProject(process.argv[1],process.argv[2],process.argv[3],{interruptAfter:"policy"});';
 const child=spawn(process.execPath,['--input-type=module','-e',script,x.dir,x.planFile,x.checker],{stdio:['ignore','ignore','pipe']});
 let stderr='';child.stderr.on('data',c=>stderr+=c);const terminated=new Promise((r,j)=>{child.once('exit',(_,signal)=>r(signal));child.once('error',j)});t.after(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL')});
 const ready=join(x.priv,'project-runs','stock-reservation','interrupt-ready');for(let i=0;i<600&&!existsSync(ready);i++){if(child.exitCode!==null)throw Error(stderr);await sleep(50)}
 a(existsSync(ready),stderr);child.kill('SIGKILL');a.equal(await terminated,'SIGKILL');
 const policy=join(x.root,'policy.mjs');writeFileSync(policy,readFileSync(policy,'utf8').replace('"original"','"human"'));
 const s=openStore(x.dir);try{const p=s.previewFeature('stock-reservation');a.equal(p.status,'ready');a.equal(s.confirm(p.id).status,'verified');a.equal(readFileSync(policy,'utf8'),x.baseline['policy.mjs'].replace('"original"','"human"'));}finally{s.close()}
 const rejected=await runProject(x.dir,x.planFile,x.checker,{resume:true});a.equal(rejected.ok,false);a.equal(readFileSync(join(x.root,'inventory.mjs'),'utf8'),x.baseline['inventory.mjs']);
 // New goal explicitly approved as a different plan, not a mutated checkpoint.
 const p={...x.plan,id:'stock-revised',label:'Reserve up to three',goal:'At most three units',steps:x.plan.steps.map((step,i)=>i?step:{...step,new:['export const max = 3;']})};
 const revised=join(x.dir,'revised.json');writeFileSync(revised,JSON.stringify(p));const checker=join(x.dir,'checks','acceptance-revised.mjs');
 writeFileSync(checker,`import {strict as a} from 'node:assert';import {reserve} from '../project/inventory.mjs';import {summary} from '../project/report.mjs';import {contact,max} from '../project/policy.mjs';a.equal(max,3);a.equal(contact,'human');const accepted=reserve(8,3),blocked=reserve(8,4);a.deepEqual(accepted,{ok:true,remaining:5});a.deepEqual(blocked,{ok:false,remaining:8});a.deepEqual(summary([accepted,blocked]),{accepted:1,total:2});console.log('PASS: revised goal independently verified');`);
 const result=await runProject(x.dir,revised,checker);a.equal(result.ok,true,JSON.stringify(result));a.match(result.output.output,/revised goal/);
});
