import {createOutdoorRoute} from '../walk3d/outdoor.js';
import {createWalkSpace,repairWalkPath} from '../walk3d/dog_walk.js';
import {pavementWalk} from './journey_pavement.js';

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
export function prepareJourneyRoutes(world,{smooth=true,pavement=true}={}){
  const space=createWalkSpace(world);
  return world.routes.map((route,id)=>{
    const source=id<2?createOutdoorRoute(world,id).points:route.p;
    const {points:repaired}=repairWalkPath(source,world,space);
    const edged=edgeWalkPath(repaired,world,space),walked=pavement?pavementWalk(edged,world):edged;
    const points=smooth?smoothRoutePath(walked):walked;
    const total=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-points[i][0],p[1]-points[i][1]),0);
    return {...route,p:points,total};
  });
}

const len2=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
// Distance from p to the polyline (grid-accelerated by the caller through a segment window).
function distToSegment(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz,
    t=l2?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l2)):0;
  return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);
}
// Clean the walked path once so the per-frame owner step is continuous everywhere:
// drop (near-)duplicate vertices, remove micro back-tracks, resample evenly and ease corners
// without leaving MAX_DEVIATION of the unsmoothed path (SIMPLIFY then drops redundant collinear vertices).
// Gaps between ways stay one straight join.
export const MAX_LEG=8,SIMPLIFY=.03,MAX_DEVIATION=.3,SPACING=.25,DUPLICATE=.05,BACKTRACK=1.5;
export function smoothRoutePath(points,{spacing=SPACING,maxDeviation=MAX_DEVIATION,dup=DUPLICATE,backtrack=BACKTRACK}={}){
  if(points.length<3)return points;
  // 1. Duplicates / near duplicates.
  let work=[points[0]];
  for(let i=1;i<points.length;i++)if(len2(work.at(-1),points[i])>=dup)work.push(points[i]);
  if(work.length<2)return points;
  if(work.at(-1)!==points.at(-1)&&len2(work.at(-1),points.at(-1))<dup)work[work.length-1]=points.at(-1);
  // 2. Micro back-tracks: a vertex that reverses direction after a leg shorter than `backtrack`.
  for(let again=true,guard=0;again&&guard<50;guard++){
    again=false;
    for(let i=1;i<work.length-1;i++){
      const a=work[i-1],b=work[i],c=work[i+1],l1=len2(a,b),l2=len2(b,c);
      if(Math.min(l1,l2)>=backtrack)continue;
      const cos=((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(l1*l2||1);
      if(cos<-.5){work.splice(i,1);again=true;i--;}
    }
  }
  // 3. Even resampling (the straight join across a gap is resampled like any other leg).
  const cum=[0];for(let i=1;i<work.length;i++)cum.push(cum[i-1]+len2(work[i-1],work[i]));
  const total=cum.at(-1),n=Math.max(2,Math.round(total/spacing)),pts=[];
  for(let k=0,j=1;k<=n;k++){
    const d=total*k/n;while(j<work.length-1&&cum[j]<d)j++;
    const span=cum[j]-cum[j-1]||1,u=Math.max(0,Math.min(1,(d-cum[j-1])/span));
    pts.push([work[j-1][0]+(work[j][0]-work[j-1][0])*u,work[j-1][1]+(work[j][1]-work[j-1][1])*u]);
  }
  pts[0]=[...work[0]];pts[n]=[...work.at(-1)];
  // 4. Ease corners with a 3-point average, then pull anything beyond the deviation budget back.
  //    Numeric grid keys and two flat coordinate buffers (no per-point arrays or key strings in the
  //    24 passes): the arithmetic is unchanged, so the result is identical, at a fraction of the cost.
  const cell=4,grid=new Map(),KEY=2097152,gridKey=(u,v)=>u*KEY+v;
  for(let i=1;i<work.length;i++){
    const a=work[i-1],b=work[i];
    for(let u=Math.floor((Math.min(a[0],b[0])-1)/cell);u<=Math.floor((Math.max(a[0],b[0])+1)/cell);u++)
      for(let v=Math.floor((Math.min(a[1],b[1])-1)/cell);v<=Math.floor((Math.max(a[1],b[1])+1)/cell);v++){
        const key=gridKey(u,v);let list=grid.get(key);if(!list)grid.set(key,list=[]);list.push(i);
      }
  }
  let nearAt=null;
  const nearest=(x,z)=>{
    let best=Infinity;nearAt=null;
    const list=grid.get(gridKey(Math.floor(x/cell),Math.floor(z/cell)));
    if(list)for(const i of list){
      const a=work[i-1],b=work[i],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz,
        t=l2?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/l2)):0,d=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
      if(d<best){best=d;nearAt=i;}
    }
    return best;
  };
  const count=pts.length;
  let cx=new Float64Array(count),cz=new Float64Array(count),nx=new Float64Array(count),nz=new Float64Array(count);
  for(let i=0;i<count;i++){cx[i]=pts[i][0];cz[i]=pts[i][1];}
  const budget=maxDeviation*.9;
  for(let pass=0;pass<24;pass++){
    nx[0]=cx[0];nz[0]=cz[0];nx[count-1]=cx[count-1];nz[count-1]=cz[count-1];
    for(let i=1;i<count-1;i++){
      const px=cx[i],pz=cz[i],qx=(cx[i-1]+px*2+cx[i+1])/4,qz=(cz[i-1]+pz*2+cz[i+1])/4;
      const d=nearest(qx,qz);
      if(nearAt===null||d<=budget){nx[i]=qx;nz[i]=qz;continue;}
      // Back off toward the previous position so the deviation stays within budget.
      const dp=nearest(px,pz),f=Math.max(0,Math.min(1,(budget-dp)/(d-dp||1)));
      nx[i]=px+(qx-px)*(d>budget?Math.min(f,1):1);nz[i]=pz+(qz-pz)*(d>budget?Math.min(f,1):1);
    }
    [cx,nx]=[nx,cx];[cz,nz]=[nz,cz];
  }
  const cur=new Array(count);
  cur[0]=pts[0];cur[count-1]=pts[count-1];
  for(let i=1;i<count-1;i++)cur[i]=[cx[i],cz[i]];
  // Smoothing may bunch samples where it pulled back to the budget: drop duplicates again.
  const out=[cur[0]];
  for(let i=1;i<cur.length-1;i++)if(len2(out.at(-1),cur[i])>=dup)out.push(cur[i]);
  out.push(cur.at(-1));
  // 5. Thin straight stretches (Douglas-Peucker, 3 cm): the walked shape is unchanged, but the many
  //    consumers that loop over route segments (lanes, crossings, obstacles) stay as cheap as before.
  const keep=new Uint8Array(out.length);keep[0]=keep[out.length-1]=1;
  const stack=[[0,out.length-1]];
  while(stack.length){
    const [lo,hi]=stack.pop();let worst=0,at=-1;
    for(let i=lo+1;i<hi;i++){const d=distToSegment(out[i],out[lo],out[hi]);if(d>worst){worst=d;at=i;}}
    if(worst>SIMPLIFY&&at>0){keep[at]=1;stack.push([lo,at],[at,hi]);}
  }
  // Keep a vertex at least every MAX_LEG metres so heights and lookups still sample the straights.
  let since=0;
  for(let i=1;i<out.length;i++){
    since+=len2(out[i-1],out[i]);
    if(keep[i])since=0;else if(since>=MAX_LEG){keep[i]=1;since=0;}
  }
  return out.filter((_,i)=>keep[i]);
}

