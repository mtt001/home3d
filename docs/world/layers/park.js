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
  if(bridge)add('bridge',lerp(...bridge.p,.5),{ends:bridge.p,confidence:'OSM',source:bridge.id});
  const pavilion=landNear(LAKE_SHELTER,3.1);
  if(pavilion)add('pavilion',pavilion,{source:'osm:node/4847307891'});
  const lake=data.water.find(w=>w.n==='大湖');
  if(lake){
    add('reflection',lerp(...lake.p.slice(0,2),.5),{polygon:lake.p,source:lake.id});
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
      for(let d=0;d+2.4<=lengths.at(-1)&&rails<80;d+=2.4){
        const a=at(d),b=at(d+2.4),p=lerp(a,b,.5),q=nearest(p,shore);
        if(!q||q.d<2||q.d>10)continue;
        const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
        const side=Math.sign((-dz*(q.p[0]-p[0])+dx*(q.p[1]-p[1]))||1);
        const edge=v=>[v[0]-dz/len*side*(road.w/2-.12),v[1]+dx/len*side*(road.w/2-.12)];
        const ends=[edge(a),edge(b)],mid=lerp(...ends,.5);
        if(inside(mid,lake.p)||data.buildings.some(o=>polygonNear(mid,o.p,.5)))continue;
        if(roads.some(s=>s.r.id!==road.id&&project(mid,s.a,s.b).d<s.r.w/2+.4))continue;
        add('rail',mid,{ends,source:road.id});rails++;
      }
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
  if(trails.length){
    const gate=nearest(TRAIL_INFO,trails);
    if(gate&&gate.d<20){
      // A gateway straddles the trail without blocking its walking width.
      add('gate',gate.p,{angle:Math.atan2(gate.b[0]-gate.a[0],gate.b[1]-gate.a[1]),source:'OSM information near trail entrance'});
      const sign=[3,-3,5,-5,7,-7].map(d=>offset(gate,d)).find(p=>clear(p,.35));
      const signPoint=sign??landNear([gate.p[0]+8,gate.p[1]],.5);
      if(signPoint)add('sign',signPoint,{angle:Math.atan2(gate.b[0]-gate.a[0],gate.b[1]-gate.a[1]),label:'白鷺鷥山親山步道'});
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
function timber(b,f,ground){
  const line=f.line;
  for(let i=1;i<line.length;i++){
    const a=line[i-1],c=line[i],len=hypot(a,c);
    if(!len)continue;
    const angle=Math.atan2(c[0]-a[0],c[1]-a[1]),p=lerp(a,c,.5),F=frame(...p,angle);
    const y=Math.max(ground(...a),ground(...c),ground(...p))+.23;
    for(let k=0;k<3;k++)
      b.box(F(0,y,(k-1)*len/3),[2.15,.10,len/3-.018],k===1?0xa77549:WOOD,angle);
    if(i%3===0)for(const s of [-.87,.87]){
      const foot=F(s,0,0),bottom=ground(foot[0],foot[2])-.15;
      b.beam(F(s,bottom,0),F(s,y-.04,0),.10,0x745334);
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
  const p=[a[0],ground(...a)+.06,a[1]],q=[c[0],ground(...c)+.06,c[1]];
  const up=(v,h)=>[v[0],v[1]+h,v[2]];
  for(const v of [p,q]){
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
function signFace(T,f,ground){
  if(typeof document==='undefined'||!T.CanvasTexture)return null;
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  ctx.fillStyle='#65472e';ctx.fillRect(0,0,512,160);
  ctx.fillStyle='#fff1cc';ctx.textAlign='center';ctx.textBaseline='middle';
  const label=f.kind==='gate'?'白鷺鷥山親山步道':f.label;
  ctx.font='bold 47px sans-serif';ctx.fillText(label,256,59,480);
  ctx.font='25px sans-serif';ctx.fillText('步道位置・推估',256,119,460);
  const tex=new T.CanvasTexture(canvas);
  if(T.SRGBColorSpace)tex.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(f.kind==='gate'?3.5:1.55,f.kind==='gate'?.49:.55),
    new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));
  const [x,z]=f.p,a=f.angle??0,F=frame(x,z,a),y=ground(x,z);
  mesh.position.set(...F(0,y+(f.kind==='gate'?3.07:1.52),f.kind==='gate'?.175:.078));
  mesh.rotation.y=a;
  return mesh;
}

export function parkLayer(){
  let contextRef=null,tiles=null;
  function regions(context){
    if(contextRef===context)return tiles;
    contextRef=context;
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
    return tiles;
  }
  return {
    id:'park',region:regions,minDist:0,maxDist:600,
    build({THREE:T,ground},tile){
      const b=makeBatch(T),group=new T.Group();
      for(const f of tile.features){
        switch(f.kind){
          case 'bridge':bridgeDetail(b,f,ground);break;
          case 'pavilion':pavilion(b,f,ground);break;
          case 'willow':willow(b,f,ground);break;
          case 'reflection':reflection(b,f);break;
          case 'rail':railing(b,f,ground);break;
          case 'boardwalk':timber(b,f,ground);break;
          case 'stone':stone(b,f,ground);break;
          case 'rest':platform(b,f,ground);break;
          case 'gate':gate(b,f,ground);break;
          case 'sign':sign(b,f,ground);break;
          case 'bench':case 'bin':furniture(b,f,ground);break;
        }
        if(f.kind==='sign'||f.kind==='gate'){
          const face=signFace(T,f,ground);
          if(face)group.add(face);
        }
      }
      const mesh=b.finish();if(mesh)group.add(mesh);
      group.name='Park details '+tile.key;
      return group;
    },
    dispose(group){
      group.traverse(o=>{
        if(!o.isMesh)return;
        o.geometry.dispose();
        if(o.material.map)o.material.map.dispose();
        o.material.dispose();
      });
    }
  };
}
