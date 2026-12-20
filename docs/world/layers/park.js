import * as walkSurface from '../walk_surface.js';
import {groundCover,groundCoverMeshes} from './vegetation.js';
import {registerLamps} from './dusk.js';
// Park details use the same east/south metre coordinates as the road mesh.
// OSM shelter/viewpoint/information nodes below are from world.json details;
// their type and placement are interpreted where the source has no dimensions.
const LAKE_SHELTER=[-57.3,-835.4]; // osm:node/4847307891, shelter
const TRAIL_INFO=[-244.1,-167.3]; // OSM information, placement in world.json
const TRAIL_VIEW=[-10.5,-514.8]; // osm:node/4591423913, viewpoint
const SHORE_VIEW=[-99.3,-751.9]; // poi:觀景台
const hypot=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function project(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  return {t,p:lerp(a,b,t),d:hypot(p,lerp(a,b,t))};
}
function inside(p,poly){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }
  return hit;
}
function polygonNear(p,poly,r){
  return inside(p,poly)||poly.some((a,i)=>project(p,a,poly[(i+1)%poly.length]).d<r);
}
function segments(roads){
  return roads.flatMap(r=>r.p.slice(1).map((b,i)=>({a:r.p[i],b,r})));
}
function bounds(points,pad=0){
  return points.reduce(([l,t,r,b],[x,z])=>[Math.min(l,x-pad),Math.min(t,z-pad),Math.max(r,x+pad),Math.max(b,z+pad)],
    [Infinity,Infinity,-Infinity,-Infinity]);
}
function nearest(p,segs){
  let best=null;
  for(const s of segs){
    const q=project(p,s.a,s.b);
    if(!best||q.d<best.d)best={...q,...s};
  }
  return best;
}
function offset(s,d){
  const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],len=Math.hypot(dx,dz)||1;
  return [s.p[0]-dz/len*d,s.p[1]+dx/len*d];
}

// Three.js uses a right-handed coordinate system. Order water and paving
// quads so their geometric normals point up, regardless of path direction.
function upQuad(points){
  const [a,b,c]=points;
  const normalY=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
  return normalY>=0?points:[points[0],points[3],points[2],points[1]];
}
function pathSampler(line){
  const lengths=[0];
  for(let i=1;i<line.length;i++)lengths.push(lengths[i-1]+hypot(line[i-1],line[i]));
  const length=lengths.at(-1);
  function at(d){
    d=Math.max(0,Math.min(length,d));
    let i=1;while(i<lengths.length-1&&lengths[i]<d)i++;
    return lerp(line[i-1],line[i],(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1));
  }
  function edge(d,side){
    const p=at(d),a=at(d-.06),b=at(d+.06);
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
    return [p[0]-dz/len*side,p[1]+dx/len*side];
  }
  return {at,edge,length,lengths};
}

// The arch is projected sideways onto the lake on either side of the deck.
// Each glint must fit inside the mapped water polygon.
export function bridgeReflectionQuads(f){
  const [a,c]=f.ends,dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz);
  if(!len)return [];
  const result=[],y=15.6+.04;
  const at=(t,s)=>[a[0]+dx*t-dz/len*s,y,a[1]+dz*t+dx/len*s];
  function emit(points,color){
    const planar=points.map(p=>[p[0],p[2]]);
    if(planar.every((p,i)=>inside(p,f.polygon)&&inside(lerp(p,planar[(i+1)%4],.5),f.polygon)))
      result.push({points:upQuad(points),color});
  }
  for(const side of [-1,1]){
    for(let strand=0;strand<2;strand++)for(let i=0;i<44;i++){
      const t=(i+.02)/44,u=(i+.98)/44;
      const offset=v=>side*(2.05+strand*.46+4.9*Math.sin(Math.PI*v)*.88);
      const ripple=i=>.085*Math.sin(i*2.1+strand);
      const s=offset(t)+ripple(i),r=offset(u)+ripple(i+1),w=strand?.075:.15;
      // Continuous, water-dimmed mirror of the red rib and the gold trim.
      emit([at(t,s-w),at(u,r-w),at(u,r+w),at(t,s+w)],
        strand?0x8c7a4e:(i%2?0x7c4438:0x864a3b));
    }
    for(let i=0;i<32;i++){
      const t=(i+.4)/32,s=side*(2.7+((i*17)%13)*.48);
      const dt=(.23+(i%3)*.11)/len,w=.035+(i%2)*.02;
      emit([at(t-dt,s-w),at(t+dt,s-w),at(t+dt,s+w),at(t-dt,s+w)],
        i%3?0x8bc4c6:0xb2d6d0);
    }
  }
  return result;
}

