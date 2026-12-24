import {parkedDetail} from './vehicle_detail.js';
import * as sides from './street_sides.js';
import {clipStaticBatch} from './clip_static.js';
import {leafy} from './vegetation.js';
// Residential lane dressing: edge lines, gutters, kerbs, plot walls, hedges,
// railings, parked scooters, potted plants and convex junction mirrors.
// Everything is derived from the mapped lane centrelines and building
// footprints (all values are estimates, not survey data). One static
// vertex-coloured mesh plus one instanced scooter mesh per 250 m tile.
import {prepareJourneyRoutes} from '../journey_route.js';

export const LANE={tile:250,spacing:2,maxDist:110,routeClear:.6,roadLift:.11};
// Openings in the kerb-side railings (world metres). The journey leaves the home's front gate and crosses the street edge at
// (-7.4,-6.8); the rail used to run unbroken in front of the gate, so the walk went through the bars. Lane intervals whose centre-line midpoint
// (the lane axis, x -10.5 here, not the rail at x -7.4) is within r of an opening have no wall, hedge or rail (obstacles and the drawn geometry both read sideTypes, so they agree).
export const LANE_OPENINGS=Object.freeze([Object.freeze({name:'home front gate',x:-10.5,z:-8.5,r:4.7})]);
export const inLaneOpening=(x,z)=>LANE_OPENINGS.some(o=>Math.hypot(x-o.x,z-o.z)<o.r);
const KINDS=new Set(['residential','service','unclassified']);
const NOT_VEHICLE=new Set(['footway','path','steps','track','pedestrian','cycleway']);
const BRIDGES=new Set(['錦帶橋','九曲橋']);

const lin=h=>[(h>>16)&255,(h>>8)&255,h&255].map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
const COL={
  track:lin(0x7b7f80),patchDark:lin(0x777b7c),patchLight:lin(0x909393),gutter:lin(0x6c7072),
  white:lin(0xeeeeea),red:lin(0xb5281f),yellow:lin(0xdfb125),
  kerb:lin(0xb6b3aa),kerbTop:lin(0xcdcac1),
  walls:[lin(0xcdc3ae),lin(0xb5aa98),lin(0x9d6246),lin(0xd9d4c8)],wallTop:lin(0x8f897c),
  hedge:lin(0x3f7133),hedgeTop:lin(0x58903e),rail:lin(0x3d4a45),
  pots:[lin(0xa4603c),lin(0x4b5258),lin(0xd6d2c8)],soil:lin(0x3a2e24),leaf:[lin(0x4d8a3c),lin(0x69a047),lin(0x3b7a49)],
  pole:lin(0x9aa0a4),mirrorRim:lin(0xe3641c),mirrorFace:lin(0xb8d0e0),mirrorBack:lin(0x6b6f72),
  white2:[1,1,1],seat:lin(0x1c1c1c),tyre:lin(0x222222),lamp:lin(0xf4e9a8)
};
const SCOOTER_COLORS=[0x1d1d1f,0xf2f2f0,0xb9bec2,0xc8342b,0x2f5f9e,0x2c8a86,0xe3892e,0x6b4aa1];

const frac=v=>v-Math.floor(v);
export const rnd=(a,b=0,c=0,d=0)=>frac(Math.sin(a*12.9898+b*78.233+c*37.719+d*11.135)*43758.5453);
function hashStr(s){let h=2166136261;for(const ch of String(s)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0)/4294967296*1000;}
const segDist=(x,z,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
};
const tileKey=(x,z)=>Math.floor(x/LANE.tile)+','+Math.floor(z/LANE.tile);
const shade=(c,f)=>[c[0]*f,c[1]*f,c[2]*f];

export function isLane(r,walked=new Set()){
  return !!r&&!r.br&&KINDS.has(r.k)&&r.w>=4&&r.w<=6.5&&!BRIDGES.has(r.n)&&!walked.has(r.id)&&r.p.length>=2;
}

function resample(road){
  const pts=[];let s=0;
  for(let i=1;i<road.p.length;i++){
    const a=road.p[i-1],b=road.p[i],L=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(!L)continue;
    const n=Math.max(1,Math.ceil(L/LANE.spacing));
    for(let k=pts.length?1:0;k<=n;k++)pts.push({x:a[0]+(b[0]-a[0])*k/n,z:a[1]+(b[1]-a[1])*k/n,s:s+L*k/n});
    s+=L;
  }
  for(let i=0;i<pts.length;i++){
    const p=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
    const unit=(u,v)=>{const l=Math.hypot(v.x-u.x,v.z-u.z)||1;return [(v.x-u.x)/l,(v.z-u.z)/l];};
    const t0=i?unit(a,p):unit(p,b),t1=i<pts.length-1?unit(p,b):t0;
    let tx=t0[0]+t1[0],tz=t0[1]+t1[1];const l=Math.hypot(tx,tz)||1;tx/=l;tz/=l;
    p.tx=tx;p.tz=tz;p.nx=-tz;p.nz=tx;
    p.m=1/Math.max(.6,p.nx*-t0[1]+p.nz*t0[0]);
  }
  return {pts,total:s};
}

// Spatial hash over polygons / road segments (cell 32 m).
function cellGrid(){
  const cells=new Map();
  return {
    add(minx,minz,maxx,maxz,item){
      for(let x=Math.floor(minx/32);x<=Math.floor(maxx/32);x++)for(let z=Math.floor(minz/32);z<=Math.floor(maxz/32);z++){
        const k=x+','+z;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(item);
      }
    },
    at(x,z){return cells.get(Math.floor(x/32)+','+Math.floor(z/32))??[];}
  };
}
const inPoly=(x,z,poly)=>{
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[i],[c,d]=poly[j];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
};

