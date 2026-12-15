// Horizontal paths are measured in world metres.
export function measurePath(points){
  const lengths=[0];
  for(let i=1;i<points.length;i++)
    lengths.push(lengths.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  return {points,lengths,length:lengths.at(-1)};
}

export function pathPoint(path,distance){
  const d=Math.max(0,Math.min(path.length,distance)),{points,lengths}=path;
  let i=1;
  while(i<lengths.length-1&&lengths[i]<d)i++;
  const a=points[i-1],b=points[i],len=lengths[i]-lengths[i-1]||1;
  const t=(d-lengths[i-1])/len,dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
  return {x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,dx,dz};
}

export function projectPath(path,[x,z]){
  let best=null;
  for(let i=1;i<path.points.length;i++){
    const a=path.points[i-1],b=path.points[i],dx=b[0]-a[0],dz=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    const d=Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);
    if(!best||d<best.distance)best={distance:d,at:path.lengths[i-1]+t*(path.lengths[i]-path.lengths[i-1]),
      dx:dx/(Math.hypot(dx,dz)||1),dz:dz/(Math.hypot(dx,dz)||1)};
  }
  return best;
}

// Clip each connected part to the circle, including segments whose endpoints
// are both outside it.
export function pathsInCircle(points,center,radius){
  const parts=[];let part=null;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1];
    const x=a[0]-center[0],z=a[1]-center[1],aa=dx*dx+dz*dz;
    if(!aa)continue;
    const bb=2*(x*dx+z*dz),cc=x*x+z*z-radius*radius,disc=bb*bb-4*aa*cc;
    if(disc<0){part=null;continue;}
    const lo=Math.max(0,(-bb-Math.sqrt(disc))/(2*aa)),hi=Math.min(1,(-bb+Math.sqrt(disc))/(2*aa));
    if(hi<=lo){part=null;continue;}
    const at=t=>[a[0]+t*dx,a[1]+t*dz];
    if(!part||lo>0){part=[at(lo)];parts.push(part);}
    part.push(at(hi));if(hi<1)part=null;
  }
  return parts.map(measurePath).filter(p=>p.length>1);
}

export function trafficPaths(data,home){
  return data.roads.filter(r=>['secondary','tertiary'].includes(r.k)&&!r.br&&r.w>=6)
    .flatMap(r=>pathsInCircle(r.p,home,395).filter(p=>p.length>=55).map(path=>({road:r,path})))
    .sort((a,b)=>b.path.length-a.path.length);
}

// Match signals to the road and the approaching lane. A stop is set back from
// the crossing by the vehicle's length and the width of the crossing.
export function trafficStops(path,data,reverse=false){
  const signals=(data.details?.points??[]).filter(p=>p.class==='highway=traffic_signals'&&p.face);
  const result=[];
  for(const signal of signals){
    const q=projectPath(path,signal.p);
    if(!q||q.distance>14)continue;
    const sign=reverse?-1:1;
    if((q.dx*signal.face[0]+q.dz*signal.face[1])*sign>-.25)continue;
    const at=reverse?path.length-q.at:q.at;
    const stop=Math.max(0,at-7);
    if(stop>3&&stop<path.length-3)result.push({at:stop,signal:signal.id});
  }
  return result.sort((a,b)=>a.at-b.at);
}

export function sidewalkWalks(data,home){
  const roads=new Map(data.roads.map(r=>[r.id,r])),walks=[];
  for(const sw of data.sidewalks??[]){
    const road=roads.get(sw.road_id);
    if(!road||road.br||road.k==='steps'||sw.w<1.5)continue;
    let part=null,previous=null;
    for(const [i,start,end] of sw.spans){
      const a=sw.p[i],b=sw.p[i+1];if(!a||!b)continue;
      const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
      const first=at(start),last=at(end);
      if(!part||!previous||Math.hypot(first[0]-previous[0],first[1]-previous[1])>.05){
        part=[first];walks.push({points:part,width:sw.w,rise:sw.rise});
      }
      part.push(last);previous=last;
    }
  }
  return walks.map(w=>({...w,path:measurePath(w.points)}))
    .filter(w=>w.path.length>=20&&w.points.some(p=>Math.hypot(p[0]-home[0],p[1]-home[1])<390))
    .map(w=>{
      let best={distance:Infinity,at:0};
      for(const route of data.routes)for(const p of route.p){
        if(Math.hypot(p[0]-home[0],p[1]-home[1])>395)continue;
        const q=projectPath(w.path,p);
        if(q.distance<best.distance)best=q;
      }
      const q=pathPoint(w.path,best.at);
      return {...w,nearAt:best.at,nearDistance:best.distance,homeDistance:Math.hypot(q.x-home[0],q.z-home[1])};
    })
    .filter(w=>w.nearDistance<20)
    .sort((a,b)=>(a.homeDistance+a.nearDistance*2)-(b.homeDistance+b.nearDistance*2));
}
