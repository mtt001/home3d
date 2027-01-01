// Left alone, he finds things to do by himself (owner 12/23: 「超過3分鐘，就進入生活模式，自己找事情做，
// 看電視看iPad喝咖啡做運動跟狗玩…」). The daily timetable still leads: its item comes first and again whenever
// the clock reaches a new one. In between he picks something else every few minutes, never the same twice running.
export const IDLE_START=180;
// Seen from outside he does not stand about: a breath, then he finds himself something to do (owner 12/29).
export const STANDING_START=10,COMPANY_START=20,STOPPED_START=30;   // COMPANY: a dog has just been with him.   // told to stop, he takes a little longer
const quiet=h=>h>=21||h<6;            // no workout and no ball games while the neighbours sleep
const inBed=h=>h>=21.75||h<6.25;      // teeth at 21:45, lights out at 22:00       // teeth, lights out and waking up keep their fixed times
const FREE=[
  {id:'tv',label:'看電視 Watching TV',time:200},
  {id:'pad',label:'看 iPad Browsing the iPad',time:180},
  {id:'coffee',label:'喝咖啡 Coffee time',time:120,from:6,to:18},
  {id:'read',label:'看書 Reading',time:180},
  {id:'drink',label:'喝水 Drinking water',time:30},
  {id:'phone',label:'接電話 On the phone',time:40,from:9,to:21},
  {id:'music',label:'聽音樂 Listening to music',time:90,from:6,to:21},
  {id:'eat',label:'吃早餐 Breakfast',time:80,from:7,to:9.5},
  {id:'eat',label:'吃午餐 Lunch',time:80,from:11.5,to:14},
  {id:'trash',label:'倒垃圾 Taking out the rubbish',time:240,from:18,to:21},
  {id:'wipe',label:'擦桌子 Wiping the table',time:240,from:12,to:14},
  {id:'tidy',label:'整理客廳 Tidying up',time:240,from:7,to:21},
  {id:'vacuum',label:'吸地板 Vacuuming',time:240,from:9,to:21},
  {kind:'workout',id:'workout',time:180,from:7,to:21},
  {kind:'taichi',id:'taichi',time:100,from:7,to:10},
  {kind:'play',id:'play',time:120,from:7,to:21}
];
const SCHEDULED=240;
// A shared link opens in the living room (owner 12/24: 「從客廳開始,跟狗玩一下, 再按表操課」): a few throws for
// the dogs, then the timetable. While the neighbours sleep, or when the dogs cannot play, he does something
// quiet in the living room first; what already happens there, his sleep too, is kept.
const LIVING=['read','pad','tv','music','stretch','eat','sleep','wake'];
export function openingScene(row,hour){
  if(LIVING.includes(row[1])||hour>=21.75)return null;   // nor so late that he should be getting ready for bed
  const id=hour<12?'read':hour<17?'pad':'tv';
  return {...FREE.find(c=>c.id===id),time:150,opening:true};
}
export function choices(hour){
  if(inBed(hour))return [];
  return FREE.filter(c=>hour>=(c.from??0)&&hour<(c.to??24)&&!(c.kind&&quiet(hour)));
}

