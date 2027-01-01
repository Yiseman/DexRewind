import {readFileSync,writeFileSync,renameSync,appendFileSync} from 'node:fs';
import {join} from 'node:path';
import {AgentWorkflowRunner,OmegaRuntime,ToolRegistry,defineWorkflow,inputStep,outputStep,tool,toolStep} from '@future-agi/omega-core';
import {World,APPS} from './engine.mjs';
export function workflow(){
  return defineWorkflow({
    id:'dexrewind-reconciliation',name:'DexRewind repair and continue',
    steps:[
      inputStep(),
      ...APPS.map(app=>toolStep('initial_'+app,'sync_'+app,{arguments:{}})),
      ...APPS.map(app=>toolStep('repair_'+app,'sync_'+app,{arguments:{}})),
      toolStep('verify','verify_state',{arguments:{}}),
      outputStep('final',{inputFrom:'nodes.verify.content'})
    ]
  }).workflow;
}
export async function run(dir, mode){
  const world=new World(join(dir,'world.db'));
  const registry=new ToolRegistry();
  for(const app of APPS) registry.register(tool({
    name:'sync_'+app,description:'Reconcile '+app+' against the most recent user goal, preserving conflicting human edits.',
    inputSchema:{},
    execute:async ()=>{
      const result=world.reconcile(app);
      appendFileSync(join(dir,'calls.jsonl'),JSON.stringify(result)+'\n');
      if(mode==='crash' && app==='tasks'){
        writeFileSync(join(dir,'ready'),'committed');
        await new Promise(()=>setInterval(()=>{},1000));
      }
      return result;
    }
  }));
  registry.register(tool({name:'verify_state',description:'Compare live state against latest intent',inputSchema:{},execute:async()=>world.verify()}));
  const runtime=new OmegaRuntime({tools:registry});
  const runner=new AgentWorkflowRunner({runtime,onEvent:(event)=>{
    if(event.kind==='workflow.checkpointed'){
      const dest=join(dir,'checkpoint.json');
      writeFileSync(dest+'.tmp',JSON.stringify({checkpoint:event.checkpoint,workflowRunId:event.workflowRunId}));
      renameSync(dest+'.tmp',dest);
      appendFileSync(join(dir,'checkpoints.jsonl'),JSON.stringify({phase:event.checkpoint.phase,superstep:event.checkpoint.superstep,next:event.checkpoint.nextNodeIds})+'\n');
    }
  }});
  try {
    const spec=workflow();
    const result=mode==='resume'?await (async()=>{
      const saved=JSON.parse(readFileSync(join(dir,'checkpoint.json'),'utf8'));
      return runner.resume(spec,{input:saved.checkpoint.state.input},{checkpoint:saved.checkpoint});
    })():await runner.run(spec,{input:{workspace:'sandbox'}});
    writeFileSync(join(dir,'result.json'),JSON.stringify(result,null,2));
    console.log('Omega run status:',result.status);
    if(result.status!=='succeeded') {
      console.error(JSON.stringify(result).slice(0,3000));process.exitCode=1;
    }
    return result;
  } finally { world.close() }
}
if(process.argv[2]) await run(process.argv[2],process.argv[3] || 'normal');
