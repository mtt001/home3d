// Words that mean something only because of what is going on: on a walk (slower, stop a moment, go
// home, where are we), and right after a request (another one, never mind, later). Everything goes
// through controls the page already has; journey_player.js is used as it is.
import {formatDistance} from './world/journey_hud.js';

const bare=text=>text.normalize('NFKC').replace(/[\s,，。.!！?？~～]+/g,'')
  .replace(/^(?:好|那|嗯)?(?:請|幫我|我們|主人)?/,'').replace(/(?:好了|一下下|吧|啦|喔|哦|啊|呀|嘛)+$/,'');

const WALK=[
  ['slower',/^(?:走|散步)?(?:得)?(?:太快了?|(?:走|放)?慢(?:一?[點些])?(?:走)?|慢慢走)$/],
  ['faster',/^(?:走)?(?:加快(?:腳步)?|快一?[點些](?:走)?|走快一?[點些])$/],
  ['pause',/^(?:停一下|停一停|先停|暫停|等一下|等我一下|休息一下)$/],
  ['resume',/^(?:繼續(?:走|散步)?|接著走|走吧|可以走了|出發)$/],
  ['home',/^(?:回家(?:去|了)?|回去(?:了)?|掉頭回家|往回走)$/],
  ['route',/^(?:換(?:一?條)?(?:路|路線)(?:走)?|走(?:別的|另一)(?:條)?路)$/],
  ['view',/^(?:(?:我)?(?:想)?看(?:看)?(?:風景|街景|前面)|(?:換)?第一人稱)$/],
  ['follow',/^(?:看(?:看)?(?:主人|我們|狗狗)|跟著(?:走|他|主人)|鏡頭跟著)$/],
  ['where',/^(?:(?:這裡|現在|這)(?:是)?(?:在)?(?:哪裡|哪兒|哪邊|什麼地方)|(?:走)?到哪(?:裡|兒)?了)$/],
  ['far',/^(?:(?:離家)?還(?:有|要走?)?(?:多遠|多久)|(?:快)?到(?:家)?了(?:沒|嗎)|走多遠了)$/]
];
export const walkWord=text=>{const s=bare(text);return WALK.find(([,re])=>re.test(s))?.[0]??null;};

const SPEEDS=['1','5','20'];
/** Does what was said, on the walk's own controls, and returns the line to show. */
export function onWalk(word,doc=globalThis.document){
  const pick=selector=>doc.querySelector(selector);
  const choose=(select,value)=>{select.value=value;select.dispatchEvent(new Event('change'));};
  const pause=pick('.journey-transport button:nth-child(2)');
  if(word==='slower'||word==='faster'){
    const select=pick('select[aria-label="速度"]'),step=word==='faster'?1:-1;
    const to=SPEEDS[SPEEDS.indexOf(select?.value)+step];
    if(!to)return select?'已經是最'+(step>0?'快':'慢')+'了':'現在不能改速度';
    choose(select,to);return '走'+(step>0?'快':'慢')+'一點（'+to+'×）';
  }
  if(word==='pause'||word==='resume'){
    const held=pause?.textContent==='繼續';
    if(!pause||held!==(word==='resume'))return word==='pause'?'已經停著了':'正在走';
    pause.click();return word==='pause'?'停一下，說「繼續走」再出發':'繼續走';
  }
  if(word==='home'){
    const back=pick('.journey-transport .journey-back');
    if(!back||back.hidden)return '已經在回家的路上';
    back.click();return '掉頭回家';
  }
  if(word==='view'||word==='follow'){
    const select=pick('select[aria-label="鏡頭"]');
    if(!select)return '現在不能換鏡頭';
    choose(select,word==='view'?'first':'follow');return word==='view'?'用主人的眼睛看風景':'鏡頭跟著主人';
  }
  if(word==='route')return '散步途中不能換路線，回家後再選';
  if(word==='where')return '現在：'+(pick('.journey-stage')?.textContent||'散步中');
  // 「已走 320 公尺／共 4.22 公里・…」
  const [done,all]=[...(pick('.journey-readout')?.textContent??'').matchAll(/([\d.]+) (公尺|公里)/g)]
    .map(m=>m[1]*(m[2]==='公里'?1000:1));
  return all?'還有 '+formatDistance(all-done)+'（共 '+formatDistance(all)+'）':'還不知道距離';
}

const FOLLOW=[
  ['swap',/^(?:換(?:一?[個種]|別的)(?:的)?|換點別的)$/],
  ['drop',/^(?:不要了|算了|不做了|取消剛剛(?:的|那個)|當我沒說)$/],
  ['later',/^(?:(?:這個)?(?:等(?:一?下|等)|晚點|待會兒?)再(?:做|說|弄|來))$/]
];
export const followWord=text=>{const s=bare(text);return FOLLOW.find(([,re])=>re.test(s))?.[0]??null;};

// Things one might take instead of each other.
const ALIKE=[['喝水','泡咖啡','開冰箱'],['伸展','太極','瑜伽','八段錦'],['看電視','聽音樂','看書'],['煮飯','主人吃飯','開冰箱'],
  ['坐下','趴下','轉圈'],['丟球','找球球','去玩玩'],['看客廳','看廚房','看全家']];
const same=(a,b)=>!!a&&a.kind===b.kind&&a.value===b.value&&a.room===b.room&&a.view===b.view;
export function alternatives(step,interpret){
  const dog=step.dog===0?'瑪吉':step.dog===1?'莎拉':'';
  const read=text=>interpret(text).steps?.[0];
  for(const group of ALIKE){
    const at=group.findIndex(word=>same(read(word),step));
    if(at>=0)return [...group.slice(at+1),...group.slice(0,at)].slice(0,3).map(word=>dog+word).filter(read);
  }
  return [];
}
// What undoes something that stays on.
const UNDO={on:'關燈',off:'開燈',tv:'關掉電視',window:'關窗'};

/** 換一個/不要了/等一下再做 on the last thing asked → {line, choices?, cancel?, run?}. */
export function follow(word,{last,plans,cancel,ctx,interpret}){
  const step=last?.at(-1);
  if(!step)return {line:'前面沒有可以換或取消的事'};
  const name=last.map(s=>s.label).join('、');
  // Put down only what is still going on for that request.
  const stop=()=>{
    if(cancel?.ticket?.state==='running')cancel();
    const scene=step.kind==='meal'?'feed':step.kind;
    if(ctx.fpv.ownerScene===scene||ctx.fpv.ownerActivity?.id===scene||ctx.stage?.dataset.fpvWorkout==='1'){ctx.fpv.stopOwner?.();return true;}
    return false;
  };
  if(word==='swap'){
    const choices=alternatives(step,interpret);
    // In a chain only that step gives way; the rest stays.
    const give=()=>{const it=plans.active&&plans.items.find(i=>i.state==='now');it?plans.actions.skip(it):stop();};
    return choices.length?{line:'換哪一個？',choices,before:give}:{line:'「'+step.label+'」沒有別的可以換'};
  }
  if(word==='later'){
    if(!plans.active)stop();   // a plan puts its own running step down
    return {line:'等一下再做：'+name,cancel:plans.later(last,cancel)};
  }
  if(step.kind==='walk'&&globalThis.document?.body?.classList.contains('journey-active')){plans.actions.endWalk();return {line:'好，不散步了'};}
  const going=cancel?.ticket?.state==='running';
  if(stop()||going)return {line:'好，不做了：'+name};
  return UNDO[step.kind]?{line:'好，'+UNDO[step.kind],run:UNDO[step.kind]}:{line:'「'+step.label+'」已經做完了'};
}
