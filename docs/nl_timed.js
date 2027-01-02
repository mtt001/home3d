// 「下午三點泡茶」「半小時後泡茶」: a request with a time goes into 今天的安排 (day_edits.js `add`);
// owner_life.js carries it out once at that time.
import {add,read} from './day_edits.js';

// What the panel can add, and the house jobs the life day can also run.
export const ADDABLE={read:'看書',stretch:'伸展',cook:'煮飯',eat:'晚餐',tv:'看電視',sleep:'睡覺',
  bed:'整理床鋪',brew:'泡咖啡',coffee:'喝咖啡',facewash:'洗臉',brush:'刷牙',fridge:'拿鮮奶',laundry:'晾衣服',feed:'餵狗狗',
  balcony:'澆花',pad:'看 iPad',tea:'泡茶',juice:'打果汁',takein:'收衣服',wash:'洗碗',trash:'倒垃圾',
  wipe:'擦桌子',vacuum:'吸地板',tidy:'整理客廳'};

const N='(?:\\d{1,3}|[零一二兩三四五六七八九十]{1,3})';
const PERIOD='(凌晨|半夜|清晨|早上|早晨|今早|上午|中午|下午|傍晚|晚上|今晚|夜裡)?';
const CLOCK=PERIOD+'\\s*('+N+')\\s*(?:[點点時时](?!間)(?:鐘|整)?(半|[一三]刻|'+N+'分(?!鐘?[之以]?後)|\\d\\d|[二三四五]?十[一二三四五六七八九]?|零[一二三四五六七八九])?(?:鐘|整)?|[:：](\\d\\d))';
const AFTER='(?:再?過)?\\s*(?:(半)\\s*個?(?:小時|鐘頭)|('+N+')\\s*個?(半)?(?:小時|鐘頭)(半)?|('+N+')\\s*分鐘?)[之以]?後';
const BEFORE='(?:(?:請|麻煩你?|拜託|幫我|主人|爸爸|記得|今天|在|到了?|先)\\s*)*';
const AT=new RegExp('^'+BEFORE+'(?:'+AFTER+'|'+CLOCK+')');
const TAIL=/^(?:的時候|的|再|就|要|幫我|請|記得|[，,、\s])+/;
const JOINT=new RegExp('((?:^|[，,、；;。]|然後|接著)\\s*'+BEFORE+'(?:'+AFTER.replace(/\((?!\?)/g,'(?:')+'|'+CLOCK.replace(/\((?!\?)/g,'(?:')+'))(?:[，,、\\s]|再(?!來|一次|見|做一次|看一次|示範)|就)+(?=.)','g');

/** A time and what is to be done then, said in two breaths, are one request: nothing starts now. */
// 「先喝茶了再看電視」: with 先 the tea is asked for, not reported.
const TEA_FIRST=/(先\s*(?:去)?(?:[泡來喝])(?:一?杯)?熱?茶)了(?=[，,、\s]*(?:再|然後|接著))/;
export const joinTime=text=>text.replace(TEA_FIRST,'$1').replace(/(小時|鐘頭|分鐘)[之以]後/g,'$1後').replace(JOINT,'$1');

function number(s){
  if(/^\d+$/.test(s))return Number(s);
  s=s.replace(/兩/g,'二').replace(/^零/,'');
  if(!/^(?:[一二三四五]?十)?[一二三四五六七八九]?$/.test(s)||!s)return NaN;
  const [a,b]=s.split('十'),digit=x=>'一二三四五六七八九'.indexOf(x)+1;
  return b===undefined?digit(a):(digit(a)||1)*10+(b?digit(b):0);
}
export const clockText=minute=>[Math.floor(minute/60),minute%60].map(n=>String(n).padStart(2,'0')).join(':');

/** {delay} or {hour,minute,period} from a match of AT; null when it is no time of day. */
function spec(m){
  const [,half,hours,half1,half2,mins,period,h,part,colon]=m;
  if(h===undefined){
    const delay=half?30:mins!==undefined?number(mins):number(hours)*60+(half1||half2?30:0);
    return delay>0?{delay}:null;
  }
  const hour=number(h),minute=colon!==undefined?Number(colon):!part?0:part==='半'?30:part==='一刻'?15:part==='三刻'?45:number(part.replace('分',''));
  return hour<=24&&minute<60?{hour,minute,period}:null;
}

/** The minute of today (Taipei) it means at `ms`, or why it cannot be. */
export function when(at,ms){
  const d=new Date(ms+8*3600000),now=d.getUTCHours()*60+d.getUTCMinutes();
  const tomorrow={error:'那已經是明天了，只能安排今天的事'};
  if(at.delay!=null)return now+at.delay<1440?{minute:now+at.delay}:tomorrow;
  const {hour:h,minute,period}=at;
  // Without 上午／下午, the next one still to come. 「15:30」 says which.
  let hours=h===0||h>12?[h]:[h%12,h%12+12];
  if(period){
    if(/下午|傍晚|晚|夜裡/.test(period))hours=[h===12&&/晚|夜/.test(period)?24:h>12?h:h%12+12];
    else if(period==='中午')hours=[h<3?h+12:h];
    else hours=[h>12?NaN:h%12];
    if(Number.isNaN(hours[0]))return {error:'這個時間看不懂，沒有安排'};
  }
  const all=hours.map(x=>x*60+minute),next=all.find(t=>t>=now);
  if(next===undefined)return {error:clockText(all.at(-1))+' 已經過了，沒有安排'};
  return next<1440?{minute:next}:tomorrow;
}

const ELSE=/散步|遛|蹓|走走|出門|健身|運動|超慢跑|玩/;
/**
 * The step for a clause that starts with a time, or null when it is to be read as before.
 * `readers` are the command module's own: parse, negated, isQuestion.
 */
export function timed(clause,{parse,negated,isQuestion},ms=Date.now()){
  const m=clause.match(AT);
  if(!m)return null;
  const rest=clause.slice(m[0].length).replace(TAIL,'');
  // Refusals, questions, reports and reminders stay what they were: nothing.
  if(!rest||negated(clause)||isQuestion(clause)||/叫我|提醒|過(?!來)|已經|了[。!！\s]*$/.test(rest))return null;
  const at=spec(m);
  if(!at)return null;
  const result=parse(rest),one=result.steps?.length===1?result.steps[0]:null;
  if(one?.kind==='time')return null;
  if(!result.steps&&!result.ask&&!ELSE.test(rest))return null;
  // A dog named with it is only for her meal.
  const id=one?.kind==='meal'?'feed':one&&one.dog==null&&!(one.kind==='wipe'&&/腳/.test(one.label))?one.kind:null;
  const no=why=>({kind:'timed',fail:why,label:why});
  if(!Object.hasOwn(ADDABLE,id))return no('這件事不能指定時間，沒有安排');
  const time=when(at,ms);
  return time.error?no(time.error):{kind:'timed',id,at,label:clockText(time.minute)+' '+ADDABLE[id]};
}
/** 「三點泡茶然後看電視」 would start the TV at once: ask for them one at a time. */
export const mixed=steps=>{
  const first=steps.findIndex(s=>s.kind==='timed');
  return first>=0&&steps.slice(first).some(s=>s.kind!=='timed')?{error:'有指定時間的事，請分開說'}:null;
};

/** Puts the step into today's day. */
export function book(step,ms=Date.now()){
  if(step.fail)return {error:step.fail};
  const time=when(step.at,ms);
  if(time.error)return time;
  const hour=time.minute/60,{added,changes}=read(ms);
  // Said twice, it is still once.
  if(!added.some(a=>a.id===step.id&&a.hour===hour&&a.once&&!changes[a.key]))add(step.id,ADDABLE[step.id],hour,ms,true);
  return {say:'好，'+clockText(time.minute)+' '+ADDABLE[step.id]};
}
