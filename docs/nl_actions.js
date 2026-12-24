import {outfitChoice} from './outfit_choice.js';
import {scenes} from './nl_grammar.js';
import {cameraChoice} from './camera_choice.js';
import {command,explain} from './command_feedback.js';

/** Has `ms` of picture passed? Counted by frames: a hidden or 暫停 page moves nobody, so it must not
 * time anybody out. Without frames (Node) it is the clock. */
export function pictureDeadline(ms,frame=globalThis.requestAnimationFrame){
  if(!frame){const end=Date.now()+ms;return ()=>Date.now()>end;}
  let left=ms,last;
  const tick=t=>{
    if(last!==undefined&&!globalThis.document?.getElementById?.('stage')?.hasAttribute?.('data-home-paused'))left-=Math.min(100,Math.max(0,t-last));
    last=t;if(left>0)frame(tick);
  };
  frame(tick);
  return ()=>left<=0;
}

const ids=['狗-1','狗-2'];
// How long a dog stays in the room it was sent to before the household takes it back.
const STAY=15000;
export function dogTrip(step,{brain,rooms,visible=()=>true},ticket){
  const b=brain(), dogs=step.dog===2?ids:[ids[step.dog]];
  if(!b||dogs.some(id=>!visible(id)||!b.poses.some(p=>p.id===id))){
    ticket.fail('狗狗不在場或正在互動');return;
  }
  if(b.guiding||dogs.some(id=>(b.isHeld??b.isPlaying)(id))){
    ticket.fail('狗狗正在玩或帶路中，結束後再叫牠');return;
  }
  const why=dogs.map(id=>b.refusal?.(id,step.kind)).find(Boolean);
  if(why){ticket.fail(why);return;}
  const jobs=[];
  let timer;
  const stop=()=>{clearTimeout(timer);for(const job of jobs)job.cancel();};
  const fail=reason=>{stop();ticket.fail(reason);};
  ticket.stop=stop;
  if(step.kind==='room'){
    const room=rooms.find(r=>r.name.startsWith(step.room));
    // One dog leads and the other follows, so they do not meet in the doorway.
    const plan=b.tripPlan?b.tripPlan(dogs,room?.points):dogs.reduce((list,id)=>{
      list.push({id,goal:b.tripGoal(id,room?.points,list[0]?.goal)});return list;},[]);
    if(!plan)return fail('找不到安全路線，請確認通道');
    for(const {id,goal,behind} of plan){
      const token={trip:true,behind};
      if(!goal||!b.playMove(id,goal,95,token))return fail('找不到安全路線，請確認通道');
      const pose=b.poses.find(p=>p.id===id);
      jobs.push({goal,token,cancel:()=>b.playEnd(token),get state(){
        if(!b.ownsMove(token))return 'fail';
        return pose.playArrived&&Math.hypot(pose.x-goal.x,pose.y-goal.y)<15?'done':'running';
      }});
    }
  }
  const late=pictureDeadline(60000);
  function check(){
    if(ticket.state!=='running')return stop();
    const lost=jobs.find(j=>j.state==='fail');
    if(brain()!==b||dogs.some(id=>!visible(id))||lost)return fail(lost?.reason||'動作中斷，請確認狗狗與家具位置');
    if(late())return fail('等待逾時，請清出通道');
    const count=jobs.filter(j=>j.state==='done').length;
    if(count===dogs.length){
      if(step.kind==='room'){
        // Without this the life scene called the dog straight back and the trip looked like nothing.
        // The hold is `soft`: any new command takes the dog at once.
        for(const j of jobs)Object.assign(j.token,{trip:false,soft:true});
        setTimeout(stop,STAY);
      }
      ticket.done();return;
    }
    // The landing zone can only serve one jump at a time.
    if(step.kind==='sofa'&&count===jobs.length){
      const job=b.requestSofa(dogs[count]);
      if(!job)return fail('畫面還在準備，或狗狗正在玩、帶路中，請稍後再叫牠上沙發');
      jobs.push(job);
    }
    ticket.progress((step.kind==='sofa'?'前往沙發':'走向房間')+' '+count+'/'+dogs.length);
    timer=setTimeout(check,100);
  }
  check();
}

