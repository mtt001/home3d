import {BALL_RADIUS} from './dog_jaw.js';
// Plan x/y, vertical h. cm, seconds. The rope is a damped end mass when loose.
import * as Traits from './dog_traits.js';
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
export const tension=(length,rate)=>clamp((length-85)*.58+rate*.04,0,26);

export function obstacles({walls=[],active=[],openings=[]}){
  const boxes=active.map(f=>({...f,top:(f.elev||0)+(f.h||80),base:f.elev||0}));
  for(const w of [...walls,...openings.filter(o=>o.style==='entry')]){
    const {x0,y0,x1,y1}=w;
    boxes.push({x:(x0+x1)/2,y:(y0+y1)/2,angle:Math.atan2(y1-y0,x1-x0),
      w:Math.hypot(x1-x0,y1-y0),d:w.t||15,top:Infinity,base:0});
  }
  return boxes.map(b=>({...b,c:Math.cos(b.angle||0),s:Math.sin(b.angle||0)}));
}
export function advanceToy(p,boxes,dt){
  const rope=p.kind==='rope',r=rope?4:BALL_RADIUS,bounce=rope?.21:.64;
  // Limit travel per substep to half a radius, even on a slow frame.
  const n=Math.max(1,Math.ceil(dt*Math.max(120,(Math.hypot(p.vx,p.vy,p.vh)+981*dt)*2/r)));
  const t=dt/n;
  for(let k=0;k<n;k++){
    const last=p.h;
    p.x+=p.vx*t;p.y+=p.vy*t;p.vh-=981*t;p.h+=p.vh*t;
    let floor=r;
    for(const b of boxes){
      const x=p.x-b.x,y=p.y-b.y;
      const u=x*b.c+y*b.s,v=y*b.c-x*b.s;
      const du=b.w/2+r-Math.abs(u),dv=b.d/2+r-Math.abs(v);
      if(du<=0||dv<=0||p.h-r>b.top||p.h+r<b.base)continue;
      if(last-r>=b.top-.001){floor=Math.max(floor,b.top+r);continue;}
      if(last+r<=b.base){p.h=b.base-r;p.vh=-Math.abs(p.vh)*bounce;continue;}
      const sign=Math.sign(du<dv?u:v)||1;
      const nx=(du<dv?b.c:-b.s)*sign,ny=(du<dv?b.s:b.c)*sign;
      const speed=Math.min(0,p.vx*nx+p.vy*ny)*(1+bounce);
      p.x+=nx*Math.min(du,dv);p.y+=ny*Math.min(du,dv);
      p.vx-=nx*speed;p.vy-=ny*speed;
    }
    if(p.h<=floor){
      p.h=floor;
      p.vh=p.vh<-36?-p.vh*bounce:0;
      const loss=p.vh?.87:Math.exp(-(rope?6:2.1)*t);
      p.vx*=loss;p.vy*=loss;
    }
  }
}
// Joint positions shared by the renderer and the 12-link collision audit.
export function ropePoint(start,end,force,t,out){
  return out.set(start.x+(end.x-start.x)*t,
    Math.max(3.7,start.h+(end.h-start.h)*t-Math.sin(Math.PI*t)*14*(1-force/26)),
    start.y+(end.y-start.y)*t);
}
// Test the line from the shoulder to the ball as well as the ball itself.
// The arm may reach over a low table, but it must not serve through a door
// jamb or release on the far side of a thin partition.
export function clearServe(boxes,owner,grip){
  if(!owner||![grip?.x,grip?.y,grip?.h].every(Number.isFinite)||
     grip.h<28||grip.h>175||dist(owner,grip)>94)return false;
  for(const b of boxes){
    const x=owner.x-b.x,y=owner.y-b.y;
    const dx=grip.x-owner.x,dy=grip.y-owner.y;
    let lo=0,hi=1;
    for(const [at,step,min,max] of [
      [x*b.c+y*b.s,dx*b.c+dy*b.s,-b.w/2-BALL_RADIUS,b.w/2+BALL_RADIUS],
      [y*b.c-x*b.s,dy*b.c-dx*b.s,-b.d/2-BALL_RADIUS,b.d/2+BALL_RADIUS],
      [133,grip.h-133,b.base-BALL_RADIUS,b.top+BALL_RADIUS]
    ]){
      if(Math.abs(step)<1e-6){
        if(at<min||at>max){lo=2;break;}
      }else{
        const a=(min-at)/step,z=(max-at)/step;
        lo=Math.max(lo,Math.min(a,z));hi=Math.min(hi,Math.max(a,z));
      }
      if(lo>hi)break;
    }
    if(lo<=hi)return false;
  }
  return true;
}
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const windTime=.58;
const handPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.h);
function copyPoint(to,from){to.x=from.x;to.y=from.y;to.h=from.h;}
// A muzzle can change (the other dog steals) or pivot close to 180°.
// Follow quickly, but never transfer the ball across the room in one frame.
function follow(p,q,dt,rate,speed){
  const length=Math.hypot(p.x-q.x,p.y-q.y,p.h-q.h);
  if(length<1e-8)return;
  const k=Math.min(1-Math.exp(-rate*dt),speed*dt/length);
  p.x+=(q.x-p.x)*k;p.y+=(q.y-p.y)*k;p.h+=(q.h-p.h)*k;
}
export function game(brain,random=Math.random,cue=()=>{}){
  const boxes=obstacles(brain.toyGrid);
  let phase='',age=0,time=0,next=0,carrier,grabAt=0,stolen=false,force=0,last=85;
  let flank,cast=null,delivery=null,missed=false,front=null;
  let careful,lastCareful=0;   // 莎拉 after this throw (dog_traits.js)
  let toy=null,looseEnd=null,won=false;
  const enter=s=>{phase=s;age=0;next=0;};
  const stop=()=>{
    if(phase)brain.playEnd();
    enter('');toy=looseEnd=null;carrier=front=null;force=0;
    cast=delivery=null;
  };
  // Preflight the same integrator. A ball fits behind furniture that a dog
  // cannot get past; shorten a throw before release instead of warping it.
  function aim(origin,yaw,speed){
    let best,gap=Infinity;
    for(const scale of [1,.86,.69,.5,.32,.16]){
      const v=scale*speed;
      const shot={kind:'ball',x:origin.x,y:origin.y,h:origin.h??103,vx:Math.sin(yaw)*v,vy:-Math.cos(yaw)*v,vh:v*.34};
      const end={...shot};
      for(let k=0;k<40;k++){
        advanceToy(end,boxes,.1);
        if(end.h<42&&Math.hypot(end.vx,end.vy)<6)break;
      }
      const goal=brain.playPoint(end);
      const miss=goal&&end.h<42?dist(goal,end):Infinity;
      if(miss<gap){best=shot;gap=miss;}
      if(miss<26)return shot;
    }
    return gap<34?best:null;
  }
  function start(kind,owner,turn=0,power=.55,grip=null){
    if(!owner||brain.guiding||!brain.poses.length)return false;
    stop();time=0;stolen=won=false;last=85;
    const yaw=owner.yaw+turn;
    const speed=110+clamp(power,0,1)*370;
    missed=false;
    // A hidden or still-loading avatar uses the original immediate serve.
    const inHand=handPoint(grip);
    if(inHand)cast={turn,speed,released:null,focus:null,relax:null};
    toy=kind==='ball'&&!inHand?aim(owner,yaw,speed):{kind,x:owner.x,y:owner.y,h:103,vx:0,vy:0,vh:0};
    if(inHand)copyPoint(toy,grip);
    if(!toy)return false;
    careful=undefined;
    // Give the outside runner a parallel approach instead of sending both
    // dogs down the same grid line. Keep the inside runner on the ball.
    flank=null;
    if(kind==='ball'&&brain.poses.length===2){
      const x=Math.cos(yaw),y=Math.sin(yaw);
      const side=d=>(d.x-owner.x)*x+(d.y-owner.y)*y;
      const [a,b]=brain.poses;
      const outer=Math.abs(side(a))>Math.abs(side(b))?a:b;
      const sign=Math.sign(side(outer));
      if(side(a)*side(b)>0)flank={id:outer.id,x:x*sign,y:y*sign};
    }
    enter(kind==='rope'?'invite':inHand?'windup':'race');
    for(const d of brain.poses)brain.playHold(d.id,angle(d,owner));
    return true;
  }
  function lane(target,d,width){
    if(!flank)return target;
    const k=d.id===flank.id?width:-width;
    const p={x:target.x+k*flank.x,y:target.y+k*flank.y};
    const slot=brain.playPoint(p);
    return slot&&dist(p,slot)<20?slot:target;
  }
  function tick(dt,owner,hand,mouth,pull=0){
    if(!phase)return;
    age+=dt;time+=dt;next-=dt;
    if(!owner||brain.guiding||time>32){stop();return;}
    const dogs=brain.poses.filter(p=>!p.sofa);
    const rope=toy.kind==='rope';
    const target={x:owner.x+Math.sin(owner.yaw)*96,y:owner.y-Math.cos(owner.yaw)*96};
    if(phase==='windup'){
      // The arm has already been solved for this frame. Release this exact
      // point and integrate from the next tick; never reset to the chest.
      if(!handPoint(hand)){stop();return;}
      copyPoint(toy,hand);
      if(age+1e-8<windTime)return;
      const shot=clearServe(boxes,owner,hand)&&aim(hand,owner.yaw+cast.turn,cast.speed);
      if(!shot){stop();missed=true;return;}
      cast.released=time;
      Object.assign(toy,shot);
      enter('race');return;
    }
    // Anticipate a side approach using the dog's centre. The muzzle shakes
    // as it carries the ball, and tracking the ball in the palm feeds back.
    if(cast&&carrier&&!delivery?.taken&&['return','receive','tug'].includes(phase)){
      const d=dogs.find(p=>p.id===carrier);
      if(d&&dist(owner,d)>30){
        cast.focus=Math.atan2(d.x-owner.x,owner.y-d.y)-.13;
      }
    }
    if(phase==='receive'){
      if(!handPoint(hand)||dist(owner,delivery.owner)>26){drop(owner);return;}
      if(!delivery.taken){
        const muzzle=mouth(carrier,toy?.kind);
        if(!handPoint(muzzle)){drop(owner);return;}
        copyPoint(delivery,muzzle);
        if(age>=.45&&Math.hypot(dist(hand,muzzle),hand.h-muzzle.h)<9)delivery.taken=age;
        if(age>.94&&!delivery.taken){drop(owner);return;}
      }
      const u=delivery.taken?smooth((age-delivery.taken)/.12):0;
      if(!delivery.taken)follow(toy,delivery,dt,38,340);
      else for(const axis of ['x','y','h'])toy[axis]=delivery[axis]+(hand[axis]-delivery[axis])*u;
      if(age>2.16)stop();
      return;
    }
    if(phase==='drop'){
      advanceToy(toy,boxes,dt);
      if(looseEnd)advanceToy(looseEnd,boxes,dt);
      if(age>1.8)stop();
      return;
    }
    if(phase==='race'||phase==='invite'){
      if(rope){
        const slot=brain.playPoint(target);
        if(!slot||dist(slot,owner)>145){stop();return;}
        follow(toy,{x:slot.x,y:slot.y,h:30},dt,12,280);
      }else advanceToy(toy,boxes,dt);
      if(careful===undefined){
        const m=Traits.manners,r=m&&!rope&&dogs.length===2&&dogs.some(d=>d.id==='狗-2')?random():1;
        let how=r<m?.ballCut?'cut':r<m?.ballCut+m?.ballWatch?'watch':r<m?.ballCut+m?.ballWatch+m?.ballHang?'hang':null;
        // A cut or a long look, not three throws running.
        if(how==='cut'||how==='watch'){if(lastCareful>=2)how='hang';}
        lastCareful=how==='cut'||how==='watch'?lastCareful+1:0;
        careful=how&&{id:'狗-2',how};
      }
      const waiting=d=>d.id===careful?.id&&careful.how!=='hang'&&
        age<(careful.how==='cut'?Traits.manners.cutSeconds:Traits.manners.ballWatchSeconds);
      // Not for ever: if the other one cannot get to it, she does.
      const hanging=d=>d.id===careful?.id&&careful.how==='hang'&&age<8;
      if(next<=0){
        // Whoever is clearly nearer runs in front; the other does not run through.
        const nearer=[...dogs].sort((a,b)=>dist(a,toy)-dist(b,toy))[0];
        const held=dogs.find(d=>d.id===front);
        if(!held||nearer&&dist(nearer,toy)<dist(held,toy)-25)front=nearer?.id;
        // Nobody queues behind a dog that is still standing there looking.
        const gone=dogs.find(d=>!waiting(d));
        if(gone&&waiting(dogs.find(d=>d.id===front)??gone))front=gone.id;
        for(const d of dogs){
          const outside=d.id===flank?.id&&dogs.length===2&&time<4;
          let goal=outside?lane(toy,d,60):toy;
          if(waiting(d)){brain.playConsider?.(d.id,angle(d,toy));continue;}
          // Heading it off: aim where the ball is going, if a dog can stand there.
          if(d.id===careful?.id&&careful.how==='cut'){
            const ahead=brain.playPoint({x:toy.x+toy.vx*.5,y:toy.y+toy.vy*.5});
            if(ahead&&dist(ahead,toy)<120)goal=ahead;
          }
          // Leaving it to the other one for a while: stop a length short of the ball.
          if(hanging(d)&&dist(d,toy)<80){
            brain.playHold(d.id,angle(d,toy));continue;
          }
          brain.playMove(d.id,goal,115+Traits.personality?.(d.id).energy*52,{behind:d.id===front?null:front});
        }
        next=.36;
      }
      // A dog hanging back leaves this one to the other, however it rolls.
      const winner=dogs.filter(d=>!hanging(d))
        .sort((a,b)=>dist(a,toy)-dist(b,toy))[0];
      if(!winner||dist(winner,toy)>38||toy.h>42||Math.hypot(toy.vx,toy.vy)>155)return;
      carrier=winner.id;grabAt=time;
      for(const d of dogs){
        // A loser that pulled up on top of the winner steps off before it sits.
        // At tug the pair can hold the same heading for nine seconds.
        // Leave two 19 cm half bodies plus a 20 cm gap when she turns.
        const clearance=rope?58:45;
        const near=d!==winner&&dist(d,winner)<clearance;
        const a=angle(winner,d),spot=near&&brain.playPoint({x:winner.x+(clearance+10)*Math.cos(a),y:winner.y+(clearance+10)*Math.sin(a)});
        if(!(spot&&dist(spot,winner)>(rope?clearance:40)&&brain.playMove(d.id,spot,80)))
          brain.playHold(d.id,angle(d,owner),d===winner?'stand':'sit');
      }
      cue(carrier,rope?'tug':'squeak');
      enter(rope?'tug':random()<Traits.keepChance?.(carrier)?'keep':'return');
      // This step already integrated the loose toy. Spend the next one
      // bringing it to the muzzle rather than moving it twice this frame.
      return;
    }
    const dog=dogs.find(d=>d.id===carrier);
    if(!dog){stop();return;}
    const mate=dogs.find(d=>d!==dog);
    if(phase==='tug'){
      const length=Math.hypot(dist(hand,toy),hand.h-toy.h);
      const tensionNow=tension(length+pull*40,(length-last)/Math.max(dt,.01));
      force+=(tensionNow-force)*(1-Math.exp(-14*dt));last=length;
      if(age>9||dist(owner,dog)>170){
        looseEnd={...hand,kind:'rope',vx:0,vy:0,vh:0};drop(owner);return;
      }
    }
    if(phase==='keep'){
      brain.playHold(carrier,angle(dog,owner),'stretch');
      if(age>2.7)enter('return');
    }
    if(phase==='return'){
      if(next<=0){
        brain.playMove(carrier,owner,128);
        if(mate&&!stolen)brain.playMove(mate.id,lane(dog,mate,36),145,{behind:carrier});
        next=.45;
      }
      if(mate&&!stolen&&age>.4&&dist(mate,dog)<68){
        stolen=true;
        if(random()<Traits.personality?.(mate.id).play*.46){
          brain.playHold(carrier,angle(dog,mate),'sit');
          carrier=mate.id;grabAt=time;cue(carrier,'squeak');enter('keep');
        }
      }
      if(phase==='return'&&dist(dog,owner)<57){
        won=true;
        const p=mouth(carrier,toy?.kind);
        if(cast&&handPoint(p)&&handPoint(hand)){
          delivery={...p,owner:{x:owner.x,y:owner.y},taken:0};
          for(const d of dogs)brain.playHold(d.id,angle(d,owner),d===dog?'stand':'sit');
          enter('receive');
        }else drop(owner);
        return;
      }
    }
    const anchor=mouth(carrier,toy?.kind);
    if(anchor){
      // Once picked up, the ball stays in the jaws even on a fast trot.
      if(!rope&&time-grabAt>=.18)copyPoint(toy,anchor);
      else follow(toy,anchor,dt,32,340);
    }
  }
  function drop(owner){
    // Releasing the rope and losing a catch are both physical actions.
    // Preserve the final reach, never chase the falling toy with the arm.
    if(cast)cast.relax=gesture(motion(),owner,toy);
    brain.playEnd();carrier=null;force=0;
    Object.assign(toy,{vx:0,vy:0,vh:0});enter('drop');
  }
  function motion(){
    if(!cast||!toy)return null;
    return {phase,age,turn:cast.turn,released:cast.released==null?null:time-cast.released,
      wind:clamp(age/windTime,0,1),reach:delivery,force,face:cast.focus,relax:cast.relax};
  }
  return {start,tick,stop,
    get motion(){return motion();},
    get missed(){return missed;},
    get visibility(){
      if(phase==='windup')return smooth(age/.13);
      if(phase==='receive')return smooth((2.16-age)/.25);
      return phase==='drop'?clamp((1.8-age)/.35,0,1):1;
    },
    get looseEnd(){return looseEnd;},get phase(){return phase;},get toy(){return toy;},
    get carrier(){return carrier;},get ballGrip(){return !!carrier&&toy?.kind==='ball'&&!delivery?.taken&&['return','receive','keep'].includes(phase);},
    get careful(){return careful;},get force(){return force;},get fetched(){return won;}};
}

