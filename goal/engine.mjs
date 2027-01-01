import { DatabaseSync } from 'node:sqlite';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';

const fields = {
  'calendar.launch_date': null,
  'calendar.venue': 'Online',
  'calendar.organizer_note': '',
  'tasks.edit_deadline': null,
  'tasks.trailer_required': false,
  'tasks.human_note': '',
  'documents.release_copy': '',
  'documents.brand': 'Studio',
  'documents.human_note': ''
};
export const APPS = ['calendar','tasks','documents'];
export function validateGoal(g) {
  assert(g && typeof g === 'object');
  assert(typeof g.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g.date));
  const d = new Date(g.date+'T00:00:00Z');
  assert(Number.isFinite(+d) && d.toISOString().slice(0,10) === g.date, 'invalid date');
  assert(typeof g.trailer === 'boolean');
  assert(typeof g.brand === 'string' && g.brand.length > 0 && g.brand.length <= 80);
  return {date:g.date, trailer:g.trailer, brand:g.brand};
}
export function desired(g) {
  if(g===null)return Object.fromEntries(['calendar.launch_date','tasks.edit_deadline','tasks.trailer_required','documents.brand','documents.release_copy'].map(k=>[k,fields[k]]));
  const d = new Date(g.date+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()-2);
  return {
    'calendar.launch_date': g.date,
    'tasks.edit_deadline': d.toISOString().slice(0,10),
    'tasks.trailer_required': g.trailer,
    'documents.brand':g.brand,
    'documents.release_copy': g.brand + ' launches on ' + g.date + (g.trailer ? '; trailer included.' : '.'),
  };
}

