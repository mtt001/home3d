// One sentence, several activities (Living Home 2.0, 自然語言連續指令): cut the sentence at its joints,
// show the steps, and start each one only when the one before has really finished.
import {negated,suggest} from './nl_grammar.js';
import {runPlan,dispatch,sceneLoading} from './nl_actions.js';
import {command} from './command_feedback.js';
import {lasts} from './life_daily.js';

export const MAX=5, LINGER=150;   // seconds: what never ends by itself, when something follows
// Scripted rounds of the household scenes (their poses repeat); anything not here runs LINGER.
const ROUND={wash:14,brew:14,fridge:14,brush:14,bowls:14,feed:22,balcony:20,coffee:40,cook:42,eat:60};
const SETS=['workout','stretch','baduanjin','taichi','yoga','area'];
// Done beside whatever is running: they move neither him nor the dogs.
const BESIDE=['camera','on','off','time','dim','bright','power','curtain','outfit','coach','idea','bark'];
const NAMES=['瑪吉','莎拉','兩隻狗'];
const DOGS=['walk','meal','fetch','search','romp'];
const NIGHT='夜裡狗狗在睡覺（21:00～06:00），這一步跳過';
export const night=(ms=Date.now())=>{const h=new Date(ms+8*3600000).getUTCHours();return h>=21||h<6;};