// All inferred furniture is kept off mapped paths, buildings and water.
// Features retain their source and confidence for inspection and tests.
export function parkFeatures(data){
  const roads=segments(data.roads),routes=segments(data.routes);
  const trails=roads.filter(s=>s.r.n==='白鷺鷥山親山步道');
  const features=[];
  const add=(kind,p,extra={})=>features.push({kind,p,confidence:'推估',...extra});
  const clear=(p,r)=>!roads.some(s=>project(p,s.a,s.b).d<s.r.w/2+r)&&
    !routes.some(s=>project(p,s.a,s.b).d<1.6+r)&&
    !data.buildings.some(b=>polygonNear(p,b.p,r))&&
    !data.water.some(w=>polygonNear(p,w.p,r));
  // Search a small ring around a mapped point when its footprint is unknown.
  function landNear(p,r){
    for(const d of [0,3,6,9,12,16])for(let k=0;k<(d?12:1);k++){
      const q=[p[0]+d*Math.cos(k*Math.PI/6),p[1]+d*Math.sin(k*Math.PI/6)];
      if(clear(q,r))return q;
    }
    return null;
  }
  const bridge=data.roads.find(r=>r.n==='錦帶橋'&&r.p.length===2);
  const landing=data.roads.find(r=>r.id==='road:233077443');
  if(bridge)add('bridge',lerp(...bridge.p,.5),{ends:bridge.p,landing:landing?.p,confidence:'OSM',source:bridge.id});
  const pavilion=landNear(LAKE_SHELTER,3.1);
  if(pavilion)add('pavilion',pavilion,{source:'osm:node/4847307891'});
  const lake=data.water.find(w=>w.n==='大湖');
  if(lake){
    add('reflection',lerp(...lake.p.slice(0,2),.5),{polygon:lake.p,source:lake.id});
    if(bridge)add('bridgeReflection',lerp(...bridge.p,.5),{
      ends:bridge.p,polygon:lake.p,source:bridge.id});
    // Follow mapped lakeside footways on their water-facing edge. Resample
    // across OSM vertices so short segments do not create a forest of posts.
    const shore=lake.p.map((a,i)=>({a,b:lake.p[(i+1)%lake.p.length]}));
    let rails=0;
    for(const road of data.roads){
      if(road.br||road.k==='steps'||road.w>=6||road.p.length<2)continue;
      const path=road.p,lengths=[0];
      for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+hypot(path[i-1],path[i]));
      const at=d=>{
        let i=1;while(i<lengths.length-1&&lengths[i]<d)i++;
        return lerp(path[i-1],path[i],(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1));
      };
      let previous=null,previousEnd=-Infinity;
      for(let d=0;d+2.4<=lengths.at(-1)&&rails<80;d+=2.4){
        const a=at(d),b=at(d+2.4),p=lerp(a,b,.5),q=nearest(p,shore);
        if(!q||q.d<2||q.d>10)continue;
        const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
        const side=Math.sign((-dz*(q.p[0]-p[0])+dx*(q.p[1]-p[1]))||1);
        const edge=v=>[v[0]-dz/len*side*(road.w/2-.12),v[1]+dx/len*side*(road.w/2-.12)];
        const ends=[edge(a),edge(b)],mid=lerp(...ends,.5);
        if(inside(mid,lake.p)||data.buildings.some(o=>polygonNear(mid,o.p,.5)))continue;
        if(roads.some(s=>s.r.id!==road.id&&[ends[0],mid,ends[1]]
          .some(p=>project(p,s.a,s.b).d<s.r.w/2+.4)))continue;
        const rail={ends,source:road.id,joinStart:false,out:[-dz/len*side,dx/len*side],index:rails};
        if(previous&&Math.abs(previousEnd-d)<.01&&hypot(previous.ends[1],ends[0])<.9){
          const joint=lerp(previous.ends[1],ends[0],.5);
          previous.ends[1]=joint;ends[0]=joint;rail.joinStart=true;
        }
        add('rail',mid,rail);
        previous=rail;previousEnd=d+2.4;rails++;
      }
    }
    // A few anglers stand between the lakeside rail and the water (推估, static).
    const railList=features.filter(f=>f.kind==='rail');
    const anglers=[];
    for(let k=6;k<railList.length&&anglers.length<3;k+=3){
      const r=railList[k],mid=lerp(...r.ends,.5);
      const q=[.6,.85,1.1].map(v=>[mid[0]+r.out[0]*v,mid[1]+r.out[1]*v]).find(q=>!inside(q,lake.p)&&clear(q,.25));
      if(!q||anglers.some(o=>hypot(o,q)<25))continue;
      anglers.push(q);add('angler',q,{angle:Math.atan2(r.out[0],r.out[1]),source:r.source,seed:k});
    }
    // Sample the shoreline and move toward land. Avoid trees on the bridge or path.
    const center=lake.p.reduce((a,p)=>[a[0]+p[0]/lake.p.length,a[1]+p[1]/lake.p.length],[0,0]);
    let last=null,count=0;
    for(const p of lake.p){
      if(count>=12)break;
      if(last&&hypot(p,last)<22)continue;
      const len=hypot(p,center)||1;
      const q=[p[0]+(p[0]-center[0])*5/len,p[1]+(p[1]-center[1])*5/len];
      if(clear(q,2.5)&&(!pavilion||hypot(q,pavilion)>8)){
        add('willow',q,{source:lake.id});last=p;count++;
      }
    }
  }
  // Follow the actual mapped footway around the pavilion. Leave the
  // bridge landing and the intersecting side path open.
  const pavingLine=[[-70.4,-826.9],[-67,-831.7],[-63.9,-836.1],[-58,-840.9]];
  const pavilionPath=data.roads.find(r=>r.id==='road:233077437');
  if(pavilionPath&&pavingLine.every(p=>nearest(p,segments([pavilionPath]))?.d<.05))
    add('paving',lerp(pavingLine[0],pavingLine.at(-1),.5),{line:pavingLine,source:pavilionPath.id});
  if(trails.length){
    const gate=nearest(TRAIL_INFO,trails);
    if(gate&&gate.d<20){
      // A gateway straddles the trail without blocking its walking width.
      add('gate',gate.p,{angle:Math.atan2(gate.b[0]-gate.a[0],gate.b[1]-gate.a[1]),source:'OSM information near trail entrance'});
      // Follow the trail inward from the entrance, avoiding the existing E3
      // information board and the road junction.
      const trail=data.roads.find(r=>r.id===gate.r.id);
      if(trail){
        const path=trail.p, cumulative=[0];
        for(let i=1;i<path.length;i++)cumulative.push(cumulative[i-1]+hypot(path[i-1],path[i]));
        const nearestGate=nearest(gate.p,segments([trail]));
        const index=path.findIndex((p,i)=>i>0&&hypot(p,nearestGate.b)<.001);
        const origin=index>0?cumulative[index-1]+nearestGate.t*(cumulative[index]-cumulative[index-1]):0;
        // Pick the direction leading away from the road at the trail mouth.
        const direction=hypot(path[0],gate.p)<hypot(path.at(-1),gate.p)?1:-1;
        for(const metres of [16,14,18,12,20]){
          const d=origin+direction*metres;
          if(d<0||d>cumulative.at(-1))continue;
          let i=1;while(i<cumulative.length-1&&cumulative[i]<d)i++;
          const a=path[i-1],b=path[i],t=(d-cumulative[i-1])/(cumulative[i]-cumulative[i-1]||1);
          const p=lerp(a,b,t),seg={a,b,p};
          const q=[2.1,-2.1,2.8,-2.8].map(v=>offset(seg,v)).find(v=>clear(v,.35));
          if(q&&hypot(q,TRAIL_INFO)>12){
            add('sign',q,{angle:Math.atan2(gate.p[0]-q[0],gate.p[1]-q[1]),
              label:'山頂 →',source:trail.id});
            break;
          }
        }
      }
    }
    // Stone steps where the trail starts to climb from the entrance, with a
    // timber handrail on one side (推估 from the mapped trail and DEM slope).
    const main=gate&&gate.d<20?data.roads.find(r=>r.id===gate.r.id):null;
    if(main){
      const path=main.p,cum=[0];
      for(let i=1;i<path.length;i++)cum.push(cum[i-1]+hypot(path[i-1],path[i]));
      const fromEnd=hypot(path.at(-1),gate.p)<hypot(path[0],gate.p);
      const at=d=>{
        d=fromEnd?cum.at(-1)-d:d;d=Math.max(0,Math.min(cum.at(-1),d));
        let i=1;while(i<cum.length-1&&cum[i]<d)i++;
        return lerp(path[i-1],path[i],(d-cum[i-1])/(cum[i]-cum[i-1]||1));
      };
      const line=Array.from({length:Math.floor(52/.6)},(_,i)=>at(48+i*.6));
      add('trailSteps',at(74),{line,width:(main.w??2)/2,source:main.id});
    }
    const view=landNear(TRAIL_VIEW,3);
    if(view)add('rest',view,{source:'osm:node/4591423913'});
    // The mapped trail has many short vertices. Walk along its polyline rather
    // than assuming the nearest segment is long enough for a timber deck.
    const trail= data.roads.filter(r=>r.n==='白鷺鷥山親山步道'&&!r.br&&r.k!=='steps')
      .map(r=>({r,d:nearest([37.6,-501.6],segments([r]))?.d??Infinity}))
      .sort((a,b)=>a.d-b.d)[0];
    if(trail&&trail.d<30){
      const path=trail.r.p, lengths=[0];
      for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+hypot(path[i-1],path[i]));
      let best=Infinity,along=0;
      for(let i=1;i<path.length;i++){
        const q=project([37.6,-501.6],path[i-1],path[i]);
        if(q.d<best){best=q.d;along=lengths[i-1]+q.t*(lengths[i]-lengths[i-1]);}
      }
      const at=d=>{
        d=Math.max(0,Math.min(lengths.at(-1),d));
        let i=1;while(i<lengths.length-1&&lengths[i]<d)i++;
        return lerp(path[i-1],path[i],(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1));
      };
      const line=Array.from({length:17},(_,i)=>at(along-6+i*.75));
      add('boardwalk',at(along),{line,source:trail.r.id});
    }
    const stairs=nearest([193.2,-519.4],roads.filter(s=>s.r.k==='steps'));
    if(stairs&&stairs.d<12)add('stone',stairs.p,{ends:[stairs.a,stairs.b],width:stairs.r.w/2+.16,source:stairs.r.id});
    // Lakeside direction sign sits beside the shore path, if available.
    const shore=nearest(SHORE_VIEW,roads.filter(s=>!s.r.br&&s.r.w<4));
    if(shore&&shore.d<15){
      const p=offset(shore,shore.r.w/2+1);
      if(clear(p,.3))add('sign',p,{angle:Math.atan2(shore.b[0]-shore.a[0],shore.b[1]-shore.a[1]),label:'大湖公園'});
    }
  }
  // Sample both sides of each route only in mapped park/grass polygons.
  const used=[];
  for(let route=0;route<data.routes.length;route++){
    const path=data.routes[route].p;let travelled=0,next=15,count=0;
    for(let i=1;i<path.length&&count<6;i++){
      const a=path[i-1],b=path[i],len=hypot(a,b);
      if(!len)continue;
      while(next<=travelled+len&&count<6){
        const p=lerp(a,b,(next-travelled)/len);
        next+=28;
        for(const side of [1,-1]){
          const q=offset({a,b,p},side*4.8);
          const park=data.green.find(g=>['park','grass'].includes(g.k)&&inside(q,g.p));
          if(!park||!clear(q,1.1)||used.some(v=>hypot(v,q)<10))continue;
          add('bench',q,{angle:Math.atan2(b[0]-a[0],b[1]-a[1])+side*Math.PI/2,source:park.id,route});
          const bin=offset({a,b,p:q},side*1.5);
          if(clear(bin,.5)&&inside(bin,park.p))add('bin',bin,{source:park.id,route});
          if(used.length%3===1)add('sitter',q,{angle:Math.atan2(b[0]-a[0],b[1]-a[1])+side*Math.PI/2,source:park.id});
          used.push(q);count++;break;
        }
      }
      travelled+=len;
    }
  }
  return features;
}