const dependencies={
 'tasks.edit_deadline':['calendar.launch_date'],
 'documents.release_copy':['calendar.launch_date','tasks.trailer_required','documents.brand']
};
export class World {
  constructor(path) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL, version INTEGER NOT NULL, actor TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS intents (rev INTEGER PRIMARY KEY, goal TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS intent_meta (rev INTEGER PRIMARY KEY, head INTEGER NOT NULL, parent INTEGER NOT NULL, kind TEXT NOT NULL, source TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS effects (seq INTEGER PRIMARY KEY AUTOINCREMENT, rev INTEGER NOT NULL, key TEXT NOT NULL, prev TEXT NOT NULL, next TEXT NOT NULL, version INTEGER NOT NULL, actor TEXT NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS effect_version ON effects(key, version);`);
    const insert=this.db.prepare('INSERT OR IGNORE INTO state VALUES (?, ?, 0, ?)');
    this.tx(()=>{for (const [key,value] of Object.entries(fields)) insert.run(key,JSON.stringify(value),'baseline')});
  }
  tx(f) {
    this.db.exec('BEGIN IMMEDIATE');
    try {const r=f();this.db.exec('COMMIT');return r;} catch(e) {this.db.exec('ROLLBACK');throw e;}
  }
  close(){this.db.close()}
  latest(){
    const row=this.db.prepare('SELECT * FROM intents ORDER BY rev DESC LIMIT 1').get();
    if(!row)return {rev:0,goal:null,head:0,kind:'initial'};
    const meta=this.db.prepare('SELECT * FROM intent_meta WHERE rev=?').get(row.rev);
    return {rev:row.rev,goal:JSON.parse(row.goal),head:meta?.head??row.rev,kind:meta?.kind??'revise'};
  }
  record(g,kind,head,parent,source){
    const rev=this.db.prepare('SELECT COALESCE(MAX(rev),0)+1 AS rev FROM intents').get().rev;
    this.db.prepare('INSERT INTO intents VALUES (?,?)').run(rev,JSON.stringify(g));
    this.db.prepare('INSERT INTO intent_meta VALUES (?,?,?,?,?)').run(rev,head===null?rev:head,parent,kind,String(source).slice(0,500));
    return rev;
  }
  revise(g,source='structured instruction') {
    g=validateGoal(g);
    return this.tx(()=>this.record(g,'revise',null,this.latest().head,source));
  }
  undoTarget(){
    const {head}=this.latest();
    if(!head)throw new Error('There is no earlier AI instruction to undo.');
    const m=this.db.prepare('SELECT parent FROM intent_meta WHERE rev=?').get(head);
    const parent=m?.parent??head-1;
    const row=parent?this.db.prepare('SELECT goal FROM intents WHERE rev=?').get(parent):null;
    return {goal:row?JSON.parse(row.goal):null,head:parent};
  }
  undo(){
    return this.tx(()=>{const target=this.undoTarget();return this.record(target.goal,'undo',target.head,0,'Undo last AI instruction')});
  }
  token(){
    const state=this.db.prepare('SELECT key,version FROM state ORDER BY key').all();
    return createHash('sha256').update(JSON.stringify([this.latest().rev,state])).digest('hex');
  }
  plan(g){
    if(g!==null)g=validateGoal(g);
    const targets=desired(g), projected=this.snapshot(), changes=[], preserved=[], conflicts=[];
    for(const [key,target] of Object.entries(targets)){
      const live=this.get(key);
      if(JSON.stringify(live.value)===JSON.stringify(target)){preserved.push({key,value:live.value,reason:'already correct'});continue}
      if(live.actor==='human'){conflicts.push({key,current:live.value,wanted:target,reason:'newer human change'});continue}
      const blocked=(dependencies[key]||[]).filter(dep=>JSON.stringify(projected[dep])!==JSON.stringify(targets[dep]));
      if(blocked.length){conflicts.push({key,current:live.value,wanted:target,reason:'unmet dependency',blocked});continue}
      changes.push({key,before:live.value,after:target});projected[key]=target;
    }
    for(const [key,value] of Object.entries(projected))if(!Object.hasOwn(targets,key))preserved.push({key,value,reason:'outside AI-owned goal'});
    return {goal:g,changes,preserved,conflicts,token:this.token()};
  }
  previewUndo(){return {...this.plan(this.undoTarget().goal),kind:'undo'}}
  commitPreview({token,kind,goal,source}){
    return this.tx(()=>{
      if(this.token()!==token)throw new Error('The workspace changed. Preview again before applying.');
      if(kind==='undo'){
        const t=this.undoTarget();
        return this.record(t.goal,'undo',t.head,0,'Undo last AI instruction');
      }
      const g=validateGoal(goal);
      return this.record(g,'revise',null,this.latest().head,source||'structured instruction');
    });
  }
  intentHistory(){
    return this.db.prepare('SELECT i.rev,i.goal,m.kind,m.source,m.head FROM intents i LEFT JOIN intent_meta m ON i.rev=m.rev ORDER BY i.rev DESC').all().map(r=>({...r,goal:JSON.parse(r.goal)}));
  }
  get(key) {
    const row=this.db.prepare('SELECT * FROM state WHERE key=?').get(key);
    assert(row,'unknown field: '+key);return {...row,value:JSON.parse(row.value)};
  }
  write(key,value,actor,rev) {
    const current=this.get(key);
    const next=JSON.stringify(value);
    if(JSON.stringify(current.value)===next) return false;
    const version=current.version+1;
    const result=this.db.prepare('UPDATE state SET value=?,version=?,actor=? WHERE key=? AND version=?').run(next,version,actor,key,current.version);
    assert.equal(result.changes,1,'concurrent version mismatch');
    this.db.prepare('INSERT INTO effects(rev,key,prev,next,version,actor) VALUES (?,?,?,?,?,?)').run(rev,key,JSON.stringify(current.value),next,version,actor);
    return true;
  }
  human(key,value){
    assert(Object.hasOwn(fields,key), 'unknown field');
    return this.tx(()=>this.write(key,value,'human',this.latest().rev));
  }
  snapshot(){return Object.fromEntries(this.db.prepare('SELECT key,value FROM state ORDER BY key').all().map(x=>[x.key,JSON.parse(x.value)]))}
  history(){return this.db.prepare('SELECT * FROM effects ORDER BY seq').all().map(r=>({...r,prev:JSON.parse(r.prev),next:JSON.parse(r.next)}))}
  reconcile(app) {
    assert(APPS.includes(app));
    return this.tx(()=>{
      const {rev,goal}=this.latest();
      let changed=[],kept=[],conflicts=[];
      const targets=desired(goal);
      for(const [key,target] of Object.entries(targets)) {
        if(!key.startsWith(app+'.')) continue;
        const live=this.get(key);
        if(JSON.stringify(live.value)===JSON.stringify(target)){kept.push(key);continue}
        if(live.actor==='human') {conflicts.push({key,current:live.value,wanted:target,reason:'newer human change'});continue}
        const blocked=(dependencies[key]||[]).filter(dep=>JSON.stringify(this.get(dep).value)!==JSON.stringify(targets[dep]));
        if(blocked.length){conflicts.push({key,current:live.value,wanted:target,reason:'unmet dependency',blocked});continue}
        if(this.write(key,target,'agent',rev)) changed.push(key);
      }
      return {app,rev,changed,kept,conflicts};
    });
  }
  verify(){
    const {rev,goal}=this.latest(), target=desired(goal), mismatch=[];
    for(const [k,v] of Object.entries(target)){const live=this.get(k);if(JSON.stringify(v)!==JSON.stringify(live.value))mismatch.push({key:k,wanted:v,actual:live.value,actor:live.actor})}
    return {rev,ok:mismatch.length===0,mismatch,snapshot:this.snapshot()};
  }
}