export function laneNetwork(data){
  const walked=new Set((data.sidewalks??[]).map(s=>s.road_id));
  const lanes=[],tiles=new Map(),junctions=[];
  const roadGrid=cellGrid(),bGrid=cellGrid();
  for(const r of data.roads){
    if(r.br||BRIDGES.has(r.n)||NOT_VEHICLE.has(r.k)||r.w<4)continue;
    for(let i=1;i<r.p.length;i++){
      const a=r.p[i-1],b=r.p[i],pad=r.w/2+3,L=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
      roadGrid.add(Math.min(a[0],b[0])-pad,Math.min(a[1],b[1])-pad,Math.max(a[0],b[0])+pad,Math.max(a[1],b[1])+pad,
        {id:r.id,w:r.w,a,b,tx:(b[0]-a[0])/L,tz:(b[1]-a[1])/L});
    }
  }
  for(const b of data.buildings){
    const xs=b.p.map(p=>p[0]),zs=b.p.map(p=>p[1]);
    bGrid.add(Math.min(...xs)-4,Math.min(...zs)-4,Math.max(...xs)+4,Math.max(...zs)+4,b.p);
  }
  // Nearest other carriageway edge ahead of a lane sample (junction mouths).
  function edgeGap(x,z,self,tx,tz){
    let best={gap:Infinity,w:0};
    for(const s of roadGrid.at(x,z)){
      if(s.id===self||Math.abs(s.tx*tx+s.tz*tz)>.94)continue;
      const gap=segDist(x,z,s.a,s.b)-s.w/2;
      if(gap<best.gap)best={gap,w:s.w};
    }
    return best;
  }
  function building(x,z){
    let d=Infinity;
    for(const poly of bGrid.at(x,z)){
      if(inPoly(x,z,poly))return {inside:true,d:0};
      for(let i=0;i<poly.length;i++)d=Math.min(d,segDist(x,z,poly[i],poly[(i+1)%poly.length]));
    }
    return {inside:false,d};
  }
  const addTile=(key,x,z)=>{
    let t=tiles.get(key);
    if(!t){t={key,bounds:[Infinity,Infinity,-Infinity,-Infinity],items:[]};tiles.set(key,t);}
    const b=t.bounds;b[0]=Math.min(b[0],x-5);b[1]=Math.min(b[1],z-5);b[2]=Math.max(b[2],x+5);b[3]=Math.max(b[3],z+5);
    return t;
  };
  for(const r of data.roads){
    if(!isLane(r,walked))continue;
    const {pts,total}=resample(r);
    if(pts.length<2||total<4)continue;
    const lane={id:r.id,name:r.n,w:r.w,pts,total,h:hashStr(r.id),index:lanes.length};
    lanes.push(lane);
    for(let i=0;i<pts.length-1;i++){
      const mx=(pts[i].x+pts[i+1].x)/2,mz=(pts[i].z+pts[i+1].z)/2,t=addTile(tileKey(mx,mz),pts[i].x,pts[i].z);
      addTile(t.key,pts[i+1].x,pts[i+1].z);t.items.push({lane,i});
    }
    for(const end of [0,1]){
      const p=pts[end?pts.length-1:0],dir=end?1:-1;
      let near=null;
      for(const s of roadGrid.at(p.x,p.z)){
        if(s.id===r.id)continue;
        const d=segDist(p.x,p.z,s.a,s.b);
        if(d<s.w/2+2&&(!near||s.w>near.w))near={w:s.w};
      }
      if(near)junctions.push({lane,end,main:near.w>=9,dir});
    }
  }
  const serviceEdges=sides.serviceEdges?.(data)??[];
  // Is this point out on another road's carriageway (30 cm in from its edge)?
  const onRoad=(x,z,self)=>roadGrid.at(x,z).some(s=>s.id!==self&&segDist(x,z,s.a,s.b)<s.w/2-.3);
  return {lanes,serviceEdges,tiles:[...tiles.values()],junctions,edgeGap,onRoad,building,crosswalks:data.crosswalks??[]};
}

// Side classification of every interval: none | kerb | hedge | rail | wall.
function sideTypes(net,lane){
  if(lane.types)return lane.types;
  const types={[-1]:[],[1]:[]};
  for(let i=0;i<lane.pts.length-1;i++){
    const A=lane.pts[i],B=lane.pts[i+1],mx=(A.x+B.x)/2,mz=(A.z+B.z)/2,s=(A.s+B.s)/2;
    const gap=net.edgeGap(mx,mz,lane.id,A.tx,A.tz).gap;
    for(const side of [-1,1]){
      let type='none',height=0;
      if(gap>2.6){
        const o=lane.w/2+.35,b=net.building(mx+A.nx*side*o,mz+A.nz*side*o),block=Math.floor(s/12),r=rnd(lane.h,block,side);
        if(b.inside)type='none';
        else if(b.d<3){type='wall';height=1.2+rnd(lane.h,block,side,1)*.6;}
        else if(r<.34)type='kerb';
        else if(r<.62)type='hedge';
        else if(r<.84)type='rail';
        else if(r<.94){type='wall';height=1.1+rnd(lane.h,block,side,2)*.5;}
      }
      // The east side here has its own storefronts and tiled planter.
      // Suppress procedural barriers in the shared collision/render plan.
      if(lane.id==='road:420466835' && side*A.nx>0 && mz> -15 && mz<27){
        type='none';height=0;
      }
      // This frontage has a driveway and the surveyed garden wall, not a lane hedge.
      if(lane.id==='road:420466834' && side*A.nz>0 && mx>-7 && mx<10){
        type='none';height=0;
      }
      // The mapped uphill frontage already has its own hedge, utility hut,
      // arcade and railings. A random second wall hides them at eye level.
      if(gap>2.6 && ((lane.id==='road:420466834' && mx<-13) ||
         (lane.id==='road:439390361' && mx>=-109))){
        type='kerb';height=0;
      }
      // Keep procedural walls and hedges out of the uphill parking strip.
      if(lane.id==='road:439390361' && side*A.nz<0 && mx<-109 && mx>-215){
        type='none';height=0;
      }
      // Street View: the 358巷 verges beside the home are paved (kerb + slab pavement, see street_sv.js), with no hedge box or pipe rail.
      if(lane.id==='road:420466835' && (type==='hedge'||type==='rail')){
        type='none';height=0;
      }
      // Keep the west shop glazing and its paved verge free of random solid fences.
      if(lane.id==='road:420466835'&&side*A.nx<0&&mz>8&&mz<24&&type==='wall'){type='kerb';height=0;}
      // Keep the service aprons accessible in the shared collision and render plan.
      if(lane.id==='road:420466834'&&side*A.nz>0&&mx>10&&mx<37)type='none';
      if(lane.id==='road:448349447'&&side*A.nx>0&&mz>-44&&mz<-32)type='none';
      if(type!=='none'&&inLaneOpening(mx,mz)){type='none';height=0;}
      // At a junction mouth the random planting of a lane must not stand out on the road it meets.
      if(type!=='none'&&type!=='kerb'&&[A,{x:mx,z:mz},B].some(p=>net.onRoad(p.x+A.nx*side*(lane.w/2+.35),p.z+A.nz*side*(lane.w/2+.35),lane.id))){type='none';height=0;}
      types[side].push({type,height,gap,block:Math.floor(s/12)});
    }
  }
  return lane.types=types;
}

export function routeSegments(context){
  if(context.laneRouteSegments)return context.laneRouteSegments;
  const data=context.data,paths=typeof context.sidewalkPath==='function'?
    data.routes.map((_,i)=>context.sidewalkPath(i)?.map(([x,,z])=>[x,z])):prepareJourneyRoutes(data).map(r=>r.p);
  const segs=[];
  for(const p of paths)if(p)for(let i=1;i<p.length;i++)segs.push([p[i-1],p[i]]);
  return context.laneRouteSegments=segs;
}
// Spatial hash of the route segments (8 m cells, each segment stored in every cell its box padded by 4 m touches, in segment order),
// built once per segment list. A query returns exactly the segments that can lie within 4 m of the point, in the original order, so
// every distance test gives the same answer as scanning the whole list.
const SEG_CELL=8,SEG_PAD=4,SEG_INDEX=new WeakMap();
export function nearSegments(segs,x,z){
  let idx=SEG_INDEX.get(segs);
  if(!idx){
    idx=new Map();
    for(const seg of segs){
      const [a,b]=seg;
      for(let u=Math.floor((Math.min(a[0],b[0])-SEG_PAD)/SEG_CELL);u<=Math.floor((Math.max(a[0],b[0])+SEG_PAD)/SEG_CELL);u++)
        for(let v=Math.floor((Math.min(a[1],b[1])-SEG_PAD)/SEG_CELL);v<=Math.floor((Math.max(a[1],b[1])+SEG_PAD)/SEG_CELL);v++){
          const k=u+','+v;let l=idx.get(k);if(!l)idx.set(k,l=[]);l.push(seg);
        }
    }
    SEG_INDEX.set(segs,idx);
  }
  return idx.get(Math.floor(x/SEG_CELL)+','+Math.floor(z/SEG_CELL))??NO_SEGS;
}
const NO_SEGS=[];
// The mesh and obstacle list must leave the same gaps in procedural
// frontages. At a shallow rail crossing include the 8 cm rail radius,
// his 30 cm body radius and the walk planner’s 8 cm margin.
function opensOntoPath(lane,i,side,type,segs){
  const offset=type==='wall'?.175:type==='hedge'?.35:.12;
  return routeCuts(lane,i,side,lane.w/2+offset,segs,type==='rail'?.08+.30+.08:0);
}

