// Floor companions for a pet/call or a seated pastime. Routes and turns are
// owned by the brain; this layer only chooses a place and a destination.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const fromLine=(p,a,b)=>{
  const x=b.x-a.x,y=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1)));
  return Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y);
};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const FETCH=900;   // cm of way: from further off she would come too late
const HOP=14;     // s one dog is left free to hop up beside him at the TV
const pastimes=new Set(['tv','read','pad','music','coffee','飲咖啡']);

export function createDogSocial(agents,plan,route,releaseLife,screen,sofas,seed=0){
  let dice=(9327+seed*7919)%2147483646+1,callOwner=null,called='',scene=null,seatId='',serial=0;
  let linger=null,watching=0,hopper=null,urge=0,was=null,relay=false;
  const roll=()=>(dice=dice*48271%2147483647)/2147483647;
  function call(owner,id){
    callOwner=owner;called=id||'';
  }
  function finishCall(){linger=callOwner;}
  function cancel(a){
    if(!a.waitDog)return;
    a.waitDog=null;
    if(a.until===Infinity)a.until=a.clock+.5;   // whatever ended it, she is not left standing for good
    if(a.nextAction==='waitDog'){
      a.path=[];a.pathIndex=0;a.goal=null;a.nextAction=null;
      a.speed=a.speedTarget=0;a.state='stand';a.until=a.clock+2;
    }
  }
  function command(a){linger=null;cancel(a);a.waitDone=serial;}
  const busy=a=>a.item.visible===false||a.play||a.chase||a.guidePaused||a.guideTarget||
    a.guideRoute||a.asked||a.reserved||a.visit||a.lapTarget||a.nextAction==='pair';
  function free(a){
    return !busy(a)&&a.state!=='eat'&&   // on her way to the bowl she may still be asked
      a.state!=='rest'&&
      a.state!=='sleep'&&!a.life?.nap&&!a.life?.quiet&&
      a.life?.kind!=='nest'&&a.life?.kind!=='shelter';
  }
  function start(a,owner,first,tv){
    if(tv==='linger'&&distance(a.item,owner)>=60&&distance(a.item,owner)<=170){
      releaseLife(a);a.path=[];a.pathIndex=0;a.goal=null;a.nextAction='waitDog';
      a.speed=a.speedTarget=0;
      a.waitDog={owner,first,tv,serial,goal:a.item,phase:'turn',duration:20+roll()*15,scratchAt:6+roll()*8,
        focus:{x:owner.x,y:owner.y,height:105},start:0};
      return true;
    }
    if(a.waitRetry>a.clock)return false;
    a.waitRetry=a.clock+2;
    const dest=plan(a,owner,first,tv,roll,screen);
    if(!dest)return false;
    const speed=a.speed;
    releaseLife(a);
    if(!route(a,dest.goal,'walk',null,dest.path))return false;
    if(agents.some(b=>b!==a&&b.item.visible!==false&&distance(a.item,b.item)<12))a.squeezeUntil=a.clock+1.5;   // on one spot: giving way would hold her there
    a.speed=speed;
    a.speedTarget=85; // walking gait, below the game's running speeds
    a.nextAction='waitDog';
    a.waitDog={owner,first,tv,serial,goal:dest.goal,phase:'walk',duration:tv==='linger'?20+roll()*15:25+roll()*35,
      focus:{x:owner.x,y:owner.y,height:105},start:0};
    return true;
  }
  function tick(dt,room,blocked){
    blocked=blocked||!!room?.busy&&!callOwner;
    const owner=room?.ownerActivity;
    if(linger&&(blocked||owner||room?.ownerScene||room?.hour>=21||room?.hour<6||
      room?.owner&&distance(room.owner,linger)>55))linger=null;
    let sofa=false;
    if(owner&&pastimes.has(owner.id))for(const f of sofas)
      if(f.id===owner.itemId||!owner.itemId&&distance(f,owner)<170){sofa=true;break;}
    const intent=room?.seatIntent;
    const tv=!!(room?.needs&&(sofa||intent)&&room.hour>=6&&room.hour<21&&!callOwner);
    const key=tv?(sofa?owner.id:'tv'):null,id=tv&&sofa&&key!=='tv'?owner.itemId||'':'';
    if(key!==scene||id!==seatId){scene=key;seatId=id;serial++;watching=0;hopper=null;urge=0;was=null;relay=false;}
    // At the TV one dog hops up beside him, as she always did; only the other gets a place on the floor.
    let hop=false;
    if(key==='tv'&&agents.length>1){
      if(sofa&&!blocked)watching+=dt;   // a chase of their own ends first
      const up=agents.find(a=>a.visit||a.reserved);
      if(up){hopper=up;if(up.visit)was=up;}
      else if(was&&!blocked){   // she has come down: now it is the other's turn
        const next=agents.find(a=>a!==was&&!busy(a));was=null;
        if(next){hopper=next;watching=0;urge=1;relay=true;   // once the first has cleared the way
          if(next.waitDog){cancel(next);next.waitDone=0;}}
      }
      if(!up&&(!hopper||busy(hopper)))hopper=agents.filter(a=>free(a)&&!a.waitDog).sort((a,b)=>distance(a.item,owner||intent)-distance(b.item,owner||intent))[0]||null;
      hop=!!up||watching<HOP;
      // The one on the floor lies where the other goes up or comes down: she takes another place.
      const line=up&&(up.visit?[up.visit.from,up.visit.seat]:up.goal&&[up.goal,up.reserved.seat]);
      if(line)for(const a of agents)if(a!==up&&a.waitDog?.goal&&fromLine(a.waitDog.goal,...line)<58){
        cancel(a);a.waitDone=0;a.waitRetry=0;
      }
      // At a change the first goes to its place on the floor before the other sets off: they would meet in the narrow way.
      if(relay&&!blocked&&!up&&hopper&&free(hopper)&&watching<9&&(watching<1||agents.some(b=>b!==hopper&&(!b.waitDog||b.waitDog.phase==='walk')))){
        hopper.retry=hopper.clock+.4;urge=watching+.3;
        if(!hopper.path.length)hopper.until=Math.max(hopper.until||0,hopper.clock+1);
      }
      // He has sat down: she goes up now, and not to her bowl first (she eats afterwards).
      if(hop&&!up&&sofa&&hopper&&watching>=urge&&!blocked&&free(hopper)&&hopper.state!=='eat'&&!(hopper.nextAction==='eat'&&hopper.meal)){   // never from a set meal
        urge=watching+2;hopper.retry=Math.min(hopper.retry??0,hopper.clock);
        if(hopper.life)releaseLife(hopper);   // looking out of the window can wait
        if(hopper.nextAction==='eat'){
          releaseLife(hopper);hopper.path=[];hopper.pathIndex=0;hopper.goal=null;hopper.nextAction=null;
          hopper.speedTarget=0;hopper.state='stand';hopper.until=hopper.clock+3;
        }
      }
    }
    let first=null;
    if(called)for(const a of agents)if(a.item.id===called){first=a;break;}
    for(const a of agents){
      const w=a.waitDog;
      if(w&&!w.tv&&linger&&!busy(a)&&!blocked){
        w.tv='linger';w.owner=linger;w.first=null;w.duration=20+roll()*15;w.start=a.clock;w.scratchAt=6+roll()*8;
      }
      if(w&&(busy(a)||blocked||(w.tv==='linger'?(!linger||distance(linger,w.owner)>55):w.tv?(!tv||w.serial!==serial):
        (!callOwner||!first||a===first||distance(callOwner,w.owner)>55)))){
        cancel(a);a.waitDone=serial;
      }
    }
    if(blocked||!room)return;
    if(!tv&&!callOwner&&!linger)return;
    for(const a of agents){
      let w=a.waitDog;
      if(!w){
        if(!free(a)||a.waitDone===serial&&tv)continue;
        if(tv){
          if(hop&&a===hopper)continue;
          if(!start(a,sofa?owner:intent,null,true))continue;
        }else if(linger){
          if(a.lingerDone===linger)continue;
          if(!start(a,linger,null,'linger'))continue;
        }else if(callOwner&&first&&a!==first){
          // Finish the bowl before joining. A visit or a command is never interrupted.
          if(distance(first.item,callOwner)>=160||!start(a,callOwner,first.item,false)){
            // On her way to the bowl she hears the call: she stops and looks, joins as soon as she can, eats later.
            if(a.nextAction==='eat'){
              releaseLife(a);a.path=[];a.pathIndex=0;a.goal=null;a.nextAction=null;
              a.speedTarget=0;a.state='stand';a.until=a.clock+6;
            }
            continue;
          }
        }else continue;
        w=a.waitDog;
      }
      if(w.phase==='walk'&&a.pathIndex>=a.path.length){
        // Held up on the way and let go of it: not down in the middle of the way, a new route.
        if(distance(a.item,w.goal)>30&&(a.waitTries=(a.waitTries||0)+1)<5){cancel(a);a.waitRetry=a.clock+.6;continue;}
        a.waitTries=0;w.phase='turn';
      }
      if(w.phase==='turn'){
        const delta=wrap(angle(a.item,w.owner)-(a.item.angle||0));
        a.item.angle=wrap((a.item.angle||0)+clamp(delta,-3*dt,3*dt));
        if(Math.abs(delta)<=3*dt){w.phase='sit';w.start=a.clock;w.posture=w.tv&&key!=='tv'&&roll()<.5?'down':'sit';}
      }
      if(w.phase==='sit'){
        if(key==='tv'&&w.tv===true&&a.clock-w.start>3.4+a.index*.8)w.posture='down';   // sits first, then lies down
        a.state=w.posture;
        if(w.tv==='linger'&&!w.first)for(const b of agents)if(b!==a){w.first=b.item;break;}
        const look=w.first&&Math.sin((a.clock-w.start)*.85)>.35?w.first:w.owner;
        w.focus.x=look.x;w.focus.y=look.y;w.focus.height=look===w.first?48:105;
        if(w.tv&&a.clock-w.start>=w.duration&&!(w.tv===true&&hopper?.visit&&!hopper.visit.leaving)){   // while the other lies beside him she stays too
          if(w.tv==='linger')a.lingerDone=linger;
          cancel(a);a.waitDone=serial;
        }
      }
    }
  }
  function finish(a){
    if(!a.waitDog)return false;
    a.path=[];a.pathIndex=0;a.goal=null;a.speed=a.speedTarget=0;
    a.state='stand';a.until=Infinity;return true;
  }
  return {call,finishCall,cancel,command,tick,finish};
}

