// 「今天的安排」: the day's episodes with their times; move, skip, remove or add one, or do one now.
// It edits the life day (day_edits.js) and starts things the way the activity buttons do.
import {episodes,skip,remove,move,add,reset,read} from './day_edits.js';
import {storyDay} from './owner_life.js';

export const clockText=hour=>{const m=Math.round(hour*60);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
export const nameOf=label=>label.replace(/\s+[A-Z][A-Za-z].*$/,'');
// What he would be told. The rest (起床, 拌鮮食, 喝咖啡, 客廳澆花, 伸展) are started as the scene itself.
export const SAY={brush:'刷牙',desk:'用電腦',read:'看書',brew:'泡咖啡',fridge:'開冰箱',balcony:'澆花',pad:'看 iPad',
  wash:'洗碗',cook:'煮飯',eat:'主人吃飯',tv:'看電視',sleep:'睡覺'};

/** Why nothing can be started now, or ''. */
export function blocked(ctx,doc=globalThis.document){
  const body=doc?.body?.classList;
  if(body?.contains('journey-active')||body?.contains('journey-starting'))return '他在外面散步，回來或按「結束」之後再做';
  // ctx.care is installCare()'s result: .bath.bath is the bath, .care.active covers care and bath.
  if(ctx.care?.bath?.bath?.active)return '正在幫狗狗洗澡，洗完再做';
  if(ctx.care?.care?.active||ctx.care?.care?.coming)return '正在照顧狗狗，做完再做';
  return '';
}
/** 現在做: the same way the activity buttons start it; the rest as the scene itself. Returns the ticket. */
export function startRow(ctx,e){
  const say=SAY[e.id];
  if(say)return ctx.runActivity?.(say);
  if(!ctx.fpv.active)ctx.fpv.setActive(true);
  return ctx.fpv.startScene?.(e.id,e.label);
}
export const OPEN_WORDS=/^(?:請|幫我)?(?:打開|開啟|看(?:一?下)?|給我看)?(?:一下)?(?:今天|今日)(?:的)?(?:安排|行程)(?:表)?(?:是什麼|有什麼)?$|^今天有(?:什麼|哪些)安排$/;
export const asksForDay=text=>OPEN_WORDS.test(text.normalize('NFKC').replace(/[\s,，。.!！?？呢啊呀]+/g,''));

/** What the list says about each episode at `ms`. `doing` is the scene he is in now; `ate`: this meal is eaten. */
export function listing(ms,doing,ate){
  const d=new Date(ms+8*3600000),hour=d.getUTCHours()+d.getUTCMinutes()/60;
  const all=episodes(storyDay,ms),live=all.filter(e=>!e.skip);
  const current=live.findLast(e=>e.row[0]<=hour),next=live.find(e=>e.row[0]>hour);
  return all.map(e=>({key:e.key,hour:e.row[0],id:e.row[1],label:nameOf(e.row[2]),
    state:e.skip?'skip':e===current&&ate&&e.row[1]==='eat'?'past':e===current?(doing===e.row[1]?'now':'due'):e===next?'next':e.row[0]<=hour?'past':'later'}));
}
export const STATE_TEXT={skip:'已跳過',now:'進行中',due:'現在',next:'下一個',past:'已過',later:''};

export function installDayView(ctx,{clock=Date.now,doc=globalThis.document}={}){
  const box=doc.createElement('section');
  box.className='day-plan';box.hidden=true;box.setAttribute('aria-label','今天的安排');
  box.setAttribute('data-ui','');   // its buttons answer on the list itself, not with a toast
  ctx.stage.append(box);
  let timer,shown='',note='';
  const el=(tag,text,parent,click)=>{
    const node=doc.createElement(tag);node.textContent=text;parent.append(node);
    if(click){node.type='button';node.onclick=click;}
    return node;
  };
  const changed=fn=>()=>{fn();paint(true);};
  function start(e){
    const why=blocked(ctx,doc),ticket=why?null:startRow(ctx,e);
    if(!ticket||ticket.state==='fail'){note=e.label+'：'+(why||ticket?.detail||'現在做不到');paint(true);return;}
    close();
  }
  function paint(force){
    const ms=clock(),rows=listing(ms,ctx.fpv.ownerScene??ctx.fpv.ownerActivity?.id,ctx.fpv.ownerAte);
    const key=JSON.stringify([rows,note]);
    if(!force&&key===shown)return;
    shown=key;
    const top=box.querySelector?.('ol')?.scrollTop;
    box.replaceChildren();
    const head=el('header','',box);
    el('b','今天的安排',head);
    if(Object.keys(read(ms).changes).length||read(ms).added.length)el('button','還原今天',head,changed(()=>reset(clock())));
    el('button','收起',head,close);
    if(note)el('p',note,box).setAttribute('role','status');
    const list=el('ol','',box);
    for(const e of rows){
      const row=el('li','',list);row.dataset.state=e.state;
      el('time',clockText(e.hour),row);
      const name=el('span',e.label,row);
      if(STATE_TEXT[e.state])el('small',STATE_TEXT[e.state],name);
      const button=(text,label,click)=>el('button',text,row,click).setAttribute('aria-label',label+' '+e.label);
      button('現在做','現在做',()=>start(e));
      button('−30 分','提早 30 分鐘',changed(()=>move(e.key,e.hour-.5,clock())));
      button('+30 分','延後 30 分鐘',changed(()=>move(e.key,e.hour+.5,clock())));
      button(e.state==='skip'?'恢復':'跳過',e.state==='skip'?'恢復':'跳過',changed(()=>skip(e.key,e.state!=='skip',clock())));
      button('移除','移除',changed(()=>remove(e.key,clock())));
    }
    if(top)list.scrollTop=top;
    else list.querySelector?.('[data-state=now],[data-state=due]')?.scrollIntoView?.({block:'center'});
    adder(ms);
  }
  // 新增: what, and at what time (the next half hour unless chosen).
  let what='',at='';
  function adder(ms){
    const foot=el('footer','',box),d=new Date(ms+8*3600000);
    const kinds=new Map();
    for(const row of storyDay)if(!row[3]&&!kinds.has(row[1]))kinds.set(row[1],nameOf(row[2]));
    const pick=el('select','',foot),time=el('select','',foot);
    pick.setAttribute('aria-label','要新增的事');time.setAttribute('aria-label','時間');
    for(const [id,label] of kinds)el('option',label,pick).value=id;
    for(let h=0;h<24;h+=.5)el('option',clockText(h),time).value=String(h);
    pick.value=what||'tv';
    time.value=at||String(Math.min(23.5,Math.ceil((d.getUTCHours()+d.getUTCMinutes()/60)*2)/2));
    pick.onchange=()=>{what=pick.value;};time.onchange=()=>{at=time.value;};
    el('button','新增',foot,()=>{add(pick.value,kinds.get(pick.value),Number(time.value),clock());paint(true);});
  }
  function close(){box.hidden=true;clearInterval(timer);timer=0;note='';}
  function open(){
    box.hidden=false;note='';shown='';paint(true);
    timer||=setInterval(()=>{
      // A repaint would shut a list the owner has open.
      if(!box.contains?.(doc.activeElement)||doc.activeElement?.tagName!=='SELECT')paint(false);
    },2000);
  }
  globalThis.addEventListener?.('home3d:open-day',open);
  globalThis.addEventListener?.('keydown',e=>{
    if(e.key!=='Escape'||box.hidden||e.isComposing)return;
    e.preventDefault();e.stopImmediatePropagation();close();
  },true);
  return {open,close,box};
}