export function dogTrick(step,ctx,ticket){
  const {visible=()=>true}=ctx,dogs=step.dog===2?ids:[ids[step.dog]];
  // 「過來」 ends in the play game's hold; a voice 坐下 / 轉圈 right after it takes over.
  if(!ctx.brain()&&ctx.play?.game?.phase)ctx.play.game.stop();
  const b=ctx.brain();
  if(!b?.playTrick||dogs.some(id=>!visible(id)||!b.poses.some(p=>p.id===id)))return ticket.fail('狗狗不在場或正在互動');
  const why=dogs.map(id=>b.refusal?.(id,step.kind)).find(Boolean);
  if(why)return ticket.fail(why);
  const tokens=dogs.map(id=>b.playTrick(id,step.kind));
  if(tokens.some(t=>!t)){for(const t of tokens)if(t)b.playEnd(t);return ticket.fail('狗狗正在忙，請稍後再試');}
  for(const id of dogs)globalThis.dispatchEvent?.(new CustomEvent('home3d:dog-cue',{detail:{id,action:step.kind==='spin'?'invite':'call'}}));
  const release=()=>{for(const t of tokens)b.playEnd(t);};
  let timer;
  ticket.stop=()=>{clearTimeout(timer);release();};
  const start=Date.now();
  (function check(){
    if(ticket.state!=='running')return;
    if(!tokens.every(t=>b.ownsMove(t)))return ticket.fail('動作被打斷了');
    if(step.kind==='spin'?tokens.every(t=>t.done):Date.now()-start>900){
      ticket.stop=()=>{};for(const t of tokens)t.soft=true;ticket.done();
      // Spin hands the dogs back right away; sit / down stay a while like a real 「等」.
      if(step.kind==='spin')release();else setTimeout(release,9000);
      return;
    }
    ticket.progress(step.label);
    timer=setTimeout(check,100);
  })();
}

// 「瑪吉叫」: a bark test the owner can trust (12/21). The bark module answers in the
// event detail whether it really played, so a silent iPad says why instead of failing quietly.
export function dogBark(step,ctx,ticket){
  const {visible=()=>true}=ctx,dogs=step.dog===2?ids:[ids[step.dog]];
  if(dogs.some(id=>!visible(id)))return ticket.fail('狗狗不在場');
  const results=dogs.map((id,i)=>{
    const detail={id,action:'bark',result:{played:false,reason:'叫聲功能沒有載入'}};
    const fire=()=>globalThis.dispatchEvent?.(new CustomEvent('home3d:dog-cue',{detail}));
    if(i===0)fire();else setTimeout(fire,700);
    return detail.result;
  });
  const first=results[0];
  if(!first.played)return ticket.fail(first.reason);
  ticket.progress('汪！');
  setTimeout(()=>{if(ticket.state==='running')ticket.done();},dogs.length>1?1300:700);
}

