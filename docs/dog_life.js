// One low-frequency household cue at a time. The brain owns pathfinding,
// reservations and the right to preempt; this layer never teleports a dog.
import {idleClips,chooseIdle,nesting} from './dog_naturals.js';
import * as Traits from './dog_traits.js';
export function household(model,agents,free,route){
  const centre=o=>o&&({x:(o.x0+o.x1)/2,y:(o.y0+o.y1)/2});
  const door=centre(model.openings?.find(o=>o.style==='entry'));
  const windowPoint=centre(model.openings?.find(o=>o.style==='living_street'));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  let rainAt=0,lastThunder=0;
  let sound=false,near=false,next=8,turn=0;
  function clear(a){
    if(!a.life)return;
    a.life=null;
    if(a.nextAction==='life'){
      if(a.guideRoute||a.guidePaused||a.play){a.nextAction=null;return;}
      a.path=[];a.pathIndex=0;a.goal=null;a.nextAction=null;
      a.speed=a.speedTarget=0;a.state='idle';a.until=a.clock;
    }
  }
  function rest(a,kind,state,seconds,target){
    a.life={kind,target,start:a.clock};a.nextAction='life';a.state=state;a.until=a.clock+seconds;
    a.path=[];a.pathIndex=0;a.goal=null;a.speed=a.speedTarget=0;
  }
  function go(a,kind,destination,target,speed){
    const point=free(destination);
    if(!point||dist(point,destination)>88||!route(a,point,'walk',Math.atan2(target.y-point.y,target.x-point.x)))return false;
    a.nextAction='life';a.life={kind,target,walking:true};a.speedTarget=speed;return true;
  }
  function arrive(a){
    const {kind,target}=a.life;
    if(kind==='shelter'){rest(a,kind,'down',13,target);return}
    if(['desk','beg','company'].includes(kind)){
      rest(a,kind,kind==='desk'?'down':'sit',kind==='company'?8:16,target);
      return;
    }
    if(kind==='meet'){
      const mate=agents.find(b=>b.life?.kind==='waitMate');
      if(mate&&dist(a.item,mate.item)<74){
        for(const [first,other] of [[a,mate],[mate,a]]){
          const t=other.item;
          rest(first,first===a?'groom':'relax','sit',5,t);
          first.item.angle=Math.atan2(t.y-first.item.y,t.x-first.item.x);
        }
      }else clear(a);
      return;
    }
    rest(a,kind,kind==='follow'?'down':'sit',kind==='window'?11:6,target);
  }
  function tick(room,blocked,phase){
    const owner=room?.owner,atDoor=!!(owner&&door&&dist(owner,door)<75);
    const signal=!!room?.doorSound,ring=signal&&!sound||atDoor&&!near;
    sound=signal;near=atDoor;
    const now=agents[0]?.clock??0;
    for(const a of agents)if(a.life&&(blocked||!room?.life||a.nextAction!=='life'||(!a.life.walking&&a.clock>=a.until)))clear(a);
    if(blocked||!room?.life||!agents.length)return;
    const ready=a=>!a.visit&&!a.reserved&&a.state!=='eat'&&a.nextAction!=='eat';
    if(!room.raining){rainAt=0;lastThunder=0}
    if(room.thunder&&owner&&lastThunder!==room.thunder){
      const sara=agents.find(a=>a.item.id==='狗-2');
      if(sara&&ready(sara)){
        lastThunder=room.thunder;
        clear(sara);
        const yaw=owner.yaw||0;
        const behind={x:owner.x-46*Math.sin(yaw),y:owner.y+46*Math.cos(yaw)};
        if(!go(sara,'shelter',behind,{...owner},90))rest(sara,'shelter','down',9,owner);
      }
    }
    if(agents.some(a=>a.life?.kind==='shelter'))return;
    if(room.raining&&!ring&&now>=rainAt&&!room.ownerActivity){
      rainAt=now+38;
      for(const a of agents)if(ready(a)&&!a.life){
        if(a.item.id==='狗-1'&&windowPoint&&phase!=='sleep'&&
           go(a,'window',{x:windowPoint.x,y:windowPoint.y+80},windowPoint,56))continue;
        rest(a,'rain','down',16,windowPoint);
      }
      return;
    }
    const activity=room.needs&&Traits.activity?.(room);
    const person=room.ownerActivity;
    if(activity==='beg'||activity==='desk'){
      for(const a of agents){
        if(!ready(a)||a.life?.kind===activity&&dist(person,a.life.target)<42)continue;
        if(a.clock<(a.ownerRetry??0))continue;
        a.ownerRetry=a.clock+1;
        const yaw=person.yaw||0,side=a.index?53:-53;
        const point={x:person.x+side*Math.cos(yaw)-38*Math.sin(yaw),y:person.y+side*Math.sin(yaw)+38*Math.cos(yaw)};
        clear(a);go(a,activity,point,{...person},activity==='beg'?102:76);
      }
      return;
    }
    for(const a of agents)if(a.life?.kind==='nest'){
      const t=a.clock-a.life.start;
      a.item.angle=a.life.heading+nesting(t);
      a.state=t>=6?'down':'stand';
    }
    if(activity==='tv')return;
    if(ring&&door){
      for(const a of agents)if(ready(a)){
        clear(a);
        go(a,'welcome',{x:door.x-78,y:door.y+(a.index?30:-30)},door,112);
      }
      next=now+20;return;
    }
    for(const a of agents){
      if(a.life?.kind==='follow'&&owner&&dist(a.life.target,owner)>72&&now>=(a.repath??0)){
        a.repath=now+1;
        go(a,'follow',{x:owner.x-62,y:owner.y+26},{...owner},65);
      }
    }
    if(room.needs&&owner&&now>=next){
      const dog=agents.find(a=>ready(a)&&!a.life&&a.needs&&Traits.desire?.(a.item.id,a.needs)==='attention');
      if(dog&&go(dog,'company',{x:owner.x+(dog.index?55:-55),y:owner.y+30},{...owner},79)){next=now+15;return;}
    }
    if(now<next||agents.some(a=>a.life)||phase==='sleep'||phase==='nap')return;
    if(agents.some(a=>a.clock<a.pairWake))return;
    next=now+13+agents[0].random()*13;
    const candidates=agents.filter(a=>ready(a)&&!a.path.length);
    if(!candidates.length){next=now+2;return;}
    const a=candidates[turn++%candidates.length],b=candidates.find(o=>o!==a);
    const hour=room.hour,pick=a.random();
    if(owner&&hour>=20&&hour<23&&(turn===1||pick<.68)){
      if(go(a,'follow',{x:owner.x-62,y:owner.y+26},{...owner},65))return;
    }
    if(b&&pick<.21&&dist(a.item,b.item)>=64){
      const target=free({x:b.item.x-48,y:b.item.y});
      if(target&&dist(target,b.item)>35&&dist(target,b.item)<67&&go(a,'meet',target,b.item,62)){
        rest(b,'waitMate','sit',12,a.item);return;
      }
    }
    if(b&&dist(a.item,b.item)<64&&pick<.55){
      for(const [first,other] of [[a,b],[b,a]]){
        const t=other.item;
        rest(first,first===a?'groom':'relax','sit',5,t);
        first.item.angle=Math.atan2(t.y-first.item.y,t.x-first.item.x);
      }
      return;
    }
    if(windowPoint&&hour>=6&&hour<19&&pick<(room.needs?Traits.personality?.(a.item.id).curiosity*.55:.45)&&
      go(a,'window',{x:windowPoint.x+(a.index?40:-40),y:windowPoint.y+115},windowPoint,56))return;
    if(room.dogLife){
      const kind=chooseIdle(a);
      rest(a,kind,...idleClips[kind]);
      a.life.heading=a.item.angle||0;
      return;
    }
    if(pick<.64)rest(a,'stretch','stretch',2.4);
    else if(pick<.83)rest(a,'scratch','sit',3.1);
    else rest(a,'shake','stand',1.6);
  }
  return {tick,arrive};
}
