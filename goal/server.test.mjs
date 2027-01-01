import {test} from 'node:test';import {strict as assert} from 'node:assert';
import {makeApp} from './server.mjs';
async function app(f){const {server}=makeApp();await new Promise(r=>server.listen(0,'127.0.0.1',r));const root='http://127.0.0.1:'+server.address().port;
 const api=async(path,body)=>{let r=await fetch(root+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-DexRewind':'local'},body:JSON.stringify(body)});return {status:r.status,data:await r.json()}};
 try{await f(api,root)}finally{await new Promise(r=>server.close(r))}
}
test('server previews undo, executes with Omega, preserves human note, and verifies',async()=>app(async(api,root)=>{
 const body=await (await fetch(root)).text();assert(body.includes('Undo AI instruction'));
 const initial=(await api('/api/state')).data;assert.equal(initial.latest.goal.date,'2027-01-11');
 const p=(await api('/api/preview',{kind:'undo'})).data;assert.equal(p.goal.date,'2027-01-08');assert.equal(p.changes.length,4);
 assert.equal((await api('/api/state')).data.latest.rev,2);
 const a=await api('/api/apply',{id:p.id});assert.equal(a.status,200);assert.equal(a.data.result.ok,true);
 assert.equal(a.data.verified.snapshot['calendar.launch_date'],'2027-01-08');assert.equal(a.data.verified.snapshot['tasks.human_note'],'Editor assigned by Maya');
 assert.equal((await api('/api/apply',{id:p.id})).status,400);
}));
test('server rejects stale preview and unexpected origin',async()=>app(async(api,root)=>{
 const p=(await api('/api/preview',{kind:'undo'})).data;
 await api('/api/human',{key:'calendar.organizer_note',value:'Team edit'});
 assert.equal((await api('/api/apply',{id:p.id})).status,400);
 assert.equal((await api('/api/state')).data.latest.rev,2);
 const bad=await fetch(root+'/api/reconcile',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json','X-DexRewind':'local'},body:'{}'});
 assert.equal(bad.status,403);
}));
test('live crash drill commits then kills; revise before actual Omega resume',async()=>app(async(api)=>{
 const drill=await api('/api/crash-drill',{});assert.equal(drill.status,200);
 assert.equal(drill.data.crashEvidence.signal,'SIGKILL');assert.equal(drill.data.needsResume,true);
 assert.equal(drill.data.verified.snapshot['calendar.launch_date'],'2027-01-08');
 assert.equal(drill.data.verified.snapshot['tasks.trailer_required'],true);
 assert.equal(drill.data.verified.snapshot['documents.release_copy'],'');
 await api('/api/human',{key:'tasks.human_note',value:'Human assignment after crash'});
 const plan=(await api('/api/preview',{kind:'revise',goal:{date:'2027-01-15',trailer:false,brand:'Studio X'}})).data;
 const resumed=await api('/api/apply',{id:plan.id});assert.equal(resumed.status,200);
 assert.equal(resumed.data.result.ok,true);assert.equal(resumed.data.crashEvidence.resumed,true);
 assert.equal(resumed.data.verified.snapshot['calendar.launch_date'],'2027-01-15');
 assert.equal(resumed.data.verified.snapshot['tasks.human_note'],'Human assignment after crash');
}));