function featureBounds(f){
  if(f.kind==='reflection')return bounds(f.polygon);
  if(f.kind==='bridgeReflection')return bounds(f.ends,9);
  if(f.ends)return bounds(f.ends,3);
  if(f.line)return bounds(f.line,3);
  const radius={willow:5,pavilion:4,rest:3,gate:3}[f.kind]??2;
  return bounds([f.p],radius);
}

// Bake static primitives into one vertex-coloured mesh per spatial tile.
// No renderer globals or additional Three.js instance are imported.
function makeBatch(T){
  const pos=[],rgb=[],palette=new Map();
  const shapes={
    box:new T.BoxGeometry(1,1,1),
    pole:new T.CylinderGeometry(.72,1,1,6),
    round:new T.CylinderGeometry(1,1,1,6),
    leaf:new T.IcosahedronGeometry(1,0)
  };
  const v=new T.Vector3(),m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0);
  function vertex(p,c){
    if(!palette.has(c))palette.set(c,new T.Color(c));
    const col=palette.get(c);pos.push(...p);rgb.push(col.r,col.g,col.b);
  }
  function quad(a,b,c,d,col){for(const p of [a,b,c,a,c,d])vertex(p,col);}
  function shape(kind,p,scale,col,rotation){
    const g=shapes[kind],a=g.attributes.position,idx=g.index;
    const quat=rotation??new T.Quaternion();
    m.compose(new T.Vector3(...p),quat,new T.Vector3(...scale));
    for(let i=0;i<(idx?idx.count:a.count);i++){
      v.fromBufferAttribute(a,idx?idx.getX(i):i).applyMatrix4(m);
      vertex([v.x,v.y,v.z],col);
    }
  }
  function yaw(a){return new T.Quaternion().setFromAxisAngle(up,a);}
  function box(p,s,c,a=0){shape('box',p,s,c,yaw(a));}
  function beam(a,b,r,c,kind='pole'){
    const d=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),len=d.length();
    if(len<1e-5)return;
    const rot=new T.Quaternion().setFromUnitVectors(up,d.normalize());
    shape(kind,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],[r,len,r],c,rot);
  }
  function finish(){
    for(const g of Object.values(shapes))g.dispose();
    if(!pos.length)return null;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.computeVertexNormals();g.computeBoundingSphere();
    return new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  }
  return {quad,shape,box,beam,yaw,finish};
}

