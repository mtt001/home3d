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
  const rope=p.kind==='rope',r=rope?4:3.4,bounce=rope?.21:.64;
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
export function game(brain,random=Math.random,cue=()=>{}){
  const boxes=obstacles(brain.toyGrid);
  let phase='',age=0,time=0,next=0,carrier,stolen=false,force=0,last=85;
  let flank;
  let toy=null,looseEnd=null,won=false;
  const enter=s=>{phase=s;age=0;next=0;};
  const stop=()=>{
    if(phase)brain.playEnd();
    enter('');toy=looseEnd=null;carrier=null;force=0;
  };
  // Preflight the same integrator. A ball fits behind furniture that a dog
  // cannot get past; shorten a throw before release instead of warping it.
  function aim(owner,yaw,speed){
    let best,gap=Infinity;
    for(const scale of [1,.86,.69,.5,.32,.16]){
      const v=scale*speed;
      const shot={kind:'ball',x:owner.x,y:owner.y,h:103,vx:Math.sin(yaw)*v,vy:-Math.cos(yaw)*v,vh:v*.34};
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
  function start(kind,owner,turn=0,power=.55){
    if(!owner||brain.guiding||!brain.poses.length)return false;
    stop();time=0;stolen=won=false;last=85;
    const yaw=owner.yaw+turn;
    const speed=110+clamp(power,0,1)*370;
    toy=kind==='ball'?aim(owner,yaw,speed):{kind,x:owner.x,y:owner.y,h:103,vx:0,vy:0,vh:0};
    if(!toy)return false;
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
    enter(kind==='rope'?'invite':'race');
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
        const k=1-Math.exp(-dt*12);
        toy.x+=(slot.x-toy.x)*k;toy.y+=(slot.y-toy.y)*k;toy.h+=(30-toy.h)*k;
      }else advanceToy(toy,boxes,dt);
      if(next<=0){
        for(const d of dogs){
          const outside=d.id===flank?.id&&dogs.length===2&&time<4;
          const goal=outside?lane(toy,d,60):toy;
          brain.playMove(d.id,goal,115+Traits.personality?.(d.id).energy*52);
        }
        next=.36;
      }
      const winner=dogs.sort((a,b)=>dist(a,toy)-dist(b,toy))[0];
      if(!winner||dist(winner,toy)>38||toy.h>42||Math.hypot(toy.vx,toy.vy)>155)return;
      carrier=winner.id;
      for(const d of dogs)brain.playHold(d.id,angle(d,owner),d===winner?'stand':'sit');
      cue(carrier,rope?'invite':'squeak');
      enter(rope?'tug':random()<Traits.keepChance?.(carrier)?'keep':'return');
    }
    const dog=dogs.find(d=>d.id===carrier);
    if(!dog){stop();return;}
    const mate=dogs.find(d=>d!==dog);
    if(phase==='tug'){
      const length=Math.hypot(dist(hand,toy),hand.h-toy.h);
      force=tension(length+pull*40,(length-last)/Math.max(dt,.01));last=length;
      if(age>9||dist(owner,dog)>170){
        looseEnd={...hand,kind:'rope',vx:0,vy:0,vh:0};drop();return;
      }
    }
    if(phase==='keep'){
      brain.playHold(carrier,angle(dog,owner),'stretch');
      if(age>2.7)enter('return');
    }
    if(phase==='return'){
      if(next<=0){
        brain.playMove(carrier,owner,128);
        if(mate&&!stolen)brain.playMove(mate.id,lane(dog,mate,36),145);
        next=.45;
      }
      if(mate&&!stolen&&age>.4&&dist(mate,dog)<42){
        stolen=true;
        if(random()<Traits.personality?.(mate.id).play*.46){
          brain.playHold(carrier,angle(dog,mate),'sit');
          carrier=mate.id;cue(carrier,'squeak');enter('keep');
        }
      }
      if(phase==='return'&&dist(dog,owner)<57){won=true;drop();return;}
    }
    const anchor=mouth(carrier);
    if(anchor){
      for(const k of ['x','y','h'])toy[k]+=(anchor[k]-toy[k])*(1-Math.exp(-24*dt));
    }
  }
  function drop(){
    brain.playEnd();carrier=null;force=0;
    Object.assign(toy,{vx:0,vy:0,vh:0});enter('drop');
  }
  return {start,tick,stop,
    get visibility(){return phase==='drop'?clamp((1.8-age)/.35,0,1):1;},
    get looseEnd(){return looseEnd;},get phase(){return phase;},get toy(){return toy;},
    get carrier(){return carrier;},get force(){return force;},get fetched(){return won;}};
}