// Lanes without a mapped sidewalk: walk beside the kerb, never on the centreline.
export const EDGE_MARGIN=.8,PAVEMENT_REACH=3.4;
function bestRoadIndex(road,q){
  let best=0,bd=Infinity;
  for(let i=1;i<road.p.length;i++){
    const a=road.p[i-1],b=road.p[i],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz||1,
      t=Math.max(0,Math.min(1,((q[0]-a[0])*dx+(q[1]-a[1])*dz)/l2)),d=Math.hypot(q[0]-a[0]-dx*t,q[1]-a[1]-dz*t);
    if(d<bd){bd=d;best=i-1;}
  }
  return best;
}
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
  // Road segments in an 8 m grid, each stored in every cell its box padded by its own reach touches, in
  // road and segment order: one cell lookup returns exactly the segments a sample can be near, in the
  // original scan order, so the choice below is unchanged (it used to scan every road segment per sample).
  const CELL=8,KEY=2097152,cells=new Map();
  for(const road of roads){
    const reach=walks.has(road.id)?road.w/2+.1:Math.max(1,road.w/2-1);
    for(let j=1;j<road.p.length;j++){
      const r0=road.p[j-1],r1=road.p[j];
      for(let u=Math.floor((Math.min(r0[0],r1[0])-reach)/CELL);u<=Math.floor((Math.max(r0[0],r1[0])+reach)/CELL);u++)
        for(let v=Math.floor((Math.min(r0[1],r1[1])-reach)/CELL);v<=Math.floor((Math.max(r0[1],r1[1])+reach)/CELL);v++){
          const key=u*KEY+v;let list=cells.get(key);if(!list)cells.set(key,list=[]);list.push(road,j);
        }
    }
  }
  const NONE=[];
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
    const list=cells.get(Math.floor(d.p[0]/CELL)*KEY+Math.floor(d.p[1]/CELL))??NONE;
    for(let at=0;at<list.length;at+=2){
      const road=list[at],j=list[at+1],r0=road.p[j-1],r1=road.p[j],dist=near(d.p,r0,r1);
      // Up to the kerb on a road that has a pavement (a walker at the kerb side belongs to that road), else 1 m inside the edge.
      if(dist>(walks.has(road.id)?road.w/2+.1:Math.max(1,road.w/2-1))||(best&&dist>=best.dist))continue;
      const rl=Math.hypot(r1[0]-r0[0],r1[1]-r0[1])||1;
      if(Math.abs(((r1[0]-r0[0])*d.t[0]+(r1[1]-r0[1])*d.t[1])/rl)<.9)continue;
      // Signed distance of the walked line from the road centreline, along d.n.
      const t=Math.max(0,Math.min(1,((d.p[0]-r0[0])*(r1[0]-r0[0])+(d.p[1]-r0[1])*(r1[1]-r0[1]))/(rl*rl)));
      const c=[r0[0]+(r1[0]-r0[0])*t,r0[1]+(r1[1]-r0[1])*t];
      best={dist,road,lat:(d.p[0]-c[0])*d.n[0]+(d.p[1]-c[1])*d.n[1]};
    }
    d.hug=best&&!onSidewalk(d.p,best.road)?Math.max(0,best.road.w/2-margin):0;
    d.lat=best?.lat??0;
    // A road that has a pavement beside the walker: aim at the pavement's centre line (a few metres before a junction the
    // old 'hug the kerb' target left the owner and the dogs walking 1 m out in the road, beside the raised pavement).
    d.pref=0;
    if(d.hug&&best){
      let bestWalk=null;
      for(const sw of walks.get(best.road.id)??[])for(let j=1;j<sw.p.length;j++){
        const dist=near(d.p,sw.p[j-1],sw.p[j]);
        if(dist<=PAVEMENT_REACH&&(!bestWalk||dist<bestWalk.dist))bestWalk={dist,sw,j};
      }
      if(bestWalk){
        const a=bestWalk.sw.p[bestWalk.j-1],b=bestWalk.sw.p[bestWalk.j],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz||1,
          t=Math.max(0,Math.min(1,((d.p[0]-a[0])*dx+(d.p[1]-a[1])*dz)/l2)),q=[a[0]+dx*t,a[1]+dz*t];
        // Signed lateral of the pavement centre from the road centre line, on the walker's side of the road.
        const r0=best.road.p[Math.min(best.road.p.length-2,Math.max(0,bestRoadIndex(best.road,q)))],
          r1=best.road.p[Math.min(best.road.p.length-1,bestRoadIndex(best.road,q)+1)],rl=Math.hypot(r1[0]-r0[0],r1[1]-r0[1])||1;
        const u=Math.max(0,Math.min(1,((q[0]-r0[0])*(r1[0]-r0[0])+(q[1]-r0[1])*(r1[1]-r0[1]))/(rl*rl))),
          c=[r0[0]+(r1[0]-r0[0])*u,r0[1]+(r1[1]-r0[1])*u],latq=(q[0]-c[0])*d.n[0]+(q[1]-c[1])*d.n[1];
        // Only the road's own side of the pavement (it must lie within the carriageway band or just outside it).
        if(Math.abs(latq)>best.road.w/2-margin){d.hug=Math.abs(latq);d.pref=Math.sign(latq)||1;}
      }
    }
  });
  let i=0;
  while(i<dense.length){
    if(!dense[i].hug){i++;continue;}
    let j=i;while(j+1<dense.length&&dense[j+1].hug)j++;
    const move=(d,sign)=>sign*d.hug-d.lat;
    const side=sign=>{let bad=0;for(let k=i;k<=j;k++){const d=dense[k],m=move(d,sign);
      if(space&&!space.safe(d.p[0]+d.n[0]*m,d.p[1]+d.n[1]*m,.3))bad++;}return bad;};
    const mean=dense.slice(i,j+1).reduce((n,d)=>n+d.lat,0),bad=[side(1),side(-1)];
    const pref=dense.slice(i,j+1).reduce((n,d)=>n+d.pref,0);
    const sign=pref?Math.sign(pref):bad[0]!==bad[1]?(bad[0]<bad[1]?1:-1):(mean>=0?1:-1);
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
  // The recorded loop starts at the junction. Join both ends via the
  // pedestrian strip along the gate instead of taking a chord down the lane.
  const joined=path3d.slice();
  function link([x,y,z]){
    return Math.hypot(x+10.5,z+27.1)<1
      ?[[-6.91,y,-10],[-6.91,y,-18.7],[-7.38,y,-20.7],[-8.1,y,-21.8]]:[];
  }
  joined.unshift(...link(path3d[0]));
  joined.push(...link(path3d.at(-1)).reverse());
  return {...route,p:joined.map(([x,,z])=>[x,z]),total,path3d:joined};
}