// The toy play's 「叫過來」 only works with the owner inside the living room (dog_play.js
// `inside`), but life mode starts in the dining room. Elsewhere the dogs walk up to him and sit.
const inLiving=p=>p.x>=640&&p.x<=920&&p.y>=75&&p.y<=370;
export function dogCome(step,ctx,ticket){
  const {visible=()=>true}=ctx,dogs=step.dog===2?ids:[ids[step.dog]];
  if(ctx.play?.game?.phase)ctx.play.game.stop();
  const b=ctx.brain(),owner=ctx.fpv.playOwner;
  if(!owner||!b?.playMove||b.guiding||dogs.some(id=>!visible(id)||!b.poses.some(p=>p.id===id)))return ticket.fail('狗狗不在場或正在互動');
  const why=dogs.map(id=>b.refusal?.(id)).find(Boolean);
  if(why)return ticket.fail(why);
  // fpv yaw 0 faces -y, so the spot 55 cm ahead of the owner is at yaw - 90°; two dogs stand side by side.
  const ahead=owner.yaw-Math.PI/2;
  const goals=dogs.map((id,i)=>{
    const side=dogs.length>1?(i?40:-40):0;
    return {x:owner.x+Math.cos(ahead)*55-Math.sin(ahead)*side,y:owner.y+Math.sin(ahead)*55+Math.cos(ahead)*side};
  });
  if(goals.length>1&&b.playPoint)goals[1]=beside(b,goals[0],goals[1]);
  // One called while the other already lies on that spot: stop beside her, not inside her.
  const other=goals.length===1&&b.playPoint&&b.poses.find(p=>p.id!==dogs[0]);
  if(other)goals[0]=beside(b,other,goals[0]);
  const jobs=dogs.map((id,i)=>{
    const token={come:true};   // called to him: she stays, also in his way
    return b.playMove(id,goals[i],95,token)?{id,token,sat:null}:null;
  });
  let timer;
  const release=()=>{for(const j of jobs)if(j)b.playEnd(j.sat||j.token);};
  ticket.stop=()=>{clearTimeout(timer);release();};
  const fail=reason=>{ticket.stop();ticket.fail(reason);};
  if(jobs.some(j=>!j))return fail('找不到安全路線，請確認通道');
  const late=pictureDeadline(30000);
  function check(){
    if(ticket.state!=='running')return;
    for(const j of jobs){
      if(j.sat)continue;
      if(!b.ownsMove(j.token))return fail('動作被打斷了');
      if(b.poses.find(p=>p.id===j.id).playArrived){
        j.sat=b.playTrick(j.id,'sit');
        if(!j.sat)return fail('動作被打斷了');
      }
    }
    if(jobs.every(j=>j.sat)){
      for(const j of jobs)j.sat.soft=true;
      ticket.stop=()=>{};ticket.done();
      setTimeout(release,9000);
      return;
    }
    if(late())return fail('等待逾時，請清出通道');
    ticket.progress('走向主人');
    timer=setTimeout(check,100);
  }
  // Wait for a frame: pose.playArrived may still describe the previous move.
  ticket.progress('走向主人');
  timer=setTimeout(check,250);
}

// With him out of reach (a room behind a door) both spots snap to the same free cell and one dog
// sat inside the other. Give the second dog the nearest free place a body length from the first.
function beside(b,first,second){
  const a=b.playPoint(first),apart=p=>p&&a&&Math.hypot(p.x-a.x,p.y-a.y)>=60;
  let p=b.playPoint(second);
  if(!a||apart(p))return second;
  for(const reach of [70,90,120,160]){
    let best=null,score=Infinity;
    for(let i=0;i<12;i++){
      p=b.playPoint({x:a.x+reach*Math.cos(i*Math.PI/6),y:a.y+reach*Math.sin(i*Math.PI/6)});
      const d=p&&Math.hypot(p.x-second.x,p.y-second.y);
      if(apart(p)&&d<score){best=p;score=d;}
    }
    if(best)return best;
  }
  return second;
}

