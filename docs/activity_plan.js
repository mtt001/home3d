// One sentence, several activities (Living Home 2.0, 自然語言連續指令): cut the sentence at its joints,
// show the steps (cut by activity_split.js), and start each one only when the one before has finished.
import {runPlan,dispatch,sceneLoading,stopWalk} from './nl_actions.js';
import {command} from './command_feedback.js';
import {lasts} from './life_daily.js';
import {sceneOf} from './life_house.js';

export {MAX,split,read} from './activity_split.js';
export const LINGER=150;   // seconds: what never ends by itself, when something follows
// Scripted rounds of the household scenes (their poses repeat); anything not here runs LINGER.
const ROUND={towel:7,wash:14,brew:44,juice:52,fridge:14,brush:14,bowls:14,feed:22,balcony:20,coffee:40,cook:42,eat:40};
const SETS=['workout','stretch','baduanjin','taichi','yoga','area','move'];
/** Whether an after-set step (after_set.js) is left to the list: the list does it itself, or has more to do
 * after the set. 擦汗 is waited for; a drink or a dog called over would break off the list's next step. */
export const covers=(items,kind)=>items.some(i=>i.state!=='skip'&&(i.step.kind===kind||
  kind!=='towel'&&i.state!=='done'&&!(i.state==='now'&&SETS.includes(i.step.kind))));
// Done beside whatever is running: they move neither him nor the dogs.
const BESIDE=['timed','camera','on','off','time','dim','bright','power','curtain','outfit','coach','idea','bark'];

// Stories, other people, other days and questions start nothing new.
const STORY=/昨|剛剛|剛才|上次|上禮拜|聽說|朋友|同事|醫生|老師|他們(?:說|吃|都|就)|[他她](?:說|跟我)|如果|要不要|你覺得|值得|明天|明早|下次|等一下|忘記|比較好|[嗎呢沒][?？。\s]*$/;

