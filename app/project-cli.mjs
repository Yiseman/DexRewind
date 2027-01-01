import {openStore} from './store.mjs';
const [verb,id,...label]=process.argv.slice(2);
const s=openStore();
try{
 if(verb==='select') console.log(JSON.stringify(s.selectFeature(id,label.join(' ')||id),null,2));
 else if(verb==='status') console.log(JSON.stringify(s.status(),null,2));
 else console.log('Usage: npm run feature -- select <feature-id> <label> | status. Use the local dashboard to preview and confirm rewind.');
}finally{s.close()}