// 「摸摸」 while walking about: he frees his hands, the dogs come and sit, and he pets one after the other.
export function dogPet(step,ctx,ticket){
  const {fpv,play}=ctx,queue=step.dog===2?[0,1]:[step.dog];
  let timer,child=null,again=false,retried=false,moved=false;
  ticket.stop=()=>{clearTimeout(timer);play.attend?.();child?.stop?.();};
  const later=(f,ms=150)=>{timer=setTimeout(()=>{if(ticket.state==='running')f();},ms);};
  // Feeding and walks are never broken into.
  const phase=play.game?.phase,was=fpv.ownerActivity?.id;
  if(was==='feed'||['supper','meal','full'].includes(phase))return ticket.fail('正在餵飯，吃完再摸');
  if(fpv.leashed||ctx.brain?.()?.guiding)return ticket.fail('正在散步，回家後再摸');
  // What he was doing (the iPad, the TV, a book) goes on afterwards; a stop or a new command does not.
  const resume=()=>{
    if(was==='tv')fpv.runOwnerCommand?.('tv');else if(was)fpv.startScene?.(was,'繼續剛才的事');
  };
  const come=(dog,next)=>{
    play.attend?.(ids[dog]??ids[0],()=>ticket.state==='running');
    ticket.progress('「'+['瑪吉','莎拉','瑪吉、莎拉'][dog]+'，過來！」');
    child={get state(){return ticket.state;},progress:t=>ticket.progress(t),fail(r){
      // Something else took a dog on the way (the house is still settling in): call once more.
      if(retried)return ticket.fail(r);
      retried=true;later(()=>come(dog,next),700);
    },done:next,stop(){}};
    dogCome({...step,kind:'call',dog},ctx,child);
  };
  const busy=()=>!!(fpv.ownerActivity||fpv.playBlocked);
  function pet(){
    if(!queue.length){ticket.stop=()=>{};ticket.done();return resume();}
    const id=ids[queue[0]],until=Date.now()+1500,patience=Date.now()+8000;
    (function reach(){
      if(play.canTouch(id)){
        // The petting game is a living-room one. Elsewhere walk there first, without trying and
        // showing a refusal on the way.
        if(!moved&&play.roomFor&&!play.roomFor())return roomier();
        again=false;
        const knelt=fpv.playOwner,game=play.runCommand('touch',id);
        child={stop(){if(game?.state==='running')game.cancel();}};
        return (function follow(){
          if(game?.state==='running'){ticket.progress(game.detail||'摸摸中');return later(follow,200);}
          // No room to kneel here (the table beside him): go to the living room once, as when she
          // cannot reach him. A new command or a stop is not that.
          // A dog still on her way (just called): wait for her instead of giving up.
          if(game?.state==='fail'&&Date.now()<patience&&ctx.brain?.()?.poses?.some(p=>p.playArrived===false))return later(reach,700);
          if(game?.state==='fail'&&!moved)return roomier(game.detail);
          if(game?.state!=='done')return ticket.fail(game?.detail||'摸摸中斷了');
          // He walked off in the middle of it (a tap on the floor): leave him to it.
          const now=fpv.playOwner;
          if(fpv.playBlocked||knelt&&now&&Math.hypot(now.x-knelt.x,now.y-knelt.y)>20){ticket.stop=()=>{};return ticket.done();}
          queue.shift();later(pet);
        })();
      }
      if(Date.now()<until)return later(reach);
      if(again)return roomier();
      again=true;come(queue[0],()=>later(pet));
    })();
  }
  const start=()=>come(step.dog,()=>later(pet));
  // Too narrow here (beside the fridge): he goes to the living room and calls them there.
  function roomier(why='狗狗靠不過來，請換個寬一點的地方'){
    const halt=!moved&&fpv.walkOwner?.({x:840,y:340});
    if(!halt)return ticket.fail(why);
    moved=true;again=retried=false;child={stop:halt};
    const late=pictureDeadline(30000);
    ticket.progress('這裡太窄，走到客廳再摸');
    later(function arrive(){
      const at=fpv.playOwner;
      if(!at)return ticket.fail('已離開室內');
      if(inLiving(at)&&!busy())return come(queue.length>1?2:queue[0],()=>later(pet));
      if(late()){halt();return ticket.fail('主人走不到客廳，請先移開通道上的東西');}
      later(arrive,200);
    },300);
  }
  if(!busy())return start();
  const at=fpv.playOwner,busyTooLong=pictureDeadline(12000);
  if(at)fpv.walkOwner?.({x:at.x,y:at.y});   // ends what he is doing; he need not go anywhere
  ticket.progress('主人先放下手邊的事');
  (function free(){
    if(!busy())return start();
    if(busyTooLong())return ticket.fail('主人正在忙，請等一下再試');
    later(free,200);
  })();
}

