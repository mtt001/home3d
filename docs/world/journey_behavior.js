// All positions in this module use the journey's plan centimetres.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=t=>t*t*(3-2*t);
export function sniffStops(segment,attractions=[]){
  const candidates=[];
  for(const point of attractions){
    let best=null;
    for(let i=1;i<segment.points.length;i++){
      const a=segment.points[i-1],b=segment.points[i],dx=b[0]-a[0],dz=b[2]-a[2];
      const t=clamp(((point[0]-a[0])*dx+(point[2]-a[2])*dz)/(dx*dx+dz*dz||1),0,1);
      const d=Math.hypot(point[0]-a[0]-dx*t,point[2]-a[2]-dz*t);
      if(!best||d<best.distance)best={distance:d,at:segment.lengths[i-1]+t*(segment.lengths[i]-segment.lengths[i-1]),point};
    }
    if(best&&best.distance>=45&&best.distance<=350)candidates.push(best);
  }
  const stops=[];
  for(let d=18000,i=0;d<segment.length-10000;i++){
    const eligible=candidates.filter(c=>c.at>=(stops.at(-1)?.distance??0)+15000&&
      c.at<=(stops.at(-1)?.distance??0)+25000&&Math.abs(c.at-d)<6000&&c.at<segment.length-10000);
    eligible.sort((a,b)=>Math.abs(a.at-d)-Math.abs(b.at-d)||a.distance-b.distance);
    const chosen=eligible[0],distance=chosen?.at??d;
    stops.push({distance,dog:i%2,duration:1.6,point:chosen?.point});
    d=distance+[22000,16500,23500,18000][i%4];
  }
  return stops;
}
export function sniffApproach(stops,distance){
  const stop=stops?.find(s=>s.point&&Math.abs(s.distance-distance)<180);
  if(!stop)return null;
  return {...stop,weight:smooth(1-Math.abs(stop.distance-distance)/180)};
}
export function dogAttention(index,positions,time){
  const here=positions[index],mate=positions[1-index];
  if(!here||!mate)return null;
  const d=Math.hypot(here[0]-mate[0],here[2]-mate[2]);
  // Brief, alternating glances toward the other dog.
  return d<260&&Math.sin(time*.34+index*1.7)>.72?mate:null;
}
export function nearbyDogWalker(position,walkers,radius=4){
  let best=null,d=radius;
  for(const w of walkers??[]){
    if(!w.dog)continue;
    const n=Math.hypot(position[0]-w.x,position[1]-w.z);
    if(n<d){best=w;d=n;}
  }
  return best;
}
