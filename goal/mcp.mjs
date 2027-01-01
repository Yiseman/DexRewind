// Portable MCP proposal-only client for the local DexRewind sandbox.
// No filesystem access, shell tool, credential access or apply/commit tool.
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod';
const base=new URL(process.env.DEXREWIND_URL||'http://127.0.0.1:8765');
if(base.protocol!=='http:'||!['127.0.0.1','localhost'].includes(base.hostname)||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw new Error('DexRewind MCP must target a local sandbox HTTP origin.');
async function call(path,data){
 const r=await fetch(new URL('/api/'+path,base),data===undefined?{signal:AbortSignal.timeout(15000)}:{method:'POST',headers:{'Content-Type':'application/json','X-DexRewind':'local'},body:JSON.stringify(data),signal:AbortSignal.timeout(30000)});
 const x=await r.json();if(!r.ok)throw new Error(x.error||'Local service request failed');return x;
}
const result=x=>({content:[{type:'text',text:JSON.stringify(x)}]});
const wrap=fn=>async args=>{try{return result(await fn(args))}catch(e){return {isError:true,...result({error:String(e.message||e)})}}};
const server=new McpServer({name:'DexRewind',version:'0.3.0'});
server.registerTool('get_workspace_status',{description:'Read the simulated workspace, latest intent, and verification. Use before proposing a change. No real accounts are connected.',inputSchema:{},annotations:{readOnlyHint:true,openWorldHint:false}},wrap(async()=>{
 const x=await call('state');return {latest:x.latest,verified:x.verified,modelEnabled:x.modelEnabled,busy:x.busy,humanApprovalRequired:true};
}));
server.registerTool('propose_undo',{description:'Preview undo of the latest AI instruction; it does not execute. Open the DexRewind dashboard for human review and confirmation.',inputSchema:{},annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}},wrap(async()=>{
 const {id,token,...p}=await call('preview',{kind:'undo'});return {...p,status:'AWAITING_HUMAN_REVIEW',instruction:'Review and confirm in the local DexRewind dashboard. Never claim the undo has happened.'};
}));
server.registerTool('propose_revision',{description:'Propose a new structured launch instruction to the sandbox. Preserves human edits; requires human review in DexRewind. Only ISO date, trailer choice and brand are in scope.',inputSchema:{date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),trailer:z.boolean(),brand:z.string().min(1).max(80)},annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}},wrap(async(goal)=>{
 const {id,token,...p}=await call('preview',{kind:'revise',goal});return {...p,status:'AWAITING_HUMAN_REVIEW',instruction:'Show the proposed changes to the user. They must confirm in DexRewind.'};
}));
await server.connect(new StdioServerTransport());
