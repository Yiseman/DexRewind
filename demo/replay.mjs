// Re-run the captured live Gemini review with actual Omega, without another model call.
// The original model output is a previously captured REVIEW. This run is an offline replay.
// Only disposable files in a freshly made temporary directory are edited.
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, copyFileSync, existsSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { strict as assert } from 'node:assert';
import { validateProposal, readProjectSnapshot } from '../app/engineering-planner.mjs';
import { runProject } from '../app/project-workflow.mjs';
import { openStore } from '../app/store.mjs';
const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'dexrewind-demo-')));
const read = n => readFileSync(new URL(n, import.meta.url), 'utf8');
const readProject = n => readFileSync(join(base, 'project', n), 'utf8');
const log = s => console.log(s);
const safeEnv = {PATH:process.env.PATH || '',SystemRoot:process.env.SystemRoot || '',TEMP:process.env.TEMP || '',TMP:process.env.TMP || ''};
const files=['queue.mjs','report.mjs'];
const baseline={
  'queue.mjs':'export const sent = [];\nexport function remind(invoice, now) { sent.push(invoice.id); return true; }\n',
  'report.mjs':'import {sent} from "./queue.mjs";\nexport function summary() { return {sent:0}; }\nexport const caption = "Operations";\n'
};
let child, ended, finished=false;
try {
  log('DEXREWIND | Reproducible interrupted-workflow demo');
  log('Mode: replay exact previously captured Gemini review; no model calls, no network export.');
  for(const folder of ['project','private','checks']) mkdirSync(join(base,folder),{mode:0o700});
  const review=JSON.parse(read('../evidence/captured/REVIEW.json'));
  const plan=JSON.parse(read('../evidence/captured/reconstructed-plan.json'));
  assert.equal(review.status,'review_required');
  assert.equal(review.calls,1);
  assert.equal(review.usage.totalTokens,799);
  assert.deepEqual(review.preview.map(p=>p.file),files);
  for(const {file,before} of review.preview) {
    assert.equal(before,baseline[file]);
    writeFileSync(join(base,'project',file),before);
  }
  writeFileSync(join(base,'private','scope.json'),JSON.stringify({label:'Disposable invoice workflow',files}));
  const checker=join(base,'checks','verify.mjs');
  copyFileSync(new URL('./verify-invoice.mjs',import.meta.url),checker);
  const first=spawnSync(process.execPath,[checker],{encoding:'utf8',env:safeEnv});
  assert.equal(first.status,1);
  log('01 BASELINE FAIL | independent acceptance checker exit 1');
  const snap=readProjectSnapshot(base);
  assert.deepEqual(Object.fromEntries(snap.map(({file,sha256})=>[file,sha256])),plan.snapshot);
  assert.deepEqual(validateProposal(snap,plan.steps),review.preview);
  assert.equal(plan.steps.length,2);
  assert.equal(plan.steps[0].file,'queue.mjs');
  const planFile=join(base,'plan.json');
  writeFileSync(planFile,JSON.stringify(plan,null,2));
  log('02 PLAN REVIEWED | exact captured proposal validated against original files');
  const work='import {runProject} from '+JSON.stringify(new URL('../app/project-workflow.mjs',import.meta.url).href)+';await runProject(process.argv[1],process.argv[2],process.argv[3],{interruptAfter:"edit-1"});';
  child=spawn(process.execPath,['--input-type=module','-e',work,base,planFile,checker],{stdio:['ignore','ignore','ignore'],env:safeEnv});
  ended=new Promise((resolve,reject)=>{child.once('exit',(code,signal)=>{finished=true;resolve({code,signal});});child.once('error',reject);});
  const runDir=join(base,'private','project-runs',plan.id);
  const ready=join(runDir,'interrupt-ready');
  for(let i=0;i<400&&!existsSync(ready);i++){
    assert(!finished,'Child ended before committed interruption marker');
    await wait(50);
  }
  assert(existsSync(ready),'No committed interruption marker');
  assert(existsSync(join(runDir,'checkpoint.json')),'No durable checkpoint');
  assert.equal(readProject('queue.mjs'),review.preview[0].after);
  assert.equal(readProject('report.mjs'),baseline['report.mjs']);
  assert(child.kill('SIGKILL'),'Failed to kill worker');
  const exit=await ended;
  assert.equal(exit.signal,'SIGKILL');
  log('03 INTERRUPTED | real child-process SIGKILL after first captured write');
  const human=baseline['report.mjs'].replace('Operations','Human reviewed');
  writeFileSync(join(base,'project','report.mjs'),human);
  log('04 HUMAN EDIT | scripted independent caption edit while worker is stopped');
  const recovered=await runProject(base,planFile,checker,{resume:true});
  assert.equal(recovered.ok,true);
  assert.equal(recovered.output.exitCode,0);
  assert.equal(readProject('queue.mjs'),review.preview[0].after);
  assert.equal(readProject('report.mjs'),review.preview[1].after.replace('Operations','Human reviewed'));
  const events=readFileSync(join(runDir,'events.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  const writes=events.filter(e=>e.action==='verified write');
  assert.equal(writes.length,plan.steps.length);
  assert.equal(new Set(writes.map(e=>e.step)).size,2);
  assert(events.some(e=>e.action==='already captured'&&e.step==='edit-1'));
  assert.deepEqual(writes.map(e=>[e.step,e.file]),plan.steps.map(e=>[e.id,e.file]));
  assert(events.some(e=>e.action==='independent verification'&&e.ok&&e.exitCode===0));
  assert.deepEqual(files.map(file=>readProject(file)),review.preview.map(p=>p.file==='report.mjs'?p.after.replace('Operations','Human reviewed'):p.after));
  log('05 RESUMED | PASS nine independent cases; two verified writes; zero repeated writes; caption kept');
  const store=openStore(base);
  try {
    const preview=store.previewFeature(plan.id);
    assert.equal(preview.status,'ready');
    assert.equal(store.confirm(preview.id).status,'verified');
    assert.equal(readProject('queue.mjs'),baseline['queue.mjs']);
    assert.equal(readProject('report.mjs'),human);
  } finally{store.close();}
  log('06 REWOUND | feature removed; independent caption survives exactly');
  const traces=readFileSync(join(runDir,'omega-trace.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(new Set(traces.map(e=>e.traceId)).size,2);
  const verdict={mode:'captured-proposal offline replay',newModelCalls:0,baselineExit:first.status,resumedExit:recovered.output.exitCode,independentCases:9,verifiedWrites:writes.length,repeatWrites:0,exactTwoFileComparison:true,humanEditPreserved:true,rewindVerified:true,eventCount:traces.length,traceIds:[...new Set(traces.map(e=>e.traceId))],hosted:false};
  log(JSON.stringify(verdict,null,2));
  log('PASS | replay and selective recovery verified');
} catch(error) {
  console.error('FAIL | demo did not complete:',String(error?.message || error).replaceAll(base,'[temporary fixture]').slice(0,500));
  process.exitCode=1;
} finally {
  if(child && !finished && child.exitCode===null && child.signalCode===null){child.kill('SIGKILL');await ended?.catch(()=>{});}
  rmSync(base,{recursive:true,force:true,maxRetries:3,retryDelay:100});
}
