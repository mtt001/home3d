import {command,explain} from './command_feedback.js';

const ids=['狗-1','狗-2'];
export function dogTrip(step,{brain,rooms,visible=()=>true},ticket){
  const b=brain(), dogs=step.dog===2?ids:[ids[step.dog]];
  if(!b||b.guiding||dogs.some(id=>!visible(id)||!b.poses.some(p=>p.id===id)||b.isPlaying(id))){
    ticket.fail('狗狗不在場或正在互動');return;
  }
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
      jobs.push({goal,cancel:()=>b.playEnd(token),get state(){
        if(!b.ownsMove(token))return 'fail';
        return pose.playArrived&&Math.hypot(pose.x-goal.x,pose.y-goal.y)<15?'done':'running';
      }});
    }
  }
  const deadline=Date.now()+60000;
  function check(){
    if(ticket.state!=='running')return stop();
    if(brain()!==b||dogs.some(id=>!visible(id))||jobs.some(j=>j.state==='fail'))return fail('動作中斷，請確認狗狗與家具位置');
    if(Date.now()>deadline)return fail('等待逾時，請清出通道');
    const count=jobs.filter(j=>j.state==='done').length;
    if(count===dogs.length){
      if(step.kind==='room')stop();
      ticket.done();return;
    }
    // The landing zone can only serve one jump at a time.
    if(step.kind==='sofa'&&count===jobs.length){
      const job=b.requestSofa(dogs[count]);
      if(!job)return fail('沙發或起跳處忙碌，請稍後再試');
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
      ticket.stop=()=>{};ticket.done();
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

export function dispatch(step,ctx){
  const {kind,dog,label}=step,{fpv,play,solar,allowed}=ctx;
  if(!allowed())return explain(kind,label,'請先返回室內並結束編輯');
  const handled=ctx.companion?.handle(step,ctx);
  if(handled)return handled;
  if(['room','sofa'].includes(kind))return command(label,label,t=>dogTrip(step,ctx,t),'dogTrip');
  if(['time','on','off'].includes(kind))return command(label,label,t=>{solar(step);t.done();});
  if(['tv','workout','rest'].includes(kind)){
    if(!fpv.active&&kind!=='rest')fpv.setActive(true);
    if(!fpv.active)return explain(kind,label,'請先進入走動模式');
    return fpv.runOwnerCommand(kind);
  }
  if(['sit','down','spin'].includes(kind))return command(label,label,t=>dogTrick(step,ctx,t),'dogTrick');
  if(kind==='bark')return command(label,label,t=>dogBark(step,ctx,t),'dogBark');
  if(kind==='pet'&&fpv.active)return explain(kind,label,'請先退出走動，或走近狗狗按摸摸');
  return play.runCommand(kind,ids[dog]||'');
}

// Each child keeps its native feedback and cancellation. No fixed-duration
// guesses about when an animation, route or interaction has finished.
export function runPlan(steps,ctx){
  const run=step=>dispatch(step,ctx);
  if(steps.length===1)return sequence(steps,run);
  const plan=command(steps.map(s=>s.label).join(' › '),'連續指令',t=>{
    t.stop=sequence(steps,run,setTimeout,t);
  },'nlPlan');
  return Object.assign(()=>plan.cancel(),{ticket:plan});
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
