// The owner's footfalls on the building's own flights: one tread a step, each shoe on a tread's middle, and on the
// half landings short even steps. Everything follows from the path distance, so it holds when paused or scrubbed.
// `points`/`lengths` are a stair segment's path; `surface(x,z,y)` the floor a shoe would stand on there (plan cm).
const EVERY=1,MIN_RUN=8,FLOOR=34,LANDING_STEP=32,HALF_WIDTH=9,OFF_GROUND=.1;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);
export function createStairSteps(points,lengths,surface){
  const length=lengths.at(-1);
  const at=d=>{
    let i=1;while(i<lengths.length-1&&lengths[i]<d)i++;
    const u=clamp((d-lengths[i-1])/(lengths[i]-lengths[i-1]||1)),a=points[i-1],b=points[i];
    return a.map((v,k)=>v+(b[k]-v)*u);
  };
  // Beyond both ends the house floor goes on: he steps down onto it, and starts the climb from it.
  const beyond=d=>{
    const end=d<0?0:length,into=d<0?1:-1;
    let p=at(end),q=p;
    for(let s=10;s<=length&&Math.hypot(q[0]-p[0],q[2]-p[2])<5;s+=10)q=at(end+into*s);
    const run=Math.hypot(p[0]-q[0],p[2]-q[2])||1,over=Math.abs(d-end);
    return [p[0]+(p[0]-q[0])/run*over,p[1],p[2]+(p[2]-q[2])/run*over];
  };
  const along=d=>d<0||d>length?beyond(d):at(d);
  // Runs of one height along the path are the treads (and, long ones, the landings).
  const runs=[];
  for(let d=-FLOOR;d<=length+FLOOR;d+=EVERY){
    const p=along(d),h=d<0||d>length?p[1]:surface(p[0],p[2],p[1])??p[1],last=runs.at(-1);
    if(last&&Math.abs(h-last.h)<1.5)last.to=d;else runs.push({from:d,to:d,h});
  }
  const holds=[];
  for(const run of runs){
    if(run.to-run.from<MIN_RUN&&holds.length)continue;
    const n=Math.max(1,Math.round((run.to-run.from)/LANDING_STEP));
    for(let i=0;i<n;i++){const d=run.from+(run.to-run.from)*(i+.5)/n;holds.push({d,h:run.h});}
  }
  if(holds.length<3)return null;
  holds.forEach((s,i)=>{
    const a=along(s.d-6),b=along(s.d+6),l=Math.hypot(b[0]-a[0],b[2]-a[2]),p=along(s.d);
    const side=i%2?-1:1,f=l>.01?[(b[0]-a[0])/l,(b[2]-a[2])/l]:holds[i-1]?.f??[1,0];
    // Left shoe (even) to the left of the way he goes.
    Object.assign(s,{f,x:p[0]+f[1]*side*HALF_WIDTH,z:p[2]-f[0]*side*HALF_WIDTH});
  });
  // A shoe touches down when the hips are halfway to it.
  const land=holds.map((s,i)=>i?(s.d+holds[i-1].d)/2:0);
  return {holds,at,
    // {feet:[left,right] as {x,y,z,pitch}, phase, climb (+1 up, -1 down, 0 level), ahead (cm the leading shoe is ahead)}
    sample(d){
      let k=0;while(k<holds.length-1&&land[k+1]<=d)k++;
      const lead=holds[k],next=holds[k+1],back=holds[Math.max(0,k-1)];
      const span=next?land[k+1]-land[k]:1,w=next?clamp((d-land[k]-OFF_GROUND*span)/((1-OFF_GROUND)*span)):0;
      const planted={x:lead.x,y:lead.h,z:lead.z,pitch:0,yaw:Math.atan2(lead.f[0],lead.f[1])};
      let moving={x:back.x,y:back.h,z:back.z,pitch:0,yaw:Math.atan2(back.f[0],back.f[1])};
      if(next){
        const rise=next.h-back.h,along=ease(w);
        // Up: at the new height before the nose. Down: lowered evenly, low over the edges, and set down toe first.
        const h=rise>0?ease(clamp(w*1.5)):ease(clamp((w-0)/(1-0)));
        const a=Math.atan2(back.f[0],back.f[1]),b=Math.atan2(next.f[0],next.f[1]);
        moving={x:back.x+(next.x-back.x)*along,y:back.h+rise*h+1*Math.sin(Math.PI*w),z:back.z+(next.z-back.z)*along,
          yaw:a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*along,
          pitch:rise<-3?.35*ease(w):0};
      }
      if(lead.h<back.h-3)planted.pitch=.35*(1-ease(clamp((d-land[k])/(.35*span))));
      const climb=Math.sign(Math.round(((next??lead).h-back.h)/6));
      return {feet:k%2?[moving,planted]:[planted,moving],phase:(.25+(k+clamp((d-land[k])/span))/2)%1,climb,ahead:Math.abs(lead.d-d)};
    }
  };
}
