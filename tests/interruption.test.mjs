import {test} from 'node:test';
import {strict as a} from 'node:assert';
import {EventEmitter} from 'node:events';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {waitForCommittedInterruption} from '../app/interruption.mjs';
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'dex-wait-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const child=Object.assign(new EventEmitter(),{exitCode:null,signalCode:null});
 return {dir,child};
}
test('empty marker and missing checkpoint are not interruption readiness',async t=>{
 const {dir,child}=fixture(t);
 let resolved=false;
 const wait=waitForCommittedInterruption(child,dir,{timeoutMs:5000,pollMs:10}).then(()=>{resolved=true});
 writeFileSync(join(dir,'interrupt-ready'),'');
 await sleep(35);a.equal(resolved,false);
 writeFileSync(join(dir,'interrupt-ready'),'committed');
 await sleep(35);a.equal(resolved,false);
 writeFileSync(join(dir,'checkpoint.json'),JSON.stringify({checkpoint:{phase:'tool'}}));
 await wait;a.equal(resolved,true);
 a.equal(child.listenerCount('error'),0);
});
test('interruption wait fails clearly on child exit or spawn error',async t=>{
 const {dir,child}=fixture(t);
 child.signalCode='SIGKILL';
 await a.rejects(waitForCommittedInterruption(child,dir),/ended before committed interruption: SIGKILL/);
 child.signalCode=null;
 const p=waitForCommittedInterruption(child,dir,{timeoutMs:5000,pollMs:10});
 child.emit('error',Error('synthetic spawn error'));
 await a.rejects(p,/Worker spawn failed: synthetic spawn error/);
});
test('a live worker without a checkpoint cannot wait forever',async t=>{
 const {dir,child}=fixture(t);
 await a.rejects(waitForCommittedInterruption(child,dir,{timeoutMs:40,pollMs:10}),/Timed out waiting for committed interruption and durable checkpoint/);
 a.equal(child.listenerCount('error'),0);
});