/** Runs the plan and shows it. `card(plan,actions)` paints; it is left out in tests. */
let serial=0;
export function createPlans(ctx,{card,every=setInterval,stopEvery=clearInterval,now=()=>Date.now()}={}){
  let items=[],current=null,ticket=null,timer=null,paused=false,ask=null,last=0,first=true,away=false;
  const active=()=>!!ticket;
  const waiting=()=>items.filter(i=>i.state==='wait'||i.state==='ask').length;
  const item=step=>({step,label:step.label,state:'wait',why:''});
  const paint=()=>card?.({items,paused,ask,away,active:active()},actions);
  // From the tap on 出發 (journey_player.js) until the walk ends or fails to start.
  const walking=()=>{const c=globalThis.document?.body?.classList;return !!c&&(c.contains('journey-active')||c.contains('journey-starting'));};
  // The walk's own 結束, and its 返回主畫面 once 「散步完成」 is up.
  const endWalk=()=>stopWalk();
  function goIn(it,dt){
    // It is position:fixed, so it has no offsetParent: hidden is what says whether it is up.
    const done=globalThis.document.querySelector?.('.journey-complete');
    if(done&&!done.hidden&&(it.home=(it.home||0)+dt)>=4){
      it.home=0;done.querySelectorAll('button')[1]?.click();
    }
  }

  function finish(state){
    stopEvery(timer);timer=null;current=null;ask=null;paused=away=false;
    const t=ticket;ticket=null;
    ctx.fpv.holdLife?.(false);
    delete ctx.stage?.dataset?.homeList;
    if(t?.state==='running'){t.stop=()=>{};state==='done'?t.done():t.cancel();}
    paint();
  }
  // Put down what the running step is doing.
  function drop(){
    const it=current;current=null;
    if(!it)return;
    if(it.ticket?.state==='running')it.ticket.cancel();
    // The walk's own 結束: without it 停, 跳過 and 全部取消 left him walking.
    if(it.step.kind==='walk'&&walking())endWalk();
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
    if(it.hold){it.hold=false;paused=true;return paint();}
    // After a walk the welcome and the paws come first (dog_care.js), or they would break the step off.
    const out=walking()||!!ctx.care?.care?.coming||away&&!!ctx.care?.care?.active;
    if(out&&it.step.kind!=='walk'){   // nothing indoors can start: say so and wait, never skip
      if(!away){away=true;ticket.progress('散步結束後開始');}
      return paint();
    }
    away=false;
    current=it;
    ticket.progress((items.indexOf(it)+1)+'/'+items.length+' '+it.label);
    if(it.step.unclear){it.state='ask';return paint();}
    it.state='now';it.why='';it.mode=null;it.age=it.seen=it.there=0;
    // He is already out: this is that walk, not another one after it.
    if(out){Object.assign(it,{mode:'walk',seen:1});first=false;return paint();}
    globalThis.dispatchEvent?.(new Event('home3d:command'));
    try{it.ticket=first?runPlan([it.step],ctx).ticket:dispatch(it.step,ctx);}catch{it.ticket=null;}
    first=false;
    paint();
  }

  // What the step's own ticket does not say: has he, or have the dogs, really finished?
  function begun(it){
    const {kind}=it.step,scene=sceneOf(kind);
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
          if(!final||it.label.includes('擦腳'))goIn(it,dt);
          return;
        }
        if(walking()){it.age=0;return;}   // 出發 tapped, still loading
        if(ctx.care?.care?.active||ctx.care?.care?.coming){it.seen=2;return;}
        // The care at the door starts a moment after the walk has ended.
        if(it.seen===2||it.age>(it.seen?8:20))settle('done');
        return;
      }
      case 'scene':{
        const id=sceneOf(kind),a=ctx.fpv.ownerActivity;
        if(a?.id===id){
          // A scripted round is counted on his own clock; the rest in minutes that pass for the viewer.
          it.seen=Math.max(it.seen,a.t||.001);it.there=(it.there||0)+dt;
          // A brew is only complete after its final placement, even as the last step.
          const done=id==='brew'||id==='juice'?it.seen>=ROUND[id]:
            final||(ROUND[id]?it.seen>=ROUND[id]:it.there>=Math.min(LINGER,lasts(id))+(lasts(id)<LINGER?30:0));
          if(done)settle('done');
        }else if(ctx.fpv.ownerScene!==id){
          // It left by itself (a glass of water), or somebody took him away from it.
          const threshold=id==='brew'||id==='juice'?ROUND[id]:Math.min(ROUND[id]??LINGER,lasts(id))-3;
          if(it.seen>=threshold)settle('done');else interrupt();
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
  // 暫停, on the home or on the set he is doing.
  const frozen=()=>ctx.stage?.dataset?.homePaused!==undefined||ctx.stage?.dataset?.fpvWorkout==='1'&&
    ctx.stage.querySelector?.('.workout-panel [data-move="pause"]')?.getAttribute('aria-pressed')==='true';
  function tick(){
    if(!active())return;
    if(frozen()){last=now();return;}
    const at=now(),dt=globalThis.document?.hidden?0:Math.min(1,(at-last)/1000);last=at;
    // Only while something runs: waiting for 繼續 or an answer, he lives on and still goes to bed.
    ctx.fpv.holdLife?.(!paused&&current?.state!=='ask');
    const it=current;
    if(!it){
      if(away&&walking())goIn(items.find(i=>i.state==='wait')??{},dt);
      return next();
    }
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

  function begin(steps,hold=false){
    let handle;
    items=steps.map(item);paused=hold;ask=null;first=true;
    command('plan:'+ ++serial,'連續指令',t=>{
      ticket=t;handle=t;
      if(ctx.stage?.dataset)ctx.stage.dataset.homeList='1';   // no welcome breaks in (dog_care.js)
      t.stop=()=>{ticket=null;drop();items=[];finish('cancel');};
      ctx.fpv.holdLife?.(true);last=now();
      timer=every(tick,200);
      if(hold)paint();else next();
    },'nlPlan');
    return Object.assign(()=>handle.cancel(),{ticket:handle});
  }

  // A button, the director or 看這一刻 holds the ticket of what it asked for, not of the whole list:
  // a second tap puts that down and the rest goes on.
  function own(list){
    const open=i=>['wait','now','ask'].includes(i.state);
    const ticket={follow:null,progress(){},
      get state(){
        if(ticket.follow)return ticket.follow.state;
        if(active()&&(list.some(i=>items.includes(i)&&open(i))||ask?.list===list))return 'running';
        if(list.every(i=>i.state==='done'))return 'done';
        return list.some(i=>i.state==='skip'&&i.why!=='已跳過')?'fail':'cancel';
      },
      get detail(){return ticket.follow?.detail??list.find(i=>i.why)?.why??'';},
      cancel(){
        if(ticket.follow)return ticket.follow.cancel();
        if(ask?.list===list){ask=null;paint();return;}
        for(const i of list)if(items.includes(i))actions.skip(i);
      }
    };
    return Object.assign(()=>ticket.cancel(),{ticket});
  }

  const actions={
    endWalk,
    cancel(){command.cancelAll();ctx.fpv.stopOwner?.();if(ctx.care?.holding)ctx.care.carry.down();cancel();},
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
      if(replace){cancel();q.handle.ticket.follow=go(q.steps).ticket;}
      else{items.push(...q.list);paint();next();}
    }
  };

  // Every new command comes through here. previous: the cancel of the command before it.
  function go(steps,previous){
    const order=new Event('home3d:order');
    order.moves=steps.some(s=>!BESIDE.includes(s.kind));   // false: lights, camera…, nobody is needed
    globalThis.dispatchEvent?.(order);   // director.js gives way
    const chain=steps.length>1||steps[0].unclear;
    if(!active()){
      // A light or the camera runs beside what is under way: that goes on, and stays what 停 and
      // the next command end.
      if((!chain&&BESIDE.includes(steps[0].kind))||steps.every(s=>s.kind==='timed')){
        const beside=runPlan(steps,ctx);
        return previous?Object.assign(()=>{previous();beside();},{ticket:beside.ticket}):beside;
      }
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
      const list=steps.map(item),asked=own(list);
      ask={steps,list,handle:asked,count:waiting()};paint();
      return asked;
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
    // 放下 also ends the pickup and what was to follow it, or he would lift her again.
    if(steps[0].kind==='putdown')for(const i of items)
      if(i.state!=='done'&&['hold','lap'].includes(i.step.kind))Object.assign(i,{state:'skip',why:'已取消'});
    // Asked for now what was waiting anyway: once is enough.
    items=items.filter((i,n)=>n<at||i.state!=='wait'||i.step.kind!==steps[0].kind||i.step.dog!==steps[0].dog||i.step.value!==steps[0].value);
    const list=steps.map(item),held=paused&&items.slice(at).find(i=>i.state==='wait');
    items.splice(at,0,...list);
    if(held)held.hold=true;
    paused=false;first=false;next();paint();
    return own(list);
  }
  // 「等一下再做」: into the list, after whatever else is there; alone, it waits for 繼續.
  function later(steps,previous){
    if(!active()){previous?.();return begin(steps,true);}
    const it=current;
    if(it){drop();items.splice(items.indexOf(it),1);items.push(Object.assign(it,{state:'wait',why:''}));}
    else{const held=items.find(i=>i.state==='wait'||i.state==='ask');if(held)items.push(...items.splice(items.indexOf(held),1));}
    if(waiting()<2)paused=true;
    else next();
    paint();
    return Object.assign(()=>cancel(),{ticket});
  }
  return {go,later,cancel,tick,actions,get active(){return active();},get items(){return items;},get paused(){return paused;},get ask(){return ask;}};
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
  return ({items,paused,ask,away,active},actions)=>{
    const key=JSON.stringify([items.map(i=>[i.label,i.state,i.why]),paused,ask?.count,away,active]);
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
    if(away){
      const q=el('p','散步結束後開始',box);
      el('button','現在結束散步',q,()=>actions.endWalk());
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