export function createCompanionPlanner(agents,getNav,findPath,pointInPolygon,pointSegmentDistance,CELL){
  return function companionPlan(a,owner,first,tv,roll,screen){
    const nav=getNav(),TAU=2*Math.PI;
    const roomAt=p=>nav.rooms.find(r=>pointInPolygon(p.x,p.y,r.points));
    const homeRoom=roomAt(owner),dogRoom=roomAt(a.item);
    const open=r=>r&&(/客廳|餐廳/.test(r.name));
    // Called for the other one she comes from the next room too; for a pastime only who is there joins.
    const fetched=!tv&&!!first&&homeRoom!==dogRoom&&!(open(homeRoom)&&open(dogRoom));
    if(!homeRoom||!dogRoom||homeRoom!==dogRoom&&!(open(homeRoom)&&open(dogRoom))&&!fetched)return null;
    const segment=(p,b,c)=>pointSegmentDistance(p.x,p.y,b.x,b.y,c.x,c.y);
    const forbidden=p=>{
      if(Math.hypot(p.x-owner.x,p.y-owner.y)<48)return true;
      if(first&&(Math.hypot(p.x-first.x,p.y-first.y)<45||segment(p,owner,first)<46))return true;
      return false;
    };
    const choices=[],bias=roll()*TAU;
    for(const id of nav.components?.[0]??[]){
      const p={x:nav.minX+(id%nav.cols)*CELL,y:nav.minY+Math.floor(id/nav.cols)*CELL};
      const d=Math.hypot(p.x-owner.x,p.y-owner.y);
      if(d<(tv===true?80:tv==='linger'?60:100)||d>(tv==='linger'?170:150)||forbidden(p))continue;
      // Leave the passage between the sofa and the chairs clear of floor
      // places. The next dog coming down needs room to turn and land there.
      if(tv===true&&p.x>=710&&p.x<=810&&p.y>=130&&p.y<=310)continue;
      const dot=first?((p.x-owner.x)*(first.x-owner.x)+(p.y-owner.y)*(first.y-owner.y))/
        (d*distance(first,owner)||1):0;
      if(first&&dot>.5)continue;
      if(tv&&screen&&segment(p,owner,screen)<58)continue;
      if(agents.some(b=>b!==a&&(b.visit?.from&&segment(p,b.visit.from,b.visit.seat)<60||b.reserved&&b.goal&&segment(p,b.goal,b.reserved.seat)<60)))continue;   // her way down stays clear
      if(agents.some(b=>b!==a&&b.item.visible!==false&&
        Math.hypot(p.x-(b.waitDog?.goal?.x??b.item.x),p.y-(b.waitDog?.goal?.y??b.item.y))<65))continue;
      const room=roomAt(p);
      if(room!==homeRoom&&!(open(room)&&open(homeRoom)))continue;
      const bearing=Math.atan2(p.y-owner.y,p.x-owner.x);
      let cover=0;
      for(const f of nav.active){   // never half behind the tree or a chair, seen from the rug
        if(!['tree','xmastree','foldchair','sofa','daybed','plant'].includes(f.category))continue;
        if(segment(f,{x:700,y:310},p)<Math.min(f.w,f.d)/2+12&&
          distance(f,p)<distance({x:700,y:310},p))cover+=110;
      }
      choices.push({p,score:Math.cos(bearing-bias)*35-Math.abs(d-(tv===true?115:125))*.35-
        Math.abs(dot)*100-cover-Math.hypot(p.x-a.item.x,p.y-a.item.y)*.08});
    }
    if(!choices.length)return null;
    choices.sort((a,b)=>b.score-a.score);
    const keep=new Set(),initialOwner=Math.hypot(a.item.x-owner.x,a.item.y-owner.y),
      initialFirst=first?Math.hypot(a.item.x-first.x,a.item.y-first.y):0,
      initialLine=first?segment(a.item,owner,first):0;
    for(const id of nav.components?.[0]??[]){
      const p={x:nav.minX+(id%nav.cols)*CELL,y:nav.minY+Math.floor(id/nav.cols)*CELL};
      const d=Math.hypot(p.x-owner.x,p.y-owner.y);
      if(d<48&&d<=initialOwner||first&&
        (Math.hypot(p.x-first.x,p.y-first.y)<45&&Math.hypot(p.x-first.x,p.y-first.y)<=initialFirst||
         segment(p,owner,first)<46&&segment(p,owner,first)<=initialLine))keep.add(id);
    }
    for(const {p} of choices){
      const path=findPath(a.item,p,keep);
      if(fetched){
        let way=0,from=a.item;for(const q of path){way+=distance(from,q);from=q;}
        if(!path.length||way>FETCH)return null;
      }
      if(path.length||distance(a.item,p)<CELL)return {goal:p,path};
    }
    return null;
  };
}
