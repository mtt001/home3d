// Questions about the home, answered in one short line in the voice box (no sound): where a dog is,
// what he is doing, what comes next, what was done today. Only from what the page already knows.
import {storyDay} from './owner_life.js';
import {episodes} from './day_edits.js';
import {dailyBook} from './companion_journal.js';

const NOW='(?:現在|目前)?';
const QUESTIONS=[
  ['dog',RegExp('^(瑪吉|莎拉|狗狗?|兩隻狗?|牠們?)'+NOW+'(?:在哪(?:裡|兒)?|人呢|跑去哪(?:裡)?|去哪(?:裡)?了)')],
  ['owner',RegExp('^(?:主人|爸爸|把拔|他)'+NOW+'(?:在)?(?:做什麼|幹嘛|幹什麼|忙什麼|做啥|在哪(?:裡|兒)?|人呢)')],
  ['next',/^(?:那)?(?:等一?下|等等|待會兒?|接下來|下一步|再來)(?:還)?(?:要|會)?(?:做|幹)(?:什麼|嘛|啥)/],
  ['today',/^(?:主人|我們)?今天(?:都)?(?:做了|做過|幹了)(?:些)?(?:什麼|哪些)/]
];
/** text → {kind, who} or null. 「今天做什麼運動」 is not one: nothing has been done yet. */
export function question(text){
  const s=text.normalize('NFKC').replace(/爸比|爹地/g,'爸爸').replace(/[\s?？。!！,，]+/g,'').replace(/(?<!人)[呢啊呀喔]+$/,'');
  for(const [kind,re] of QUESTIONS){
    const m=re.exec(s);
    if(m&&s.length-m[0].length<=2)return {kind,who:m[1]};
  }
  return null;
}

const clock=h=>String(Math.floor(h)).padStart(2,'0')+':'+String(Math.round(h%1*60)).padStart(2,'0');
/** The line for a question; facts come from facts() below. */
export function answer({kind,who},{dogs,walking,room,doing,plan,hour,today,day=storyDay}){
  if(kind==='dog'){
    const asked=/瑪吉|莎拉/.test(who)?dogs.filter(d=>d.name===who):dogs;
    if(walking)return (asked.length>1?'瑪吉跟莎拉':who)+'跟主人在外面散步';
    return asked.map(d=>d.name+'在'+d.room).join('，')||'現在看不到狗狗';
  }
  if(kind==='owner')return walking?'主人在外面散步':'主人在'+(room&&room!=='全屋'?room+'・':'家・')+(doing||'自由活動');
  if(kind==='next'){
    if(plan.length)return '接下來：'+plan.slice(0,3).join('、');
    const row=day.find(r=>r[0]>hour)??day[0];
    return '照平常的作息，'+clock(row[0])+' '+row[2].replace(/\s+[A-Z][A-Za-z].*$/,'');
  }
  const done=today.filter((e,i)=>e.text!==today[i-1]?.text).slice(-3).map(e=>e.time+' '+e.text.replace(/^主人/,''));
  return done.length?'今天：'+done.join('、'):'今天還沒有記錄';
}

export function facts(ctx,plans){
  const taipei=new Date(Date.now()+8*3600000), now=ctx.stage.querySelector('.six .now');
  return {
    dogs:(ctx.dogs?.()??[]).map(d=>({name:d.id==='狗-2'?'莎拉':'瑪吉',room:ctx.fpv.roomOf(d)})),
    walking:!!globalThis.document?.body?.classList?.contains('journey-active'),
    // The same words as the card at the upper left.
    room:now?.querySelector('strong')?.textContent??ctx.fpv.currentRoom,doing:now?.querySelector('span')?.textContent,
    plan:plans.active?plans.items.filter(i=>i.state==='wait'||i.state==='ask').map(i=>i.label):[],
    hour:taipei.getUTCHours()+taipei.getUTCMinutes()/60,
    today:dailyBook().read().entries,
    day:episodes(storyDay).filter(e=>!e.skip).map(e=>e.row)
  };
}
