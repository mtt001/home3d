// Ground-only duet in the clear strip of the 4C lounge. Reserve both dogs
// together. The brain can take either back on the very next simulation step.
const pi=Math.PI, radius=32, straight=140, arc=pi*radius, lap=2*(straight+arc);
const ease=u=>u<=0?0:u>=1?1:u*u*(3-2*u);
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const mix=(a,b,t)=>a+(b-a)*t;
const face=(a,b,t)=>a+wrap(b-a)*ease(t);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const lane=(x,y)=>x>=660&&x<=900&&y>=280&&y<=360;

// Arc-length parameterization gives both dogs the same speed through bends.
function track(distance){
  let d=(distance%lap+lap)%lap;
  if(d<straight)return {x:710+d,y:352,heading:0};
  d-=straight;
  if(d<arc)return {x:850+radius*Math.sin(d/radius),y:320+radius*Math.cos(d/radius),heading:-d/radius};
  d-=arc;
  if(d<straight)return {x:850-d,y:288,heading:pi};
  d-=straight;
  return {x:710-radius*Math.sin(d/radius),y:320-radius*Math.cos(d/radius),heading:pi-d/radius};
}

// Integrate a trapezoidal speed curve. Walk into the first stride and brake
// before the exchange, without flipping either dog in place.
function travel(t){
  const ramp=.74,duration=5;
  return lap/(duration-ramp)*(t<ramp?t*t/(2*ramp):t>duration-ramp?
    duration-ramp-(duration-t)**2/(2*ramp):t-ramp/2);
}

function sample(start,i,t){
  const x=i?814:746,y=352,meet=i?pi:0,offset=x-710;
  const point={x,y,heading:meet,state:'idle',activity:'pairMeet',actionTime:t};
  if(t<4){
    const u=ease((t-1)/2.1),dir=Math.atan2(y-start.y,x-start.x);
    point.x=mix(start.x,x,u);point.y=mix(start.y,y,u);
    point.heading=t<1?face(start.heading,dir,t):face(dir,meet,(t-3.1)/.9);
  }else if(t<7.6){
    point.activity='pairSniff';point.actionTime=t-4;
  }else if(t<10.6){
    point.activity='pairBow';point.actionTime=t-7.6;
    if(t>=7.6+i*.55&&t<8.95+i*.55)point.state='stretch';
    point.heading=face(meet,pi,(t-9.45)/1.15);
  }else if(t<22){
    // 瑪吉 starts towards -X. 莎拉 runs ahead on the return lap.
    const first=t<15.6,turn=!first&&t<17;
    const sign=first?-1:1;
    if(turn){
      point.heading=face(pi,0,(t-15.6)/1.4);
      point.activity='pairSwitch';
    }else{
      const clock=t-(first?10.6:17);
      Object.assign(point,track(offset+sign*travel(clock)));
      point.heading+=first?pi:0;
      point.activity='pairChase';point.actionTime=clock;
      point.role=(first?i===0:i===1)?'lead':'follow';
    }
  }else{
    const dest=i?797:763,dir=Math.atan2(-44,dest-x);
    const u=ease((t-23)/1.7);
    point.x=mix(x,dest,u);point.y=mix(y,308,u);
    point.heading=t<23?face(0,dir,t-22):face(dir,-pi/2+(i?-.12:.12),(t-24.7)/.6);
    point.activity='pairRest';point.actionTime=t-22;
    if(t>=25.3+i*.42)point.state='down';
  }
  return point;
}

export function pairRoutine(agents,poses,clear){
  let time=0,starts=null,retry=2.9;
  function cancel(){
    if(!starts)return;
    starts=null;
    for(const a of agents){
      if(a.nextAction!=='pair')continue;
      a.nextAction=null;
      if(a.play||a.guideRoute||a.guidePaused||a.chase)continue;
      a.state=time>=36?'down':'idle';
      a.until=a.clock+1;a.speed=a.speedTarget=0;
    }
    for(const p of poses)if(p.activity?.startsWith('pair')){
      p.activity=undefined;p.focus=null;p.role=null;p.actionTime=0;p.pivot=null;
    }
  }
  function step(room,dt,blocked){
    const now=agents[0]?.clock;
    if(!room?.dogPair||!room.dogLife||!room.life||blocked||room.busy||room.ownerActivity||room.doorSound||
       room.raining||room.thunder||agents.length!==2||
       agents.some(a=>a.item.visible===false||a.play||a.guidePaused||a.guideTarget||a.guideRoute||
         a.life||a.chase||a.visit||a.reserved||a.state==='eat'||a.nextAction==='eat'||
         (starts&&a.nextAction!=='pair'))){
      cancel();return false;
    }
    const owner=room.owner;
    if(owner&&owner.x>614&&owner.x<946&&owner.y>224&&owner.y<416){cancel();return false;}
    if(!starts){
      if(now<retry||agents.some(a=>!lane(a.item.x,a.item.y)||a.path.length||a.state!=='sniff'))return false;
      retry=now+6;
      // Route the left dog to the left slot. Do not cross approaches.
      if(agents[0].item.x>=agents[1].item.x||gap(agents[0].item,agents[1].item)<40||!clear())return false;
      starts=agents.map(a=>({x:a.item.x,y:a.item.y,heading:a.item.angle||0}));
      for(const a of agents){a.nextAction='pair';a.pairStep=0;}
      time=0;retry=now+160;
    }
    time+=dt;
    if(time>=36){
      cancel();
      // Finish beside each other before roaming. Offset the wake-up so
      // the two new goals do not compete for the same cell.
      for(const [i,a] of agents.entries()){
        a.until=a.clock+.65+i*.8;
        a.pairWake=a.clock+1.5;
      }
      return false;
    }
    const targets=starts.map((s,i)=>sample(s,i,time));
    if(gap(...targets)<31){cancel();return false;}
    for(const [i,a] of agents.entries()){
      const p=targets[i],distance=gap(a.item,p);
      const turn=wrap(p.heading-a.item.angle);
      if(distance<.01&&Math.abs(turn)>.00001){
        a.pairStep=(a.pairStep||0)+turn;
        p.pivot=a.pairStep;
      }else p.pivot=null;
      a.clock+=dt;
      a.phase=(a.phase+distance*2*pi/35)%(2*pi);
      a.speed=dt>1e-8?distance/dt:0;
      a.item.x=p.x;a.item.y=p.y;a.item.angle=wrap(p.heading);
      a.state=distance>.001?(p.role?'chase':'walk'):p.state;
      const mate=targets[1-i];
      const look=p.activity==='pairSniff'||p.activity==='pairBow'?{x:mate.x,y:mate.y}:
        {x:p.x+80*Math.cos(p.heading),y:p.y+80*Math.sin(p.heading)};
      Object.assign(poses[i],p,{id:a.item.id,state:a.state,heading:a.item.angle,phase:a.phase,speed:a.speed,
        focus:look,role:p.role??null,excitement:p.role ? .98 : p.activity==='pairRest' ? .08 : i ? .43 : .7,
        sofa:null,elevation:0,airborne:false,seatKey:null,playArrived:false,standImmediate:false});
    }
    return true;
  }
  return {step,cancel};
}