export function routeCuts(lane,i,side,off,segs,clearance=0){
  const A=lane.pts[i],B=lane.pts[i+1],len=Math.hypot(B.x-A.x,B.z-A.z)||1,ux=(B.x-A.x)/len,uz=(B.z-A.z)/len,pad=.4;
  const px=A.x+A.nx*side*off*(A.m??1)-ux*pad,pz=A.z+A.nz*side*off*(A.m??1)-uz*pad;
  const rx=B.x+B.nx*side*off*(B.m??1)+ux*pad-px,rz=B.z+B.nz*side*off*(B.m??1)+uz*pad-pz;
  for(const [a,b] of nearSegments(segs,px+rx/2,pz+rz/2)){
    const sx=b[0]-a[0],sz=b[1]-a[1],d=rx*sz-rz*sx;
    // Shallow crossings need an opening wider than the mathematical
    // intersection or the sidestep can stay trapped behind the railing.
    if(clearance&&(segDist(px,pz,a,b)<clearance||segDist(px+rx,pz+rz,a,b)<clearance))return true;
    if(Math.abs(d)<1e-9)continue;
    const t=((a[0]-px)*sz-(a[1]-pz)*sx)/d,u=((a[0]-px)*rz-(a[1]-pz)*rx)/d;
    if(t>=0&&t<=1&&u>=0&&u<=1)return true;
  }
  return false;
}

// A footprint (centre, heading, half extents) keeps `clear` metres from the route.
export function footprintClear(x,z,tx,tz,hl,hw,segs,clear=LANE.routeClear){
  const pts=[[0,0]];
  for(let u=-hl;u<=hl+1e-6;u+=hl/2)for(const v of [-hw,hw])pts.push([u,v]);
  for(const v of [-hw,hw])pts.push([hl,v]);
  pts.push([-hl,0],[hl,0]);
  for(const [u,v] of pts){
    const px=x+tx*u-tz*v,pz=z+tz*u+tx*v;
    for(const [a,b] of nearSegments(segs,px,pz))if(segDist(px,pz,a,b)<clear)return false;
  }
  return true;
}

function sampleAt(lane,s){
  const p=lane.pts;let i=Math.min(p.length-2,Math.max(0,Math.floor(s/LANE.spacing)));
  while(i>0&&p[i].s>s)i--;while(i<p.length-2&&p[i+1].s<s)i++;
  const A=p[i],B=p[i+1],u=Math.max(0,Math.min(1,(s-A.s)/((B.s-A.s)||1)));
  const tx=A.tx+(B.tx-A.tx)*u,tz=A.tz+(B.tz-A.tz)*u,l=Math.hypot(tx,tz)||1;
  return {i,x:A.x+(B.x-A.x)*u,z:A.z+(B.z-A.z)*u,tx:tx/l,tz:tz/l,nx:-tz/l,nz:tx/l};
}

// All scooters of a lane: clusters standing against the lane edge.
const SCOOTER_CACHE=new WeakMap();
// Both layers park the same mesh (local +X). Include mirrors and bars in a
// conservative 1.80 x 0.64 m box. Test both local frames at bends/junctions.
function apart(a,b){
  const dx=b.x-a.x,dz=b.z-a.z;
  if(dx*dx+dz*dz>5)return true;
  const along=Math.abs(a.tx*b.tx+a.tz*b.tz),across=Math.abs(a.tx*b.tz-a.tz*b.tx);
  const long=1.2+.9*along+.32*across,wide=.62+.32*along+.9*across;
  for(const p of [a,b]){
    if(Math.abs(dx*p.tx+dz*p.tz)>=long-1e-9||Math.abs(dx*p.tz-dz*p.tx)>=wide-1e-9)return true;
  }
  return false;
}
export function parkingIndex(){
  // 3 m > twice the half-diagonal plus 30 cm. Inspect adjacent cells too.
  const cells=new Map();
  return s=>{
    const x=Math.floor(s.x/3),z=Math.floor(s.z/3);
    for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
      const others=cells.get(i+','+j);
      if(others?.some(b=>!apart(s,b)))return false;
    }
    const key=x+','+z;
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(s);
    return true;
  };
}
export function laneScooters(net,lane,segs){
  let per=SCOOTER_CACHE.get(segs);if(!per)SCOOTER_CACHE.set(segs,per=new WeakMap());
  let plan=per.get(net.lanes);
  if(!plan){
    // Allocate before tile selection so rendering order cannot decide who parks.
    const reserve=parkingIndex();
    plan=new Map();
    for(const road of net.lanes)plan.set(road,computeLaneScooters(net,road,segs).filter(reserve));
    per.set(net.lanes,plan);
  }
  return plan.get(lane)??[];
}
const LANE326_PAINT=[0x275267,0xf1e6cf,0x953d38,0x86979f,0x283035,0x639e93,
  0x405993,0xc98741,0xe2e5e6,0x614b64,0x586c47,0xb75236];
function computeLaneScooters(net,lane,segs){
  const out=[],types=sideTypes(net,lane);
  // Perpendicular bays at the bend, shared by rendering and collision.
  const bays=lane.id==='road:420466834';
  // Perpendicular to the shutters, on the apron and clear of the rolling doors.
  if(bays)for(const edge of net.serviceEdges??[]){
    if(edge.id!==1&&edge.id!==2)continue;
    for(let j=0;j<(edge.id===2?3:2);j++){
      const x=edge.x+edge.len-1.36-j*1.04,z=edge.z-3.1;
      if(footprintClear(x,z,0,1,.9,.32,segs))
        out.push({x,z,tx:0,tz:1,service:true,color:LANE326_PAINT[2+j+edge.id]});
    }
  }
  if(bays)for(let j=0;j<12;j++){
    const x=-29.53+j*.94,z=-25.05+(.4/27.9)*(x+10.5);
    if(footprintClear(x,z,0,1,.9,.3,segs))
      out.push({x,z,tx:0,tz:1,sharedRow:true,color:LANE326_PAINT[j]});
  }
  for(const side of [-1,1])for(let b=0;b*16<lane.total-6;b++){
    if(rnd(lane.h,b,side,7)>.55)continue;
    const s0=b*16+1.5+rnd(lane.h,b,side,8)*5,n=2+Math.floor(rnd(lane.h,b,side,9)*3);
    for(let j=0;j<n;j++){
      const uphill=lane.id==='road:439390361'&&side===-1&&s0<145;
      const s=s0+j*(uphill ? 1.4 : 2.16);
      if(s<2.5||s>lane.total-2.5)continue;
      const q=sampleAt(lane,s),info=types[side][q.i];
      if(info.type==='none'||info.gap<3.2)continue;
      // Retain the cluster start along the kerb. Perpendicular bays
      // are 94 x 190 cm, front wheel towards the south kerb.
      const marked=uphill||(bays&&side===1&&q.x<-31);
      const o=side*(lane.w/2-(marked?1:.5)),x=q.x+q.nx*o,z=q.z+q.nz*o;
      if(bays&&x>-31&&x<-17.6&&z>-27)continue;
      const tx=marked?q.nx*side:q.tx*side,tz=marked?q.nz*side:q.tz*side;
      if(!footprintClear(x,z,tx,tz,.9,marked ? .36 : .3,segs))continue;
      out.push({x,z,tx,tz,...(marked?{marked:true}:{}),color:marked?LANE326_PAINT[(b*5+j*7)%LANE326_PAINT.length]:SCOOTER_COLORS[Math.floor(rnd(lane.h,b,j,side)*SCOOTER_COLORS.length)]});
    }
  }
  return out;
}

