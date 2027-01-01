import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {World,APPS,validateGoal,desired} from './engine.mjs';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const world=()=>new World(join(mkdtempSync(join(tmpdir(),'rewind-test-')),'state.db'));
const sync=w=>APPS.map(a=>w.reconcile(a));
const original={date:'2027-01-08',trailer:true,brand:'Studio X'};
const revised={date:'2027-01-11',trailer:false,brand:'Studio X'};
test('revision changes only invalidated fields, maintains unrelated edits',()=>{
 const w=world();w.revise(original);sync(w);
 w.human('calendar.organizer_note','new note');w.human('tasks.human_note','new assignment');
 const snap=w.snapshot();w.revise(revised);const results=sync(w);
 assert.equal(w.verify().ok,true);
 assert.equal(results.flatMap(x=>x.changed).length,4);
 assert.equal(w.get('calendar.organizer_note').value,snap['calendar.organizer_note']);
 assert.equal(w.get('tasks.human_note').value,snap['tasks.human_note']);
 assert.equal(w.get('documents.brand').value,snap['documents.brand']);w.close()
});
test('same-field human conflict remains untouched; no misleading downstream repair',()=>{
 const w=world();w.revise(original);sync(w);
 const before=w.snapshot();w.human('calendar.launch_date','2027-01-12');w.revise(revised);
 const r=sync(w).flatMap(x=>x.conflicts);
 assert(r.some(x=>x.key==='calendar.launch_date'&&x.reason==='newer human change'));
 assert(r.some(x=>x.key==='documents.release_copy'&&x.reason==='unmet dependency'));
 assert.equal(w.get('calendar.launch_date').value,'2027-01-12');
 assert.equal(w.get('tasks.edit_deadline').value,before['tasks.edit_deadline']);
 assert.equal(w.get('documents.release_copy').value,before['documents.release_copy']);
 assert.equal(w.verify().ok,false);w.close()
});
test('human edit to different managed field survives and conflict reported',()=>{
 const w=world();w.revise(original);sync(w);
 w.human('documents.brand','Human brand');w.revise(revised);sync(w);
 assert.equal(w.get('documents.brand').value,'Human brand');
 assert.equal(w.verify().ok,false);w.close()
});
test('invalid goal rejected without writes',()=>{
 const w=world();w.revise(original);sync(w);const n=w.history().length;
 assert.throws(()=>w.revise({...revised,date:'2027-02-30'}));
 assert.equal(w.latest().rev,1);assert.equal(w.history().length,n);w.close()
});
test('new goal identical to existing state is a no-op',()=>{
 const w=world();w.revise(original);sync(w);const n=w.history().length;
 w.revise(original);sync(w);assert.equal(w.history().length,n);assert.equal(w.verify().ok,true);w.close()
});
test('100 generated goal changes preserve independent edits, avoid unnecessary writes and converge',()=>{
 for(let i=0;i<100;i++){
  const w=world();
  const a={date:'2027-01-'+String(3+i%20).padStart(2,'0'),trailer:!!(i%2),brand:'Agency '+i};
  const b={date:'2027-02-'+String(3+(i*7)%20).padStart(2,'0'),trailer:!!(i%3),brand:i%4===0?'Rebrand '+i:a.brand};
  w.revise(a);sync(w);
  w.human('tasks.human_note','note '+i);
  const n=w.history().length, before=w.snapshot();
  w.revise(b);sync(w);
  assert.equal(w.verify().ok,true);
  assert.equal(w.get('tasks.human_note').value,'note '+i);
  for (const [key,value] of Object.entries(desired(b))) assert.deepEqual(w.get(key).value,value);
  // Only changed managed fields are written.
  const minimal=Object.entries(desired(b)).filter(([key,v])=>JSON.stringify(before[key])!==JSON.stringify(v)).length;
  assert.equal(w.history().length-n,minimal);
  const after=w.history().length;sync(w);assert.equal(w.history().length,after);
  w.close()
 }
});
test('undo walks earlier intentions, including baseline, rather than toggling',()=>{
 const w=world();w.revise(original);sync(w);
 w.human('calendar.organizer_note','human work');
 w.revise(revised);sync(w);
 let p=w.previewUndo();assert.equal(p.goal.date,original.date);
 w.commitPreview({...p});sync(w);assert.equal(w.verify().ok,true);
 assert.equal(w.get('calendar.launch_date').value,original.date);
 p=w.previewUndo();assert.equal(p.goal,null);
 w.commitPreview({...p});sync(w);assert.equal(w.verify().ok,true);
 assert.equal(w.get('calendar.launch_date').value,null);
 assert.equal(w.get('calendar.organizer_note').value,'human work');
 assert.throws(()=>w.previewUndo(),/no earlier/);w.close()
});
test('stale preview rejects after human edit without creating new intent',()=>{
 const w=world();w.revise(original);sync(w);
 const p=w.plan(revised);
 w.human('tasks.human_note','edit after preview');
 assert.throws(()=>w.commitPreview({...p,kind:'revise'}),/workspace changed/);
 assert.equal(w.latest().rev,1);w.close()
});
test('plan predicts actual change set and flags human dependency conflict',()=>{
 const w=world();w.revise(original);sync(w);w.human('calendar.launch_date','2027-01-12');
 const p=w.plan(revised);
 assert(p.conflicts.some(c=>c.key==='calendar.launch_date'));
 assert(p.conflicts.some(c=>c.key==='tasks.edit_deadline'));
 w.commitPreview({...p,kind:'revise'});const r=sync(w);
 assert.deepEqual(r.flatMap(x=>x.changed),p.changes.map(x=>x.key));assert.equal(w.verify().ok,false);w.close();
});
