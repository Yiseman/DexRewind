// Export only a reviewed synthetic run; no implicit network calls.
import {readFileSync,statSync} from 'node:fs';
import {resolve} from 'node:path';
import {FutureAgiTraceExporter} from '../goal/node_modules/@future-agi/omega-core/dist/index.js';
const assert=(x,m)=>{if(!x)throw Error(m)};
export function parseTrace(raw){assert(Buffer.byteLength(raw)<=4*1024*1024,'Trace too large');const events=raw.trim().split('\n').filter(Boolean).map(l=>JSON.parse(l));assert(events.length>0&&events.length<=20000,'Invalid trace event count');for(const e of events)assert(typeof e.id==='string'&&typeof e.traceId==='string'&&typeof e.runId==='string'&&typeof e.kind==='string'&&Number.isFinite(Date.parse(e.timestamp))&&e.data&&typeof e.data==='object','Invalid SDK trace event');return events;}
export async function exportReviewedTrace(events,{apiKey,secretKey,fetchImpl}={}){
 assert(typeof apiKey==='string'&&apiKey.length>0&&typeof secretKey==='string'&&secretKey.length>0,'Set both Future AGI credentials securely in environment');
 const exporter=new FutureAgiTraceExporter({endpoint:'https://api.futureagi.com/tracer/v1/traces',projectName:'DexRewind-Hackathon',captureContent:false,apiKey,secretKey,...(fetchImpl?{fetch:fetchImpl}:{})});
 try{const response=await exporter.export(events);return {accepted:response.ok,status:response.status,events:events.length,traceIds:[...new Set(events.map(e=>e.traceId))]};}finally{exporter.close()}
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(import.meta.filename)){
 const [path,approval]=process.argv.slice(2);assert(path&&approval==='--send-reviewed-synthetic','Usage: node app/export-reviewed-trace.mjs TRACE.jsonl --send-reviewed-synthetic');assert(statSync(path).size<=4*1024*1024,'Trace too large');const events=parseTrace(readFileSync(path,'utf8'));try{console.log(JSON.stringify(await exportReviewedTrace(events,{apiKey:process.env.FI_API_KEY,secretKey:process.env.FI_SECRET_KEY}),null,2));}catch{console.error('Trace delivery failed. Check credentials, consent and connectivity. No secret values displayed.');process.exitCode=1;}
}