// Low path lights beside benches and at rest decks, gates and the pavilion.
// Each is a thin post with a lamp head, baked into the tile batch.
export function parkLampSpots(features){
  const spots=[];
  features.forEach((f,i)=>{
    const [x,z]=f.p,a=f.angle??0;
    if(f.kind==='bench'&&i%2===0)spots.push(frame(x,z,a)(1.7,0,0.0).filter((_,k)=>k!==1));
    else if(f.kind==='rest'||f.kind==='pavilion')spots.push([x+2.4,z+1.6]);
    else if(f.kind==='gate')spots.push(frame(x,z,a)(2.6,0,0).filter((_,k)=>k!==1));
    else if(f.kind==='rail'&&f.out&&f.index%8===4){
      // Lakeside lamp just past the rail on the water side of the path.
      const [ex,ez]=f.ends[0];spots.push([ex+f.out[0]*.45,ez+f.out[1]*.45]);
    }
  });
  return spots;
}
const RED=0xa52b24,TRIM=0xd74430,WOOD=0x97633c,STONE=0xa99e87,TILE=0x3e6862;
function frame(x,z,angle=0){
  const c=Math.cos(angle),s=Math.sin(angle);
  return (a,y,b)=>[x+c*a+s*b,y,z-s*a+c*b];
}
function roof(batch,F,y,rx,rz,col){
  // Four hip-roof faces with raised corners and a shallow curved eave.
  const ring=(t)=>{
    const x=rx*(1-.83*t),z=rz*(1-.83*t),h=y+1.25*t;
    return [[-x,h+.24*(1-t),-z],[x,h+.24*(1-t),-z],
      [x,h+.24*(1-t),z],[-x,h+.24*(1-t),z]];
  };
  for(let k=0;k<3;k++){
    const a=ring(k/3),b=ring((k+1)/3);
    for(let j=0;j<4;j++){
      const n=(j+1)%4;
      batch.quad(F(...a[j]),F(...a[n]),F(...b[n]),F(...b[j]),col);
    }
  }
  const top=ring(1);
  batch.quad(...top.map(p=>F(...p)),col);
  const edge=ring(0);
  for(let j=0;j<4;j++){
    const p=edge[j],q=edge[(j+1)%4];
    batch.beam(F(...p),F(...q),.065,RED,'round');
  }
  batch.beam(F(-rx*.22,y+1.32,0),F(rx*.22,y+1.32,0),.10,RED,'round');
}
function bridgeDetail(b,f,ground){
  const [a,c]=f.ends,dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz);
  const at=(t,s,y)=>[a[0]+dx*t-dz/len*s,y,a[1]+dz*t+dx/len*s];
  const deck=t=>ground(...a)*(1-t)+ground(...c)*t+.14+5.2*Math.sin(Math.PI*t);
  // The OSM landing is a closed area, not just a ribbon over the water.
  if(f.landing?.length===6){
    const [u,v,,w,h]=f.landing;
    const corner=p=>[p[0],15.66,p[1]];
    b.quad(corner(u),corner(v),corner(w),corner(h),0xb6aa97);
    for(const [p,q] of [[u,v],[w,h]]){
      const x=q[0]-p[0],z=q[1]-p[1],len=Math.hypot(x,z),yaw=Math.atan2(x,z);
      const at=(t,y)=>[p[0]+x*t,y,p[1]+z*t];
      b.box(at(.5,15.25),[.5,.98,len],0x857f75,yaw);
      for(let i=0;i<=6;i++)b.box(at(i/6,16.15),[.23,1,.23],0xbeb298,yaw);
      b.box(at(.5,16.54),[.16,.14,len],0x835644,yaw);
    }
  }
  // Granite pier footings under both arch springs, outside the deck (推估).
  const yaw=Math.atan2(dx,dz);
  for(const t of [.03,.97])for(const side of [-1,1]){
    b.box(at(t,side*1.77,15.25),[.95,1.3,1.7],0x8e897d,yaw);
    b.box(at(t,side*1.77,15.95),[1.1,.14,1.85],0xa29c8e,yaw);
  }
  for(const {head} of bridgeLanterns(f,ground)){
    b.box([head[0],head[1]-.1,head[2]],[.26,.34,.26],0xffe3a6);
    b.box([head[0],head[1]+.1,head[2]],[.36,.07,.36],RED);
  }
  // Solid red fascia under each deck edge so the arch reads as one curve.
  for(const side of [-1,1]){
    const s=side*1.5,n=24;
    for(let i=0;i<n;i++){
      const t=i/n,u=(i+1)/n;
      b.quad(at(t,s,deck(t)-.78),at(u,s,deck(u)-.78),at(u,s,deck(u)-.02),at(t,s,deck(t)-.02),i%2?RED:0x9c2922);
    }
  }
  for(const side of [-1,1]){
    const s=side*1.77,n=32;
    const rib=t=>15.1+4.8*Math.sqrt(Math.max(0,1-(2*t-1)**2));
    for(let i=0;i<n;i++){
      const t=i/n,u=(i+1)/n;
      b.beam(at(t,s,rib(t)),at(u,s,rib(u)),.17,RED,'round');
      b.beam(at(t,s,deck(t)-.48),at(u,s,deck(u)-.48),.10,TRIM,'round');
      if(i%2===0){
        b.beam(at(t,s,rib(t)),at(t,s,deck(t)-.35),.065,TRIM,'round');
        // Small balusters sit inside the existing handrail.
        b.beam(at(t,side*1.39,deck(t)+.12),at(t,side*1.39,deck(t)+.96),.045,TRIM,'round');
      }
    }
  }
}
function pavilion(b,f,ground){
  const [x,z]=f.p,F=frame(x,z,.12);
  let y=ground(x,z);
  for(const u of [-2.5,2.5])for(const v of [-2.5,2.5]){
    const p=F(u,0,v);y=Math.max(y,ground(p[0],p[2]));
  }
  b.box(F(0,y-.12,0),[5.4,.75,5.4],STONE,.12);
  b.box(F(0,y+.26,0),[5.1,.15,5.1],0xc4b79d,.12);
  for(const u of [-1.95,1.95])for(const v of [-1.95,1.95]){
    b.beam(F(u,y+.3,v),F(u,y+.62,v),.22,STONE,'round');
    b.beam(F(u,y+.58,v),F(u,y+3.05,v),.15,RED,'round');
  }
  for(const s of [-1,1]){
    b.beam(F(-2,y+2.85,s*1.95),F(2,y+2.85,s*1.95),.13,RED);
    b.beam(F(s*1.95,y+2.85,-2),F(s*1.95,y+2.85,2),.13,RED);
    b.box(F(s*1.8,y+.85,0),[.42,.12,3.8],WOOD,.12);
    for(const v of [-1.3,1.3])b.box(F(s*1.8,y+.58,v),[.25,.5,.25],STONE,.12);
  }
  roof(b,F,y+2.9,2.75,2.75,TILE);
}
function willow(b,f,ground){
  const [x,z]=f.p,y=ground(x,z),F=frame(x,z);
  b.beam(F(0,y-.2,0),F(.32,y+3.5,0),.35,0x725336);
  for(let i=0;i<5;i++){
    const a=i*2*Math.PI/5,dx=Math.cos(a),dz=Math.sin(a);
    const end=F(dx*1.9,y+4.6+(i%2)*.35,dz*1.9);
    b.beam(F(.2,y+2.1,0),end,.16,0x795b39);
    b.shape('leaf',end,[1.3,.85,1.3],i%2?0x739c42:0x82a84b);
    // Narrow curved hanging sprays, kept above head height.
    for(let j=0;j<4;j++){
      const a2=a+(j-1.5)*.42,ux=Math.cos(a2),uz=Math.sin(a2);
      const p=F(ux*2.35,y+4.6,uz*2.35);
      const q=F(ux*2.65,y+3.35,uz*2.65);
      const r=F(ux*2.55,y+2.3+(j%2)*.25,uz*2.55);
      const w=.16,shift=(p,s)=>[p[0]-uz*s,p[1],p[2]+ux*s];
      b.quad(shift(p,-w),shift(p,w),shift(q,w*.7),shift(q,-w*.7),0x779f41);
      b.quad(shift(q,-w*.7),shift(q,w*.7),r,r,0x86aa4e);
    }
  }
}
function furniture(b,f,ground){
  const [x,z]=f.p,y=ground(x,z),angle=f.angle??0,F=frame(x,z,angle);
  if(f.kind==='bench'){
    for(const u of [-.72,.72]){
      b.box(F(u,y+.23,0),[.12,.48,.48],0x475456,angle);
      b.box(F(u,y+.67,-.23),[.09,.64,.09],0x475456,angle);
    }
    for(let i=0;i<3;i++)b.box(F(0,y+.48,(i-1)*.16),[1.9,.085,.13],WOOD,angle);
    for(let i=0;i<2;i++)b.box(F(0,y+.76+i*.17,-.25),[1.9,.13,.07],WOOD,angle);
  }else{
    b.beam(F(0,y+.04,0),F(0,y+.88,0),.28,0x466c57,'round');
    b.beam(F(0,y+.87,0),F(0,y+.97,0),.31,0x314c40,'round');
  }
}
function timber(b,f,ground,tops){
  const path=pathSampler(f.line);
  function point(p,y){return [p[0],y,p[1]];}
  for(let i=0;i<path.lengths.length-1;i++){
    const start=path.lengths[i],end=path.lengths[i+1];
    for(let k=0;k<3;k++){
      // Shared edge samples close the wedge at each bend. Small joints remain
      // between boards, including where the trail changes direction.
      const l=start+(end-start)*k/3+.006,r=start+(end-start)*(k+1)/3-.006;
      if(r<=l)continue;
      const corners=[path.edge(l,-1.075),path.edge(r,-1.075),path.edge(r,1.075),path.edge(l,1.075)];
      const y=Math.max(...corners.map(p=>ground(...p)))+.23;
      const top=upQuad(corners.map(p=>point(p,y))),
        bottom=top.map(([x,h,z])=>[x,Math.min(h-.10,ground(x,z)+.06),z]);
      tops.push(top);
      b.quad(...top,k===1?0xa77549:WOOD);
      for(let j=0;j<4;j++)b.quad(top[j],top[(j+1)%4],bottom[(j+1)%4],bottom[j],WOOD);
    }
    if(i%3===0)for(const side of [-.87,.87]){
      const p=path.edge((start+end)/2,side),y=ground(...p);
      b.beam([p[0],y-.15,p[1]],[p[0],y+.17,p[1]],.10,0x745334);
    }
  }
}
function paving(b,f,ground){
  const path=pathSampler(f.line),junction=path.lengths[1];
  function patch(l,r,a,c,height,color){
    if(r<=l)return;
    const ps=[path.edge(l,a),path.edge(r,a),path.edge(r,c),path.edge(l,c)];
    b.quad(...upQuad(ps.map(([x,z])=>[x,ground(x,z)+height,z])),color);
  }
  // A narrow stone curb and staggered paving stones over the mapped road.
  // The junction stays unpainted so the intersecting path remains open.
  for(const [start,end] of [[2,junction-1.6],[junction+1.6,path.length-.8]]){
    for(let l=start,row=0;l<end;l+=.55,row++){
      const r=Math.min(end,l+.55);
      patch(l,r,-1,1,.105,0x827968);
      patch(l+.012,r-.012,-1,-.81,.135,STONE);
      patch(l+.012,r-.012,.81,1,.135,STONE);
      const cuts=row%2?[-.79,-.27,.27,.79]:[-.79,0,.79];
      for(let j=1;j<cuts.length;j++)
        patch(l+.018,r-.018,cuts[j-1]+.015,cuts[j]-.015,.13,
          [0xc0b29a,0xb4a68e,0xbcae96][(row+j)%3]);
    }
  }
}
function stone(b,f,ground){
  const [a,c]=f.ends,dx=c[0]-a[0],dz=c[1]-a[1],len=hypot(a,c);
  if(!len)return;
  const angle=Math.atan2(dx,dz),n=Math.ceil(len/.65);
  for(let i=0;i<n;i++){
    const p=lerp(a,c,(i+.5)/n),F=frame(...p,angle);
    for(const side of [-1,1]){
      const q=F(side*(f.width??1.2),0,0),y=ground(q[0],q[2]);
      b.box([q[0],y+.04,q[2]],[.34,.35,len/n*.94],i%2?STONE:0xb9ad97,angle);
    }
  }
}
function platform(b,f,ground){
  const [x,z]=f.p,F=frame(x,z),points=[[-1.7,-1.7],[-1.7,1.7],[1.7,-1.7],[1.7,1.7]];
  const y=Math.max(ground(x,z),...points.map(([a,c])=>ground(x+a,z+c)))+.32;
  for(const [a,c] of points)b.beam(F(a,ground(x+a,z+c)-.25,c),F(a,y,c),.14,0x725235);
  for(let i=0;i<13;i++)b.box(F(0,y,(i-6)*.27),[3.6,.13,.25],i%3?WOOD:0xa9774b);
  // Open approach on the south side.
  for(const a of [-1.65,1.65]){
    for(const c of [-1.6,0,1.6])b.beam(F(a,y,c),F(a,y+1,c),.065,WOOD);
    b.beam(F(a,y+.95,-1.6),F(a,y+.95,1.6),.06,WOOD);
  }
  b.box(F(0,y+.5,-1.2),[2.2,.12,.42],WOOD);
  for(const a of [-.8,.8])b.box(F(a,y+.25,-1.2),[.12,.5,.3],STONE);
}
function gate(b,f,ground){
  const [x,z]=f.p,F=frame(x,z,f.angle),y=ground(x,z);
  for(const a of [-2.05,2.05]){
    const p=F(a,0,0),base=ground(p[0],p[2]);
    b.box(F(a,base+.22,0),[.63,.65,.63],STONE,f.angle);
    b.beam(F(a,base+.43,0),F(a,y+3.4,0),.17,RED);
  }
  b.box(F(0,y+3.06,0),[4.6,.54,.31],RED,f.angle);
  // Compact tiled cap, scaled to the gateway.
  const small=(a,h,c)=>F(a*.83,h,c*.45);
  roof(b,small,y+3.34,2.9,1.45,TILE);
}
function sign(b,f,ground){
  const [x,z]=f.p,F=frame(x,z,f.angle??0),y=ground(x,z);
  for(const a of [-.55,.55])b.beam(F(a,y-.12,0),F(a,y+1.65,0),.07,WOOD);
  b.box(F(0,y+1.52,0),[1.65,.65,.14],0x68492e,f.angle??0);
}
function railing(b,f,ground){
  const [a,c]=f.ends;
  if(f.out){
    // Granite kerb along the lake edge of the paved path.
    const o=f.out,k=(p,v,h)=>[p[0]+o[0]*v,ground(p[0]+o[0]*v,p[1]+o[1]*v)+h,p[1]+o[1]*v];
    b.quad(...upQuad([k(a,-.12,.07),k(c,-.12,.07),k(c,.24,.07),k(a,.24,.07)]),0xb3ab99);
    b.quad(k(a,.24,.07),k(c,.24,.07),k(c,.24,-.12),k(a,.24,-.12),0x938c7d);
  }
  const p=[a[0],ground(...a)+.06,a[1]],q=[c[0],ground(...c)+.06,c[1]];
  const up=(v,h)=>[v[0],v[1]+h,v[2]];
  for(const v of (f.joinStart?[q]:[p,q])){
    b.beam(up(v,-.12),up(v,.12),.13,STONE,'round');
    b.beam(v,up(v,1.05),.06,0x655342,'round');
  }
  for(const h of [.47,1.02])b.beam(up(p,h),up(q,h),.045,0x785d42,'round');
}
function reflection(b,f){
  const poly=f.polygon,box=bounds(poly),y=15.625;
  // Short, quiet glints lie on the lake surface, clipped to its mapped outline.
  for(let i=0;i<125;i++){
    const rand=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
    const x=box[0]+rand(i*3+1)*(box[2]-box[0]),z=box[1]+rand(i*3+2)*(box[3]-box[1]);
    const length=.8+rand(i*3+3)*3.5,w=.025+rand(i+80)*.045;
    const q=[[x-length/2,z],[x+length/2,z],[x+length/2,z+w],[x-length/2,z+w]];
    if(q.every(p=>inside(p,poly)))
      b.quad(...q.map(([u,v])=>[u,y,v]),i%3?0x5a9da9:0x70abb0);
  }
}

