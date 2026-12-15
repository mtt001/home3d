// Crosswalks and signals are in the same east/south metre coordinates as the route.
export function routeCrossings(route,world){
  const points=route.path3d??route.p.map(([x,z])=>[x,0,z]);
  const along=[0];
  for(let i=1;i<points.length;i++)along.push(along.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][2]-points[i-1][2]));
  const walks=new Map((world.crosswalks??[]).map(c=>[c.id,c]));
  const signals=(world.details?.points??[]).filter(p=>p.class==='highway=traffic_signals');
  const result=[];
  for(const id of new Set(route.crosswalk_ids??[])){
    const walk=walks.get(id);if(!walk)continue;
    const center=walk.p[0].map((v,k)=>(v+walk.p[1][k])/2);
    const width=Math.hypot(walk.p[1][0]-walk.p[0][0],walk.p[1][1]-walk.p[0][1]);
    const passes=[];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[2]-a[2];
      const t=Math.max(0,Math.min(1,((center[0]-a[0])*dx+(center[1]-a[2])*dz)/(dx*dx+dz*dz||1)));
      const distance=Math.hypot(center[0]-a[0]-t*dx,center[1]-a[2]-t*dz);
      const wx=walk.p[1][0]-walk.p[0][0],wz=walk.p[1][1]-walk.p[0][1];
      const alignment=Math.abs(dx*wx+dz*wz)/(Math.hypot(dx,dz)*Math.hypot(wx,wz)||1);
      if(distance>10||alignment<.45)continue;
      const at=along[i-1]+(along[i]-along[i-1])*t;
      const candidate={index:i-1,t,distance,alignment,at,
        direction:[dx/(Math.hypot(dx,dz)||1),dz/(Math.hypot(dx,dz)||1)]};
      const pass=passes.at(-1);
      if(!pass||at-pass.last>Math.max(20,width*1.5))passes.push({best:candidate,last:at});
      else{pass.last=at;if(distance<pass.best.distance)pass.best=candidate;}
    }
    for(const {best} of passes){
    const entry=center.map((v,k)=>v-best.direction[k]*(width/2+1.3));
    const nearest=signals.map(p=>({p,d:Math.hypot(p.p[0]-entry[0],p.p[1]-entry[1])}))
      .sort((a,b)=>a.d-b.d)[0];
    if(!nearest||nearest.d>45)continue;
    const duration=3.5+(Number(id.split(':').at(-1))%6)*.4;
    result.push({...best,id,signal:nearest.p.id,duration,halfWidth:width/2});
    }
  }
  return result.sort((a,b)=>a.index+a.t-b.index-b.t);
}

// Convert a location on the metre route to distance along the scene's 3D path.
// Paired zebras a few metres apart (two arms of one junction) share one wait: the later stop is merged into the earlier
// one (its walking interval is added to the earlier `end`), so the owner never walks the second zebra under a red light.
export function crossingStops(crossings,segment){
  const stops=crossings.map(c=>{
    const i=c.index+1;
    const at=segment.lengths[i]+(segment.lengths[i+1]-segment.lengths[i])*c.t;
    const margin=(c.halfWidth+1.3)*100;
    return {distance:Math.max(0,at-margin),end:Math.min(segment.length,at+margin),
      duration:c.duration,signal:c.signal};
  });
  const merged=[];
  for(const stop of stops){
    const last=merged.at(-1);
    if(last&&stop.distance-last.distance<=300)last.end=Math.max(last.end,stop.end);
    else merged.push({...stop});
  }
  return merged;
}
