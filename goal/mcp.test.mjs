import {test} from 'node:test';import {strict as assert} from 'node:assert';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {makeApp} from './server.mjs';
test('standard MCP client discovers read and propose tools and cannot self-approve',async()=>{
 const {server}=makeApp();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const root='http://127.0.0.1:'+server.address().port;
 const client=new Client({name:'integration-test',version:'1.0.0'});
 const transport=new StdioClientTransport({command:process.execPath,args:['mcp.mjs'],env:{DEXREWIND_URL:root},stderr:'pipe'});
 try{
  await client.connect(transport);
  const tools=await client.listTools();
  assert.deepEqual(tools.tools.map(t=>t.name).sort(),['get_workspace_status','propose_revision','propose_undo']);
  const pre=await client.callTool({name:'get_workspace_status',arguments:{}});
  const x=JSON.parse(pre.content[0].text);assert.equal(x.latest.rev,2);
  const undo=await client.callTool({name:'propose_undo',arguments:{}});
  const plan=JSON.parse(undo.content[0].text);assert.equal(plan.status,'AWAITING_HUMAN_REVIEW');assert.equal(plan.id,undefined);
  const s=await (await fetch(root+'/api/state')).json();assert.equal(s.latest.rev,2);assert(s.pending.id);assert.equal(s.pending.kind,'undo');
  const confirmed=await fetch(root+'/api/apply',{method:'POST',headers:{'Content-Type':'application/json','X-DexRewind':'local'},body:JSON.stringify({id:s.pending.id})});assert.equal(confirmed.status,200);
  assert.equal((await confirmed.json()).result.ok,true);
 }finally{await client.close();await new Promise(r=>server.close(r))}
});