// Static low-poly park visitors (推估). Local +z faces the way they look.
const SKIN=0xd9ab86,CLOTHES=[[0x3f6f9e,0x2f3438],[0xb9533f,0x4a4a52],[0x6f8f5a,0x3a3b33],[0xd8c79a,0x50483c]];
function standing(b,F,y,k){
  const [shirt,pants]=CLOTHES[k%CLOTHES.length];
  for(const s of [-.1,.1])b.beam(F(s,y,0),F(s,y+.86,0),.075,pants,'round');
  b.box(F(0,y+1.16,0),[.38,.6,.22],shirt);
  b.beam(F(-.21,y+1.42,0),F(-.17,y+1.12,.28),.05,shirt,'round');
  b.beam(F(.21,y+1.42,0),F(.17,y+1.12,.28),.05,shirt,'round');
  b.shape('leaf',F(0,y+1.6,0),[.12,.13,.12],SKIN);
  b.box(F(0,y+1.72,0),[.3,.05,.3],k%2?0xe7dcc0:0x34464f);
}
function angler(b,f,ground){
  const [x,z]=f.p,y=ground(x,z),F=frame(x,z,f.angle);
  standing(b,F,y,f.seed??0);
  // Rod out over the water and a slack line down to the surface.
  const tip=F(0,y+2.7,3.4);
  b.beam(F(0,y+1.12,.34),tip,.018,0x2e2a24,'round');
  b.beam(tip,F(0,15.62,4.1),.006,0xd8d8d0,'round');
  b.box(F(.45,y+.17,.1),[.3,.34,.3],0x3d6f86);
}
function sitter(b,f,ground){
  const [x,z]=f.p,y=ground(x,z),F=frame(x,z,f.angle??0),k=Math.round(Math.abs(x+z))%4;
  const [shirt,pants]=CLOTHES[k];
  b.box(F(0,y+.82,-.08),[.38,.56,.22],shirt);
  for(const s of [-.1,.1]){
    b.beam(F(s,y+.55,-.05),F(s,y+.55,.36),.075,pants,'round');
    b.beam(F(s,y+.55,.36),F(s,y+.02,.42),.065,pants,'round');
  }
  b.beam(F(-.21,y+1.02,-.06),F(-.18,y+.66,.2),.05,shirt,'round');
  b.beam(F(.21,y+1.02,-.06),F(.18,y+.66,.2),.05,shirt,'round');
  b.shape('leaf',F(0,y+1.25,-.06),[.12,.13,.12],SKIN);
}
// Stone steps on the climbing trail mouth, with a timber handrail.
function trailSteps(b,f,ground,tops){
  const path=pathSampler(f.line),w=Math.min(1,(f.width??1)-.15);
  let prev=null;
  for(let d=0;d+.5<=path.length;d+=.6){
    const c=[path.edge(d,-w),path.edge(d+.5,-w),path.edge(d+.5,w),path.edge(d,w)];
    const y=Math.max(...c.map(p=>ground(...p)))+.05;
    const top=upQuad(c.map(([x,z])=>[x,y,z]));
    tops.push(top);
    b.quad(...top,(Math.round(d/.6))%2?0xa49d8e:0x988f80);
    const lo=Math.min(prev??y,...c.map(p=>ground(...p)))-.05;
    const fr=[c[0],c[3]];
    b.quad([fr[0][0],lo,fr[0][1]],[fr[1][0],lo,fr[1][1]],[fr[1][0],y,fr[1][1]],[fr[0][0],y,fr[0][1]],0x7f786b);
    prev=y;
  }
  const posts=[];
  for(let d=0;d<=path.length;d+=2.4){
    const p=path.edge(d,w+.32),y=ground(...p);
    b.beam([p[0],y-.1,p[1]],[p[0],y+.95,p[1]],.06,0x6e4e31);posts.push([p[0],y,p[1]]);
  }
  for(let i=1;i<posts.length;i++){
    const a=posts[i-1],c=posts[i];
    b.beam([a[0],a[1]+.92,a[2]],[c[0],c[1]+.92,c[2]],.045,0x8a6440);
    b.beam([a[0],a[1]+.5,a[2]],[c[0],c[1]+.5,c[2]],.035,0x7a5636);
  }
}
export function trailRailPosts(f){
  const path=pathSampler(f.line),w=Math.min(1,(f.width??1)-.15),out=[];
  for(let d=0;d<=path.length;d+=2.4)out.push(path.edge(d,w+.32));
  return out;
}
// Lanterns on every fourth baluster pair; they register as dusk lamps.
export function bridgeLanterns(f,ground){
  const [a,c]=f.ends,dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz),out=[];
  const deck=t=>ground(...a)*(1-t)+ground(...c)*t+.14+5.2*Math.sin(Math.PI*t);
  for(const side of [-1,1])for(let i=2;i<32;i+=6){
    const t=i/32,s=side*1.39;
    const p=[a[0]+dx*t-dz/len*s,a[1]+dz*t+dx/len*s],y=deck(t);
    out.push({head:[p[0],y+1.12,p[1]],ground:[p[0],y,p[1]],radius:1.8});
  }
  return out;
}
function signFace(T,f,ground){
  if(typeof document==='undefined'||!T.CanvasTexture)return null;
  const isGate=f.kind==='gate',width=isGate?4.15:1.55,height=isGate?.50:.55;
  const canvas=document.createElement('canvas');
  canvas.width=isGate?1024:512;canvas.height=isGate?124:182;
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  ctx.fillStyle='#65472e';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#fff1cc';ctx.textAlign='center';ctx.textBaseline='middle';
  const label=isGate?'白鷺鷥山親山步道':f.label;
  let size=isGate?96:92;
  ctx.font='bold '+size+'px sans-serif';
  while(ctx.measureText(label).width>canvas.width-36&&size>20){
    size--;ctx.font='bold '+size+'px sans-serif';
  }
  ctx.fillText(label,canvas.width/2,canvas.height/2);
  const tex=new T.CanvasTexture(canvas);
  if(T.SRGBColorSpace)tex.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));
  const [x,z]=f.p,a=f.angle??0,F=frame(x,z,a),y=ground(x,z);
  mesh.position.set(...F(0,y+(isGate?3.07:1.52),isGate?.175:.078));
  mesh.rotation.y=a;
  return mesh;
}

