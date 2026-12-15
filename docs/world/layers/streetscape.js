import {buildPavement} from '../../walk3d/pedestrian.js';
import {buildRoadGeometry,emitBeam} from '../../walk3d/road-geometry.js';
import {streamedTile} from './stream.js';

const RADIUS=400;
const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
function nearest(x,z,[a,b],[c,d]){
  const dx=c-a,dz=d-b,t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
  return [Math.hypot(x-a-t*dx,z-b-t*dz),t];
}
function nearSegment(p,a,b,r){return nearest(...p,a,b)[0]<=r;}
function homeData(data,home,radius){
  // Retain original indices so the pavement builder can use the matching road.
  const sidewalks=data.sidewalks.map(sw=>({...sw,spans:sw.spans.filter(([i,a,b])=>{
    const p=sw.p[i],q=sw.p[i+1];
    const mix=t=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
    return nearSegment(home,mix(a),mix(b),radius);
  })})).filter(sw=>sw.spans.length);
  const crosswalks=data.crosswalks.filter(c=>nearSegment(home,...c.p,radius+4));
  return {roads:data.roads,sidewalks,crosswalks};
}

// The same triangles supply the rendered kerbs and the height query. Batch by
// spatial cell to allow Three.js to cull pavement outside the camera frustum.
export function createPavementData(data,ground,home,emit=true){
  const local=homeData(data,home,RADIUS+12),cells=new Map();
  function tri(a,b,c,color){
    if(!emit)return;
    const key=Math.floor((a[0]+b[0]+c[0])/375)+','+Math.floor((a[2]+b[2]+c[2])/375);
    if(!cells.has(key))cells.set(key,{positions:[],colors:[]});
    const cell=cells.get(key);
    cell.positions.push(...a,...b,...c);
    cell.colors.push(color,color,color);
  }
  const batch={tri,quad(a,b,c,d,color){tri(a,b,c,color);tri(a,c,d,color);},finish(){return null;}};
  const height=buildPavement(local,batch,ground,nearest);
  return {cells,height,local};
}

function roadHeight(data,ground,home){
  const surfaces=[],empty={tri(){},quad(){}};
  const roads=data.roads.filter(r=>r.p.slice(1).some((p,i)=>nearSegment(home,r.p[i],p,RADIUS+20)));
  const special=roads.filter(r=>r.br||r.k==='steps'||r.n==='錦帶橋'||r.n==='九曲橋');
  buildRoadGeometry({roads:special},{streets:empty,paths:empty,surfaces,ground,beam(){}});
  const ordinary=roads.filter(r=>!special.includes(r)).flatMap(r=>
    r.p.slice(1).map((p,i)=>({a:r.p[i],b:p,width:r.w})));
  return (x,z)=>{
    let y=ground(x,z),best=Infinity;
    for(const s of surfaces){
      if(x<Math.min(s.a[0],s.b[0])-s.width/2||x>Math.max(s.a[0],s.b[0])+s.width/2||
        z<Math.min(s.a[1],s.b[1])-s.width/2||z>Math.max(s.a[1],s.b[1])+s.width/2)continue;
      const [d,t]=nearest(x,z,s.a,s.b);
      if(d<=s.width/2&&d<best){best=d;y=s.y(t);}
    }
    if(Number.isFinite(best))return y+.009;
    for(const s of ordinary){
      if(x<Math.min(s.a[0],s.b[0])-s.width/2||x>Math.max(s.a[0],s.b[0])+s.width/2||
        z<Math.min(s.a[1],s.b[1])-s.width/2||z>Math.max(s.a[1],s.b[1])+s.width/2)continue;
      const [d]=nearest(x,z,s.a,s.b);
      if(d<=s.width/2&&d<best){best=d;y=ground(x,z)+(s.width<4 ? .065 : .11);}
    }
    return y+(Number.isFinite(best) ? .009 : 0);
  };
}

// Returns fresh [east, elevation, south] triples in world metres, with the
// original route order preserved. Heights use the E1 ground datum, the road
// deck and the exact rendered pavement triangles. Outside the home area the
// original route and ground elevation are retained.
export function createSidewalkPaths(data,ground,home,getSurface){
  let segments=null;
  function sidewalkSegments(){
    if(segments)return segments;
    segments=[];
    for(const sw of homeData(data,home,RADIUS).sidewalks)
      for(const [i,a,b] of sw.spans){
        const p=sw.p[i],q=sw.p[i+1],mix=t=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
        segments.push([mix(a),mix(b),sw.w]);
      }
    return segments;
  }
  return routeIndex=>{
    const route=data.routes[routeIndex];
    if(!route)return null;
    const surface=getSurface();
    let last=null;
    return route.p.map(([x,z],i)=>{
      const p=[x,z],near=distance(p,home)<=RADIUS;
      let q=p;
      // Keep crossings and the two home connectors on their mapped lines.
      const crossing=near&&data.crosswalks.some(c=>nearSegment(p,...c.p,2));
      if(near&&!crossing&&i>0&&i<route.p.length-1){
        let best=Infinity;
        for(const [a,b,width] of sidewalkSegments()){
          const [d,t]=nearest(x,z,a,b);
          if(d>width/2+.15)continue;
          const candidate=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
          // Prefer the same side of the street at adjacent waypoints.
          const score=d+(last?Math.max(0,distance(candidate,last)-distance(p,route.p[i-1])-3)*.7:0);
          if(score<best){best=score;q=candidate;}
        }
      }
      last=q;
      const y=near?surface(...q):ground(...q);
      return [q[0],y,q[1]];
    });
  };
}

