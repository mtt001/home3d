// Speech hears sounds, not spelling: 「瑪吉」 comes back as 「麻吉」「馬機」. When a phrase
// does not parse as written, compare how it sounds with the commands we know (owner 12/22).
import {speechGuard,guardedSpeech,SORRY} from './voice_safety.js';
import {intent} from './voice_intent.js';
import {need} from './voice_needs.js';
import {SOUNDS} from './voice_sounds.js';
import {isQuestion,HUG_SLEEP,finished,dropWipeDone,negated} from './nl_grammar.js';
import {hasTime} from './nl_timed.js';

const sound=new Map();
for(const group of SOUNDS.split(' ')){
  const [,s,chars]=group.match(/^([a-z]+)(.*)$/);
  for(const c of chars)sound.set(c,s);
}
export const syllables=text=>Array.from(text,c=>sound.get(c)||c);

const names=[['瑪吉'],['莎拉'],['瑪吉莎拉'],['莎拉瑪吉','瑪吉莎拉'],['瑪吉和莎拉','瑪吉莎拉'],['兩隻狗'],['兩隻狗狗','兩隻狗'],['狗狗','兩隻狗'],['小狗狗','兩隻狗']];
// [what is said, what it means]. Everything on the right parses as written.
const dogActs=[['過來'],['來','過來'],['叫過來'],['來這裡'],['過來這裡','過來'],['過來這邊','過來'],['來我這裡','過來'],['回來','過來'],
  ['坐下'],['坐好'],['坐','坐下'],['坐下來','坐下'],['來坐下','坐下'],['趴下'],['趴好'],['趴','趴下'],['趴下來','趴下'],['躺下'],
  ['轉圈'],['轉圈圈'],['轉一圈'],['轉個圈'],['蹦蹦轉一圈'],['蹦蹦轉圈圈'],['叫','叫一聲'],['叫一聲'],['叫兩聲'],['汪汪','叫一聲'],
  ['摸摸頭'],['摸摸'],['摸頭','摸摸頭'],['上沙發'],['去沙發'],['跳上沙發'],['去沙發上','上沙發'],['到沙發上','上沙發'],
  ['去玩玩'],['去玩','去玩玩'],['玩玩','去玩玩'],['去玩一玩','去玩玩'],['去跑跑','去玩玩'],['找球球'],['找球','找球球'],['去找球','找球球'],['去找球球','找球球'],['找玩具','找球球'],['去找玩具','找球球'],
  ['丟球'],['丟球球','丟球'],['抱起','抱起'],['抱起來','抱起'],['放下'],['放下來','放下'],['抱著坐沙發'],['梳毛'],['擦腳'],['吹毛'],['吹毛毛','吹毛'],['洗澡'],['撿球球','撿球'],['玩球'],['撿球'],['去撿球'],['玩丟球','丟球'],['拋球','丟球'],['吃飯'],['開飯'],['餵飯'],
  ...['廚房','臥室','房間','客廳','餐廳','和室','走道','浴室','廁所','陽台','後陽台'].flatMap(r=>[['去'+r],['到'+r,'去'+r]])];
const homeActs=['看電視','去看電視','主人看電視','主人去看電視','開始健身','開始運動','停止健身','停止運動','做運動','去做運動','去運動','做健身','泡咖啡','去泡咖啡','手沖咖啡','洗碗','去洗碗','澆花','去澆花','睡覺','去睡覺','主人睡覺','用電腦','去用電腦','主人用電腦','煮飯','去煮飯','開冰箱','去開冰箱','拿牛奶','喝牛奶','做菜','炒菜','主人煮飯','主人吃飯','主人去吃飯','吃早餐','去吃早餐','吃麵','去吃麵','吃水果','去吃水果','吃晚餐','去吃晚餐','刷牙','去刷牙','主人刷牙','伸展','拉筋',
  '看主人','看瑪吉','看莎拉','看全家','看客廳','看廚房','看窗邊','自動鏡頭',
  '開電視','關電視','開燈','打開燈','關燈','打開電視','關掉電視','關閉電視','拉開窗簾','打開窗簾','拉上窗簾','關上窗簾','燈調暗','燈調亮','散步','去散步','出門散步','大家去散步','遛狗','一起看窗外','今天做什麼運動'].map(a=>[a]);