// 「去玩玩」: a short run about wherever the dogs are, two hops with a turn, and they are free again.
export function dogRomp(step,ctx,ticket,random=Math.random){
  const {visible=()=>true}=ctx,dogs=step.dog===2?ids:[ids[step.dog]];
  if(ctx.play?.game?.phase)ctx.play.game.stop();
  const b=ctx.brain();
  if(!b?.playMove||b.guiding||dogs.some(id=>!visible(id)||!b.poses.some(p=>p.id===id)))return ticket.fail('狗狗不在場或正在互動');
  const why=dogs.map(id=>b.refusal?.(id)).find(Boolean);
  if(why)return ticket.fail(why);
  const pose=id=>b.poses.find(p=>p.id===id);
  const run=job=>{
    const at=pose(job.id),turn=random()*Math.PI*2;
    for(const reach of [190,130,80])for(let i=0;i<8;i++){
      const a=turn+i*Math.PI/4,token={};
      if(b.playMove(job.id,{x:at.x+Math.cos(a)*reach,y:at.y+Math.sin(a)*reach},150,token)){
        job.token=token;job.since=Date.now();return true;
      }
    }
    return false;
  };
  const jobs=dogs.map(id=>({id,legs:3}));
  let timer;
  const release=()=>{for(const j of jobs)if(j.token)b.playEnd(j.token);};
  ticket.stop=()=>{clearTimeout(timer);release();};
  const fail=reason=>{ticket.stop();ticket.fail(reason);};
  if(!jobs.every(run))return fail('這裡太擠，跑不開，請清出一點空間');
  function check(){
    if(ticket.state!=='running')return;
    for(const j of jobs){
      if(j.done)continue;
      if(!b.ownsMove(j.token))return fail('動作被打斷了');
      if(j.hop){j.done=j.token.done;continue;}
      const waited=Date.now()-j.since;
      if(waited<250||!pose(j.id).playArrived&&waited<5000)continue;
      if(--j.legs>0&&run(j))continue;
      j.token=b.playTrick(j.id,'spin');j.hop=true;
      if(!j.token)return fail('動作被打斷了');
    }
    if(jobs.every(j=>j.done)){ticket.stop=()=>{};release();return ticket.done();}
    ticket.progress('玩得正開心');
    timer=setTimeout(check,100);
  }
  ticket.progress('玩得正開心');
  timer=setTimeout(check,250);
}

// 丟球 and 找球球 are living-room games, so from anywhere else he walks there first.
export function fetchAfterWalk(step,ctx,ticket){
  const {fpv,play}=ctx;
  const halt=fpv.walkOwner?.({x:840,y:340});
  if(!halt)return ticket.fail('玩球要在客廳，主人走不過去，請先移開通道上的東西');
  let timer;
  ticket.stop=()=>{clearTimeout(timer);halt();};
  const late=pictureDeadline(30000);
  ticket.progress('主人先走到客廳');
  (function check(){
    if(ticket.state!=='running')return;
    const at=fpv.playOwner;
    if(!at)return ticket.fail('已離開室內，沒有玩球');
    if(inLiving(at)&&!fpv.playBlocked&&!fpv.ownerActivity){
      const game=play.runCommand(step.kind,ids[step.dog]||'');
      if(game&&ticket.own){game.own=true;ticket.game=game;}
      if(step.kind!=='search'||!game)return game?.state==='fail'?ticket.fail(game.detail):ticket.done();
      // Finished only when the ball lies at his feet, not when she sets off.
      ticket.stop=()=>{clearTimeout(timer);if(game.state==='running')game.cancel();};
      return (function follow(){
        if(ticket.state!=='running')return;
        if(game.state==='running'){ticket.progress(game.detail||'在找球');timer=setTimeout(follow,200);return;}
        ticket.stop=()=>{};
        if(game.state==='done')ticket.done();else ticket.fail(game.detail||'找球中斷了');
      })();
    }
    if(late())halt();
    if(late())return ticket.fail('主人走不到客廳，請先移開通道上的東西');
    timer=setTimeout(check,200);
  })();
}

// He throws the ball by himself while nobody gives a command (owner_wander.js). One throw per start().
export function wanderPlay(ctx,random=Math.random){
  let ticket=null,throws=0;
  const playing=()=>!!ctx.play?.game?.phase||ticket?.state==='running';
  const again=()=>{
    const at=ctx.fpv.playOwner,step={kind:'fetch',dog:random()<.5?0:1};
    if(!at||!ctx.allowed()||!ctx.play)return false;
    // `own`: nobody asked for this game, so breaking it off is no failure (dog_play.js).
    if(Math.hypot(at.x-840,at.y-340)<60&&!ctx.fpv.playBlocked&&!ctx.fpv.ownerActivity){
      ticket=ctx.play.runCommand('fetch',ids[step.dog]);
      if(ticket)ticket.own=true;
    }else ticket=command('wander-play','主人 → 跟狗玩',t=>{t.own=true;fetchAfterWalk(step,ctx,t);},'fetchWalk');
    throws++;
    return !!ticket&&ticket.state!=='fail';
  };
  return {
    start(){throws=0;return again();},
    busy(){return playing()||throws>0&&throws<3&&!(ticket?.interrupted||ticket?.game?.interrupted)&&
      ticket?.state!=='fail'&&ticket?.state!=='cancel'&&again();},
    stop(){throws=3;},   // the throw in the air is finished first
    // He is sent elsewhere: over at once, on the way to the rug or in the middle of a throw.
    drop(){
      throws=3;
      if(ticket?.own&&ticket.lane==='fetchWalk'&&ticket.state==='running'){const halt=ticket.stop;ticket.done();halt?.();}
      ctx.play?.dropOwn?.();
    }
  };
}

