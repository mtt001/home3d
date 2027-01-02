// The sentence of a chain: cut it at its joints and read each piece (activity_plan.js runs them).
import {negated,suggest,finished} from './nl_grammar.js';
import {speechGuard} from './voice_safety.js';
import {joinTime,mixed,hasTime} from './nl_timed.js';

export const MAX=5;
const NAMES=['瑪吉','莎拉','兩隻狗'];
// Stories, other people, other days and questions start nothing new.
const STORY=/昨|剛剛|剛才|上次|上禮拜|聽說|朋友|同事|醫生|老師|他們(?:說|吃|都|就)|[他她](?:說|跟我)|如果|要不要|你覺得|值得|明天|明早|下次|等一下|忘記|比較好|[嗎呢沒][?？。\s]*$/;
const WHAT='碗盤|碗|盤子|餐具|水|咖啡|果汁|牛奶|電視|早餐|午餐|晚餐|飯|書|報紙|花|牙|腳|毛|狗|球|太極拳|太極|瑜伽|瑜珈|八段錦|運動|體操|音樂|菜|電腦|平板';
const AFTER='了?(?:之?後)?';
const CUTS=[
  [/([打看洗喝吃做聽玩澆刷寫煮讀])([^|，,、]{1,4}?)\1(?:完|好)了?/g,'$1$2|'],
  [/((?:牠們|她們|它們|兩隻狗?|瑪吉|莎拉|狗狗?)(?:先)?(?:(?:回來|過來)?集合|回來|過來))(?!集合|[\s|，,、。了啊喔吧囉呀啦]|$)/g,'$1|'],
  // 「太極打完」「碗洗好」 and 「散步完」: the activity, then a joint.
  [RegExp('(太極拳?|八段錦|瑜[伽珈]|咖啡|果汁|電視|玩球|丟球)(?:打|做|喝|看)?完'+AFTER,'g'),'$1|'],
  [RegExp('(散步|遛狗|運動|健身|超慢跑|伸展)完'+AFTER,'g'),'$1|'],
  // 「吃完飯」 is his own meal: 「吃飯」 alone would feed the dogs.
  [/(?<![牠們狗吉拉]|瑪吉先|莎拉先)(?:自己|主人|他|我)?吃[完飽]了?飯(?:之?後)?/g,'主人吃飯|'],
  // 「洗完碗」「喝完水」「吃飽飯後」 → 洗碗｜喝水｜吃飯｜
  [RegExp('([洗喝看吃泡煮做打練聽澆刷玩梳擦餵讀遛用])(?:完|好|飽)了?('+WHAT+')?(?:之?後)?','g'),'$1$2|'],
  [/(散步|遛狗|走走)\|?[\s，,]*(?:然後|之後)?(?:回來|回家|回到了?家)(?:以後|之後|後)?/g,'$1|'],
  [/然後|接著|之後|以後|順便|最後|(?<![一不])(?<!(?:停止|停下)(?=再抱))再(?!一次|來一次|見|說|看一次|做一次|示範|也)|就(?=去)|[，,、；;。！!\n|]+|\b(?:and )?then\b/g,'|'],
  [/(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g,'|']
];
const FILLER=/^(?:嗯+|好|好的|好了|拜託|謝謝|那個|那|欸|喂|幫我|麻煩你?|了|啊|喔)*$/;

/** The sentence cut into what may be separate steps. */
export function split(text){
  let s=joinTime(text.normalize('NFKC').trim());
  for(const [re,to] of CUTS)s=s.replace(re,to);
  const out=[];
  let called='';
  for(const raw of s.split('|')){
    const part=raw.trim().replace(/^(?:然後|先(?!生))+/,'').replace(/(?<=.)先$/,'');
    if(FILLER.test(part))continue;
    if(/^(?:瑪吉|莎拉)$/.test(part)){called+=part;continue;}   // 「瑪吉，過來」
    if(part.length===1&&out.at(-1)?.includes(part))continue;   // 「煮飯，煮完…」: the same 煮
    out.push(called+part);called='';
  }
  if(called)out.push(called);
  return out;
}

// 牠們, 牠, 自己, 他: who is meant, from the step before.
function subjectOf(clause,dog){
  return clause.replace(/牠們|她們|它們|他們/g,'兩隻狗').replace(/[牠她它]/g,NAMES[dog??2])
    .replace(/^(?:他|自己)(?=.)/,'主人').replace(/(?<=主人|我)自己/,'');
}

// Said in one breath (「換睡衣刷牙睡覺」): a piece that is no command but is nothing but whole
// commands end to end. The longest first; anything left over and it stays as it was said.
function unglue(part,interpret){
  if(part.length<4||part.length>24||interpret(part).steps)return [part];
  // 「給瑪吉玩」 is the end of a command, never one by itself.
  const one=s=>!/^[給讓把跟和]/.test(s)&&interpret(s).steps?.length===1,memo=new Map();
  // 「停止健身三點泡茶」「關燈三點泡茶」: one command, then a request with a time.
  if(hasTime(part)){
    for(let i=2;i<part.length-2;i++){
      const head=part.slice(0,i),tail=part.slice(i),word=tail.match(/^(?:停止|停下來?|暫停)/)?.[0];
      // 「健身停止三點泡茶」: a workout ends. After any other act the stop word cancels the booking.
      if(hasTime(head)||!one(head)||word&&interpret(head+word).steps?.[0].kind==='rest')continue;
      const later=interpret(tail).steps;
      if(later?.every(x=>x.kind==='timed'&&!x.fail))return [head,tail];
    }
    return [part];
  }
  // 「睡覺停止看電視」: the stop word belongs to what follows it. 「停止洗碗瑪吉過來」: so does her name,
  // the washing up being his own; 「停止摸瑪吉過來」 is about her.
  const early=s=>{
    const act=s.match(/^(.+?)(?:停止|停下來?|暫停|取消)$/)?.[1],his=s.match(/^.*(?:停止|暫停|取消|結束)(.+?)(?:瑪吉|莎拉|兩隻狗|狗狗?)$/)?.[1];
    return !!act&&one(act)&&interpret(s).steps?.[0].kind!=='rest'||!!his&&one(his)&&interpret(his).steps[0].dog==null;
  };
  const cut=at=>{
    if(at===part.length)return [];
    if(memo.has(at))return memo.get(at);
    let found=null;
    for(let end=Math.min(part.length,at+10);end>=at+2&&!found;end--){
      const rest=one(part.slice(at,end))&&!(end<part.length&&early(part.slice(at,end)))&&cut(end);
      if(rest)found=[part.slice(at,end),...rest];
    }
    memo.set(at,found);
    return found;
  };
  const found=cut(0);
  if(!found)return [part];
  // 「瑪吉起床」 is not 「瑪吉過來」 and then he gets up: his own act said to a dog stays refused.
  if(/^(?:瑪吉|莎拉)$/.test(found[0])&&/不適用於狗狗/.test(interpret(found[0]+found[1]).error))return [part];
  // 「開冰箱拿牛奶」 says one thing twice.
  const what=s=>interpret(s).steps.map(x=>x.kind+x.dog).join();
  return found.filter((s,i)=>!i||what(s)!==what(found[i-1]));
}

/**
 * text → {steps} for a chain ({unclear} steps carry their own buttons), {error}, or null when this
 * is one command and the usual path should take it. interpret(text,dog) and resolve([text]) are
 * the command module's own readers: no step is ever guessed here.
 */
export function read(text,{interpret,resolve}){
  if(text.length>80||STORY.test(text)||negated(text)||finished(text)||speechGuard(text)==='other')return null;
  const parts=split(text).flatMap(part=>unglue(part,interpret));
  if(parts.length<2)return null;
  const steps=[];
  let dog,clear=0;
  for(const part of parts){
    const clause=subjectOf(part,dog);
    let result=interpret(clause,dog),near;
    if(!result.steps){
      const heard=resolve([clause]);
      near=result.options??heard.choices;
      result=heard.result??result;
    }
    if(result.steps){
      clear++;
      for(const step of result.steps){
        // Coming home already wipes their paws (dog_care.js): never twice.
        if(step.kind==='wipe'&&steps.at(-1)?.kind==='walk'){steps.at(-1).label='全家出門散步・回家擦腳';continue;}
        if(step.kind==='call'&&steps.at(-1)?.kind==='call'&&steps.at(-1).dog===step.dog)continue;   // 過來集合
        steps.push({...step});
        dog=step.dog??dog;
      }
    }else{
      const options=result.ask?NAMES.map(n=>n+clause):near?.length?near:suggest(clause);
      steps.push({unclear:true,label:'「'+part+'」是什麼？',options:options.slice(0,3),dog});
    }
  }
  if(!clear||steps.length-clear>clear)return null;
  if(steps.length>MAX)return {error:'一次最多五步，請分兩次說'};
  return mixed(steps)??{steps};
}