function disposeOwned(group){
  const geometries=new Set(),materials=new Set(),textures=new Set();
  group.traverse(obj=>{
    if(!obj.isMesh)return;
    if(obj.isInstancedMesh)obj.dispose();
    geometries.add(obj.geometry);
    for(const mat of Array.isArray(obj.material)?obj.material:[obj.material]){
      materials.add(mat);
      if(mat.map)textures.add(mat.map);
    }
  });
  for(const g of geometries)g.dispose();
  for(const m of materials)m.dispose();
  for(const t of textures)t.dispose();
}

function furnitureTile(context,data,home,surface,buildStreetFurniture){
  const T=context.THREE,group=new T.Group(),within=p=>distance(p,home)<=RADIUS;
  const points=data.details.points.filter(o=>within(o.placement||o.p));
  const derived=data.details.derived.filter(o=>within(o.placement||o.p));
  const lines=data.details.lines.filter(o=>o.p.some(p=>distance(p,home)<=RADIUS));
  const pos=[],rgb=[],palette=new Map();
  function vertex(p,c){
    if(!palette.has(c))palette.set(c,new T.Color(c));
    const color=palette.get(c);pos.push(...p);rgb.push(color.r,color.g,color.b);
  }
  const batch={quad(a,b,c,d,col){for(const p of [a,b,c,a,c,d])vertex(p,col);}};
  function painted(g,color){
    const geo=g.index?g.toNonIndexed():g;
    if(geo!==g)g.dispose();
    const c=new T.Color(color),arr=[];
    for(let i=0;i<geo.attributes.position.count;i++)arr.push(c.r,c.g,c.b);
    geo.setAttribute('color',new T.Float32BufferAttribute(arr,3));return geo;
  }
  buildStreetFurniture({...context.data,details:{points:[...points,...data.details.points.filter(o=>!within(o.placement||o.p)).map(o=>({...o,face:null})),...data.refs],derived,lines}},
    group,painted,context.ground,surface,(a,b,w,h,c)=>emitBeam(batch,a,b,w,h,c),nearest);
  if(pos.length){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.computeVertexNormals();
    group.add(new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));
  }
  return group;
}

export function streetscapeLayer(context,buildStreetFurniture){
  const home=context.transform.anchor;
  let pavement=null,road=null;
  const ensureSurface=()=>{
    if(!pavement)pavement=createPavementData(context.data,context.ground,home,false);
    if(!road)road=roadHeight(context.data,context.ground,home);
    return (x,z)=>Math.max(road(x,z),pavement.height(x,z)+.009);
  };
  context.sidewalkPath=createSidewalkPaths(context.data,context.ground,home,ensureSurface);
  const bounds=[home[0],home[1],home[0],home[1]];
  return {
    id:'streetscape',region:bounds,minDist:0,maxDist:RADIUS,
    build(c){
      const T=c.THREE,group=new T.Group(),p=createPavementData(c.data,c.ground,home);
      pavement=p;
      if(!road)road=roadHeight(c.data,c.ground,home);
      const surface=ensureSurface();
      const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,
        polygonOffset:true,polygonOffsetFactor:-1.2,polygonOffsetUnits:-5});
      group.userData.pavementMaterial=mat;
      const palette=new Map();
      for(const cell of p.cells.values()){
        const colors=[];
        for(const col of cell.colors){
          if(!palette.has(col))palette.set(col,new T.Color(col));
          const v=palette.get(col);colors.push(v.r,v.g,v.b);
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(cell.positions,3));
        g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
        group.add(new T.Mesh(g,mat));
      }
      p.cells.clear(); // GPU attributes now own the rendered vertex data.
      const leases=[];
      for(const tile of c.data.stream.tiles){
        const [l,t,r,b]=tile.bounds;
        if(Math.hypot(Math.max(l-home[0],0,home[0]-r),Math.max(t-home[1],0,home[1]-b))>RADIUS)continue;
        const part=streamedTile(c,tile,data=>furnitureTile(c,data,home,surface,buildStreetFurniture),disposeOwned);
        group.add(part);leases.push(part);
      }
      group.userData.leases=leases;
      return group;
    },
    dispose(group){
      for(const part of group.userData.leases)part.release();
      // Streamed groups own their own geometry. Pavement cells share a material.
      for(const child of group.children)if(child.isMesh)child.geometry.dispose();
      group.userData.pavementMaterial.dispose();
      pavement=null;road=null;
    }
  };
}
