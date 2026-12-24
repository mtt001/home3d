// One low-frequency household cue at a time. The brain owns pathfinding,
// reservations and the right to preempt; this layer never teleports a dog.
import {idleClips,chooseIdle,gazeClip,nesting} from './dog_naturals.js';
import * as Traits from './dog_traits.js';
export function household(model,agents,free,route,restingCell,roomForClip=()=>true,seed=0){
  const centre=o=>o&&({x:(o.x0+o.x1)/2,y:(o.y0+o.y1)/2});
  const door=centre(model.openings?.find(o=>o.style==='entry'));
  const windowPoint=centre(model.openings?.find(o=>o.style==='living_street'));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const headStart=55; // one body length in cm
  let rainAt=0,lastThunder=0;
  let sound=false,near=false,next=8,turn=0;   // turn counts the errands
  let napAt=null,watchAt=0,besideAt=45,dice=(1224+seed*7919)%2147483646+1;   // the next short daytime nap, one dog at a time (owner 12/24)
  const roll=()=>(dice=dice*48271%2147483647)/2147483647;   // its own, not the dogs' sequence
  // Who starts: 瑪吉 more often, never the same dog three times running.
  let lastLead=null,streak=0;
  function lead(list,chance=Traits.manners?.leadChance??.5){
    if(list.length<2)return list[0];
    const maji=list.find(a=>a.item.id==='狗-1')??list[0],other=list.find(a=>a!==maji);
    let a=roll()<chance?maji:other;
    if(a===lastLead&&streak>=2)a=a===maji?other:maji;
    streak=a===lastLead?streak+1:1;lastLead=a;return a;
  }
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
  const accompanying=kind=>kind==='beg'||kind==='desk'||kind==='tvSide';
  // Waiting beside him, one dog at a time does a little something and settles back.
  // No stretch here: the model has no blend into it from lying or sitting, the hind legs would jump.
  const FIDGETS={desk:['lick','yawn','scratch','belly'],tvSide:['yawn','lick','scratch','belly'],beg:['lie','scratch','lick','lie','yawn']};
  let whim=(77+seed*31)%2147483646+1;
  const fancy=()=>(whim=whim*48271%2147483647)/2147483647;
  function fidget(a,task){
    const f=task.fidget;
    if(f){if(a.clock>=f.until){task.fidget=null;a.state=f.back;}return;}
    task.fidgetAt??=a.clock+45+fancy()*30+a.index*20;
    if(a.clock<task.fidgetAt)return;
    if(agents.some(b=>b!==a&&b.life?.fidget)){task.fidgetAt=a.clock+8;return;}
    const list=FIDGETS[task.kind].filter(k=>k==='lie'||roomForClip(a,k));   // only what fits where she is
    if(!list.length){task.fidgetAt=a.clock+10;return;}
    task.fidgetAt=a.clock+35+fancy()*25;
    const kind=list[Math.floor(fancy()*list.length)];
    const [state,seconds]=kind==='lie'?['down',20+fancy()*25]:idleClips[kind];
    task.fidget={kind,start:a.clock,until:a.clock+seconds,back:a.state};
    a.state=state;
  }
  function go(a,kind,destination,target,speed,planned){
    const point=free(destination);
    if(!point||dist(point,destination)>88||!route(a,point,'walk',accompanying(kind)?null:kind==='beside'?target.angle:Math.atan2(target.y-point.y,target.x-point.x),planned))return false;
    a.nextAction='life';a.life={kind,target,walking:true};a.speedTarget=speed;return true;
  }
  // Close by him, in front where his hand reaches: 瑪吉 against his feet, 莎拉 a little further.
  function cuddle(a,owner){
    const yaw=owner.yaw||0,s=Math.sin(yaw),c=Math.cos(yaw),maji=a.item.id==='狗-1';
    const spots=maji?[[40,18],[40,-18],[48,0],[32,34],[32,-34],[-46,0]]:[[48,-42],[48,42],[62,0],[20,-60],[20,60],[-46,0]];
    // Never with the coffee table or the daybed between them.
    const open=point=>[1,2,3,4,5,6,7,8].every(i=>{
      const q={x:owner.x+(point.x-owner.x)*i/9,y:owner.y+(point.y-owner.y)*i/9},n=free(q);
      return n&&dist(n,q)<=14.2;
    });
    const mate=agents.find(b=>b!==a),taken=mate.goal??mate.item;   // not on top of the other one
    for(const [clear,off] of [[true,30],[false,30],[false,60]])for(const [f,r] of spots){
      const spot={x:owner.x+s*f+c*r,y:owner.y-c*f+s*r},point=free(spot);
      if(point&&dist(point,spot)<=off&&dist(point,taken)>=38&&(!clear||open(point))&&go(a,'shelter',spot,{...owner},maji?110:80))return true;
    }
    return false;
  }
  function arrive(a){
    const {kind,target}=a.life;
    if(accompanying(kind)){
      rest(a,kind,'stand',Infinity,target);
      a.life.facing=Math.atan2(target.y-a.item.y,target.x-a.item.x);
      return;
    }
    if(kind==='shelter'){rest(a,kind,'down',a.item.id==='狗-1'?30:26,target);return}
    if(kind==='company'){rest(a,kind,'sit',8,target);return}
    if(kind==='beside'){
      const mate=agents.find(b=>b!==a&&b.life?.kind==='waitMate');
      if(mate&&dist(a.item,mate.item)<60){
        const seconds=18+roll()*22;
        rest(a,'beside','down',seconds,{...mate.item});rest(mate,'waitMate','down',seconds,{...a.item});
      }else clear(a);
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
  // The sofa companion gets the spare cushion. The other lies opposite,
  // leaving the cushion and the landing clear. At a desk or meal, favour
  // different sides and reserve the first dog's destination while en route.
  function join(a,owner,activity,visit){
    if(a.clock<(a.ownerRetry??0))return;
    a.ownerRetry=a.clock+1;
    const yaw=owner.yaw||0,s=Math.sin(yaw),c=Math.cos(yaw);
    const readyToFollow=b=>b.item.visible!==false&&!b.visit&&!b.reserved;
    const other=agents.find(b=>a!==b&&b.life?.kind===activity);
    const reserved=other?.goal??other?.item;
    const forward=visit?40:activity==='beg'?-5:-29;
    const side=visit?((visit.seat.x-owner.x)*c+(visit.seat.y-owner.y)*s>0?-1:1):(a.index?1:-1);
    const offset=side*(visit?105:67);
    const ideal={x:owner.x+s*forward+c*offset,y:owner.y-c*forward+s*offset};
    const exclude=visit?[visit.seat,visit.from].filter(Boolean):[];
    if(reserved)exclude.push(reserved);
    const changing=visit&&visit===a.leaveSeat;
    // The second dog waits outside the narrow run-up until the first
    // has stepped off the landing into a free bay on the living-room floor.
    const plan=restingCell?restingCell(owner,ideal,exclude,a,changing):{goal:free(ideal)};
    if(plan?.goal){
      clear(a);
      if(!go(a,activity,plan.goal,{...owner},activity==='beg'?102:76,plan.path)||visit)return;
      // Sara watches the first approach before taking the reserved path.
      if(a.index&&other&&other.life?.walking){
        a.life.wait=a.clock+1.1+.25*Math.sin(a.clock);
        a.life.consider=true;
        a.speed=0;
      }else if(agents.some(b=>b!==a&&readyToFollow(b)&&dist(b.item,a.item)<130&&dist(b.item,owner)+headStart<dist(a.item,owner))){
        a.life.wait=a.clock+.6;
        a.speed=0;
      }
    }
  }
  function tick(room,blocked,phase){
    const owner=room?.owner,atDoor=!!(owner&&door&&dist(owner,door)<75);
    const signal=!!room?.doorSound,ring=signal&&!sound||atDoor&&!near;
    sound=signal;near=atDoor;
    const now=agents[0]?.clock??0;
    const ownerScene=room?.ownerActivity?.id;
    const routineBusy=phase==='nap'||phase==='sleep'||phase==='meal';
    const quiet=room?.life&&room.dogLife&&!blocked&&!routineBusy&&room.hour>=6&&room.hour<21&&
      ownerScene!=='feed'&&ownerScene!=='bowls'&&ownerScene!=='sleep';
    for(const a of agents){
      const wake=a.life?.kind==='nest'&&a.clock>=a.until&&a.nextAction==='life';
      if((wake||a.woke)&&quiet&&!a.asked&&!a.visit&&!a.reserved&&!a.path.length&&!a.leaveSeat&&!room.ownerActivity&&roomForClip(a,'stretch')){
        rest(a,'stretch',...idleClips.stretch);a.life.quiet=true;a.life.thenBack=true;
      }
      // Front first, then the hind legs.
      if(a.life?.thenBack&&a.clock>=a.until&&quiet&&!a.asked&&!a.visit&&!a.reserved&&roomForClip(a,'backStretch')){
        rest(a,'backStretch',...idleClips.backStretch);a.life.quiet=true;
      }
      a.woke=false;
      // He starts something (lies down, say): that comes first, and the storm sends nobody anywhere.
      if((a.life?.kind==='shelter'||a.life?.kind==='hark')&&room?.ownerActivity)clear(a);
      // She has had her look at the window: now near him.
      if(a.life?.kind==='hark'&&a.clock>=a.until&&!blocked&&room?.owner){
        clear(a);
        if(!cuddle(a,room.owner))rest(a,'shelter','down',12,room.owner);
      }
      if(a.life?.quiet&&(!quiet||a.asked||a.visit||a.reserved))clear(a);
      if(a.life&&(blocked||!room?.life||a.nextAction!=='life'||(!a.life.walking&&a.clock>=a.until)))clear(a);
    }
    if(blocked||!room?.life||!agents.length)return;
    const activity=room.needs&&Traits.activity?.(room);
    for(const a of agents)if(a.life?.nap&&(room.hour>=21||room.hour<6||activity==='tv'))clear(a);
    for(const a of agents)if(a.leaveSeat&&(activity!=='tv'||a.leaveSeat.until<=a.clock||
      a.leaveSeat.itemId!==room.ownerActivity?.itemId))a.leaveSeat=null;
    const ready=a=>!a.asked&&!a.visit&&!a.reserved&&a.item.visible!==false&&a.state!=='eat'&&
      (a.nextAction!=='eat'||activity&&!a.mealSlot&&(!a.needs||Traits.desire?.(a.item.id,a.needs)!=='food'));
    if(!room.raining)rainAt=0;
    if(!room.thunder)lastThunder=0;
    else if(owner&&lastThunder!==room.thunder){
      lastThunder=room.thunder;
      // Busy with something, they are with him already; in bed nobody walks across him.
      if(!room.ownerActivity)for(const a of agents){
        if(!ready(a)||a.life?.kind==='hark')continue;
        if(a.life?.kind==='shelter'&&dist(owner,a.life.target)<42){
          if(!a.life.walking)a.until=a.clock+20;
          continue;
        }
        clear(a);
        // 瑪吉 comes straight to him. 莎拉 lifts her head to the window first.
        if(a.item.id==='狗-2'&&windowPoint)rest(a,'hark','sit',3.5,{...windowPoint,height:150});
        else if(!cuddle(a,owner))rest(a,'shelter','down',12,owner);
      }
    }
    if(agents.some(a=>a.life?.kind==='hark'))return;
    if(agents.some(a=>a.life?.kind==='shelter'))return;
    if(room.raining&&!(room.thunder&&owner)&&!ring&&now>=rainAt&&!room.ownerActivity){
      rainAt=now+38;
      for(const a of agents)if(ready(a)&&!a.life){
        if(a.item.id==='狗-1'&&windowPoint&&phase!=='sleep'&&
           go(a,'window',{x:windowPoint.x,y:windowPoint.y+80},windowPoint,56))continue;
        rest(a,'rain','down',16,windowPoint);
      }
      return;
    }
    const person=room.ownerActivity;
    // Bedtime 21:00–06:00 (owner 12/21): they go to the sofa, also while he is still at his desk.
    const bedtime=room.hour>=21||room.hour<6;
    for(const a of agents){
      const task=a.life;
      if(!task||!accompanying(task.kind))continue;
      if(bedtime&&task.kind!=='tvSide'){clear(a);continue;}
      if(activity!==(task.kind==='tvSide'?'tv':task.kind)||
         person.itemId!==task.target.itemId||dist(person,task.target)>=42){
        clear(a);
      }else if(task.facing!=null){
        // A last waypoint may face away from the owner. Turn on all fours
        // before folding the legs instead of spinning a seated dog.
        const angle=a.item.angle||0,delta=task.facing-angle;
        const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
        const amount=Math.min(.4,4*(a.clock-task.start));
        a.item.angle=angle+Math.sign(turn)*Math.min(Math.abs(turn),amount);
        task.start=a.clock;
        if(Math.abs(turn)<=amount+1e-8){
          task.facing=null;
          a.state=task.kind==='desk'?'down':'sit';
        }
      }else if(!task.walking){
        // The rig eases its glance to this point. Watch the food preparation
        // with short pauses; a dog lying at the owner's feet looks up less.
        const alert=task.kind==='beg';
        const cycle=alert?6.8+a.index:12.4+2*a.index;
        const phase=(a.clock-task.start)/cycle+a.index*.41;
        const look=(.5+.5*Math.cos(phase*Math.PI*2))**(alert?2:6);
        task.target.height=alert?42+66*look:24+36*look;
        fidget(a,task);
      }
    }
    // A nap turns round and lies down, also one begun beside him at the desk or the stove.
    for(const a of agents)if(a.life?.kind==='nest'){
      const t=a.clock-a.life.start;
      a.item.angle=a.life.heading+nesting(t);
      a.state=t>=6?'down':'stand';
    }
    if(activity==='tv'){
      // A visit or a remembered seat without its `seat` cannot be joined.
      const mate=agents.find(a=>a.visit?.seat&&!a.visit.chair&&
        a.visit.itemId===person.itemId&&dist(person,a.visit.seat)<=155);
      const exiting=!mate&&agents.find(a=>a.leaveSeat?.seat&&a.leaveSeat.itemId===person.itemId&&a.leaveSeat.until>a.clock);
      if(exiting&&ready(exiting)&&exiting.life?.kind!=='tvSide')join(exiting,person,'tvSide',exiting.leaveSeat);
      for(const a of agents){
        if(a===mate||!ready(a))continue;
        if(a.life?.kind==='tvSide'){
          const wait=exiting&&(a===exiting||exiting.life?.walking||exiting.leaveSeat.from&&dist(exiting.item,exiting.leaveSeat.from)<58);
          if(!mate&&!wait)clear(a);
          else if(a.state==='sit'&&!a.life.fidget&&a.clock-a.life.start>3.4+a.index*.8)a.state='down';
        }else if(mate)join(a,person,'tvSide',mate.visit);
      }
      return;
    }
    if((activity==='beg'||activity==='desk')&&!bedtime){
      // Give 瑪吉 a one-body-length head start. Skip sorting every
      // frame once both companions are on their way or settled.
      nap(room,now,ownerScene);
      if(agents.every(a=>a.life?.kind===activity||a.life?.nap||!ready(a)))return;
      for(const a of agents.slice().sort((a,b)=>dist(a.item,person)-dist(b.item,person)+(a.index-b.index)*headStart)){
        if(!ready(a)||a.life?.nap||a.life?.kind===activity&&dist(person,a.life.target)<42)continue;
        join(a,person,activity);
      }
      return;
    }
    for(const a of agents)if(a.life?.kind==='gaze'&&a.life.facing!=null){
      const angle=a.item.angle||0,turn=Math.atan2(Math.sin(a.life.facing-angle),Math.cos(a.life.facing-angle));
      const step=Math.min(Math.abs(turn),Math.max(0,a.clock-(a.life.turned??a.life.start))*2.6);
      a.item.angle=angle+Math.sign(turn)*step;a.life.turned=a.clock;
      if(Math.abs(turn)-step<1e-6){
        a.life.facing=null;a.state='sit';
        a.until=a.clock+4.2;   // hold the look
        if(a.item.id==='狗-2'){a.life.consider=true;a.life.wait=a.clock+3.6;}   // her head on one side
        // He hears no sound; the page lets him look round (avatar_rig.js).
        if(globalThis.dispatchEvent&&globalThis.CustomEvent)
          globalThis.dispatchEvent(new CustomEvent('home3d:dog-cue',{detail:{id:a.item.id,action:'gaze'}}));
      }
    }
    if(ring&&door){
      for(const a of agents)if(ready(a)){
        clear(a);
      }
      const coming=agents.filter(ready),first=lead(coming,Traits.manners?.greetChance);
      for(const a of coming){
        if(!go(a,'welcome',{x:door.x-78,y:door.y+(a.index?30:-30)},door,112))continue;
        if(a===first)continue;
        if(a.item.id==='狗-2')watchFirst(a);
        // Even without a proper look, the second one is a step behind.
        if(!a.life.consider){a.life.wait=a.clock+.6;a.speed=0;}
      }
      next=now+20;return;
    }
    attend(owner,now,!!quiet&&!activity&&!room.busy);
    for(const a of agents){
      if(a.life?.kind==='follow'&&owner&&dist(a.life.target,owner)>72&&now>=(a.repath??0)){
        a.repath=now+1;
        go(a,'follow',{x:owner.x-62,y:owner.y+26},{...owner},65);
      }
    }
    if(room.needs&&owner&&!bedtime&&now>=next){
      const dog=agents.find(a=>ready(a)&&!a.life&&a.needs&&Traits.desire?.(a.item.id,a.needs)==='attention');
      if(dog&&go(dog,'company',{x:owner.x+(dog.index?55:-55),y:owner.y+30},{...owner},79)){next=now+15;return;}
    }
    nap(room,now,ownerScene);
    if(routineBusy||(room.dogLife&&!quiet)||now<next||agents.some(a=>a.life))return;
    if(agents.some(a=>a.clock<a.pairWake))return;
    next=now+13+agents[0].random()*13;
    // Bedtime 21:00–06:00 (owner 12/21): no new games or errands; the brain sends them to the sofa.
    if(bedtime){next=now+5;return;}
    const candidates=agents.filter(a=>ready(a)&&!a.path.length);
    if(!candidates.length){next=now+2;return;}
    const a=lead(candidates),b=candidates.find(o=>o!==a);turn++;
    const hour=room.hour,pick=a.random();
    // Now and then one goes and lies down alongside the other, both facing the same way.
    if(b&&now>=besideAt&&dist(a.item,b.item)>=55&&roll()<.45){
      const t=b.item.angle||0;
      for(const side of roll()<.5?[1,-1]:[-1,1]){
        const spot=free({x:b.item.x-side*34*Math.sin(t),y:b.item.y+side*34*Math.cos(t)});
        if(!spot||dist(spot,b.item)<27||dist(spot,b.item)>48||!go(a,'beside',spot,{...b.item,angle:t},54))continue;
        rest(b,'waitMate','down',20,a.item);besideAt=now+90+roll()*120;return;
      }
    }
    if(owner&&hour>=20&&hour<23&&(turn===1||pick<.68)){
      if(go(a,'follow',{x:owner.x-62,y:owner.y+26},{...owner},65))return;
    }
    if(b&&pick<.21&&dist(a.item,b.item)>=72){
      const target=free({x:b.item.x-60,y:b.item.y});
      if(target&&dist(target,b.item)>=54&&dist(target,b.item)<72&&go(a,'meet',target,b.item,62)){
        rest(b,'waitMate','sit',12,a.item);return;
      }
    }
    // Face to face needs room for two heads: not when they already stand in each other.
    if(b&&dist(a.item,b.item)>=52&&dist(a.item,b.item)<72&&pick<.55){
      for(const [first,other] of [[a,b],[b,a]]){
        const t=other.item;
        rest(first,first===a?'groom':'relax','sit',5,t);
        first.item.angle=Math.atan2(t.y-first.item.y,t.x-first.item.x);
      }
      return;
    }
    if(windowPoint&&hour>=6&&hour<19&&pick<(room.needs?Traits.personality?.(a.item.id).curiosity*.55:.45)&&
      go(a,'window',{x:windowPoint.x+(a.index?40:-40),y:windowPoint.y+115},windowPoint,56))return;
    if(quiet){
      // Now and then, instead of the next one: look up at him and hold it.
      const gaze=owner&&dist(owner,a.item)<230&&a.clock>=(a.gazeAt??0)&&a.random()<.25;
      if(gaze)a.gazeAt=a.clock+120;
      const kind=gaze?'gaze':chooseIdle(a);
      if(!roomForClip(a,kind)){next=now+3;return;}
      rest(a,kind,...(gaze?gazeClip:idleClips[kind]),owner&&(kind==='lick'||kind==='gaze')?{...owner,height:kind==='gaze'?155:110}:undefined);
      a.life.quiet=true;a.life.heading=a.item.angle||0;
      // Turn to him on all fours first, then sit and hold the look.
      if(kind==='gaze'){a.life.facing=Math.atan2(owner.y-a.item.y,owner.x-a.item.x);a.state='stand';}
      return;
    }
    if(pick<.64)rest(a,'stretch','stretch',2.4);
    else if(pick<.83)rest(a,'scratch','sit',3.1);
    else rest(a,'shake','stand',1.6);
  }
  // Their own look at him: once he has stood a moment one dog looks up, 瑪吉 usually first. The other may
  // follow a few seconds later; 莎拉 looks with her head on one side. Never both at the same moment.
  let stood=null,glanceAt=6,second=null,die=(523+seed*31)%2147483646+1;
  const chance=()=>(die=die*48271%2147483647)/2147483647;
  const canLook=(a,owner)=>!a.asked&&!a.visit&&!a.reserved&&!a.play&&!a.life&&!a.path.length&&a.item.visible!==false&&
    (a.state==='idle'||a.state==='stand'||a.state==='sniff')&&dist(a.item,owner)>30&&dist(a.item,owner)<170&&roomForClip(a,'gaze');
  function glance(a,owner){
    rest(a,'gaze',...gazeClip,{x:owner.x,y:owner.y,height:155});
    a.life.quiet=true;a.life.facing=Math.atan2(owner.y-a.item.y,owner.x-a.item.x);a.state='stand';a.gazeAt=a.clock+45;
  }
  function attend(owner,now,quiet){
    if(!owner||!quiet){stood=second=null;return;}
    if(!stood||dist(stood,owner)>10){stood={x:owner.x,y:owner.y,since:now};second=null;return;}
    if(second){
      if(now<second.at)return;
      if(canLook(second.dog,owner))glance(second.dog,owner);
      second=null;return;
    }
    if(now<glanceAt||now-stood.since<1.5||agents.some(a=>a.life?.kind==='gaze'))return;
    const ready=agents.filter(a=>canLook(a,owner));
    if(!ready.length)return;
    const maji=ready.find(a=>a.item.id==='狗-1');
    const first=maji&&(ready.length<2||chance()<.75)?maji:ready.find(a=>a!==maji);
    glance(first,owner);glanceAt=now+25+chance()*25;
    const other=agents.find(a=>a!==first);
    if(other&&chance()<.7)second={dog:other,at:now+1.8+chance()*2};
  }
  // She licks her nose after eating.
  function afterMeal(a,room){
    if(!room?.life||!room.dogLife||room.hour<6||room.hour>=21||a.asked||a.visit||a.reserved||a.play)return false;
    rest(a,'lick',...idleClips.lick);a.life.quiet=true;return true;
  }
  function watchFirst(a){
    const m=Traits.manners;
    if(!m||a.clock<watchAt||roll()>=m.watchChance)return;
    watchAt=a.clock+m.watchCooldown;
    a.life.wait=a.clock+m.watchSeconds;a.life.consider=true;a.speed=0;
  }
  // Curl up where she is, doze for a minute or so and get up by herself. A command wakes her.
  function nap(room,now,ownerScene){
    napAt??=now+60+roll()*180;
    if(now<napAt||room.hour<7||room.hour>=21||agents.some(a=>a.life?.nap)||
      ownerScene==='feed'||ownerScene==='bowls'||ownerScene==='wake'||ownerScene==='sleep'||ownerScene==='tv')return;   // TV: they sit with him
    napAt=now+10;
    // At the desk she may doze off beside him once she has been lying there a while.
    const settled=(t,clock)=>!t||t.kind==='desk'&&!t.walking&&clock-t.start>60;
    const free=agents.filter(a=>settled(a.life,a.clock)&&!a.asked&&!a.visit&&!a.reserved&&!a.play&&!a.path.length&&
      a.item.visible!==false&&a.state!=='eat'&&a.nextAction!=='eat'&&roomForClip(a,'nest'));
    if(!free.length)return;
    const a=free[Math.min(free.length-1,Math.floor(roll()*free.length))];
    const seconds=45+roll()*60;
    rest(a,'nest','stand',seconds);
    a.life.nap=true;a.life.heading=a.item.angle||0;
    napAt=now+seconds+180+roll()*240;
  }
  // The one pressed against him, waiting for his hand.
  // Not before both have finished coming to him.
  const scared=()=>agents.some(a=>a.life?.kind==='hark'||a.life?.kind==='shelter'&&a.life.walking)?null:
    agents.find(a=>a.item.id==='狗-1'&&a.life?.kind==='shelter')?.item.id??null;
  return {tick,arrive,afterMeal,scared,release:clear};
}
