// node tests/indirect_score.mjs <docs> [quiet]: the whole spoken path, as nl_command.heard() goes.
import {readFileSync} from 'node:fs';
const docs=process.argv[2], here=new URL('.',import.meta.url);
const {understand}=await import(docs+'/companion.js');
const {match}=await import(docs+'/voice_match.js');
const {guardedSpeech,speechGuard}=await import(docs+'/voice_safety.js');
const {read}=await import(docs+'/activity_split.js').catch(()=>import(docs+'/activity_plan.js'));
const sense=await import(docs+'/voice_sense.js').catch(()=>null);
const interpret=(t,d)=>speechGuard(t)==='meal'?{options:guardedSpeech([t]).choices}:understand(t,d);
function resolve(said){
  const r=readSaid(said);return !r.result&&sense?.elsewhere?.(said[0])?{}:r;
}
function readSaid(said){
  const g=guardedSpeech(said,match,interpret);if(g)return g;
  for(const t of said){const r=interpret(t);if(r.steps)return {result:r};}
  for(const t of said){const r=interpret(t);if(r.options)return {choices:r.options};}
  const m=match(said,interpret);
  return m?.result?m:sense?.sense(said[0])||m||{};
}
export function run(text){
  const many=read(text,{interpret,resolve});
  const r=many?.steps?{result:many}:many?{choices:[]}:resolve([text]);
  if(r.result?.steps)return {acts:r.result.steps.map(s=>s.kind)};
  return {offers:(r.choices??[]).map(o=>interpret(o).steps?.[0].kind??o),labels:r.choices??[]};
}
const rows=name=>readFileSync(new URL(name,here),'utf8').trim().split('\n').map(l=>l.split('\t'));
let acted=0,offered=0,wrong=0;const bad=[];
for(const [text,want] of rows(process.env.SET||'indirect_blind.tsv')){
  const ok=want.split(','),r=run(text);
  if(r.acts?.some(k=>ok.includes(k)))acted++;
  else if(r.offers?.some(k=>ok.includes(k)))offered++;
  else{if(r.acts)wrong++;bad.push(text+'  want '+want+'  got '+(r.acts?'ACT '+r.acts:'offer '+r.offers));}
}
console.log('indirect: '+(acted+offered)+'/'+rows(process.env.SET||'indirect_blind.tsv').length+' (acted '+acted+', offered '+offered+'), acted wrongly '+wrong);
for(const name of (process.env.TALK||'activity_chain_talk.tsv,indirect_talk.tsv').split(',')){
  const list=rows(name),starts=list.map(([t])=>[t,run(t).acts]).filter(x=>x[1]);
  console.log(name+': '+starts.length+' wrong starts of '+list.length+'  '+starts.map(x=>x[0]+'>'+x[1]).join(' | '));
}
if(process.argv[3]!=='quiet')console.log(bad.join('\n'));
