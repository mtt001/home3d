// Crosswalks and signals are in the same east/south metre coordinates as the route.
export function routeCrossings(route,world){
  const points=route.path3d??route.p.map(([x,z])=>[x,0,z]);
  const walks=new Map((world.crosswalks??[]).map(c=>[c.id,c]));
  const signals=(world.details?.points??[]).filter(p=>p.class==='highway=traffic_signals');
  const result=[];
  for(const id of new Set(route.crosswalk_ids??[])){
    const walk=walks.get(id);if(!walk)continue;
    const center=walk.p[0].map((v,k)=>(v+walk.p[1][k])/2);
    let best=null;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[2]-a[2];
      const t=Math.max(0,Math.min(1,((center[0]-a[0])*dx+(center[1]-a[2])*dz)/(dx*dx+dz*dz||1)));
      const distance=Math.hypot(center[0]-a[0]-t*dx,center[1]-a[2]-t*dz);
      const wx=walk.p[1][0]-walk.p[0][0],wz=walk.p[1][1]-walk.p[0][1];
      const alignment=Math.abs(dx*wx+dz*wz)/(Math.hypot(dx,dz)*Math.hypot(wx,wz)||1);
      if(!best||distance<best.distance)best={index:i-1,t,distance,alignment};
    }
    if(!best||best.distance>10||best.alignment<.45)continue;
    const nearest=signals.map(p=>({p,d:Math.hypot(p.p[0]-center[0],p.p[1]-center[1])}))
      .sort((a,b)=>a.d-b.d)[0];
    if(!nearest||nearest.d>45)continue;
    const duration=3.5+(Number(id.split(':').at(-1))%6)*.4;
    result.push({...best,id,signal:nearest.p.id,duration});
  }
  return result.sort((a,b)=>a.index+a.t-b.index-b.t);
}

// Convert a location on the metre route to distance along the scene's 3D path.
export function crossingStops(crossings,segment){
  return crossings.map(c=>{
    const i=c.index+1;
    const at=segment.lengths[i]+(segment.lengths[i+1]-segment.lengths[i])*c.t;
    return {distance:Math.max(0,at-350),end:Math.min(segment.length,at+350),
      duration:c.duration,signal:c.signal};
  }).filter((c,i,a)=>!i||c.distance-a[i-1].distance>300);
}
