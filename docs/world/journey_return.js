// Slice a measured 3D route without losing its interpolated elevation.
export function routeSlice(segment,from,to){
  const {points,lengths,surfaceOffsets}=segment;
  const at=d=>{
    d=Math.max(0,Math.min(segment.length,d));
    let i=1;while(i<lengths.length-1&&lengths[i]<d)i++;
    const t=(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1);
    return {p:points[i-1].map((v,k)=>v+(points[i][k]-v)*t),
      offset:surfaceOffsets?surfaceOffsets[i-1]+(surfaceOffsets[i]-surfaceOffsets[i-1])*t:0};
  };
  const lo=Math.min(from,to),hi=Math.max(from,to);
  const rows=[at(lo)];
  for(let i=1;i<lengths.length-1;i++)if(lengths[i]>lo&&lengths[i]<hi)
    rows.push({p:points[i],offset:surfaceOffsets?.[i]??0});
  rows.push(at(hi));if(to<from)rows.reverse();
  const result={points:rows.map(r=>r.p),lengths:[0]};
  for(let i=1;i<rows.length;i++)result.lengths.push(result.lengths.at(-1)+Math.hypot(...rows[i].p.map((v,k)=>v-rows[i-1].p[k])));
  result.length=result.lengths.at(-1);
  if(surfaceOffsets)result.surfaceOffsets=rows.map(r=>r.offset);
  return result;
}
export function shortestRouteEnd(length,distance){
  return distance<=length-distance?0:length;
}
// Nearest point on a 2D polyline, returning its measured distance.
export function nearestRoutePoint(points,lengths,p){
  let best=null;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
    const distance=Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);
    if(!best||distance<best.distance)best={distance,at:lengths[i-1]+t*(lengths[i]-lengths[i-1])};
  }
  return best;
}
