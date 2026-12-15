import {createOutdoorRoute} from '../walk3d/outdoor.js';
import {createWalkSpace,repairWalkPath} from '../walk3d/dog_walk.js';

// The journey uses uncentered plan centimetres, while the renderer uses
// centered scene coordinates. Keep this boundary in one place.
export function journeyCoordinates(transform,cx,cy){
  return {
    toScene(x,y,z){
      const [a,b,c]=transform.worldToScene(x,y,z,cx,cy);
      return [a+cx,b,c+cy];
    },
    toWorld(x,y,z){return transform.sceneToWorld(x-cx,y,z-cy,cx,cy);}
  };
}

// Use the same sidewalk-adjusted points and clearance repair as walk3d.
export function prepareJourneyRoutes(world){
  const space=createWalkSpace(world);
  return world.routes.map((route,id)=>{
    const source=id<2?createOutdoorRoute(world,id).points:route.p;
    const {points:repaired}=repairWalkPath(source,world,space);
    const points=edgeWalkPath(repaired,world,space);
    const total=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-points[i][0],p[1]-points[i][1]),0);
    return {...route,p:points,total};
  });
}


// Lanes without a mapped sidewalk: walk beside the kerb, never on the centreline.
export const EDGE_MARGIN=.8;
const ROAD_KINDS=new Set(['residential','service','secondary','tertiary','unclassified']);
export function edgeWalkPath(points,world,space,{margin=EDGE_MARGIN,step=3,ramp=6}={}){
  if(points.length<2)return points;
  const roads=world.roads.filter(r=>!r.br&&ROAD_KINDS.has(r.k)&&r.w>=3&&r.n!=='錦帶橋'&&r.n!=='九曲橋');
  const walks=new Map();
  for(const sw of world.sidewalks??[]){if(!walks.has(sw.road_id))walks.set(sw.road_id,[]);walks.get(sw.road_id).push(sw);}
  const near=(p,a,b)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l2));
    return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);
  };
  const onSidewalk=(p,road)=>(walks.get(road.id)??[]).some(sw=>sw.p.some((a,i)=>i&&near(p,sw.p[i-1],a)<sw.w/2+.3));
  // Dense samples along the walked line, each flagged when it hugs a sidewalk-less road centreline.
  const dense=[];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(len/step));
    for(let k=i===1?0:1;k<=n;k++)dense.push({p:[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n],seg:i,orig:k===n});
  }
  dense.forEach((d,i)=>{
    const a=dense[Math.max(0,i-1)].p,b=dense[Math.min(dense.length-1,i+1)].p;
    const l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;d.t=[(b[0]-a[0])/l,(b[1]-a[1])/l];
    d.n=[-d.t[1],d.t[0]];
    let best=null;
    for(const road of roads)for(let j=1;j<road.p.length;j++){
      const r0=road.p[j-1],r1=road.p[j],dist=near(d.p,r0,r1);
      if(dist>Math.max(1,road.w/2-1)||(best&&dist>=best.dist))continue;
      const rl=Math.hypot(r1[0]-r0[0],r1[1]-r0[1])||1;
      if(Math.abs(((r1[0]-r0[0])*d.t[0]+(r1[1]-r0[1])*d.t[1])/rl)<.9)continue;
      // Signed distance of the walked line from the road centreline, along d.n.
      const t=Math.max(0,Math.min(1,((d.p[0]-r0[0])*(r1[0]-r0[0])+(d.p[1]-r0[1])*(r1[1]-r0[1]))/(rl*rl)));
      const c=[r0[0]+(r1[0]-r0[0])*t,r0[1]+(r1[1]-r0[1])*t];
      best={dist,road,lat:(d.p[0]-c[0])*d.n[0]+(d.p[1]-c[1])*d.n[1]};
    }
    d.hug=best&&!onSidewalk(d.p,best.road)?Math.max(0,best.road.w/2-margin):0;
    d.lat=best?.lat??0;
  });
  let i=0;
  while(i<dense.length){
    if(!dense[i].hug){i++;continue;}
    let j=i;while(j+1<dense.length&&dense[j+1].hug)j++;
    const move=(d,sign)=>sign*d.hug-d.lat;
    const side=sign=>{let bad=0;for(let k=i;k<=j;k++){const d=dense[k],m=move(d,sign);
      if(space&&!space.safe(d.p[0]+d.n[0]*m,d.p[1]+d.n[1]*m,.3))bad++;}return bad;};
    const mean=dense.slice(i,j+1).reduce((n,d)=>n+d.lat,0),bad=[side(1),side(-1)];
    const sign=bad[0]!==bad[1]?(bad[0]<bad[1]?1:-1):(mean>=0?1:-1);
    const lengths=[0];for(let k=i+1;k<=j;k++)lengths.push(lengths.at(-1)+Math.hypot(dense[k].p[0]-dense[k-1].p[0],dense[k].p[1]-dense[k-1].p[1]));
    const total=lengths.at(-1);
    for(let k=i;k<=j;k++){
      const d=dense[k],u=Math.min(1,Math.min(lengths[k-i],total-lengths[k-i])/ramp),e=u*u*(3-2*u);
      let m=move(d,sign)*e;
      const at=v=>[d.p[0]+d.n[0]*v,d.p[1]+d.n[1]*v];
      while(Math.abs(m)>.05&&space&&!space.safe(...at(m),.3))m*=.7;
      d.shift=at(Math.abs(m)>.05?m:0);
    }
    i=j+1;
  }
  // Keep original vertices away from shifted stretches; emit samples only where moved.
  const out=[];
  dense.forEach((d,k)=>{
    const moved=d.shift||dense[k-1]?.shift||dense[k+1]?.shift;
    if(d.shift)out.push(d.shift);
    else if(moved||d.orig||k===0)out.push(d.p);
  });
  return out;
}

