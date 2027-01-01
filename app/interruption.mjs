// Wait for evidence, not a fixed number of CPU-dependent polling iterations.
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';

export async function waitForCommittedInterruption(child,runDir,{timeoutMs=90000,pollMs=50,diagnostic=()=>''}={}){
 if(!Number.isFinite(timeoutMs)||timeoutMs<=0||!Number.isFinite(pollMs)||pollMs<=0)throw Error('Invalid interruption wait limits');
 const deadline=performance.now()+timeoutMs;
 const ready=join(runDir,'interrupt-ready'),checkpoint=join(runDir,'checkpoint.json');
 let spawnError;
 const onError=e=>{spawnError=e};
 child.on('error',onError);
 const detail=()=>String(diagnostic()).slice(-2000);
 try{
  while(true){
   if(spawnError)throw Error('Worker spawn failed: '+spawnError.message);
   if(child.exitCode!==null||child.signalCode!==null)throw Error('Worker ended before committed interruption: '+(child.signalCode??child.exitCode)+' '+detail());
   // The marker can exist briefly before writeFileSync finishes.
   let committed=false;
   try{committed=readFileSync(ready,'utf8')==='committed'}catch(e){if(e.code!=='ENOENT')throw e}
   if(committed&&existsSync(checkpoint)){
    const saved=JSON.parse(readFileSync(checkpoint,'utf8'));
    if(!saved?.checkpoint)throw Error('Invalid durable checkpoint');
    return;
   }
   const remaining=deadline-performance.now();
   if(remaining<=0)throw Error('Timed out waiting for committed interruption and durable checkpoint ('+timeoutMs+' ms) '+detail());
   await sleep(Math.min(pollMs,remaining));
  }
 }finally{child.removeListener('error',onError)}
}