// After a workout one of the dogs comes over to be petted (after_set.js).
export function afterPet(ctx,random=Math.random){
  return ()=>{
    if(!ctx.fpv.playOwner||!ctx.play?.canTouch||!ctx.allowed())return null;
    const step={kind:'pet',dog:random()<.5?0:1};
    return command('after-pet','主人 → 摸摸狗狗',t=>dogPet(step,ctx,t),'dogPet');
  };
}

// 蹲下・站起來・生活模式・開窗 are the page's own buttons: press the one that gets there, if not already there.
export function pressButton({kind,value},ctx,ticket){
  const {fpv,stage}=ctx;
  if(!fpv.active)fpv.setActive(true,{avatar:true});
  if(!fpv.active)return ticket.fail('請先進入走動模式');
  const [selector,on,wanted]=kind==='window'?['.window-lean button',b=>b.getAttribute('aria-pressed')==='true',!!value]
    :kind==='life'?['.quick [data-action="life"]',()=>stage.dataset.fpvLife==='1',true]
    :['.fpv-events .posture',b=>b.textContent.includes('站起'),kind==='crouch'];
  const button=stage?.querySelector(selector);
  if(!button||button.disabled)return ticket.fail('現在做不到，請稍後再試');
  if(on(button)!==wanted)button.click();
  ticket.done();
}

/** The walk's own 結束; while it still loads, the loading panel's 取消 (journey_player.js). After that
 * panel has closed there is nothing to press, so 結束 is pressed as soon as the walk is up. */
export function stopWalk(page=globalThis.document,later=globalThis.setTimeout){
  const c=page?.body?.classList;
  if(c?.contains('journey-active'))return page.querySelector?.('.journey-transport button:last-child')?.click();
  if(!c?.contains('journey-starting'))return;
  page.querySelector?.('.journey-loading button')?.click();
  let left=600;   // a minute at most
  const wait=()=>{
    if(c.contains('journey-active'))page.querySelector?.('.journey-transport button:last-child')?.click();
    else if(c.contains('journey-starting')&&--left>0)later(wait,100);
  };
  later(wait,100);
}