export function parkLayer(){
  let contextRef=null,tiles=null;
  function regions(context){
    if(contextRef===context)return tiles;
    contextRef=context;
    if(context.parkPlan){tiles=context.parkPlan;context.parkPlan=null;return tiles;}
    const groups=new Map();
    for(const f of parkFeatures(context.data)){
      const key=f.kind==='reflection'?'lake-water':
        Math.floor(f.p[0]/100)+','+Math.floor(f.p[1]/100);
      if(!groups.has(key))groups.set(key,{key,features:[]});
      groups.get(key).features.push(f);
    }
    tiles=[...groups.values()].map(tile=>{
      const all=tile.features.map(featureBounds);
      tile.bounds=all.reduce(([l,t,r,b],v)=>[Math.min(l,v[0]),Math.min(t,v[1]),Math.max(r,v[2]),Math.max(b,v[3])],
        [Infinity,Infinity,-Infinity,-Infinity]);
      return tile;
    });
    const cover=groundCover(context.data);
    const coverTiles=new Map();
    for(const o of cover){
      const key='cover:'+Math.floor(o.p[0]/250)+','+Math.floor(o.p[1]/250);
      if(!coverTiles.has(key))coverTiles.set(key,[]);
      coverTiles.get(key).push(o);
    }
    for(const [key,cover] of coverTiles)tiles.push({key,cover,bounds:bounds(cover.map(o=>o.p))});
    return tiles;
  }
  return {
    id:'park',region:regions,minDist:0,maxDist:600,
    build(context,tile){
      const {THREE:T,ground}=context;
      if(tile.cover)return groundCoverMeshes(T,ground,tile.cover);
      const b=makeBatch(T),group=new T.Group(),tops=[];
      for(const f of tile.features){
        switch(f.kind){
          case 'bridge':bridgeDetail(b,f,ground);break;
          case 'pavilion':pavilion(b,f,ground);break;
          case 'willow':willow(b,f,ground);break;
          case 'reflection':reflection(b,f);break;
          case 'bridgeReflection':
            for(const {points,color} of bridgeReflectionQuads(f))b.quad(...points,color);
            break;
          case 'paving':paving(b,f,ground);break;
          case 'rail':railing(b,f,ground);break;
          case 'boardwalk':timber(b,f,ground,tops);break;
          case 'stone':stone(b,f,ground);break;
          case 'rest':platform(b,f,ground);break;
          case 'gate':gate(b,f,ground);break;
          case 'sign':sign(b,f,ground);break;
          case 'bench':case 'bin':furniture(b,f,ground);break;
          case 'angler':angler(b,f,ground);break;
          case 'sitter':sitter(b,f,ground);break;
          case 'trailSteps':trailSteps(b,f,ground,tops);break;
        }
        if(f.kind==='sign'||f.kind==='gate'){
          const face=signFace(T,f,ground);
          if(face)group.add(face);
        }
      }
      const lamps=parkLampSpots(tile.features).map(([x,z])=>{
        const y=ground(x,z);
        b.beam([x,y,z],[x,y+3.1,z],.06,0x3a4448);
        b.box([x,y+3.2,z],[.36,.2,.36],0xfff0c8);
        return {head:[x,y+3.2,z],ground:[x,y,z],radius:2.9};
      });
      for(const f of tile.features)if(f.kind==='bridge')lamps.push(...bridgeLanterns(f,ground));
      if(lamps.length)group.userData.unregisterLamps=registerLamps(context,lamps);
      const mesh=b.finish();if(mesh)group.add(mesh);
      walkSurface.register?.(context,group,tops);
      group.name='Park details '+tile.key;
      return group;
    },
    dispose(group){
      group.userData.unregisterTreads?.();
      group.userData.unregisterLamps?.();
      if(group.userData.dispose){group.userData.dispose();return;}
      group.traverse(o=>{
        if(!o.isMesh)return;
        o.geometry.dispose();
        if(o.material.map)o.material.map.dispose();
        o.material.dispose();
      });
    }
  };
}

