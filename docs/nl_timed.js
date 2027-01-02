// 「下午三點泡茶」「半小時後泡茶」: a request with a time goes into 今天的安排 (day_edits.js `add`);
// owner_life.js carries it out once at that time.
import {add,read,change} from './day_edits.js';
import './bookings.js';
import {homeIntent} from './companion_home.js';

// What the panel can add, and the house jobs the life day can also run.
export const ADDABLE={read:'看書',stretch:'伸展',cook:'煮飯',eat:'晚餐',tv:'看電視',sleep:'睡覺',
  bed:'整理床鋪',brew:'泡咖啡',coffee:'喝咖啡',facewash:'洗臉',brush:'刷牙',fridge:'拿鮮奶',laundry:'晾衣服',feed:'餵狗狗',
  balcony:'澆花',pad:'看 iPad',tea:'泡茶',juice:'打果汁',takein:'收衣服',wash:'洗碗',trash:'倒垃圾',
  wipe:'擦桌子',vacuum:'吸地板',tidy:'整理客廳'};

const N='(?:\\d{1,3}(?:\\.\\d)?|[零一二兩三四五六七八九十]{1,3})';
const PERIOD='(凌晨|半夜|早上|[清早]晨|今早|上午|中午|下午|傍晚|晚上|今晚|夜裡)?';
const CLOCK=PERIOD+'\\s*('+N+')\\s*(?:[點点時时](?!間)(?:鐘|整(?!理))?\\s*(半|[一三]刻|'+N+'\\s*分(?!鐘?[之以]?後)|\\d\\d|[二三四五]?十[一二三四五六七八九]?|零[一二三四五六七八九])?(?:鐘|整(?!理))?|[:：](\\d\\d))';
const AFTER='(?:再?過)?\\s*(?:(半)\\s*個?(?:小時|鐘頭)|('+N+')\\s*個?(半)?(?:小時|鐘頭)(半)?|('+N+')\\s*分鐘?)[之以]?後';
const BEFORE='(?:(?:請|麻煩你?|拜託|幫我|我想要|我們要|我要|我想|主人要|主人|爸爸|記得|今天|在|到了?|先)\\s*)*';
const AT=new RegExp('^'+BEFORE+'(?:'+AFTER+'|'+CLOCK+')');
const TAIL=/^(?:的時候|[以之]?後|的|再|就(?!寢)|我想要|我要|我想|要|幫我|請|記得|[，,、\s])+/;
const bare=pattern=>pattern.replace(/\((?!\?)/g,'(?:');
const TIME='(?:'+bare(AFTER)+'|'+bare(CLOCK)+')';
const JOINT=new RegExp('((?:^|[，,、；;。]|然後|接著)\\s*'+BEFORE+TIME+')(?:的時候|[以之]?後)?(?:[，,、\\s]|再(?!來|一次|見|做一次|看一次|示範)|就(?!寢))+(?=.)','g');
const LATER=new RegExp('('+bare(CLOCK)+')\\s*[以之]後','g');
// 「好，三點泡茶」「三點泡茶，謝謝」: manners around a request with a time.
const HELLO=new RegExp('^(?:好的?|那|嗯|欸|喔)[，,、\\s]*(?='+BEFORE+TIME+')');
const THANKS=/[，,、\s]*(?:謝謝|感謝)[你妳您]?[啦喔啊]?[。!！]*$/;
// 「先喝茶了再看電視」: with 先 the tea is asked for, not reported.
const TEA_FIRST=/(先\s*(?:去)?(?:[泡來喝])(?:一?杯)?熱?茶)了(?=[，,、\s]*(?:再|然後|接著))/;
const ANY=new RegExp(TIME);
/** A time and what is to be done then, said in two breaths, are one request: nothing starts now. */
export function joinTime(text){
  let s=text.replace(TEA_FIRST,'$1').replace(/(小時|鐘頭|分鐘)[之以]後/g,'$1後');
  if(ANY.test(s))s=s.replace(HELLO,'').replace(THANKS,'');
  return s.replace(LATER,'$1').replace(JOINT,'$1');
}
/** Is a time of day named? Then a guess must not start anything now (voice_match.js). 「三點了」 is just now. */
export const hasTime=text=>/(?:[二兩三四五六七八九十]|十一|\d)\s*[點点時](?![間点點水]|鐘方向)|\d[:：]\d\d|(?:小時|鐘頭|分鐘?)[之以]?後|(?:^|[午晨上夜])\s*一[點点](?![點点])/
  .test(text.normalize('NFKC').replace(/[點点]半?了/g,''));

function number(s){
  if(/^\d+(?:\.\d)?$/.test(s))return Number(s);
  if(s==='零')return 0;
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
  const hour=number(h),minute=colon!==undefined?Number(colon):!part?0:part==='半'?30:part==='一刻'?15:part==='三刻'?45:number(part.replace('分','').trim());
  return Number.isInteger(hour)&&hour<=24&&minute<60?{hour,minute,period}:null;
}

const minuteNow=ms=>{const d=new Date(ms+8*3600000);return d.getUTCHours()*60+d.getUTCMinutes();};
/** The minutes of today (Taipei) the words can mean; past 1439 is tomorrow. Empty: no such time. */
function meant(at,ms){
  if(at.delay!=null)return [minuteNow(ms)+at.delay];
  const {hour:h,minute,period}=at;
  // Without 上午／下午, both halves of the day. 「15:30」 says which.
  let hours=h===0?[0,24]:h>12?[h]:[h%12,h%12+12];
  if(period){
    if(/晚|夜裡/.test(period))hours=[h>12?h:h===12||h<5?h%12+24:h+12];   // 晚上一點 is after midnight
    else if(/下午|傍晚/.test(period))hours=[h>12?h:h%12+12];
    else if(period==='中午')hours=[h<3?h+12:h];
    else if(period==='半夜')hours=[h===12?24:h>=10&&h<12?h+12:h%12];
    else hours=h>12?[]:[h%12];
  }
  return hours.map(x=>x*60+minute);
}
/** The one still to come at `ms`, or why it cannot be. */
export function when(at,ms){
  const all=meant(at,ms),next=all.find(t=>t>=minuteNow(ms));
  if(!all.length)return {error:'這個時間看不懂，沒有安排'};
  if(next===undefined)return {error:clockText(all.at(-1))+' 已經過了，沒有安排'};
  return next<1440?{minute:next}:{error:'那已經是明天了，只能安排今天的事'};
}
// 洗手 can be timed but is no row of the day, so it is not in the panel's list.
const nameFor=(id,minute)=>id!=='eat'?ADDABLE[id]??'洗手':minute<630?'早餐':minute<900?'午餐':'晚餐';

const ELSE=/散步|遛|蹓|走走|出門|健身|運動|超慢跑|玩|燈.*[暗亮]|[暗亮]一?[點些]/;
const OFF='(?:取消|停止|刪除|刪掉)',UNDO='(?:不要|別|不用)';
const CANCEL=new RegExp('^(?:(?:請|麻煩你?|拜託|幫我)\\s*)*(?:('+OFF+')掉?|('+UNDO+'))(?='+BEFORE+TIME+')');
const CANCELLED=/(?:取消|刪掉|不要了|不用了)[啦喔啊吧]?[。!！]*$/;
/**
 * The step for a clause that starts with a time, or null when it is to be read as before.
 * `readers` are the command module's own: parse, variants, negated, isQuestion.
 */
export function timed(clause,{parse,variants,negated,isQuestion},ms=Date.now()){
  // 「取消下午三點的泡茶」「不要下午三點泡茶了」 take a booking back; 「不要三點泡茶」 alone asks for nothing.
  const head=clause.match(CANCEL),after=!head&&clause.match(CANCELLED);
  let said=head?clause.slice(head[0].length):after?clause.slice(0,after.index):clause;
  const undo=!!after||!!head&&(!!head[1]||/了[啦喔啊]?[。!！]*$/.test(said));
  if(head&&!undo)return null;
  const m=said.match(AT);
  if(!m)return null;
  let rest=said.slice(m[0].length).replace(TAIL,'');
  if(undo)rest=rest.replace(/[了啦喔啊吧。!！\s]+$/,'');
  // Refusals, questions, reports and reminders stay what they were: nothing.
  if(!rest||isQuestion(clause)||!undo&&(negated(clause)||/叫我|提醒|過(?!來)|已經|了[。!！\s]*$/.test(rest)))return null;
  const at=spec(m);
  if(!at)return null;
  const device=variants(rest).some(v=>homeIntent(v));
  const result=parse(rest),one=!device&&result.steps?.length===1?result.steps[0]:null;
  if(one?.kind==='time')return null;
  if(!device&&!result.steps&&!result.ask&&!ELSE.test(rest))return null;
  // A dog named with it is only for her meal.
  const id=one?.kind==='meal'?'feed':one&&one.dog==null&&!(one.kind==='wipe'&&/腳/.test(one.label))?one.kind:null;
  const no=why=>({kind:'timed',fail:why,label:why});
  if(!Object.hasOwn(ADDABLE,id)&&id!=='handwash')return no('這件事不能指定時間，沒有安排');
  const time=when(at,ms);
  if(undo){
    const minute=time.minute??meant(at,ms).at(-1);
    return minute===undefined?no('這個時間看不懂'):{kind:'timed',cancel:true,id,at,label:'取消 '+clockText(minute%1440)+' '+nameFor(id,minute)};
  }
  return time.error?no(time.error):{kind:'timed',id,at,label:clockText(time.minute)+' '+nameFor(id,time.minute)};
}
/** 「三點泡茶然後看電視」 would start the TV at once: ask for them one at a time. */
export const mixed=steps=>{
  const first=steps.findIndex(s=>s.kind==='timed');
  return first>=0&&steps.slice(first).some(s=>s.kind!=='timed')?{error:'有指定時間的事，請分開說'}:null;
};

// Takes a booking back out of today's list; what he is doing goes on.
function takeBack(step,ms){
  const times=meant(step.at,ms),data=read(ms),hourOf=a=>data.changes[a.key]?.hour??a.hour;
  const mine=data.added.filter(a=>a.id===step.id&&a.once!==undefined&&times.includes(Math.round(hourOf(a)*60))&&
    !data.changes[a.key]?.gone&&!data.changes[a.key]?.done);
  const minute=mine.length?Math.round(hourOf(mine[0])*60):when(step.at,ms).minute??times.at(-1);
  const name=clockText(minute%1440),what=nameFor(step.id,minute);
  if(!mine.length)return {error:name+' 沒有安排'+what};
  if(data.changes[mine[0].key]?.started)return {error:name+' '+what+'已經開始了'};
  for(const a of mine)change(a.key,{gone:true},ms);
  return {say:'好，取消 '+name+' '+what,chip:'已取消 ・ '+name+' '+what};
}
/** Puts the step into today's day, or takes it out. `say` answers in the chat, `chip` at the top. */
export function book(step,ms=Date.now()){
  if(step.fail)return {error:step.fail};
  if(step.cancel)return takeBack(step,ms);
  const time=when(step.at,ms);
  if(time.error)return time;
  const hour=time.minute/60,{added,changes}=read(ms),name=nameFor(step.id,time.minute);
  // Said twice, it is still once. Going to bed for the night stays in the day as a row.
  const once=step.id!=='sleep'||hour<18;
  if(!added.some(a=>{const c=changes[a.key];return a.id===step.id&&a.once===once&&!c?.gone&&!c?.skip&&!c?.done&&(c?.hour??a.hour)===hour;}))
    add(step.id,name,hour,ms,once);
  const what=clockText(time.minute)+' '+name;
  return {say:'好，'+what,chip:'已安排 ・ '+what,what};
}