// Convex mirrors at lane mouths: one pole just inside the edge line.
const MIRROR_CACHE=new WeakMap();
export function laneMirrors(net,segs){
  let per=MIRROR_CACHE.get(segs);if(!per)MIRROR_CACHE.set(segs,per=new WeakMap());
  let hit=per.get(net);if(!hit)per.set(net,hit=computeLaneMirrors(net,segs));
  return hit;
}
function computeLaneMirrors(net,segs){
  const out=[];
  for(const j of net.junctions){
    const lane=j.lane;
    if(lane.total<9||(!j.main&&rnd(lane.h,j.end,5)>.5))continue;
    const s=j.end?lane.total-3.5:3.5,q=sampleAt(lane,s);
    for(const side of rnd(lane.h,j.end,6)<.5?[1,-1]:[-1,1]){
      const o=side*(lane.w/2-.15),x=q.x+q.nx*o,z=q.z+q.nz*o;
      if(!footprintClear(x,z,1,0,.1,.1,segs))continue;
      out.push({x,z,dx:q.tx*j.dir,dz:q.tz*j.dir});break;
    }
  }
  return out;
}

// Painted pedestrian strip: where the journey walks along a sidewalk-less lane (it keeps ~0.8 m inside the kerb), the lane gets a ~1 m
// lighter asphalt band between an inner white line and the existing edge line, so walking at the edge looks intentional.
// Returns the side (-1 | 1) the route uses for interval i, or 0 when the route does not run along this interval's edge.
export const STRIP={width:1.2,reach:1.6};
export function walkStripSide(lane,i,segs){
  const A=lane.pts[i],B=lane.pts[i+1],mx=(A.x+B.x)/2,mz=(A.z+B.z)/2;
  let best=null,bd=STRIP.reach;
  for(const [a,b] of nearSegments(segs,mx,mz)){
    const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((mx-a[0])*dx+(mz-a[1])*dz)/l2)),
      qx=a[0]+dx*t,qz=a[1]+dz*t,lat=(qx-mx)*A.nx+(qz-mz)*A.nz,along=(qx-mx)*A.tx+(qz-mz)*A.tz;
    if(Math.abs(along)>1.2)continue;
    const edge=lane.w/2-Math.abs(lat);
    if(edge<0||edge>bd+STRIP.width)continue;
    if(!best||edge<best.edge)best={edge,side:Math.sign(lat)||1};
  }
  return best&&best.edge<=STRIP.reach+.4?best.side:0;
}

// Potted plants against the lane edge for segment i, kept clear of the journey strip.
export function lanePots(lane,i,types,segs){
  const A=lane.pts[i],B=lane.pts[i+1],w=lane.w,mx=(A.x+B.x)/2,mz=(A.z+B.z)/2,out=[];
  for(const side of [-1,1]){
    const t=types[side][i];
    if(t.type==='none'||t.gap<3.2||rnd(lane.h,i,side,20)>.05)continue;
    const k=1+Math.floor(rnd(lane.h,i,side,21)*3),o=side*(w/2-.42);
    for(let n=0;n<k;n++){
      const u=(n-(k-1)/2)*.55,x=mx+A.nx*o+A.tx*u,z=mz+A.nz*o+A.tz*u;
      if(!footprintClear(x,z,1,0,.28,.28,segs))continue;
      out.push({x,z,n});
    }
  }
  return out;
}

// Read-only footprints (world metres) of the lane props a walker cannot pass: scooters, pots, mirror poles
// and the wall, hedge and rail edges. Same placement as laneTileContent; nothing is generated here.
export function laneObstacles(net,segs,reach=12){
  const out=[],add=(x,z,r,kind)=>out.push({x,z,r,kind});
  // Only lane intervals within `reach` metres of a journey route matter; index the routes in coarse cells.
  const cells=new Set(),cell=reach;
  for(const [a,b] of segs){
    const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/(cell/2)));
    for(let k=0;k<=n;k++)cells.add(Math.floor((a[0]+(b[0]-a[0])*k/n)/cell)+','+Math.floor((a[1]+(b[1]-a[1])*k/n)/cell));
  }
  const near=(x,z)=>{
    const i=Math.floor(x/cell),j=Math.floor(z/cell);
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if(cells.has((i+a)+','+(j+b)))return true;
    return false;
  };
  const seen=new Set();
  for(const tile of net.tiles)for(const {lane,i} of tile.items){
    if(!near((lane.pts[i].x+lane.pts[i+1].x)/2,(lane.pts[i].z+lane.pts[i+1].z)/2))continue;
    const types=sideTypes(net,lane),A=lane.pts[i],B=lane.pts[i+1],w=lane.w;
    const len=Math.hypot(B.x-A.x,B.z-A.z);
    for(const side of [-1,1]){
      const t=types[side][i],o0=w/2;
      if((t.type==='wall'||t.type==='hedge'||t.type==='rail')&&!opensOntoPath(lane,i,side,t.type,segs)){
        const [off,r,step]=t.type==='wall'?[o0+.175,.2,.5]:t.type==='hedge'?[o0+.35,.35,.7]:[o0+.12,.08,.7];
        const n=Math.max(1,Math.ceil(len/step));
        // Include the interval's end when the next interval has no such edge: the drawn bar runs to B, so without it the last 0.7 m
        // before an opening (or a change of type) had no prop and the walk could pass through the bar's end.
        const open=!types[side][i+1]||types[side][i+1].type!==t.type;
        for(let k=0;k<=(open?n:n-1);k++){
          const u=k/n;
          const mA=A.m??1,mB=B.m??1,m=mA+(mB-mA)*u,q=side*off*m;
          add(A.x+(B.x-A.x)*u+(A.nx+(B.nx-A.nx)*u)*q,A.z+(B.z-A.z)*u+(A.nz+(B.nz-A.nz)*u)*q,r,'lane_'+t.type);
        }
      }
    }
    for(const p of lanePots(lane,i,types,segs))add(p.x,p.z,.3,'lane_pot');
    if(!seen.has(lane)){
      seen.add(lane);
      for(const sc of laneScooters(net,lane,segs)){
        const c=Math.hypot(sc.tx,sc.tz)||1;
        for(const u of [-.65,-.05,.55])add(sc.x+sc.tx/c*u,sc.z+sc.tz/c*u,.3,'lane_scooter');
      }
    }
  }
  for(const m of laneMirrors(net,segs))add(m.x,m.z,.1,'lane_mirror');
  return out;
}

class Emit{
  constructor(){this.pos=[];this.col=[];this.asphalt=[];}
  road(a,b,c,d,col){
    this.asphalt.push(this.pos.length/3);
    this.quad(a,b,c,d,col);
  }
  tri(a,b,c,col){for(const p of [a,b,c]){this.pos.push(p[0],p[1],p[2]);this.col.push(col[0],col[1],col[2]);}}
  quad(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col);}
  // Box from four base corners (a0,a1,b1,b0), each raised by h (follows slopes).
  box(a0,a1,b1,b0,h,col,top=col,capA=false,capB=false){
    const tops=[a0,a1,b1,b0].map(p=>[p[0],p[1]+h,p[2]]);
    this.quad(...tops,top);
    this.quad(a1,b1,tops[2],tops[1],col);this.quad(a0,b0,tops[3],tops[0],col);
    if(capA)this.quad(a0,a1,tops[1],tops[0],col);
    if(capB)this.quad(b0,b1,tops[2],tops[3],col);
  }
}

