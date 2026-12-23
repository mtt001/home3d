// Plan in walking seconds (stops do not advance the clock). Probe both
// shoulders before starting an orbit, including the path back behind him.
const PERIOD=50, FIRST=40, LENGTH=8, RAMP=3.3, ANGLE=Math.PI;
const ease=t=>t*t*(3-2*t);
const weight=t=>ease(Math.min(1,t/RAMP,(LENGTH-t)/RAMP));
const radius=w=>410-196*w;

export function planLead(leg,slot,clear){
  const speed=leg.length/leg.moveDuration;
  const {lengths,points}=leg;
  for(let delay=0;delay<=10;delay+=2){
    const start=FIRST+PERIOD*slot+delay,d=start*speed,end=d+speed*LENGTH;
    if(end+600>leg.length)break;
    if(leg.stops?.some(s=>(s.end??s.distance)>d-450&&s.distance<end+450))continue;
    let first=1;
    while(first<points.length-1&&lengths[first]<d)first++;
    const a=points[first-1],b=points[first];
    const heading=Math.atan2(b[2]-a[2],b[0]-a[0]);
    const fx=Math.cos(heading),fz=Math.sin(heading);
    let straight=true;
    for(let i=first;i<points.length&&lengths[i-1]<end;i++){
      const x=points[i][0]-points[i-1][0],z=points[i][2]-points[i-1][2];
      if(x*fx+z*fz<.977*Math.hypot(x,z)){straight=false;break;}
    }
    if(!straight)continue;
    for(const arc of [ANGLE,2.02])for(const sign of slot%2?[1,-1]:[-1,1]){
      let ok=true,i=first;
      for(let k=0;k<=64;k++){
        const t=k/8,at=d+t*speed,w=weight(t);
        while(i<points.length-1&&lengths[i]<at)i++;
        const p=points[i-1],q=points[i],u=(at-lengths[i-1])/(lengths[i]-lengths[i-1]||1);
        const x=p[0]+u*(q[0]-p[0]),z=p[2]+u*(q[2]-p[2]);
        const angle=heading+sign*arc*w,r=radius(w);
        if(!clear(x,z,x-r*Math.cos(angle),z-r*Math.sin(angle))){ok=false;break;}
      }
      if(ok)return {start,angle:sign*arc,heading};
    }
  }
  return null;
}

export function leadClearance(index,metres,sight,ground,context){
  return (x,z,cx,cz)=>{
    if(!index)return false;
    const a=metres([x,0,z]),b=metres([cx,0,cz]);
    a[1]=ground(a[0],a[2])+1.58;b[1]=ground(b[0],b[2])+1.58;
    if(Math.abs(a[1]-b[1])>.9||sight(a,b))return false;
    if(context?.frontageSight){
      const tr=context.transform;
      if(context.frontageSight(x,z,cx,cz,tr.gradeCm+100*(a[1]-1.58-tr.altitude)))return false;
    }
    const dx=b[0]-a[0],dz=b[2]-a[2],len=dx*dx+dz*dz||1;
    let free=true;
    index.each(a[0],a[2],7,o=>{
      if(!free||!/tree|trunk|lamp|post|pole|mirror|sign|bamboo|acacia|willow|wall|pillar|shelter|pier|hedge|rail|fence|cabinet|bus_stop|car|scooter/.test(o.kind))return;
      const ox=o.x-a[0],oz=o.z-a[2];
      const t=Math.min(1,Math.max(0,(ox*dx+oz*dz)/len));
      if(Math.hypot(ox-dx*t,oz-dz*t)<o.r+.62)free=false;
    });
    return free;
  };
}

export function createLeadView(clear){
  let current,slot=-1,shot=null,last=0,cancelled=false,blend=0,held=0;
  function frame(view,x,y,z,w,angle){
    const r=Math.hypot(view.camera[0]-x,view.camera[2]-z)*(1-w)+radius(1)*w;
    view.camera[0]=x-r*Math.cos(angle);
    view.camera[2]=z-r*Math.sin(angle);
    view.camera[1]+=(y+158-view.camera[1])*w;
    view.target[0]+=(x-view.target[0])*w;
    view.target[1]+=(y+91-view.target[1])*w;
    view.target[2]+=(z-view.target[2])*w;
    return view;
  }
  return {
    take(){
      cancelled=true;
      const offset=last;last=0;
      if(offset)held=blend;
      return offset;
    },
    release(){held=0;last=0;},
    apply(view,leg,s,heading,enabled){
      if(held)return frame(view,...s.position,held,heading);
      const time=s.pathT*leg.moveDuration,next=Math.floor((time-FIRST)/PERIOD);
      if(current!==leg||next!==slot){
        current=leg;slot=next;cancelled=false;
        shot=slot<0||!enabled?null:planLead(leg,slot,clear);
      }
      last=0;
      if(!enabled||!shot||cancelled||time<=shot.start||time>=shot.start+LENGTH)return view;
      const w=weight(time-shot.start),[x,y,z]=s.position;
      const turn=shot.heading-heading;
      last=w*(shot.angle+Math.atan2(Math.sin(turn),Math.cos(turn)));
      const r=Math.hypot(view.camera[0]-x,view.camera[2]-z)*(1-w)+radius(1)*w;
      if(!clear(x,z,x-r*Math.cos(heading+last),z-r*Math.sin(heading+last))){
        cancelled=true;last=0;
        return view;
      }
      blend=w;
      return frame(view,x,y,z,w,heading+last);
    }
  };
}

// The gate district has hand-modelled walls and shop signs that do not
// appear in the map footprints. Bin the plan boxes once (centimetres).
export function frontageSight(items){
  const grid=new Map(),cell=600;
  for(const item of items){
    const {c:[x,y,z],s:[l,h,w],yaw=0,slope=0}=item;
    const reach=Math.hypot(l,h,w)/2+40;
    const box={x,y,z,a:Math.cos(yaw),b:Math.sin(yaw),l:l/2+40,w:w/2+40,h:(h+l*Math.abs(Math.sin(slope)))/2};
    for(let i=Math.floor((x-reach)/cell);i<=Math.floor((x+reach)/cell);i++)
      for(let j=Math.floor((z-reach)/cell);j<=Math.floor((z+reach)/cell);j++){
        const key=i*65536+j;
        if(!grid.has(key))grid.set(key,[]);
        grid.get(key).push(box);
      }
  }
  return (x,z,cx,cz,y)=>{
    for(let k=0;k<=12;k++){
      const u=x+(cx-x)*k/12,v=z+(cz-z)*k/12;
      const boxes=grid.get(Math.floor(u/cell)*65536+Math.floor(v/cell));
      if(!boxes)continue;
      for(const o of boxes){
        if(o.y+o.h<y+95||o.y-o.h>y+265)continue;
        const dx=u-o.x,dz=v-o.z;
        if(Math.abs(o.a*dx-o.b*dz)<o.l&&Math.abs(o.b*dx+o.a*dz)<o.w)return true;
      }
    }
    return false;
  };
}
