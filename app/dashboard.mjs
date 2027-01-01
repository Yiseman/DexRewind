import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {openStore} from './store.mjs';
import {makeApp} from '../goal/server.mjs';
import {installation} from './scope.mjs';
import {makeConnectorWizard} from './connectors.mjs';
export async function serve(store,{goalDir=mkdtempSync(join(tmpdir(),'dexrewind-goal-')),base=installation}={}){
 const connector=makeConnectorWizard(base);
 const goal=makeApp({dir:goalDir});goal.server.listen(0,'127.0.0.1');await once(goal.server,'listening');
 const goalOrigin='http://127.0.0.1:'+goal.server.address().port;
 const secret=randomBytes(32).toString('hex');const doc=readFileSync(join(import.meta.dirname,'index.html'),'utf8').replaceAll('NONCE_VALUE',secret);
 const server=createServer(async(req,res)=>{
  const reply=(code,body,html=false)=>{res.writeHead(code,{'Cache-Control':'no-store','Content-Type':html?'text/html; charset=utf-8':'application/json','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':`default-src 'none'; style-src 'nonce-${secret}'; script-src 'nonce-${secret}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`});res.end(html?body:JSON.stringify(body))};
  try{
   const authority='127.0.0.1:'+server.address().port,origin='http://'+authority; if(![authority,'localhost:'+server.address().port].includes(req.headers.host))return reply(403,{status:'forbidden'});
   if(req.method==='GET'&&req.url==='/')return reply(200,doc,true);
   const browser=req.headers.origin===origin&&req.headers['x-dexrewind']===secret;
   const mcp=!req.headers.origin&&req.headers['x-dexrewind']==='local';
   // MCP can inspect/propose, never commit through this gateway. Local OS processes are trusted.
   if(req.method==='GET'&&req.url==='/api/state'&&!req.headers.origin){const r=await fetch(goalOrigin+req.url);return reply(r.status,await r.json())}
   if(req.method!=='POST'||req.headers['content-type']!=='application/json'||!(browser||(mcp&&req.url==='/api/preview')))return reply(403,{status:'forbidden'});
   let body='';for await(const chunk of req){body+=chunk;if(body.length>10000)return reply(413,{status:'oversize'})}
   const data=JSON.parse(body||'{}');
   if(req.url==='/connector/status'&&browser){const result=connector.status(data.host);const seen=store.status().groups.find(g=>g.host===data.host&&['ready','historical','restored'].includes(g.state));return reply(200,{...result,observed:seen?{turn:seen.id,time:seen.t}:null})}
   if(req.url==='/connector/preview'&&browser)return reply(200,connector.preview(data.host));
   if(req.url==='/connector/confirm'&&browser)return reply(200,connector.confirm(data.id,data.approved));
   if(req.url==='/connector/cancel'&&browser)return reply(200,connector.cancel());
   if(req.url==='/files/status')return reply(200,store.status());
   if(req.url==='/project/status')return reply(200,store.status().project);
   if(req.url==='/project/select')return reply(200,store.selectFeature(data.id,data.label));
   if(req.url==='/project/preview')return reply(200,store.previewFeature(data.id));
   if(req.url==='/project/confirm')return reply(200,store.confirm(data.id));
   if(req.url==='/project/cancel')return reply(200,store.cancel(data.id));
   if(req.url==='/files/preview')return reply(200,store.preview(data.group));
   if(req.url==='/files/cancel')return reply(200,store.cancel(data.id));
   if(req.url==='/files/confirm')return reply(200,store.confirm(data.id));
   if(req.url==='/goal/status'){const r=await fetch(goalOrigin+'/api/state');const state=await r.json();const calls=join(goalDir,'calls.jsonl'),checkpoints=join(goalDir,'checkpoints.jsonl');const tail=p=>existsSync(p)?readFileSync(p,'utf8').trim().split('\n').slice(-30).filter(Boolean).map(l=>JSON.parse(l)):[];return reply(200,{...state,trace:tail(calls),checkpoints:tail(checkpoints)})}
   if(['/api/preview','/api/apply','/api/cancel','/api/human','/api/reconcile'].includes(req.url)){
    const r=await fetch(goalOrigin+req.url,{method:'POST',headers:{'Content-Type':'application/json','X-DexRewind':'local'},body:JSON.stringify(data),signal:AbortSignal.timeout(90000)});return reply(r.status,await r.json());
   }
   return reply(404,{status:'unknown'});
  }catch(e){return reply(400,{status:'unavailable',error:String(e.message||e).slice(0,300)})}
 });
 server.on('close',()=>{goal.server.close();store.close()});return server;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const server=await serve(openStore());server.listen(Number(process.env.PORT)||8765,'127.0.0.1',()=>console.log('DexRewind 0.7: http://127.0.0.1:'+server.address().port+'/'));
}