function discs(E,c,d,radius,color,thick){
  // Vertical disc at c facing horizontal unit vector d.
  const sx=-d[1],sz=d[0],pts=[];
  for(let k=0;k<8;k++){const a=k*Math.PI/4;pts.push([c[0]+sx*Math.cos(a)*radius,c[1]+Math.sin(a)*radius,c[2]+sz*Math.cos(a)*radius]);}
  const shift=(p,k)=>[p[0]+d[0]*k,p[1],p[2]+d[1]*k];
  const mid=shift(c,thick);
  for(let k=0;k<8;k++)E.tri(mid,shift(pts[k],thick),shift(pts[(k+1)%8],thick),color);
}
function prism(E,x,y,z,r0,r1,h,col,top=col,n=6){
  for(let k=0;k<n;k++){
    const a=k*2*Math.PI/n,b=(k+1)*2*Math.PI/n;
    const p0=[x+Math.cos(a)*r0,y,z+Math.sin(a)*r0],p1=[x+Math.cos(b)*r0,y,z+Math.sin(b)*r0];
    const q0=[x+Math.cos(a)*r1,y+h,z+Math.sin(a)*r1],q1=[x+Math.cos(b)*r1,y+h,z+Math.sin(b)*r1];
    E.quad(p0,p1,q1,q0,col);E.tri([x,y+h,z],q1,q0,top);
  }
}
function bipyramid(E,x,y,z,r,h,col,n=6){
  const low=[x,y,z],high=[x,y+h,z];
  for(let k=0;k<n;k++){
    const a=k*2*Math.PI/n,b=(k+1)*2*Math.PI/n,mid=y+h*.4;
    const p=[x+Math.cos(a)*r,mid,z+Math.sin(a)*r],q=[x+Math.cos(b)*r,mid,z+Math.sin(b)*r];
    E.tri(low,q,p,shade(col,.8));E.tri(high,p,q,col);
  }
}

// Twenty-two folded leaves spread over a dome: two triangles each, pointing out and up.
function leafClump(E,x,y,z,r,h,col,seed){
  for(let k=0;k<22;k++){
    const u=(k+.5)/22,a=k*2.4+seed,q=rnd(seed,k,41),out=r*Math.sqrt(1-u*u*.8)*(.75+.35*q);
    const c=Math.cos(a),s=Math.sin(a),base=[x+c*out*.35,y+h*u*.6,z+s*out*.35];
    const tip=[x+c*(out+.07),y+h*u*.8+.05+.06*q,z+s*(out+.07)],w=.055+.03*q,tone=shade(col,.75+.55*u);
    const m=base.map((v,i)=>v+(tip[i]-v)*.55);
    E.tri(base,[m[0]-s*w,m[1]+.025,m[2]+c*w],tip,tone);E.tri(base,tip,[m[0]+s*w,m[1]+.025,m[2]-c*w],shade(tone,1.15));
  }
}
// Where the gutter's next drain falls inside this stretch: one every 5 to 8 m of lane, else null.
export function grateAt(lane,from,to,side){
  for(let k=Math.floor(from/6.5)-1;k<=Math.ceil(to/6.5);k++){
    const at=(k+.5)*6.5+(rnd(lane.h,k,side,31)-.5)*1.4;
    if(at>=from&&at<to)return at;
  }
  return null;
}

// Foliage stays in the existing opaque lane batch. Each clump uses a
// low faceted skirt and a smaller sunlit crown, sampled at its own grade.
function slopePlants(E,A,B,i,ground,shrubs){
  const x=(A.x+B.x)/2,z=(A.z+B.z)/2;
  const seed=j=>rnd(i,326,j);
  for(let k=0;k<5;k++){
    const d=k<3?5.1+seed(k)*2.5:8.6+seed(k+20)*3.4;
    const cx=x+A.nx*d+(k%3-1)*.6,cz=z+A.nz*d,y=ground(cx,cz);
    const h=.62+.93*seed(k+4),r=.65+seed(k+9)*.62;
    const leaf=COL.leaf[(i+k)%3],ring=(j,f,dy)=>{
      const a=j*Math.PI/3+i;
      return [cx+r*f*Math.cos(a),y+dy,cz+r*f*.79*Math.sin(a)];
    };
    shrubs.push({x:cx,y:y+.43*h,z:cz,r,h:.57*h,color:leaf});
    for(let j=0;j<6;j++){
      const a=ring(j,1,h*.43),b=ring(j+1,1,h*.43);
      E.quad(ring(j,.82,-.2),a,b,ring(j+1,.82,-.2),shade(leaf,.62));
      const top=n=>ring(n,.66,h*(.78+.16*seed(k*6+n%6+10)));
      E.quad(a,b,top(j+1),top(j),shade(leaf,.68+.24*seed(k*6+j+10)));
      E.tri(top(j),top(j+1),[cx+.13,y+h,cz],shade(leaf,.92));
    }
  }
  for(let j=0;j<14;j++){
    const d=3.24+.34*seed(40+j),t=seed(60+j);
    const a=A.x+(B.x-A.x)*t+A.nx*d,b=A.z+(B.z-A.z)*t+A.nz*d;
    const h=ground(a,b)+.022,angle=seed(80+j)*Math.PI;
    const point=(u,v)=>[a+u*Math.cos(angle)-v*Math.sin(angle),h+v*.18,b+v*Math.cos(angle)+u*Math.sin(angle)];
    E.quad(point(-.068,0),point(0,.031),point(.055,0),point(.01,-.032),
      lin([0x86683e,0xa88d49,0x715331,0x9a793c][j%4]));
  }
}

