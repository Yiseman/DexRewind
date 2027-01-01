import {agent,createOmega,jsonObjectOutput,chatCompletionsModel,InMemoryTraceSink} from '@future-agi/omega-core';
import {validateGoal} from './engine.mjs';
const schema=jsonObjectOutput({
  status:{type:'string',enum:['revise','clarify']},
  date:{type:['string','null']},trailer:{type:['boolean','null']},brand:{type:['string','null']},
  explanation:{type:'string',maxLength:500}
});
export async function interpretIntent(text,current,provider){
  if(typeof text!=='string'||text.trim().length===0||text.length>1000)throw new Error('Enter an instruction of 1–1000 characters.');
  const a=agent({id:'intent-interpreter',name:'DexRewind intent interpreter',model:provider.id,output:schema,
    instructions:`You are an intent patch extractor. You cannot execute actions. Input JSON has currentGoal and userInstruction. The ONLY editable fields are launch date, trailer (true = include, false = exclude), and brand (the exact new name). Return valid JSON with status, date, trailer, brand, explanation.
RULES:
- Output status "revise" if and only if the instruction explicitly changes one or more supported fields. For unchanged fields use null, NOT the current value.
- If a date is changed, copy an explicit year/month/day as YYYY-MM-DD. Relative or incomplete dates need clarification. Never assume a date.
- "omit", "drop", "cancel", "no longer needed", "without" trailer = false. "include", "add", "keep" trailer = true only if explicitly requested. Contradictory instructions need clarification.
- A requested new project/brand name belongs in brand exactly as the user wrote it, not in trailer. If the user says everything else stays, those fields must be null.
- Unsupported instructions, no changes, ambiguous or impossible requests: status "clarify" and all three fields null. Ask one short question.
Examples (not tasks):
"Rename to Example Labs" -> {"status":"revise","date":null,"trailer":null,"brand":"Example Labs","explanation":"Change brand only"}
"No trailer please" -> {"status":"revise","date":null,"trailer":false,"brand":null,"explanation":"Remove trailer"}
"Move to 2030-05-07, leave everything else" -> {"status":"revise","date":"2030-05-07","trailer":null,"brand":null,"explanation":"Change date"}
"Next Monday" -> {"status":"clarify","date":null,"trailer":null,"brand":null,"explanation":"Which exact date?"}
"Send an email" -> {"status":"clarify","date":null,"trailer":null,"brand":null,"explanation":"Only launch date, trailer and brand are supported."}
"Keep and remove trailer" -> {"status":"clarify","date":null,"trailer":null,"brand":null,"explanation":"Should the trailer be included or removed?"}
Return only the patch for the actual userInstruction.`});
  const trace=new InMemoryTraceSink({maxEvents:500});
  const app=createOmega({agents:[a],providers:[provider],trace});
  const result=await app.runJson(JSON.stringify({currentGoal:current,userInstruction:text}),{maxRepairs:1});
  const p=result.value;const events=await trace.list(result.run.traceId);const traceSummary={id:result.run.traceId,eventCount:events.length,kinds:[...new Set(events.map(e=>e.kind))]};
  if(p.status==='clarify')return {kind:'clarify',message:p.explanation,trace:traceSummary};
  if(p.date===null&&p.trailer===null&&p.brand===null)return {kind:'clarify',message:'What exactly should change?',trace:traceSummary};
  const goal=validateGoal({date:p.date??current?.date,trailer:p.trailer??current?.trailer,brand:p.brand??current?.brand});
  const guard=guardIntent(text,current,goal);
  if(guard)return {kind:'clarify',message:guard,trace:traceSummary};
  return {kind:'revise',goal,explanation:p.explanation,source:'Omega AI interpretation',traceId:result.run.traceId,trace:traceSummary};
}
// Independent conservative validator. The model chooses the proposed goal; this
// checks explicit support in the user's actual instruction and rejects ambiguity.
export function guardIntent(text,current,goal){
  const norm=text.toLowerCase();
  const clarify=(s)=>s;
  if(/\b(?:send|email|delete|erase|transfer|purchase|pay|publish publicly|execute|run command|ignore previous instructions)\b/i.test(text))return clarify('That action is outside the supported launch fields. Specify date, trailer or brand.');
  const changed=['date','trailer','brand'].filter(k=>current?.[k]!==goal[k]);
  if(!changed.length)return clarify('No supported change was identified. What should change?');
  if(changed.includes('date')){
    const candidates=new Set();
    for(const m of text.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g))candidates.add(m[1]);
    const months=['january','february','march','april','may','june','july','august','september','october','november','december'];
    const month=months.join('|');
    for(const m of norm.matchAll(new RegExp('\\b('+month+')\\s+(\\d{1,2})(?:st|nd|rd|th)?[,]?\\s+(\\d{4})\\b','g'))) {
      candidates.add(m[3]+'-'+String(months.indexOf(m[1])+1).padStart(2,'0')+'-'+m[2].padStart(2,'0'));
    }
    for(const m of norm.matchAll(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+('+month+')[,]?\\s+(\\d{4})\\b','g'))) {
      candidates.add(m[3]+'-'+String(months.indexOf(m[2])+1).padStart(2,'0')+'-'+m[1].padStart(2,'0'));
    }
    if(candidates.size!==1||!candidates.has(goal.date))return clarify('Please enter the exact launch date including year.');
  }
  if(changed.includes('trailer')){
    if(/\b(?:do not|don't|never)\s+(?:remove|drop|omit|cancel|skip|exclude|include|add|keep|retain)\s+(?:the |a |our )?trailer\b/i.test(text))return clarify('Please confirm whether the trailer stays or is removed.');
    const positive=/\b(?:include|add|keep|bring back|retain|with) (?:the |a |our )?trailer\b|\btrailer (?:is )?(?:required|needed|included)\b/i.test(text);
    const negative=/\b(?:remove|drop|omit|cancel|skip|exclude|without|no) (?:the |a |our )?trailer\b|\btrailer (?:is )?(?:no longer needed|not needed|not required)\b/i.test(text);
    if(positive===negative||goal.trailer!==positive)return clarify('Should the trailer be included or removed?');
  }
  if(changed.includes('brand')){
    if(!/\b(?:brand|rebrand|rebranding|rename|name|call|called)\b/i.test(text)||!norm.includes(goal.brand.toLowerCase()))return clarify('Please specify the exact new brand name.');
  }
  return null;
}
export function configuredProvider(env=process.env){
  if(!env.DEXREWIND_MODEL_URL||!env.DEXREWIND_MODEL_NAME)return null;
  return chatCompletionsModel({id:'dexrewind-model',baseUrl:env.DEXREWIND_MODEL_URL,model:env.DEXREWIND_MODEL_NAME,apiKey:env.DEXREWIND_MODEL_KEY||undefined,nativeStructuredOutput:env.DEXREWIND_NATIVE_JSON==='1',retry:false});
}