// Match the bridge and stair decks used by walk3d's road geometry.
export function createJourneyGround(world,ground){
  // A deck affects only points within its half-width. Preserve input order
  // inside each bucket for equal-distance ties at stair and bridge joints.
  const decks=new Map(),cell=32;
  const bucket=(x,z)=>Math.floor(x/cell)*65536+Math.floor(z/cell);
  const empty=[];
  for(const road of world.roads){
    const arch=road.n==='錦帶橋',bridge=road.br||arch||road.n==='九曲橋',steps=road.k==='steps';
    if(!bridge&&!steps)continue;
    const width=arch?3:road.w;
    for(let i=1;i<road.p.length;i++){
      const a=road.p[i-1],b=road.p[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if(!len)continue;
      const deck={a,b,dx,dz,len,width,arch,bridge,steps},pad=width/2;
      for(let u=Math.floor((Math.min(a[0],b[0])-pad)/cell);u<=Math.floor((Math.max(a[0],b[0])+pad)/cell);u++)
        for(let v=Math.floor((Math.min(a[1],b[1])-pad)/cell);v<=Math.floor((Math.max(a[1],b[1])+pad)/cell);v++){
          const key=u*65536+v;
          if(!decks.has(key))decks.set(key,[]);
          decks.get(key).push(deck);
        }
    }
  }
  const sidewalks=new Map(),roads=new Map(world.roads.map(r=>[r.id,r]));
  for(const sw of world.sidewalks??[]){
    const road=roads.get(sw.road_id);
    if(!road)continue;
    for(let k=0;k<sw.spans.length;k++){
      const [i,start,end]=sw.spans[k],a=sw.p[i],b=sw.p[i+1];
      if(!a||!b)continue;
      const prev=sw.spans[k-1],next=sw.spans[k+1];
      const cutA=start>0||!prev||prev[0]!==i-1||prev[2]!==1;
      const cutB=end<1||!next||next[0]!==i+1||next[1]!==0;
      // The same segment is tested hundreds of times for soles and terrain
      // in a frame. Derive its projection and rejection bounds just once.
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),pad=sw.w/2;
      const item={a,start,end,cutA,cutB,sw,road,i,dx,dz,len,r2:pad*pad,
        x0:Math.min(a[0],b[0])-pad,x1:Math.max(a[0],b[0])+pad,
        z0:Math.min(a[1],b[1])-pad,z1:Math.max(a[1],b[1])+pad};
      for(let u=Math.floor((Math.min(a[0],b[0])-3)/cell);u<=Math.floor((Math.max(a[0],b[0])+3)/cell);u++)
        for(let v=Math.floor((Math.min(a[1],b[1])-3)/cell);v<=Math.floor((Math.max(a[1],b[1])+3)/cell);v++){
          const key=u*65536+v;if(!sidewalks.has(key))sidewalks.set(key,[]);sidewalks.get(key).push(item);
        }
    }
  }
  return (x,z)=>{
    const terrain=ground(x,z);
    let height=terrain+.125,best=Infinity;
    const key=bucket(x,z);
    const spans=decks.get(key)??empty;
    for(let i=0;i<spans.length;i++){
      const s=spans[i];
      const t=Math.max(0,Math.min(1,((x-s.a[0])*s.dx+(z-s.a[1])*s.dz)/(s.len*s.len)));
      const d=Math.hypot(x-s.a[0]-t*s.dx,z-s.a[1]-t*s.dz);
      if(d>s.width/2||d>=best)continue;
      best=d;
      if(s.bridge)height=ground(...s.a)*(1-t)+ground(...s.b)*t+.14+
        (s.arch?5.2*Math.sin(Math.PI*t):s.width<4?1.05:0);
      else{
        const n=Math.ceil(s.len/.38),k=Math.min(n-1,Math.floor(t*n));
        const u=k/n,v=(k+1)/n;
        height=Math.max(ground(s.a[0]+s.dx*u,s.a[1]+s.dz*u),
          ground(s.a[0]+s.dx*v,s.a[1]+s.dz*v))+.14;
      }
    }
    const walks=sidewalks.get(key)??empty;
    for(let i=0;i<walks.length;i++){
      const s=walks[i];
      if(x<s.x0||x>s.x1||z<s.z0||z>s.z1)continue;
      const {dx,dz,len}=s;
      const t=Math.max(s.start,Math.min(s.end,((x-s.a[0])*dx+(z-s.a[1])*dz)/(len*len||1)));
      const rx=x-s.a[0]-t*dx,rz=z-s.a[1]-t*dz,d2=rx*rx+rz*rz;
      // Keep the original inclusive hypot comparison at a pavement edge.
      if(Math.abs(d2-s.r2)<1e-10?Math.hypot(rx,rz)>s.sw.w/2:d2>s.r2)continue;
      const ramp=Math.min(1,s.cutA?(t-s.start)*len:1,s.cutB?(s.end-t)*len:1);
      const base=s.road.br?ground(...s.road.p[s.i])*(1-t)+ground(...s.road.p[s.i+1])*t+.14:terrain+.11;
      height=Math.max(height,base+s.sw.rise*ramp+.009);
    }
    return height;
  };
}