// Pure content builder: arrays for the static mesh plus scooter placements.
export function laneTileContent(net,ground,tile,segs){
  const shrubs=[],E=new Emit(),lanes=new Set(tile.items.map(it=>it.lane));
  const lift=LANE.roadLift;
  for(const e of net.serviceEdges??[])if(tileKey(e.x,e.z)===tile.key)sides.emitBay?.(E,e,ground,lin);
  // Keep the west verge open. Small pots rest on the existing raised return,
  // not on the pedestrian strip or in front of the sliding gate.
  if(net.lanes.some(l=>l.id==='road:420466835')){
    for(const z of [-17.4,-16.9,4.4,4.93,5.46,7.65,8.18]){
      const x=z>0?-15.73:-14.98;
      if(tileKey(x,z)!==tile.key)continue;
      const y=ground(x,z)+(z>0?.125:.1);
      prism(E,x,y,z,.155,.21,.36,COL.pots[0],COL.tyre,8);
      prism(E,x,y+.32,z,.222,.222,.045,lin(0xb7785b),COL.tyre,8);
      for(let k=0;k<7;k++){
        const a=k*Math.PI*2/7;
        const tip=(d,h,t=0)=>[x+d*Math.cos(a+t),y+h,z+d*Math.sin(a+t)];
        E.quad(tip(0,.36),tip(.14,.62,-.57),tip(.28,.74+k%3*.11),tip(.14,.62,.57),COL.leaf[k%3]);
        if(k%3===1)bipyramid(E,...tip(.13,.82),.065,.11,lin(0xdf8278),5);
      }
    }
  }
  const markedXs=[];
  for(const l of lanes)if(l.id==='road:439390361')
    for(const sc of laneScooters(net,l,segs))if(sc.marked)markedXs.push(sc.x);
  const scooterBayAt=x=>markedXs.some(a=>Math.abs(x-a)<1.45);
  for(const {lane,i} of tile.items){
    const A=lane.pts[i],B=lane.pts[i+1],types=sideTypes(net,lane);
    const P=(S,o,dy)=>{const x=S.x+S.nx*o*S.m,z=S.z+S.nz*o*S.m;return [x,ground(x,z)+lift+dy,z];};
    const G=(S,o,dy)=>{const x=S.x+S.nx*o*S.m,z=S.z+S.nz*o*S.m;return [x,ground(x,z)+dy,z];};
    const strip=(o0,o1,dy,col,road=false)=>E[road?"road":"quad"](P(A,o0,dy),P(A,o1,dy),P(B,o1,dy),P(B,o0,dy),col);
    const mx=(A.x+B.x)/2,mz=(A.z+B.z)/2,s=(A.s+B.s)/2,w=lane.w;
    // Flush concrete apron between the gutter and retaining wall. Sample
    // all four corners independently so the parking strip follows the bend.
    if(lane.id==='road:439390361'&&mx<-95&&mx>-216){
      const slab=(start,end,col)=>{
        const q=(S,o)=>G(S,o,.018);
        E.quad(q(A,start),q(A,end),q(B,end),q(B,start),col);
      };
      slab(3,3.19,COL.kerbTop);
      slab(3.19,5.18,shade(COL.kerb,.81+.025*(i%3)));
    }
    const bend=lane.id==='road:420466834' && mx<-14;
    const uphill=lane.id==='road:439390361' && mx>-160;
    if(uphill&&mx<-42&&mx>-87 && (mx>-59||mx<-65))
      slopePlants(E,A,B,i,ground,shrubs);
    // At crossings the zebra surface owns the full width of the lane.
    // Keep the paint and gutter out even when only the end of a strip overlaps.
    const trim=net.edgeGap(mx,mz,lane.id,A.tx,A.tz).gap<.3 ||
      net.crosswalks?.some(({p,w})=>segDist(mx,mz,p[0],p[1])<=w/2+(B.s-A.s)/2);
    const jitter=.96+rnd(lane.h,i,1)*.08;
    if(!trim){
      if((bend||uphill)&&rnd(lane.h,i,53)<.34){
        // Resurfacing along the wheel track, irregular shoulders and
        // narrow darker tar seam. Reuse the road strip vertex batch.
        const seed=rnd(lane.h,i,54),o=.08+seed*.55;
        const pt=(t,v)=>{
          const a=P(A,v,.029),b=P(B,v,.029);
          return a.map((n,j)=>n+(b[j]-n)*t);
        };
        const a=pt(.09,o-.54),b=pt(.04,o+.28+seed*.19),c=pt(.91,o+.24+seed*.22),d=pt(.83,o-.44);
        E.road(a,b,c,d,shade(COL.track,.73+.17*seed));
        E.road(a,d,pt(.82,o-.48),pt(.09,o-.58),COL.patchDark);
      }
      for(const side of [-1,1])strip(side*.85-.3,side*.85+.3,.02,shade(COL.track,jitter),true);
      if(rnd(lane.h,i,2)<.09){
        const o=(rnd(lane.h,i,3)-.5)*2.2,wd=.8+rnd(lane.h,i,4)*1.2;
        strip(o-wd/2,o+wd/2,.025,rnd(lane.h,i,5)<.6?COL.patchDark:COL.patchLight,true);
      }
      // Red kerb paint beside main-road mouths, occasional yellow, otherwise white.
      const red=net.junctions.some(j=>j.lane===lane&&j.main&&Math.abs(s-(j.end?lane.total:0))<22);
      const yellow=!red&&rnd(lane.h,Math.floor(s/15),11)<.16;
      const walk=walkStripSide(lane,i,segs);
      if(walk){
        // Lighter band from the inner white line to the edge line, plus the inner line itself.
        const o0=walk*(w/2-(bend&&mx>-37?.31:.46)),o1=walk*(w/2-.46-STRIP.width);
        // Flush pedestrian paving between the 326 junction and the bend.
        const paved=bend&&mx>-37;
        strip(Math.min(o0,o1),Math.max(o0,o1),.035,shade(paved?COL.kerbTop:COL.patchLight,jitter),!paved);
        strip(o1-.05,o1+.05,.045,COL.white);
      }
      for(const side of [-1,1]){
        strip(side*(w/2-.3),side*w/2,.03,shade(COL.gutter,jitter),true);
        const sideDrain=(
          (lane.id==='road:420466834'&&mx>9&&mx<66&&side*A.nz>0)||
          (lane.id==='road:420466835'&&mz>-19&&mz<20&&side*A.nx<0)||
          (lane.id==='road:448349447'&&mz>-61&&mz<-31&&side*A.nx<0));
        const drain=((bend||uphill)&&side*A.nz<0)||sideDrain?grateAt(lane,A.s,B.s,side):null;
        if(drain!=null){
          // Interpolate on the two gutter triangles, not the DEM beneath
          // them. A fresh ground sample can bury grates on a cross slope.
          const corners=[P(A,side*2.7,.03),P(A,side*3,.03),P(B,side*3,.03),P(B,side*2.7,.03)];
          const point=(t,u,h)=>corners[0].map((a,k)=>{
            const [,b,c,d]=corners.map(pt=>pt[k]);
            return a+(k===1?h:0)+(t>u?(d-a)*t+(c-d)*u:(b-a)*u+(c-b)*t);
          });
          // A concrete rim, the dark well inside it and dull iron bars: a drain in the gutter, not a painted stripe.
          const inset=(a,b,l,r,h,color)=>E.quad(point(a,l,h),point(a,r,h),point(b,r,h),point(b,l,h),color);
          const length=Math.max(.3,B.s-A.s),half=Math.min(.5,.28/length),mid=Math.max(half,Math.min(1-half,(drain-A.s)/length));
          const along=f=>mid+half*(2*f-1);
          inset(along(0),along(1),.02,.98,.004,COL.kerb);
          inset(along(.07),along(.93),.12,.88,.006,COL.tyre);
          for(let j=0;j<6;j++)inset(along(.11+j*.136),along(.11+j*.136+.055),.14,.86,.008,COL.track);
        }
        if(bend && side*A.nz>0 && mx>-31 && mx<-18)continue;
        if(uphill&&side*A.nz>0&&scooterBayAt(mx))continue;
        const line=red?COL.red:yellow?COL.yellow:COL.white,o=side*(w/2-.46);
        strip(o-(red?.09:.06),o+(red?.09:.06),.04,line);
      }
    }
    for(const side of [-1,1]){
      const t=types[side][i],prev=types[side][i-1]?.type,next=types[side][i+1]?.type;
      if(t.type==='none')continue;
      const o0=w/2,capA=prev!==t.type,capB=next!==t.type,f=.95+rnd(lane.h,i,side,12)*.1;
      const sg=side;
      if(t.type==='kerb'){
        E.box(G(A,sg*o0,-.05),G(A,sg*(o0+.18),-.05),G(B,sg*(o0+.18),-.05),G(B,sg*o0,-.05),.25,shade(COL.kerb,f),COL.kerbTop,capA,capB);
      }else if(t.type==='wall'&&!opensOntoPath(lane,i,side,t.type,segs)){
        const col=shade(COL.walls[Math.floor(rnd(lane.h,t.block,side,13)*COL.walls.length)],f);
        const a0=G(A,sg*(o0+.05),0),a1=G(A,sg*(o0+.3),0),b1=G(B,sg*(o0+.3),0),b0=G(B,sg*(o0+.05),0);
        if(lane.id==='road:420466834'&&mx>10&&sg*A.nz>0){
          // Retain the wall footprint but open the upper section as a grille.
          const base=.68;
          E.box(a0,a1,b1,b0,base,col,COL.wallTop,capA,capB);
          const point=(u,h)=>a0.map((v,k)=>v+(b0[k]-v)*u+(k===1?h:0));
          const bar=(l,r,y,h,c)=>E.quad(point(l,y),point(r,y),point(r,h),point(l,h),c);
          bar(0,1,t.height-.08,t.height,COL.rail);
          for(let k=0;k<6;k++)bar(k/6,k/6+.03,base,t.height-.08,COL.rail);
        }else E.box(a0,a1,b1,b0,t.height,col,COL.wallTop,capA,capB);
      }else if(t.type==='hedge'&&!opensOntoPath(lane,i,side,t.type,segs)){
        const hh=.65+rnd(lane.h,t.block,side,14)*.2;
        const a=G(A,sg*(o0+.35),hh),b=G(B,sg*(o0+.35),hh);
        const count=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.55);
        for(let k=0;k<count;k++){
          const u=(k+.5)/count;
          shrubs.push({x:a[0]+u*(b[0]-a[0]),y:a[1]+u*(b[1]-a[1])-.17,z:a[2]+u*(b[2]-a[2]),r:.28+rnd(lane.h,i,k,17)*.12,h:.19+rnd(lane.h,i,k,18)*.14,color:COL.hedgeTop});
        }
        // A clipped hedge, not a block: narrower at the crown, rising and dipping along its length (same corners as a
        // box, so no more triangles; neighbouring intervals share the height at their joint).
        const crest=P=>hh+(rnd(lane.h,Math.round(P.x*7),Math.round(P.z*7),15)-.5)*.3;
        const ha=crest(A),hb=crest(B),foot=[G(A,sg*(o0+.03),-.05),G(A,sg*(o0+.67),-.05),G(B,sg*(o0+.67),-.05),G(B,sg*(o0+.03),-.05)];
        const top=[G(A,sg*(o0+.2),ha),G(A,sg*(o0+.5),ha),G(B,sg*(o0+.5),hb),G(B,sg*(o0+.2),hb)];
        const flank=shade(COL.hedge,f);
        E.quad(...top,shade(COL.hedgeTop,.9+rnd(lane.h,i,sg,16)*.22));
        E.quad(foot[1],foot[2],top[2],top[1],flank);E.quad(foot[0],foot[3],top[3],top[0],shade(flank,.88));
        if(capA)E.quad(foot[0],foot[1],top[1],top[0],flank);
        if(capB)E.quad(foot[3],foot[2],top[2],top[3],flank);
      }else if(t.type==='rail'&&!opensOntoPath(lane,i,side,t.type,segs)){
        const oo=sg*(o0+.12);
        for(const [y0,y1] of [[.92,.98],[.42,.47]])
          E.box(G(A,oo-.025,y0),G(A,oo+.025,y0),G(B,oo+.025,y0),G(B,oo-.025,y0),y1-y0,COL.rail,COL.rail,false,false);
        const px=A.x+A.nx*oo*A.m,pz=A.z+A.nz*oo*A.m,y=ground(px,pz),q=.035,col=COL.rail;
        const c=[[px-q,pz-q],[px+q,pz-q],[px+q,pz+q],[px-q,pz+q]].map(([x,z])=>[x,y,z]);
        E.box(c[0],c[1],c[2],c[3],1,col,col,true,true);
      }
    }
    // Potted plants against the edge, kept clear of the journey strip.
    for(const pot of lanePots(lane,i,types,segs)){
      const {x,z,n}=pot,y=ground(x,z)+lift;
      // A round pot with a lip and dark soil, and a plant of separate leaves.
      const clay=COL.pots[(i+n)%COL.pots.length],r=.24+rnd(lane.h,i,n)*.09,color=COL.leaf[(i+n)%3];
      prism(E,x,y,z,.14,.19,.3,clay,COL.soil,8);
      prism(E,x,y+.29,z,.215,.22,.045,shade(clay,1.12),COL.soil,8);
      bipyramid(E,x,y+.3,z,r*.55,r*1.3,shade(color,.55));
      leafClump(E,x,y+.34,z,r,r*1.7,color,i*7+n);
      shrubs.push({x,y:y+.4,z,r:r*.9,h:r*1.3,color});
    }
  }
  // Convex mirrors (反射鏡) for the lane mouths whose pole lies in this tile.
  for(const m of laneMirrors(net,segs)){
    if(tileKey(m.x,m.z)!==tile.key)continue;
    const y=ground(m.x,m.z)+lift,q=.035;
    const c=[[m.x-q,m.z-q],[m.x+q,m.z-q],[m.x+q,m.z+q],[m.x-q,m.z+q]].map(([x,z])=>[x,y,z]);
    E.box(c[0],c[1],c[2],c[3],2.2,COL.pole,COL.pole,true,true);
    const face=[m.x+m.dx*.06,y+2.45,m.z+m.dz*.06];
    discs(E,face,[m.dx,m.dz],.34,COL.mirrorRim,0);
    discs(E,face,[m.dx,m.dz],.29,COL.mirrorFace,.012);
    discs(E,face,[-m.dx,-m.dz],.34,COL.mirrorBack,-.02);
  }
  const scooters=[];
  for(const lane of lanes)for(const sc of laneScooters(net,lane,segs))
    if(tileKey(sc.x,sc.z)===tile.key)scooters.push({...sc,y:ground(sc.x,sc.z)+lift+.005});
  // Unpainted details use the static colour batch, not the paint-tinted
  // instance. Local +X is the front wheel, matching the instance matrix.
  for(const sc of scooters){
    // The bend already has twelve contiguous painted bays in street_hill.
    if(!sc.sharedRow){
      const corner=(u,v)=>{
        const x=sc.x+u*sc.tx-v*sc.tz,z=sc.z+u*sc.tz+v*sc.tx;
        return [x,ground(x,z)+lift+.056,z];
      };
      const line=(u,v,a,b)=>E.quad(corner(u,v),corner(a,v),corner(a,b),corner(u,b),COL.white);
      for(const v of [-.47,.42])line(-.95,v,.95,v+.05);
      line(-.95,-.42,-.9,.42);
      line(.9,-.42,.95,.42);
    }
    if(!sc.service&&(sc.x < -180 || sc.x > -13 || sc.z < -34 || sc.z > -15))continue;
    emitScooterTrim(E,sc);
  }
  return {pos:E.pos,col:E.col,asphalt:E.asphalt,scooters,shrubs};
}

