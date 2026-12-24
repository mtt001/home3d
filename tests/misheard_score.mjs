// node tests/misheard_score.mjs <docs> [quiet]: heard words → what runs (buttons counted apart).
import {readFileSync} from 'node:fs';
const docs=process.argv[2];
const {understand}=await import(docs+'/companion.js');
const {match}=await import(docs+'/voice_match.js');
const {guardedSpeech,speechGuard}=await import(docs+'/voice_safety.js');
const interpret=(t,d)=>speechGuard(t)==='meal'?{options:guardedSpeech([t]).choices}:understand(t,d);
const D=['M','S','B','B'];
const token=s=>s.kind+(s.dog!=null&&s.kind!=='walk'?':'+D[s.dog]:'');
function resolve(t){
  const g=guardedSpeech([t],match,interpret);if(g)return g;
  const r=interpret(t);if(r.steps)return {result:r};
  return match([t],interpret)||{};
}
// A dog act with nobody named means both dogs, or asks: either is right.
const fits=(steps,want)=>steps.map(token).join(' ').replace(/:B\b/g,'')===want.replace(/:B\b/g,'');
let acted=0,offered=0,wrong=0;const bad=[];
const rows=readFileSync(new URL('misheard_blind.tsv',import.meta.url),'utf8').trim().split('\n').map(l=>l.split('\t'));
for(const [text,want] of rows){
  const r=resolve(text),steps=r.result?.steps;
  if(steps&&fits(steps,want))acted++;
  else if(!steps&&(r.choices??[]).some(c=>{const s=interpret(c).steps;return s&&fits(s,want);}))offered++;
  else{if(steps)wrong++;bad.push(text+'  want '+want+'  got '+(steps?'ACT '+steps.map(token):'offer '+(r.choices??'')));}
}
console.log('misheard: '+(acted+offered)+'/'+rows.length+' (acted '+acted+', offered '+offered+'), acted wrongly '+wrong);
if(process.argv[3]!=='quiet')console.log(bad.join('\n'));