// The view maps these plan-space targets to the same local wrist solver
// used for the automatic pet game. The first-person path needs no rig.
export function gesture(m,owner,toy){
  if(!m||!toy||!owner)return null;
  const {phase,age,turn,released,wind,reach,force}=m;
  if(phase==='windup'){
    return {phase:'ready',age,weight:smooth(age/.2),
      swing:.83*smooth((wind-.24)/.83),aim:Math.sin(turn)};
  }
  if(phase==='receive'&&reach){
    // Reach down, take the ball, then rise before releasing the elbow.
    const bend=smooth(age/.68)*smooth((1.67-age)/.70);
    return {phase:'give',age,bend,underhand:true,weight:smooth(age/.34)*smooth((2.07-age)/.39),reach};
  }
  if(phase==='drop'&&m.relax){
    const g=m.relax;
    const t=g.phase==='give'?1.04:.43;
    if(age>=t)return null;
    const k=smooth(1-age/t);
    return {...g,bend:g.bend*(g.phase==='give'?smooth(1-age/.66):k),
      weight:g.weight*(g.phase==='give'?smooth((t-age)/.35):k)};
  }
  if(released!=null&&released<.57){
    return {phase:'throw',age:released,weight:smooth((.57-released)/.45),
      swing:.82+.18*smooth(released/.14),aim:Math.sin(turn)};
  }
  if(phase==='invite'||phase==='tug'){
    const at=phase==='invite'?smooth(age/.42):1;
    const strain=phase==='tug'?smooth(age/.4)*force/26:0;
    const f=43-strain*(9+4*Math.sin(age*10.3)),r=18+strain*3*Math.sin(age*9);
    const s=Math.sin(owner.yaw),c=Math.cos(owner.yaw);
    return {weight:at,bend:at*(.25+.22*strain),
      reach:{x:owner.x+s*f+c*r,y:owner.y-c*f+s*r,h:74+strain*(7+3*Math.sin(age*11))}};
  }
  return null;
}