// Trim shares the street colour batch. Keep mirrors inside the 64 cm bar span.
export function emitScooterTrim(E,sc){
  const at=(u,h,v)=>[sc.x+u*sc.tx-v*sc.tz,sc.y+h,sc.z+u*sc.tz+v*sc.tx];
  const face=(x,y,z,w,h,color)=>E.quad(at(x,y,z-w),at(x,y+h,z-w),at(x,y+h,z+w),at(x,y,z+w),color);
  const disc=(point,c,color)=>{
    for(let i=0;i<8;i++)E.tri(c,point(i*Math.PI/4),point((i+1)*Math.PI/4),color);
  };
  const lens=(x,y,z,w,h,color)=>disc(a=>at(x,y+h*Math.sin(a),z+w*Math.cos(a)),at(x,y,z),color);
  const silver=lin(0xb6bfc2),amber=lin(0xf6a335),rubber=lin(0x343739);
  face(-.844,.55,0,.105,.088,lin(0xb82417));
  face(-.805,.375,0,.102,.108,COL.white);
  lens(.562,1.057,0,.094,.061,silver);
  lens(.566,1.057,0,.078,.047,lin(0xfff5d6));
  const tread=(u,h,w,c)=>E.quad(at(u,h,-.155),at(u+w,h,-.155),at(u+w,h,.155),at(u,h,.155),c);
  tread(-.13,.345,.53,rubber);
  for(let j=0;j<5;j++)tread(-.08+j*.095,.349,.012,COL.rail);
  for(const side of [-1,1]){
    const z=.25*side;
    E.quad(at(.39,1.08,.19*side),at(.39,1.24,z),at(.39,1.24,z+.014),at(.39,1.08,.19*side+.014),COL.tyre);
    lens(.39,1.24,z,.062,.046,COL.tyre);
    lens(.386,1.24,z,.051,.035,lin(0xb8d3df));
    face(-.84,.55,.145*side,.032,.053,amber);
    face(.464,1.045,.177*side,.042,.035,amber);
    E.quad(at(-.56,.15,.18*side),at(-.56,.27,.18*side),at(-.19,.25,.18*side),at(-.19,.155,.18*side),COL.rail);
    for(const x of [-.65,.62]){
      for(const [r,d,c] of [[.147,.071,silver],[.11,.073,rubber],[.047,.076,silver]])
        disc(a=>at(x+r*Math.cos(a),.215+r*Math.sin(a),side*d),at(x,.215,d*side),c);
    }
  }
}