// Stories, other people, other days and questions start nothing new.
const STORY=/昨|剛剛|剛才|上次|上禮拜|聽說|朋友|同事|醫生|老師|他們(?:說|吃|都|就)|[他她](?:說|跟我)|如果|要不要|你覺得|值得|明天|明早|下次|等一下|忘記|比較好|[嗎呢沒][?？。\s]*$/;
const WHAT='碗盤|碗|盤子|餐具|水|咖啡|牛奶|電視|早餐|午餐|晚餐|飯|書|報紙|花|牙|腳|毛|狗|球|太極拳|太極|瑜伽|瑜珈|八段錦|運動|體操|音樂|菜|電腦|平板';
const AFTER='了?(?:之?後)?';
const CUTS=[
  // 「太極打完」「碗洗好」 and 「散步完」: the activity, then a joint.
  [RegExp('(太極拳?|八段錦|瑜[伽珈]|咖啡|電視|玩球|丟球)(?:打|做|喝|看)?完'+AFTER,'g'),'$1|'],
  [RegExp('(散步|遛狗|運動|健身|超慢跑|伸展)完'+AFTER,'g'),'$1|'],
  // 「吃完飯」 is his own meal: 「吃飯」 alone would feed the dogs.
  [/(?<![牠們狗吉拉]|瑪吉先|莎拉先)(?:自己|主人|他|我)?吃[完飽]了?飯(?:之?後)?/g,'主人吃飯|'],
  // 「洗完碗」「喝完水」「吃飽飯後」 → 洗碗｜喝水｜吃飯｜
  [RegExp('([洗喝看吃泡煮做打練聽澆刷玩梳擦餵讀遛用])(?:完|好|飽)了?('+WHAT+')?(?:之?後)?','g'),'$1$2|'],
  [/(散步|遛狗|走走)\|?[\s，,]*(?:然後|之後)?(?:回來|回家|回到了?家)(?:以後|之後|後)?/g,'$1|'],
  [/然後|接著|之後|以後|順便|最後|(?<![一不])再(?!一次|來一次|見|說|看一次|做一次|示範|也)|就(?=去)|[，,、；;。！!\n|]+|\b(?:and )?then\b/g,'|'],
  [/(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g,'|']
];
const FILLER=/^(?:嗯+|好|好的|好了|拜託|謝謝|那個|那|欸|喂|幫我|麻煩你?|了|啊|喔)*$/;

/** The sentence cut into what may be separate steps. */
export function split(text){
  let s=text.normalize('NFKC').trim();
  for(const [re,to] of CUTS)s=s.replace(re,to);
  const out=[];
  let called='';
  for(const raw of s.split('|')){
    const part=raw.trim().replace(/^(?:然後|先(?!生))+/,'').replace(/(?<=.)先$/,'');
    if(FILLER.test(part))continue;
    if(/^(?:瑪吉|莎拉)$/.test(part)){called+=part;continue;}   // 「瑪吉，過來」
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

/**
 * text → {steps} for a chain ({unclear} steps carry their own buttons), {error}, or null when this
 * is one command and the usual path should take it. interpret(text,dog) and resolve([text]) are
 * the command module's own readers: no step is ever guessed here.
 */
export function read(text,{interpret,resolve}){
  if(text.length>80||STORY.test(text)||negated(text))return null;
  const parts=split(text);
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
  return {steps};
}

const needsDogs=s=>s.dog!=null||DOGS.includes(s.kind);

/** Runs the plan and shows it. `card(plan,actions)` paints; it is left out in tests. */
let serial=0;
export function createPlans(ctx,{card,every=setInterval,stopEvery=clearInterval,now=()=>Date.now()}={}){
  let items=[],current=null,ticket=null,timer=null,paused=false,ask=null,last=0,first=true;
  const active=()=>!!ticket;
  const waiting=()=>items.filter(i=>i.state==='wait'||i.state==='ask').length;
  const item=step=>({step,label:step.label,state:'wait',why:''});
  const paint=()=>card?.({items,paused,ask,active:active()},actions);

  function finish(state){
    stopEvery(timer);timer=null;current=null;ask=null;paused=false;
    const t=ticket;ticket=null;
    ctx.fpv.holdLife?.(false);
    if(t?.state==='running'){t.stop=()=>{};state==='done'?t.done():t.cancel();}
    paint();
  }
  // Put down what the running step is doing.
  function drop(){
    const it=current;current=null;
    if(!it)return;
    if(it.ticket?.state==='running')it.ticket.cancel();
    // The walk's own 結束: without it 停, 跳過 and 全部取消 left him walking.
    const doc=globalThis.document;
    if(it.step.kind==='walk'&&doc?.body?.classList.contains('journey-active'))
      doc.querySelector?.('.journey-transport button:last-child')?.click();
    if(it.mode==='scene'||it.mode==='set'||it.mode==='tv')ctx.fpv.stopOwner?.();
    if(it.mode==='play')ctx.play?.game?.stop?.();
  }
  function cancel(){
    if(!active())return;
    drop();items=[];finish('cancel');
  }
  function settle(state,why=''){
    Object.assign(current,{state,why});current=null;next();
  }
  function next(){
    if(!active()||current||paused)return;
    const it=items.find(i=>i.state==='wait'||i.state==='ask');
    if(!it)return finish('done');
    if(sceneLoading(ctx))return paint();   // the picture is not there yet: the tick asks again
    if(night(now())&&needsDogs(it.step)){it.state='skip';it.why=NIGHT;paint();return next();}
    current=it;
    ticket.progress((items.indexOf(it)+1)+'/'+items.length+' '+it.label);
    if(it.step.unclear){it.state='ask';return paint();}
    it.state='now';it.why='';it.mode=null;it.age=it.seen=it.there=0;
    globalThis.dispatchEvent?.(new Event('home3d:command'));
    try{it.ticket=first?runPlan([it.step],ctx).ticket:dispatch(it.step,ctx);}catch{it.ticket=null;}
    first=false;
    paint();
  }

  // What the step's own ticket does not say: has he, or have the dogs, really finished?
  function begun(it){
    const {kind}=it.step,scene=kind==='meal'?'feed':kind;
    if(kind==='walk')return 'walk';
    if(ctx.fpv.ownerScene===scene)return 'scene';
    if(SETS.includes(kind))return 'set';
    if(kind==='tv'||kind==='break')return 'tv';
    if(ctx.play?.game?.phase)return 'play';
    return 'end';
  }
  function watch(it,dt){
    const final=!waiting(),{kind}=it.step;
    switch(it.mode){
      case 'walk':{
        const out=globalThis.document?.body.classList.contains('journey-active');
        if(out){
          it.seen=1;it.age=0;
          // 「散步完成」 waits for a tap; with something to follow, he goes in by himself.
          const done=globalThis.document.querySelector?.('.journey-complete');
          if(done&&!done.hidden&&done.offsetParent&&(!final||it.label.includes('擦腳'))&&(it.there+=dt)>=4){
            it.there=0;done.querySelectorAll('button')[1]?.click();
          }
          return;
        }
        if(ctx.care?.care?.active){it.seen=2;return;}
        // The care at the door starts a moment after the walk has ended.
        if(it.seen===2||it.age>(it.seen?8:20))settle('done');
        return;
      }
      case 'scene':{
        const id=kind==='meal'?'feed':kind,a=ctx.fpv.ownerActivity;
        if(a?.id===id){
          // A scripted round is counted on his own clock; the rest in minutes that pass for the viewer.
          it.seen=Math.max(it.seen,a.t||.001);it.there=(it.there||0)+dt;
          if(final||(ROUND[id]?it.seen>=ROUND[id]:it.there>=Math.min(LINGER,lasts(id))+(lasts(id)<LINGER?30:0)))settle('done');
        }else if(ctx.fpv.ownerScene!==id){
          // It left by itself (a glass of water), or somebody took him away from it.
          if(it.seen>=Math.min(ROUND[id]??LINGER,lasts(id))-3)settle('done');else interrupt();
        }else if(it.age>90&&!it.seen){ctx.fpv.stopOwner?.();settle('skip','主人走不到那裡');}
        return;
      }
      case 'set':{
        const on=ctx.stage?.dataset.fpvWorkout==='1';
        if(on){
          it.seen=1;
          if(final)return settle('done');
          if(it.age>LINGER){ctx.fpv.stopOwner?.();settle('done');}
        }else if(it.age>4&&!['towel','drink'].includes(ctx.fpv.ownerScene))settle('done');   // after_set.js
        return;
      }
      case 'tv':
        if(final||it.age>LINGER)return settle('done');
        if(it.age>8&&ctx.fpv.ownerActivity?.id!=='tv')interrupt();
        return;
      case 'play':
        if(!ctx.play?.game?.phase||it.age>60)settle('done');
        return;
      default:settle('done');
    }
  }
  function interrupt(){
    paused=true;Object.assign(current,{state:'wait',why:'被打斷了'});current=null;paint();
  }
  function tick(){
    if(!active())return;
    const at=now(),dt=globalThis.document?.hidden?0:Math.min(1,(at-last)/1000);last=at;
    // Only while something runs: waiting for 繼續 or an answer, he lives on and still goes to bed.
    ctx.fpv.holdLife?.(!paused&&current?.state!=='ask');
    const it=current;
    if(!it)return next();
    if(it.state!=='now')return;
    it.age+=dt;
    if(!it.mode){
      const t=it.ticket;
      if(!t)return settle('skip','動作尚未就緒');
      if(t.state==='fail')return settle('skip',t.detail||'現在做不到');
      if(t.state==='cancel')return interrupt();
      if(t.state!=='done'){if(it.age>600){t.cancel();settle('skip','花太久了');}return;}
      it.mode=begun(it);it.age=0;
    }
    watch(it,dt);
  }

  function begin(steps){
    let handle;
    items=steps.map(item);paused=false;ask=null;first=true;
    command('plan:'+ ++serial,'連續指令',t=>{
      ticket=t;handle=t;
      t.stop=()=>{ticket=null;drop();items=[];finish('cancel');};
      ctx.fpv.holdLife?.(true);last=now();
      timer=every(tick,200);
      next();
    },'nlPlan');
    return Object.assign(()=>handle.cancel(),{ticket:handle});
  }

  const actions={
    cancel(){command.cancelAll();ctx.fpv.stopOwner?.();cancel();},
    skip(it){
      if(!active()||!['wait','now','ask'].includes(it.state))return;
      if(it===current)drop();
      it.state='skip';it.why='已跳過';
      paused=false;next();paint();
    },
    choose(it,option,interpret){
      const result=interpret(option);
      if(!result.steps||it.state!=='ask'&&it.state!=='wait')return;
      items.splice(items.indexOf(it),1,...result.steps.map(item));
      if(it===current)current=null;
      next();paint();
    },
    resume(){if(paused){paused=false;next();}},
    // 「要取消接下來的 N 件事嗎？」
    answer(replace){
      const q=ask;ask=null;
      if(!q)return;
      if(replace){cancel();go(q.steps);}
      else{items.push(...q.steps.map(item));paused=false;paint();next();}
    }
  };

  // Every new command comes through here. previous: the cancel of the command before it.
  function go(steps,previous){
    const chain=steps.length>1||steps[0].unclear;
    if(!active()){
      previous?.();
      return chain?begin(steps):runPlan(steps,ctx);
    }
    const handle=Object.assign(()=>cancel(),{ticket});
    if(!chain&&steps[0].kind==='skip-step'){actions.skip(current??items.find(i=>i.state==='wait'));return handle;}
    // 停 ends the plan, and the walk with it; lights and camera run beside it.
    if(!chain&&steps[0].kind==='stop'){cancel();return runPlan(steps,ctx);}
    if(!chain&&BESIDE.includes(steps[0].kind))return runPlan(steps,ctx);
    if(chain||current?.step.kind==='walk'||['walk','sleep','life'].includes(steps[0].kind)){
      if(!waiting()){cancel();return chain?begin(steps):runPlan(steps,ctx);}
      ask={steps,count:waiting()};paint();
      return handle;
    }
    // Put in front: what is running and not yet done comes back after it.
    const it=current;
    let at=items.findIndex(i=>i===it||i.state==='wait'||i.state==='ask');
    if(at<0)at=items.length;
    if(it){
      const unfinished=it.state==='ask'||!it.mode;
      drop();
      if(unfinished)it.state='wait';else{it.state='done';at++;}
    }
    // Asked for now what was waiting anyway: once is enough.
    items=items.filter((i,n)=>n<at||i.state!=='wait'||i.step.kind!==steps[0].kind||i.step.dog!==steps[0].dog);
    items.splice(at,0,...steps.map(item));
    paused=false;first=false;next();paint();
    return handle;
  }
  return {go,cancel,tick,actions,get active(){return active();},get items(){return items;},get paused(){return paused;},get ask(){return ask;}};
}

const MARK={wait:'○',now:'▶',ask:'？',done:'✓',skip:'－'};
/** The small list on the screen. */
export function planCard(host,interpret){
  const box=document.createElement('aside');
  box.className='plan-card';box.hidden=true;box.setAttribute('aria-live','polite');box.setAttribute('aria-label','接下來的事');
  host.append(box);
  let hide,shown='';
  const el=(tag,text,parent,click)=>{
    const node=document.createElement(tag);node.textContent=text;parent.append(node);
    if(click){node.type='button';node.onclick=click;}
    return node;
  };
  return ({items,paused,ask,active},actions)=>{
    const key=JSON.stringify([items.map(i=>[i.label,i.state,i.why]),paused,ask?.count,active]);
    if(key===shown)return;shown=key;
    clearTimeout(hide);
    box.replaceChildren();
    box.hidden=!items.length;
    if(!active&&items.length)hide=setTimeout(()=>{box.hidden=true;},8000);
    const head=el('header','',box);
    el('b',active?'接下來':'都做完了',head);
    if(active)el('button','全部取消',head,()=>actions.cancel());
    else el('button','收起',head,()=>{box.hidden=true;});
    const list=el('ol','',box);
    for(const it of items){
      const row=el('li','',list);row.dataset.state=it.state;
      el('i',MARK[it.state],row);
      const text=el('span',it.label,row);
      if(it.why)el('small',it.why,text);
      if(active&&['wait','now','ask'].includes(it.state))el('button','跳過',row,()=>actions.skip(it));
      if(it.state==='ask'){
        const choices=el('div','',row);
        for(const option of it.step.options)el('button',option,choices,()=>actions.choose(it,option,interpret));
      }
    }
    if(ask){
      const q=el('p','要取消接下來的 '+ask.count+' 件事嗎？',box);
      el('button','取消，做新的',q,()=>actions.answer(true));
      el('button','保留，排在後面',q,()=>actions.answer(false));
    }else if(paused){
      const q=el('p','',box);
      el('button','繼續',q,()=>actions.resume());
    }
  };
}
