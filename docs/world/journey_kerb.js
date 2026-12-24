// Keeps the walking party off the carriageway, whatever the dogs do (world metres: x east, z south).
// A walker may never stand farther into a road than the walked path does at that place: on a pavement that means
// KEEP inside the kerb; on a zebra crossing, or a lane without a pavement, as far out as the path itself goes.
export const KEEP=.2;
const ROADS=new Set(['primary','secondary','tertiary','residential','service','unclassified','trunk']);
const CELL=16,STEP=.1,SLACK=.02,WINDOW=7;

export const BY_HIS_FEET=.35,BESIDE=.5;
export function createKerb(world){
  const cells=new Map(),key=(u,v)=>u+','+v;
  const add=(a,b,half,road)=>{
    for(let u=Math.floor((Math.min(a[0],b[0])-half-1)/CELL);u<=Math.floor((Math.max(a[0],b[0])+half+1)/CELL);u++)
      for(let v=Math.floor((Math.min(a[1],b[1])-half-1)/CELL);v<=Math.floor((Math.max(a[1],b[1])+half+1)/CELL);v++){
        let cell=cells.get(key(u,v));if(!cell)cells.set(key(u,v),cell={roads:[],walks:[]});
        (road?cell.roads:cell.walks).push({a,b,half});
      }
  };
  for(const r of world.roads??[])if(!r.br&&ROADS.has(r.k))for(let i=1;i<r.p.length;i++)add(r.p[i-1],r.p[i],r.w/2,true);
  for(const s of world.sidewalks??[])for(const [i] of s.spans??s.p.slice(1).map((_,i)=>[i]))add(s.p[i],s.p[i+1],s.w/2,false);
  const gap=(x,z,a,b)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
  };
  // How far inside a carriageway a point is (negative: outside). A mapped pavement is never road.
  function depth(x,z){
    const cell=cells.get(key(Math.floor(x/CELL),Math.floor(z/CELL)));if(!cell)return -1;
    let deep=-1;
    for(const s of cell.roads)deep=Math.max(deep,s.half-gap(x,z,s.a,s.b));
    if(deep<=-KEEP)return deep;
    for(const s of cell.walks)if(gap(x,z,s.a,s.b)<=s.half)return -1;
    return deep;
  }
  // The guard along one walked path: `path` in world metres, `lengths` the metres walked at each of its points.
  function along(path,lengths){
  function pointAt(d){
    let lo=1,hi=path.length-1;
    while(lo<hi){const mid=lo+hi>>1;if(lengths[mid]<d)lo=mid+1;else hi=mid;}
    const a=path[lo-1],b=path[lo],t=Math.max(0,Math.min(1,(d-lengths[lo-1])/(lengths[lo]-lengths[lo-1]||1)));
    return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  }
  // The place on the path (metres along it) nearest to (x,z), looked for around `at`.
  function nearest(x,z,at){
    let lo=1,hi=path.length-1;
    while(lo<hi){const mid=lo+hi>>1;if(lengths[mid]<at-WINDOW)lo=mid+1;else hi=mid;}
    let best=Infinity,along=at;
    for(let i=lo;i<path.length&&lengths[i-1]<=at+WINDOW;i++){
      const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1];
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
      const d=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
      if(d<best){best=d;along=lengths[i-1]+(lengths[i]-lengths[i-1])*t;}
    }
    return Math.max(at-WINDOW,Math.min(at+WINDOW,along));   // (path legs can be long)
  }
  // (x,z) if a walker may stand there, else the farthest allowed spot on the way to it from the path. `at` is how far
  // the party has walked; with `hold` (waiting at a red light) nobody goes farther out than where the owner stands.
  // A dog (`dog`) pulled back onto him steps a little further along the path instead.
  function keep(x,z,at,hold=false,dog=false){
    let along=nearest(x,z,at),q=pointAt(along);
    let limit=Math.max(-KEEP,depth(q[0],q[1])+SLACK);
    if(hold){
      const owner=pointAt(at),most=Math.max(-KEEP,depth(owner[0],owner[1])+SLACK);
      while(limit>most&&Math.abs(along-at)>STEP){
        along+=along<at?STEP:-STEP;q=pointAt(along);limit=Math.max(-KEEP,depth(q[0],q[1])+SLACK);
      }
      limit=Math.min(limit,most);
    }
    const dx=x-q[0],dz=z-q[1],n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/STEP));
    let ux=q[0],uz=q[1];
    for(let k=1;k<=n;k++){
      const px=q[0]+dx*k/n,pz=q[1]+dz*k/n;
      if(depth(px,pz)>limit){
        const owner=pointAt(at);
        return dog&&Math.hypot(ux-owner[0],uz-owner[1])<BY_HIS_FEET?
          pointAt(at+(hold||along<at?-BESIDE:BESIDE)):[ux,uz];
      }
      ux=px;uz=pz;
    }
    return [x,z];
  }
  return {keep,pointAt};
  }
  return {depth,along};
}