export const phrases=[...names,...dogActs,...homeActs];

const prepare=([said,means=said])=>({said,means,s:syllables(said)});
const NAMES=[{said:'',means:'',s:[]},...names.map(prepare)], DOG=dogActs.map(prepare), HOME=homeActs.map(prepare);
const LONG=[...names,...dogActs,...homeActs].map(prepare).filter(p=>p.s.length>1).sort((a,b)=>b.s.length-a.s.length);
const acts=[...new Set([...dogActs,...homeActs].map(a=>a[0]).filter(a=>a.length>1))].sort((a,b)=>b.length-a.length).join('|');
const JOIN=new RegExp('('+acts+')(?=(?:瑪吉|莎拉|兩隻狗|'+acts+'))','g');
// Words that carry a command, to be spelled our way when the recogniser wrote another of the same sound.
const WORDS=('開燈 關燈 電燈 電視 窗簾 窗戶 開窗 關窗 喝水 咖啡 音樂 電話 冰箱 鮮奶 牛奶 刷牙 睡覺 洗碗 澆花 看書 運動 八段錦 太極 瑜伽 伸展 拉筋 '+
  '抱起 放下 窗外 梳毛 擦腳 吹毛 洗澡 毛毛 轉圈 坐好 找球 丟球 撿球 遛狗 開飯 下廚 陽台 睡衣 鏡頭 做飯 調暗 調亮 開窗戶 關窗戶 平板 電腦 煮飯 摸摸 趴下 坐下 下來 休息 蹲下 站起來 客廳 廚房 鳥瞰 吃飯 打開 關掉').split(' ').map(w=>[w,null]);
const FILLER=/嗯|就是|可不可以|好不好|能不能|好嗎|可以|拜託|麻煩|幫我|幫忙|現在|馬上|趕快|趕緊|快點|快|一下|你們|你|給我|乖|[喂嘿欸誒吧啊喔哦啦囉呢嗎嘛呀了]/g;
const REFUSAL=/不|別|沒|勿|don.?t/i;
const NEGATIVE=/不|別|沒|勿|停|取消|don.?t|stop/i;

const split=s=>{const [,a,b]=s.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw]?)(.*)$/)||[0,s,''];return [a,b];};
const loose=s=>s.replace(/^([zcs])h/,'$1').replace(/ng$/,'n').replace(/^n(?!$)/,'l').replace(/^hu(?=.)/,'f').replace(/^r/,'l');
const pairs=new Map();
function apart(a,b){
  if(a===b)return 0;
  const key=a+' '+b;
  let d=pairs.get(key);
  if(d===undefined){
    d=1;
    if(/^[a-z]+$/.test(a+b)){
      if(loose(a)===loose(b))d=.25;
      else{const [x,y]=split(a),[z,w]=split(b);if(x===z||y===w)d=.6;}
    }
    pairs.set(key,d);
  }
  return d;
}
function distance(a,b){
  let row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    const next=[i];
    for(let j=1;j<=b.length;j++)next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+apart(a[i-1],b[j-1]));
    row=next;
  }
  return row[b.length];
}
// A command may sound a little off, but a whole syllable may be wrong only in the
// dog's name: 「過去」 must not become 「過來」, nor 「下沙發」 「上沙發」.
const allowed=n=>n<2?.3:n<5?Math.min(.9,.3*n):1.3;