const DOG_GAMES=['sit','down','spin','call','fetch','search','meal','pet','romp','shake','wait','hide','photo','toys'];
export function dispatch(step,ctx){
  const {kind,dog,label}=step,{fpv,play,solar,allowed}=ctx;
  // 停止 is never refused, and ends a walk too, whether or not a plan started it.
  if(kind==='stop')return command('stop',label,t=>{
    command.cancelAll(t);fpv.stopOwner?.();
    stopWalk();
    t.done();
  });
  if(!allowed())return explain(kind,label,'請先返回室內並結束編輯');
  const handled=ctx.companion?.handle(step,ctx);
  if(handled)return handled;
  // A word for the dogs said from the overview: he goes indoors by himself, as for every activity.
  // Not during a walk, which has its own dogs.
  if(DOG_GAMES.includes(kind)&&!fpv.active&&fpv.setActive&&!globalThis.document?.body?.classList?.contains('journey-active')){
    fpv.setActive(true,{avatar:true});
    if(!fpv.active)return explain(kind,label,'請先進入走動模式');
    play?.sync?.();   // or its next frame would take the change of view as an end and drop the game
  }
  if(kind==='camera')return command(label,label,t=>{
    const why=cameraChoice.pick?cameraChoice.pick(step.view):cameraChoice.set(step.view)?'':'沒有這個鏡頭';
    why?t.fail(why):t.done();
  },'camera');
  if(kind==='outfit')return command(label,label,t=>{outfitChoice.pick(step.value);t.done();},'outfit');
  if(kind==='crouch'||kind==='stand'||kind==='life'||kind==='window')return command(label,label,t=>pressButton(step,ctx,t),'pressButton');
  // 「休息一下」: the workout ends if one runs; otherwise he sits down.
  if(kind==='break')return dispatch({...step,kind:ctx.stage?.dataset.fpvWorkout==='1'?'rest':'tv'},ctx);
  if(['room','sofa'].includes(kind))return command(label,label,t=>dogTrip(step,ctx,t),'dogTrip');
  if(['time','on','off'].includes(kind))return command(label,label,t=>{solar(step);t.done();});
  // Said during a set: half speed, normal speed, or the current item again from its start.
  if(kind==='coach')return command(label,label,t=>{
    if(fpv.coachWorkout?.(step.value))return t.done();
    t.fail(fpv.workoutProgram==='jog'?'超慢跑的節拍維持每分鐘 180 步，不放慢':
      ctx.stage?.dataset.fpvWorkout==='1'?'還沒開始示範':'現在沒有在運動');
  },'coach');
  if(kind==='area'){
    if(!fpv.active)fpv.setActive(true,{avatar:true});
    if(!fpv.active)return explain(kind,label,'請先進入走動模式');
    return fpv.chooseExercise(step.value+'-set');
  }
  // Both are sets of the indoor workout, not a scene at a piece of furniture.
  if(kind==='stretch'||kind==='baduanjin'||kind==='taichi'||kind==='yoga'){
    if(!fpv.active)fpv.setActive(true,{avatar:true});
    if(!fpv.active)return explain(kind,label,'請先進入走動模式');
    return fpv.chooseExercise((kind==='stretch'?'dynamic':kind)+'-set');
  }
  if(['tv','workout','rest'].includes(kind)){
    if(!fpv.active&&kind!=='rest')fpv.setActive(true,{avatar:true});
    if(!fpv.active)return explain(kind,label,'請先進入走動模式');
    return fpv.runOwnerCommand(kind);
  }
  if(['sit','down','spin'].includes(kind))return command(label,label,t=>dogTrick(step,ctx,t),'dogTrick');
  if(['brew','wash','balcony',...scenes].includes(kind)||kind==='meal'&&fpv.active&&fpv.playOwner&&!inLiving(fpv.playOwner)){
    if(!fpv.active)fpv.setActive(true,{avatar:true});
    if(!fpv.active)return explain(kind,label,'請先進入走動模式');
    return fpv.startScene(kind==='meal'?'feed':kind,kind==='meal'?'準備狗狗的飯':label);
  }
  if(kind==='romp')return command(label,label,t=>dogRomp(step,ctx,t),'dogTrick');
  if(kind==='bark')return command(label,label,t=>dogBark(step,ctx,t),'dogBark');
  if(['shake','wait','hide','photo','toys'].includes(kind))return ctx.games?ctx.games.command(kind,dog):explain(kind,label,'遊戲還沒載入，請稍後再試');
  if(kind==='together')return ctx.care?ctx.care.command(kind,dog):explain(kind,label,'照護功能還沒載入，請稍後再試');
  if(['groom','wipe','bath','dry','hold','putdown','lap'].includes(kind))return ctx.care?ctx.care.command(kind,dog):explain(kind,label,'照護功能還沒載入，請稍後再試');
  if(kind==='pet'&&fpv.active&&fpv.playOwner&&play.canTouch)return command(label,label,t=>dogPet(step,ctx,t),'dogPet');
  const busy=()=>!!(fpv.ownerActivity||fpv.playBlocked);
  if(kind==='call'&&fpv.active&&fpv.playOwner&&ctx.brain&&(!inLiving(fpv.playOwner)||busy()))
    return command(label,label,t=>dogCome(step,ctx,t),'dogTrick');
  if((kind==='fetch'||kind==='search')&&fpv.active&&fpv.playOwner&&fpv.walkOwner&&(!inLiving(fpv.playOwner)||busy()))
    return command(label,label,t=>fetchAfterWalk(step,ctx,t),'fetchWalk');
  return play.runCommand(kind,ids[dog]||'');
}

