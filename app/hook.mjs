import {openStore} from './store.mjs';
// Synchronous, observe only. Never grant permissions, rewrite tool arguments or print the input.
const [host,phase]=process.argv.slice(2);
let store;
try{
 const chunks=[];let size=0;
 for await(const part of process.stdin){
  size+=part.length;
  if(size>1048576)throw Error();
  chunks.push(part)
 }
 const event=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 store=openStore();
 const result=store.receive(host,phase,event);
 if(!['pending','captured','duplicate'].includes(result))
  console.log(JSON.stringify({systemMessage:'DexRewind skipped capture ('+result+'). No new undo is available for this call.'}));
}catch{console.log(JSON.stringify({systemMessage:'DexRewind could not verify this event. No capture claimed.'}))}
finally{store?.close()}