// `select(ms)` is the timetable. `run` starts and watches what is not a household scene:
// {workout:{start,busy,stop}, taichi:{…}, play:{start,busy,stop}}; start() returns false when it cannot be done now.
export function createWander({select,clock=()=>Date.now(),random=()=>Math.random(),run={}}){
  let on=false,item=null,left=0,timetable=null,bag=[],waiting=0,failed=0,fed='',mealDone,dinnerDone,wiped,trashed;
  const local=()=>clock()+28800000;
  const day=()=>Math.floor(local()/86400000);
  const hour=()=>Math.floor(local()/60000)%1440/60;
  const fixed=()=>{const row=select(clock());timetable=row[1];return {id:row[1],label:row[2],row,time:SCHEDULED};};
  function next(avoid=item?.id){
    const row=select(clock());
    // Turned in for the evening (今天的安排 may bring it forward): nothing else gets him up.
    if(row[1]!==timetable||row[1]==='sleep'&&row[0]>=18)return fixed();
    const meal=day()+(hour()<10.5?'早':'午');
    let list=choices(hour()).filter(c=>c.id==='trash'?dinnerDone===day()&&trashed!==day():c.id==='wipe'?mealDone===day()&&wiped!==day():c.id==='eat'?fed!==meal:c.kind?run[c.kind]:true);
    list=globalThis.__season?.free(list,hour())??list;
    const due=list.find(c=>c.id==='eat');
    if(due){fed=meal;return due;}   // breakfast and lunch are not left to chance
    if(!list.length)return fixed();
    bag=bag.filter(c=>list.includes(c));
    if(!bag.some(c=>c.id!==avoid))bag=list.filter(c=>c.id!==avoid);
    const open=bag.filter(c=>c.id!==avoid),c=open[Math.min(open.length-1,Math.floor(random()*open.length))];
    bag=bag.filter(b=>b!==c);
    return c;
  }
  const take=c=>{item=c;left=c.time;waiting=0;if(c.id==='wipe')wiped=day();};
  return {
    get on(){return on;},
    get item(){return on?item:null;},
    /** The household scene he should be doing, as a timetable row; null while he works out or plays. */
    get row(){return on&&item&&!item.kind?item.row??[0,item.id,item.label]:null;},
    /** After a scene asked for by name (`after`) he goes on with something else, not back to the timetable. */
    begin(after){if(on)return;on=true;failed=0;timetable=null;take(fixed());if(after)take(next(after));},
    /** The page has just been opened: in the living room first, then the timetable. */
    open(){
      if(on)return;
      on=true;failed=0;take(fixed());
      if(item.row[1]==='sleep')return;                      // also when he goes to bed early today
      const play=run.play&&choices(hour()).find(c=>c.kind==='play');
      const first=play?{...play,time:45,opening:true,tries:0}:openingScene(item.row,hour());
      if(first){take(first);timetable=null;}
    },
    stop(){on=false;item=null;},
    /** A job with its own end is finished: on to something else. */
    done(id){if(id==='eat'){mealDone=day();if(hour()>=15)dinnerDone=day();}if(id==='wipe')wiped=day();if(id==='trash')trashed=day();if(item?.id===id)take(next());},
    /** The scene could not be reached: try another, but not for ever. */
    refused(){if(!on)return;if(++failed>4){on=false;item=null;return;}take(next());},
    /** ready: he stands free and may start; doing: the household scene is under way. */
    tick(dt,{ready,doing}){
      if(!on||!item)return;
      if(!item.kind){
        if(doing)failed=0;
        if((left-=dt)<=0||!item.opening&&select(clock())[1]!==timetable){
          const c=next();
          // Nothing else to do (asleep, or a single choice): carry on with the same thing.
          if(c.id===item.id&&!c.kind){item={...c};left=c.time;}else take(c);
        }
        return;
      }
      const job=run[item.kind];
      if(!waiting){
        if(!ready)return;
        // Just opened: he and the dogs may still be loading. Wait a while for them.
        if(item.opening&&job.ready?.()===false&&(item.tries+=dt)<15)return;
        waiting=1;
        if(job.start())return;
        failed++;
        const calm=item.opening&&openingScene(select(clock()),hour());
        take(calm||next());
        return;
      }
      left-=dt;
      // After a workout he has a glass of water first.
      if(!job.busy()){take(item.kind!=='play'?FREE.find(c=>c.id==='drink'):next());return;}
      if((left<=0||quiet(hour()))&&waiting===1){waiting=2;job.stop();}   // nothing lively runs past 21:00
    }
  };
}

// From the overview of the flat: three minutes without a touch, key or command and life mode opens by itself.
export function installIdleLife({ready,open,seconds=IDLE_START,target=window,every=setInterval,now=()=>performance.now()}){
  let last=now();
  const touched=()=>{last=now();};
  for(const name of ['pointerdown','pointermove','wheel','keydown','touchstart','home3d:command'])
    target.addEventListener(name,touched,{capture:true,passive:true});
  return every(()=>{
    if(!ready()){last=now();return;}
    if(now()-last<seconds*1000)return;
    last=now();
    open();
  },1000);
}