// A command given before the first picture is kept until that picture is there, however slow the device
// (owner 12/24). Anything refused after that is a real refusal and fails at once.
export const WAITING='準備中，畫面好了就執行';
const LOAD_LIMIT=20000;   // after the picture, for a part that never arrives; before it, only the text changes
export const STILL_WAITING='畫面還在準備，好了就執行';
const failedToLoad=()=>!!globalThis.document?.querySelector?.('.home-boot[data-failed]');
export function sceneLoading(ctx){
  const data=globalThis.document?.documentElement?.dataset;
  if(data&&!data.home3dDrawn)return true;
  return !!ctx.loading?.();
}

// Each child keeps its native feedback and cancellation. No fixed-duration
// guesses about when an animation, route or interaction has finished.
export function runPlan(steps,ctx){
  globalThis.dispatchEvent?.(new Event('home3d:command'));   // counts as being here (owner_wander.js)
  // One bark says 「聽到了」 (owner 12/22). The bark module keeps the quiet hours.
  const dog=steps.find(s=>s.dog!=null);
  if(dog&&dog.kind!=='bark'&&steps[0]===dog&&globalThis.CustomEvent)
    globalThis.dispatchEvent?.(new CustomEvent('home3d:dog-cue',{detail:{id:ids[dog.dog]||ids[0],action:'bark',times:1}}));
  const run=step=>dispatch(step,ctx);
  waiting?.cancel();   // only the newest command counts
  waiting=null;
  if(sceneLoading(ctx))return runWhenReady(steps,ctx,run);
  if(steps.length===1)return sequence(steps,run);
  const plan=command(steps.map(s=>s.label).join(' › '),'連續指令',t=>{
    t.stop=sequence(steps,run,setTimeout,t);
  },'nlPlan');
  return Object.assign(()=>plan.cancel(),{ticket:plan});
}

let waiting=null;
function runWhenReady(steps,ctx,run){
  const label=steps.map(s=>s.label).join(' › ');
  const ticket=command(label,label,t=>{
    const since=Date.now();
    let timer,drawnAt=null,told=false;
    t.waiting=true;
    t.stop=()=>clearTimeout(timer);
    t.progress(WAITING);
    timer=setTimeout(function check(){
      if(t.state!=='running')return;
      const now=Date.now(),data=globalThis.document?.documentElement?.dataset;
      if(!data||data.home3dDrawn)drawnAt??=now;
      if(!sceneLoading(ctx)){
        t.waiting=false;
        t.stop=sequence(steps,run,setTimeout,t);
      }else if(drawnAt===null&&failedToLoad()){
        t.waiting=false;t.fail('畫面載入失敗，請重新整理頁面');
      }else if(drawnAt!==null&&now-drawnAt>=LOAD_LIMIT){
        t.waiting=false;t.fail('畫面還沒準備好，請稍後再說一次');
      }else{
        if(!told&&now-since>=LOAD_LIMIT){told=true;t.progress(STILL_WAITING);}
        timer=setTimeout(check,100);
      }
    },100);
  },'nlWait');
  waiting=ticket;
  return Object.assign(()=>ticket.cancel(),{ticket});
}

export function sequence(steps,run,later=setTimeout,parent){
  let current,index=0;
  function next(){
    if(current?.state==='running')return later(next,100);
    if(parent&&parent.state!=='running')return;
    if(current?.state==='cancel')return parent?.cancel();
    if(current?.state==='fail')return parent?.fail(current.detail);
    if(index===steps.length)return parent?.done();
    const step=steps[index++];
    parent?.progress(index+'/'+steps.length+' '+step.label);
    try{current=run(step);}catch{current=null;}
    if(!current)current=explain('nl-error',step.label,'動作尚未就緒，請重試');
    if(parent||index<steps.length)later(next,550);
  }
  next();
  return Object.assign(()=>{index=steps.length;current?.cancel();},{ticket:current});
}