// Low-poly scooter facing +X, body in white so each instance can tint it.
export function scooterParts(){
  const E=new Emit(),W=COL.white2;
  // Tapered panels; underfaces inside the frame are omitted.
  const panel=(x0,x1,y0,y1,z,col,lean=0)=>{
    const q=[[x0,y0,-z],[x1,y0,-z],[x1,y0,z],[x0,y0,z],
      [x0+lean,y1,-z],[x1+lean,y1,-z],[x1+lean,y1,z],[x0+lean,y1,z]];
    for(const [a,b,c,d] of [[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]])
      E.quad(q[a],q[b],q[c],q[d],col);
  };
  // Wheels turn around local Z. The instance direction is local +X.
  const wheel=x=>{
    const rim=(i,z)=>[x+.215*Math.cos(i*Math.PI/4),.215+.215*Math.sin(i*Math.PI/4),z];
    for(let i=0;i<8;i++){
      const a=rim(i,-.065),b=rim(i+1,-.065),c=rim(i+1,.065),d=rim(i,.065);
      E.quad(a,b,c,d,COL.tyre);
      E.tri(b,a,[x,.215,-.065],COL.tyre);
      E.tri(d,c,[x,.215,.065],COL.tyre);
    }
    for(const side of [-1,1]){
      const z=side*.067,r=.085*side;
      E.quad([x-r,.13,z],[x+r,.13,z],[x+r,.30,z],[x-r,.30,z],shade(W,.55));
    }
  };
  wheel(-.65);wheel(.62);
  panel(-.66,.59,.24,.34,.15,shade(W,.6));
  panel(-.76,-.14,.34,.68,.21,W,-.08);
  panel(-.8,-.13,.68,.795,.185,COL.seat,.065);
  panel(.43,.62,.32,.93,.16,W,-.105);
  panel(.33,.46,.93,1.04,.05,shade(W,.7));
  panel(.32,.46,1.03,1.105,.32,COL.tyre);
  panel(.46,.56,.99,1.12,.095,COL.lamp);
  return {pos:E.pos,col:E.col};
}

function makeGeometry(T,pos,col){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.computeVertexNormals();return g;
}

const WARMED=new WeakSet();
export function warmLanes(net,context){
  if(WARMED.has(net))return;WARMED.add(net);
  const segs=routeSegments(context);
  nearSegments(segs,0,0);laneMirrors(net,segs);
  for(const lane of net.lanes){sideTypes(net,lane);laneScooters(net,lane,segs);}
}
// Rebind worker results to this context's lane identities. A different
// network (e.g. a mixed-version deploy) must use the ordinary planner.
export function scheduledNetwork(context){
  if(context.preparedNetwork)return context.preparedNetwork;
  const net=laneNetwork(context.data),plan=context.lanePlan;
  if(plan&&plan.lanes.length===net.lanes.length&&net.lanes.every((l,i)=>l.id===plan.lanes[i].id)){
    const segs=context.laneRouteSegments,parking=new Map();
    net.lanes.forEach((lane,i)=>{
      lane.types=plan.lanes[i].types;
      parking.set(lane,plan.lanes[i].scooters);
    });
    SCOOTER_CACHE.set(segs,new WeakMap([[net.lanes,parking]]));
    MIRROR_CACHE.set(segs,new WeakMap([[net,plan.mirrors]]));
    context.lanePlan=null;
  }
  return context.preparedNetwork=net;
}
export function lanesLayer(){
  let net=null;
  const network=context=>net??(net=scheduledNetwork(context));
  return {
    // Region lookup runs at load time: also build the route-segment index, the mirror list and every lane's side classification there,
    // so no tile build pays for them on the walk path.
    id:'lanes',region:context=>{const n=network(context);context.buildingDistance=n.building;warmLanes(n,context);return n.tiles;},minDist:0,maxDist:LANE.maxDist,
    build(context,tile){
      const T=context.THREE,n=network(context),content=laneTileContent(n,context.ground,tile,routeSegments(context));
      const group=new T.Group();
      group.userData.shrubs=content.shrubs;
      if(content.pos.length){
        const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
        const surface=new T.Mesh(makeGeometry(T,content.pos,content.col),mat);
        // Lane overlays sit centimetres above the road. Use the same metre
        // coordinates and fragment rule, keeping paint, concrete and trim plain.
        if(content.asphalt.length&&context.roadMaterial?.onBeforeCompile){
          const uv=new Float32Array(content.pos.length/3*2);
          for(const start of content.asphalt)for(let i=start;i<start+6;i++)uv[2*i+1]=-3;
          surface.geometry.setAttribute('trailUV',new T.Float32BufferAttribute(uv,2));
          mat.onBeforeCompile=context.roadMaterial.onBeforeCompile;
          mat.customProgramCacheKey=context.roadMaterial.customProgramCacheKey;
        }
        // Hedge flanks and tops break into leaves like the sprigs on them; only green surfaces are touched.
        leafy(mat,13);
        group.add(clipStaticBatch?.(T,surface)??surface);
      }
      if(content.scooters.length){
        const parts=scooterParts(),mat=parkedDetail(new T.MeshLambertMaterial({vertexColors:true}),true);
        const mesh=new T.InstancedMesh(makeGeometry(T,parts.pos,parts.col),mat,content.scooters.length);
        content.scooters.forEach((s,i)=>{
          const c=Math.hypot(s.tx,s.tz)||1,cos=s.tx/c,sin=-s.tz/c;
          mesh.instanceMatrix.array.set([cos,0,-sin,0,0,1,0,0,sin,0,cos,0,s.x,s.y,s.z,1],i*16);
          mesh.setColorAt(i,new T.Color(s.color));
        });
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
        mesh.computeBoundingSphere?.();
        group.userData.parkingMesh=mesh;
        group.add(mesh);
      }
      group.userData.scooters=content.scooters;
      return group;
    },
    dispose(group){
      group.traverse(m=>{
        if(!m.isMesh)return;
        m.geometry.dispose();m.material.dispose();m.dispose?.();
      });
    }
  };
}