function candidates(clause){
  const h=syllables(clause), found=new Map();
  const offer=(name,act,cost,ok)=>{
    const text=name+act, old=found.get(text);
    if(!old||cost<old.cost)found.set(text,{text,cost,ok:ok||old?.ok});
  };
  for(const name of NAMES){
    for(let k=name.s.length?1:0;k<=(name.s.length?Math.min(h.length-1,name.s.length+1):0);k++){
      const a=distance(h.slice(0,k),name.s);
      if(a>Math.max(1,name.s.length*.4))continue;
      const rest=h.slice(k);
      for(const act of DOG){
        if(Math.abs(rest.length-act.s.length)>2)continue;
        const b=distance(rest,act.s);
        const limit=name.s.length&&a<.6||act.s.length>4?allowed(act.s.length):act.s.length<2?-1:.3;
        offer(name.means,act.means,a+b,b<=limit);
      }
    }
  }
  for(const act of HOME)if(Math.abs(h.length-act.s.length)<3){
    const b=distance(h,act.s);offer('',act.means,b,b<=allowed(act.s.length));
  }
  return [...found.values()].sort((a,b)=>a.cost-b.cost);
}

// Write every stretch that sounds exactly like a known phrase the way we spell it.
export function respell(text){
  const chars=Array.from(text), s=syllables(text);
  let out='';
  for(let i=0;i<chars.length;){
    const p=LONG.find(p=>p.s.every((x,j)=>x===s[i+j]));
    if(p){out+=p.said;i+=p.s.length;}else out+=chars[i++];
  }
  return out;
}

const names0=raw=>raw.normalize('NFKC').replace(/magg?ie|maggy/gi,'瑪吉').replace(/sarah?/gi,'莎拉').replace(/[\s。.!?、,，；;]+/g,'')
  .replace(/(瑪吉|莎拉|過來|下來|幫我|那個|停|飯)\1+/g,'$1').replace(/^(過來|下來|坐下|趴下)[啦啊喔]?(瑪吉|莎拉)\1/,'$2$1')
  .replace(/^拉(?=趴|坐|轉|躺)/,'莎拉').replace(/^吉(?=趴|坐|轉|躺)/,'瑪吉');   // the first syllable was lost
// Reported speech and completed motion.
const REPORTED=/聽到|聽見|昨[天晚]|剛[才剛]|已經|曾經|每次|(?<![小再你妳您])說(?!完)|[他她](?:叫|把|讓)|過來了$|正在|不是在|以前|下次|夢到|好像|^我的.+了$/;
let spelled;
export function reword(text){
  // 樂 has two readings; the table keeps only one.
  spelled||=[...WORDS.map(([w])=>({w,s:syllables(w).map(loose)})),{w:'音樂',s:['yin','yue']}].sort((a,b)=>b.s.length-a.s.length);
  const chars=Array.from(text), s=syllables(text).map(loose);
  let out='';
  for(let i=0;i<chars.length;){
    const p=spelled.find(p=>p.s.every((x,j)=>x===s[i+j]));
    if(p){out+=p.w;i+=p.s.length;}else out+=chars[i++];
  }
  return out;
}

