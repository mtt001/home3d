// All positions in this module use the journey's plan centimetres.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=t=>t*t*(3-2*t);
// Only an attraction within 3.5 m of the path counts, so each one is tested against the path pieces near it, not all
// of them (thousands of trees x thousands of pieces froze the first frame of a walk). Pieces stay in path order.
const NEAR_CM=350,CELL_CM=1000;
function nearbyPieces({points}){
  const cells=new Map(),cell=v=>Math.floor(v/CELL_CM);
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    for(let x=cell(Math.min(a[0],b[0])-NEAR_CM);x<=cell(Math.max(a[0],b[0])+NEAR_CM);x++)
      for(let z=cell(Math.min(a[2],b[2])-NEAR_CM);z<=cell(Math.max(a[2],b[2])+NEAR_CM);z++){
        const key=x+','+z,list=cells.get(key);
        if(list)list.push(i);else cells.set(key,[i]);
      }
  }
  return p=>cells.get(cell(p[0])+','+cell(p[2]))??[];
}
export function sniffStops(segment,attractions=[]){
  const candidates=[],near=nearbyPieces(segment);
  for(const point of attractions){
    let best=null;
    for(const i of near(point)){
      const a=segment.points[i-1],b=segment.points[i],dx=b[0]-a[0],dz=b[2]-a[2];
      const t=clamp(((point[0]-a[0])*dx+(point[2]-a[2])*dz)/(dx*dx+dz*dz||1),0,1);
      const d=Math.hypot(point[0]-a[0]-dx*t,point[2]-a[2]-dz*t);
      // side +1: where 莎拉 (dog 1) walks, -1: 瑪吉's side.
      if(!best||d<best.distance)best={distance:d,side:Math.sign(dx*(point[2]-a[2])-dz*(point[0]-a[0])),at:segment.lengths[i-1]+t*(segment.lengths[i]-segment.lengths[i-1]),point};
    }
    if(best&&best.distance>=45&&best.distance<=350)candidates.push(best);
  }
  const stops=[];
  for(let d=18000,i=0;d<segment.length-10000;i++){
    // A lamp or tree on the dog's own side only: she does not cross in front of him to reach one.
    const eligible=candidates.filter(c=>c.side===(i%2?1:-1)&&c.at>=(stops.at(-1)?.distance??0)+15000&&
      c.at<=(stops.at(-1)?.distance??0)+25000&&Math.abs(c.at-d)<6000&&c.at<segment.length-10000);
    eligible.sort((a,b)=>Math.abs(a.at-d)-Math.abs(b.at-d)||a.distance-b.distance);
    const chosen=eligible[0],distance=chosen?.at??d;
    stops.push({distance,dog:i%2,duration:i%2?3.2:1.6,point:chosen?.point});
    d=distance+[22000,16500,23500,18000][i%4];
  }
  return stops;
}
export const SNIFF_REACH_CM=360;
export function sniffApproach(stops,distance){
  // The dog sets off early enough to get there and back at a trot (the stop itself is as long as before).
  const stop=stops?.find(s=>s.point&&Math.abs(s.distance-distance)<SNIFF_REACH_CM);
  if(!stop)return null;
  return {...stop,weight:smooth(1-Math.abs(stop.distance-distance)/SNIFF_REACH_CM)};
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
// Move along the sidewalk normal to leave room for the whole walking party.
export function avoidParty(q,people,width,dog=false){
  const normal=[q.dz,-q.dx],reach=Math.min(1.8,Math.max(.65,width*.45));
  const clearance=(offset)=>{
    const x=q.x+normal[0]*offset,z=q.z+normal[1]*offset;
    return Math.min(Infinity,...people.flatMap(p=>[
      Math.hypot(p[0]-x,p[1]-z),
      ...(dog?[Math.hypot(p[0]-x-normal[0]*.83,p[1]-z-normal[1]*.83)]:[])
    ]));
  };
  const options=[0,-reach,reach,-reach/2,reach/2];
  let offset=0;
  if(clearance(0)<1.35){
    offset=options.reduce((best,v)=>clearance(v)>clearance(best)?v:best,0);
  }
  return {x:q.x+normal[0]*offset,z:q.z+normal[1]*offset};
}
