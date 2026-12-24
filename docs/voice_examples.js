// 「可以這樣說」: eight things worth saying right now (the room, the hour, the dogs asleep or not,
// out on a walk). One tap says it. Shown by nl_command.js in the voice box and the command panel.
import {night} from './activity_plan.js';

const DOG=/瑪吉|莎拉|狗|牠|丟球|餵/;
const ROOM={'廚房':['煮飯','泡咖啡'],'客廳':['看電視','丟球'],'後陽台':['澆花'],'陽台':['澆花'],'浴廁':['刷牙'],
  '和室':['打太極','拉上窗簾'],'臥室':['睡覺','關燈'],'餐廳':['主人吃飯','洗碗']};
// Whole sentences that run as they stand; one of each hour shows that several go in one breath.
const HOURS=[
  [6,['泡咖啡然後看書','喝水','打太極','帶狗狗去散步','餵飯','開窗','澆花','看全家']],
  [11,['煮飯然後吃飯','餵飯','洗碗','喝水休息一下','瑪吉過來坐下','聽音樂','拉上窗簾','看全家']],
  [14,['澆花然後喝水','帶狗狗去散步','丟球','看 iPad','做伸展','泡咖啡','瑪吉過來坐下','看全家']],
  [18,['吃飯然後洗碗','帶狗狗去散步','瑪吉梳毛','看電視','做瑜伽','拉上窗簾','煮飯','開燈']],
  [21,['刷牙然後睡覺','喝水','看書','聽音樂','看電視','燈調暗','拉上窗簾','關燈']]
];
// Out walking nothing indoors can start: these wait until he is home.
const WALKING=['先喝水再看電視','回家後先喝水再打太極','洗碗然後澆花','泡咖啡然後看書','喝水休息一下','刷牙然後睡覺','做伸展然後喝水','看書然後聽音樂'];

export function examples({now=Date.now(),room='',walking=false}={}){
  if(walking)return WALKING.slice();
  const hour=new Date(now+8*3600000).getUTCHours();
  const usual=(HOURS.findLast(([from])=>hour>=from)??HOURS.at(-1))[1];
  return [...new Set([...ROOM[room]??[],...usual,...HOURS.at(-1)[1]])]
    .filter(text=>!night(now)||!DOG.test(text)).slice(0,8);
}

/** The list beside the voice box: a small card, closed by any choice. */
export function sayList(host,moment,run){
  const box=document.createElement('aside');
  box.className='say-list';box.hidden=true;box.setAttribute('aria-label','可以這樣說');
  host.append(box);
  const button=(text,click)=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=text;b.onclick=click;box.append(b);
  };
  // Escape closes it before anything underneath hears the key.
  globalThis.addEventListener?.('keydown',e=>{
    if(e.key!=='Escape'||box.hidden||e.isComposing)return;
    e.preventDefault();e.stopImmediatePropagation();box.hidden=true;
  },true);
  return {
    hide(){box.hidden=true;},
    toggle(){
      if(!box.hidden)return void(box.hidden=true);
      box.replaceChildren();
      const title=document.createElement('b');title.textContent='可以這樣說';box.append(title);
      button('收起',()=>{box.hidden=true;});
      for(const text of examples(moment()))button(text,()=>{box.hidden=true;run(text);});
      box.hidden=false;
      box.querySelector?.('button')?.focus?.();
    }
  };
}