// texts: what the recogniser heard, best guess first. understand(text) → {steps}|{error}.
// Returns {text,result} to run, or {choices:[…]} to offer.
export function match(texts,understand){
  if(/^(?:請|幫我)?[包飽](?:起來|起(?:瑪吉|莎拉)|(?:瑪吉|莎拉)起)/.test(texts[0].replace(/\s/g,'')))return {choices:[]};
  // Keep both actions before the voice intent pass reduces them to brushing.
  if(/^(?:該洗臉了|開始洗臉|洗把臉|先洗臉再刷牙|洗臉，刷牙)$/.test(texts[0])){
    const result=understand(texts[0]);
    if(result?.steps)return {text:texts[0],result};
  }
  if(finished(texts[0]))return {choices:[]};
  // 抱歉 sounds close to 抱起: an apology lifts nobody.
  if(SORRY.test(texts[0]))return {choices:[]};
  // With a time named, a guess starts nothing now; a report, refusal or question books nothing either.
  const clocked=hasTime(texts[0]);
  if(clocked&&(negated(texts[0])||isQuestion(texts[0])||/已經|了/.test(texts[0].replace(/[點点]半?了/g,''))))return {choices:[]};
  let choices=[];
  // Do not allow a fallback or a lower-ranked transcript to redirect a
  // named command to her companion or silently expand it to both dogs.
  let target, dimRequested=false, again=false;
  const attempt=t=>{
    const result=t&&understand(t);
    if(!result?.steps||clocked&&result.steps.some(s=>!['timed','time','camera'].includes(s.kind)))return null;
    // 「麻吉過來吃水果」 is said to the dog, not an order for his own snack.
    if(/過來再?(?:去)?吃/.test(t)&&result.steps.some(s=>['breakfast','noodles','fruit'].includes(s.kind)))return null;
    if(dimRequested&&result.steps.some(s=>s.kind==='on'||s.kind==='bright'))return null;
    if(target!=null&&result.steps.some(s=>s.dog!=null&&s.dog!==target))return null;
    // 「伸展拉筋」 names one thing twice: once, unless he asked for it again.
    const same=(a,b)=>b&&a.kind===b.kind&&a.dog===b.dog&&a.value===b.value&&a.room===b.room&&a.view===b.view;
    return {text:t,result:again?result:{...result,steps:result.steps.filter((s,i,all)=>!same(s,all[i-1]))}};
  };
  for(const transcript of texts){
    // Drop a reported wipe before intent matching can turn it back into a command.
    const raw=transcript.includes('臉')?dropWipeDone(transcript):transcript;
    again=/再|然後|接著/.test(raw);
    if(/嗎[?？。!！\s]*$/.test(raw)&&isQuestion(raw))continue;
    const named=names0(raw);
    // How things are, said as a whole: 「房間好暗」 「狗狗餓了」. Before the refusal check: 「看不到」.
    const wanted=need(respell(named));
    if(wanted?.say){const run=attempt(wanted.say);if(run)return run;}
    if(isQuestion(raw))continue;
    const spoken=respell(respell(named).replace(FILLER,''))
      .replace(/^(?:主人|爸爸)?(?:叫|讓|請|要)?(?=瑪吉|莎拉|兩隻狗|狗狗)/,'').replace(/(瑪吉|莎拉)(?:\1)+/g,'$1').replace(/^(摸摸頭?|餵飯?)(瑪吉莎拉|瑪吉|莎拉|兩隻狗)$/,'$2$1');
    // A name after 抱起 or 放下 is whom it is done to, not the start of another command.
    const text=HUG_SLEEP.test(spoken)?spoken:spoken.replace(JOIN,(m,act,at)=>
      /^[抱放]/.test(act)&&/^(?:瑪吉|莎拉|兩隻狗)/.test(spoken.slice(at+act.length))?act:act+'再');
    const maji=text.includes('瑪吉'),sara=text.includes('莎拉');
    if(target==null&&maji!==sara)target=maji?0:1;
    // Reported speech and completed motion must not reach phonetic
    // matching, even when the last two syllables sound like a recall.
    if(REPORTED.test(named))continue;
    // Meaning first, from the words as heard: spelling by sound may spoil them (洗完碗 → 洗碗碗), and a
    // 「再」 we put in ourselves may cut one thing in two (去沙發睡覺).
    // A recognised reason (e.g. low visibility) may contain 不. Never
    // strip a negative attached to the action itself.
    const request=named.replace(/^(?:看不清楚|(?:外面|外頭)?天氣不錯)(?=請|幫|快|去|出|帶|把|燈)/,'');
    const guard=speechGuard(request);
    if(target==null&&guard==='meal')return guardedSpeech([request]);
    if(guard==='dim')dimRequested=true;
    const heard=text.includes('再')&&!request.includes('再')?[request,text.replace(/再/g,'')]:[request];
    const other=reword(request);
    if(other!==request)heard.push(other);
    if(!REFUSAL.test(request))for(const t of heard){
      const clauses=t.split(/然後|接著|(?<!(?:停止|停下)(?=再抱))再(?=.)/).filter(Boolean);
      const says=clauses.map((c,i)=>{
        const name=i&&target!=null&&!/瑪吉|莎拉/.test(c)?['瑪吉','莎拉'][target]:'';
        return name&&intent(name+c).say||intent(c).say;
      });
      const said=says.length>1&&says.every(Boolean)?says.join('再'):says.length>1&&/鏡頭|看.*看|拍.*拍/.test(t)?null:intent(t).say, whole=said&&attempt(said);
      if(whole)return whole;
    }
    const direct=attempt(text);
    if(direct)return direct;
    if(NEGATIVE.test(text))continue;
    const meant=intent(text), said=meant.say&&attempt(meant.say);
    if(said)return said;
    const come=calls(text,attempt);
    if(come)return come;
    if(text.length>24)continue;
    const parts=[];
    let sure=true, near=[];
    for(const clause of text.split(/然後|接著|再/).filter(Boolean)){
      const list=candidates(clause), [best,second]=list;
      if(best?.ok&&(!second||second.cost-best.cost>=.3||same(best.text,second.text,understand)))parts.push(best.text);
      else{sure=false;near=list.filter(c=>c.cost<=1.6).slice(0,3).map(c=>c.text);break;}
    }
    if(sure&&parts.length){const guess=attempt(parts.join('再'));if(guess)return guess;}
    if(!choices.length)choices=(meant.near||[]).filter(attempt);
    if(!choices.length)choices=near.map(t=>[...parts,t].join('再')).filter(attempt);
  }
  // None of our phrasings: what the words add up to, run only when nothing is left over.
  for(const raw of texts){
    again=/再|然後|接著/.test(raw);
    const named=names0(raw);
    if(isQuestion(raw)&&!/人呢|看到/.test(raw))continue;
    if(REPORTED.test(named)&&/過來|聽|說|[他她]/.test(named))continue;
    for(const t of new Set([respell(named),reword(respell(named))])){
      const meant=need(t,true);
      if(!meant)continue;
      const run=meant.say&&attempt(meant.say);
      if(run)return run;
      if(meant.near)choices=[...new Set([...meant.near.filter(attempt),...choices])].slice(0,3);
    }
  }
  return {choices};
}
// Whatever else was heard, 「過來」 calls the dogs (owner 12/22): the one whose name
// comes closest just before it, or both. What follows runs too when it is understood.
function calls(text,attempt){
  const at=text.indexOf('過來');
  if(at<0||/過來過去|過來的?時候|過來[舔咬聞撲抓搶]|怕|小時候|看到/.test(text))return null;
  const before=syllables(text.slice(0,at)).slice(-4);
  let who='兩隻狗', least=1.01;
  for(const name of NAMES.slice(1))for(let k=name.s.length>2?3:1;k<=Math.min(before.length,name.s.length);k++){
    const d=distance(before.slice(-k),name.s);
    if(d<least){least=d;who=name.means;}
  }
  const rest=text.slice(at+2).split(/然後|接著|再/).filter(Boolean).map(c=>{
    const [best,second]=candidates(c);
    // 「麻吉過來吃水果」 is said to the dog: it is not his own snack.
    if(/^(?:去)?吃(?:早餐|麵|水果)$/.test(c))return null;
    return best?.ok&&(!second||second.cost-best.cost>=.3)&&best.text!=='過來'?best.text:null;
  });
  const explicit=text.match(/瑪吉|莎拉/g);
  if(explicit){
    const pair=new Set(explicit).size>1;
    if(pair&&!/瑪吉(?:和|跟|還有)?莎拉|莎拉(?:和|跟|還有)?瑪吉/.test(text))return null;
    who=pair?'兩隻狗':explicit[0];
  }
  const call=who+'過來';
  return (rest.length&&rest.every(Boolean)?attempt([call,...rest].join('再')):null)||attempt(call);
}
const same=(a,b,understand)=>{
  const [x,y]=[a,b].map(t=>understand(t).steps?.map(s=>s.label).join());
  return !!x&&x===y;
};
