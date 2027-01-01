import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {scriptedModel} from '@future-agi/omega-core/testing';
import {interpretIntent} from './planner.mjs';
const current={date:'2027-01-08',trailer:true,brand:'Studio X'};
test('Omega schema-constrained planner patches only specified fields',async()=>{
 const provider=scriptedModel({turns:[JSON.stringify({status:'revise',date:'2027-01-15',trailer:null,brand:null,explanation:'Change only date'})]});
 const p=await interpretIntent('Push to January 15, 2027; keep everything else.',current,provider);
 assert.deepEqual(p.goal,{...current,date:'2027-01-15'});
 assert.equal(provider.calls,1);assert.equal(provider.requests[0].tools?.length??0,0);
});
test('ambiguous request pauses with clarification; no state mutation',async()=>{
 const provider=scriptedModel({turns:[JSON.stringify({status:'clarify',date:null,trailer:null,brand:null,explanation:'Which Monday?'})]});
 const p=await interpretIntent('Move it to Monday',current,provider);
 assert.equal(p.kind,'clarify');assert.equal(p.message,'Which Monday?');
});
test('malformed date rejected even if schema permits a string',async()=>{
 const provider=scriptedModel({turns:[JSON.stringify({status:'revise',date:'2027-02-30',trailer:null,brand:null,explanation:'bad date'})]});
 await assert.rejects(interpretIntent('move date',current,provider),/invalid date/);
});
test('independent guard rejects model hallucinated date, unsupported action and contradictions',async()=>{
 const bad=()=>scriptedModel({turns:[JSON.stringify({status:'revise',date:'2027-01-15',trailer:null,brand:null,explanation:'model guessed'})]});
 for(const request of ['Move it to Friday','Send everyone an email'])assert.equal((await interpretIntent(request,current,bad())).kind,'clarify');
 const trailer=scriptedModel({turns:[JSON.stringify({status:'revise',date:null,trailer:false,brand:null,explanation:'model guessed'})]});
 assert.equal((await interpretIntent('Include the trailer and remove the trailer',current,trailer)).kind,'clarify');
});