// Read-only park furniture list (world metres) for journey obstacle avoidance.
export function parkObstacles(data){
  const radius={bench:.8,bin:.3,sign:.3};
  return parkFeatures(data).filter(f=>radius[f.kind]).map(f=>({x:f.p[0],z:f.p[1],r:radius[f.kind],kind:f.kind}));
}

// Read-only footprints (world metres) of park structures parkObstacles leaves out: bridge handrail,
// lake railings, pavilion posts and benches, gate piers, willow trunks, rest-deck posts and rails,
// stone steps, sign posts and the dusk path-lamp posts. Same placement as the builders above.
export function parkExtraObstacles(data,features=parkFeatures(data)){
  const out=[],add=(x,z,r,kind)=>out.push({x,z,r,kind});
  const chain=(a,b,r,kind,step=.45)=>{
    const n=Math.max(1,Math.ceil(hypot(a,b)/step));
    for(let i=0;i<=n;i++)add(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,r,kind);
  };
  for(const f of features){
    const [x,z]=f.p,F=frame(x,z,f.angle??0),at=(a,b)=>{const q=F(a,0,b);return [q[0],q[2]];};
    switch(f.kind){
      case 'bridge':{
        const [a,c]=f.ends,dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz)||1;
        for(const side of [-1,1]){
          const s=side*1.39,p=t=>[a[0]+dx*t-dz/len*s,a[1]+dz*t+dx/len*s];
          chain(p(0),p(1),.07,'bridge_rail');
        }
        break;}
      case 'rail':
        chain(f.ends[0],f.ends[1],.07,'lake_rail');
        for(const v of f.ends)add(v[0],v[1],.13,'lake_rail_post');
        break;
      case 'pavilion':{
        const G=frame(x,z,.12),g=(u,v)=>{const q=G(u,0,v);return [q[0],q[2]];};
        for(const u of [-1.95,1.95])for(const v of [-1.95,1.95])add(...g(u,v),.25,'pavilion_post');
        for(const u of [-1.8,1.8])for(const v of [-1.5,-.75,0,.75,1.5])add(...g(u,v),.27,'pavilion_bench');
        break;}
      case 'willow':add(x,z,.4,'willow');break;
      case 'gate':for(const a of [-2.05,2.05])add(...at(a,0),.45,'gate_pier');break;
      case 'rest':
        for(const a of [-1.7,1.7])for(const c of [-1.7,1.7])add(x+a,z+c,.14,'rest_post');
        for(const a of [-1.65,1.65])chain([x+a,z-1.6],[x+a,z+1.6],.07,'rest_rail');
        for(const a of [-.8,0,.8])add(x+a,z-1.2,.3,'rest_bench');
        break;
      case 'stone':{
        const [a,c]=f.ends,len=hypot(a,c),n=Math.ceil(len/.65),angle=Math.atan2(c[0]-a[0],c[1]-a[1]);
        for(let i=0;i<n;i++){
          const p=lerp(a,c,(i+.5)/n),H=frame(...p,angle);
          for(const side of [-1,1]){const q=H(side*(f.width??1.2),0,0);add(q[0],q[2],.2,'stone_step');}
        }
        break;}
      case 'sign':for(const a of [-.8,-.4,0,.4,.8])add(...at(a,0),.2,'sign_board');break;
      case 'angler':add(x,z,.3,'angler');break;
      case 'trailSteps':{
        const posts=trailRailPosts(f);
        for(let i=1;i<posts.length;i++)chain(posts[i-1],posts[i],.07,'trail_rail');
        break;}

    }
  }
  for(const [x,z] of parkLampSpots(features))add(x,z,.1,'park_lamp');
  return out;
}