// The World owns the shared sidewalk path. Keep its metre elevations intact.
export function withSidewalkPath(route,index,context){
  const path3d=context.sidewalkPath?.(index);
  if(!Array.isArray(path3d)||path3d.length<2)return route;
  const p=path3d.map(([x,,z])=>[x,z]);
  const total=p.slice(1).reduce((n,q,i)=>n+Math.hypot(q[0]-p[i][0],q[1]-p[i][1]),0);
  return {...route,p,total,path3d};
}

// Match the bridge and stair decks used by walk3d's road geometry.
export function createJourneyGround(world,ground){
  const decks=[];
  for(const road of world.roads){
    const arch=road.n==='錦帶橋',bridge=road.br||arch||road.n==='九曲橋',steps=road.k==='steps';
    if(!bridge&&!steps)continue;
    const width=arch?3:road.w;
    for(let i=1;i<road.p.length;i++){
      const a=road.p[i-1],b=road.p[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(!len)continue;
      decks.push({a,b,dx,dz,len,width,arch,bridge,steps});
    }
  }
  const sidewalks=new Map(),roads=new Map(world.roads.map(r=>[r.id,r])),cell=32;
  for(const sw of world.sidewalks??[]){
    const road=roads.get(sw.road_id);
    if(!road)continue;
    for(let k=0;k<sw.spans.length;k++){
      const [i,start,end]=sw.spans[k],a=sw.p[i],b=sw.p[i+1];
      if(!a||!b)continue;
      const prev=sw.spans[k-1],next=sw.spans[k+1];
      const cutA=start>0||!prev||prev[0]!==i-1||prev[2]!==1;
      const cutB=end<1||!next||next[0]!==i+1||next[1]!==0;
      const item={a,b,start,end,cutA,cutB,sw,road,i};
      for(let u=Math.floor((Math.min(a[0],b[0])-3)/cell);u<=Math.floor((Math.max(a[0],b[0])+3)/cell);u++)
        for(let v=Math.floor((Math.min(a[1],b[1])-3)/cell);v<=Math.floor((Math.max(a[1],b[1])+3)/cell);v++){
          const key=u+','+v;if(!sidewalks.has(key))sidewalks.set(key,[]);sidewalks.get(key).push(item);
        }
    }
  }
  return (x,z)=>{
    let height=ground(x,z)+.125,best=Infinity;
    for(const s of decks){
      const t=Math.max(0,Math.min(1,((x-s.a[0])*s.dx+(z-s.a[1])*s.dz)/(s.len*s.len)));
      const d=Math.hypot(x-s.a[0]-t*s.dx,z-s.a[1]-t*s.dz);
      if(d>s.width/2||d>=best)continue;
      best=d;
      if(s.bridge)height=ground(...s.a)*(1-t)+ground(...s.b)*t+.14+
        (s.arch?5.2*Math.sin(Math.PI*t):s.width<4?1.05:0);
      else{
        const n=Math.ceil(s.len/.38),k=Math.min(n-1,Math.floor(t*n));
        const at=u=>ground(s.a[0]+s.dx*u,s.a[1]+s.dz*u);
        height=Math.max(at(k/n),at((k+1)/n))+.14;
      }
    }
    for(const s of sidewalks.get(Math.floor(x/cell)+','+Math.floor(z/cell))??[]){
      const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],len=Math.hypot(dx,dz);
      const t=Math.max(s.start,Math.min(s.end,((x-s.a[0])*dx+(z-s.a[1])*dz)/(len*len||1)));
      if(Math.hypot(x-s.a[0]-t*dx,z-s.a[1]-t*dz)>s.sw.w/2)continue;
      const ramp=Math.min(1,s.cutA?(t-s.start)*len:1,s.cutB?(s.end-t)*len:1);
      const base=s.road.br?ground(...s.road.p[s.i])*(1-t)+ground(...s.road.p[s.i+1])*t+.14:ground(x,z)+.11;
      height=Math.max(height,base+s.sw.rise*ramp+.009);
    }
    return height;
  };
}
