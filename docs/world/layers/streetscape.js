import {emitBeam} from '../../walk3d/road-geometry.js';
import {prepareJourneyRoutes,createJourneyGround} from '../journey_route.js';
import {streamedTile} from './stream.js';
import {pavementLayer,trimOverlaps} from './pavement.js';
import {registerLamps} from './dusk.js';
import {lumpy} from './vegetation.js';

const RADIUS=400, TILE=250;
const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
function nearest(x,z,[a,b],[c,d]){
  const dx=c-a,dz=d-b,t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
  return [Math.hypot(x-a-t*dx,z-b-t*dz),t];
}
function near(p,a,b,r){
  return p[0]>=Math.min(a[0],b[0])-r&&p[0]<=Math.max(a[0],b[0])+r&&
    p[1]>=Math.min(a[1],b[1])-r&&p[1]<=Math.max(a[1],b[1])+r&&nearest(...p,a,b)[0]<=r;
}
function touches(p,poly,r){
  if(poly.some((a,i)=>near(p,a,poly[(i+1)%poly.length],r)))return true;
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[i],[c,d]=poly[j];
    if((b>p[1])!==(d>p[1])&&p[0]<(c-a)*(p[1]-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}

// Shared journey paths are expensive to repair, so compute them on first use.
// prepared() may hand over routes already repaired from the same data (the walk plans them in a worker).
export function createSidewalkPaths(data,ground,prepared=()=>null){
  let routes=null,floor=null;
  return index=>{
    if(!Number.isInteger(index)||!data.routes[index])return null;
    if(!routes)routes=prepared()??prepareJourneyRoutes(data);
    if(!floor)floor=createJourneyGround(data,ground);
    return routes[index].p.map(([x,z])=>[x,floor(x,z),z]);
  };
}

// Place a small number of trees on the curb side of mapped sidewalks.
// Reject junctions, crossings, buildings, water and the route corridor.
export function streetTreeCandidates(data,home,contact){
  const roads=new Map(data.roads.map(r=>[r.id,r]));
  const roadSegments=data.roads.flatMap(r=>r.p.slice(1).map((b,i)=>({id:r.id,a:r.p[i],b,r:r.w/2+4})));
  const routeSegments=data.routes.flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b]));
  const candidates=[];
  for(const sw of data.sidewalks){
    const road=roads.get(sw.road_id);
    if(!road||road.br||road.k==='steps'||sw.w<1.8)continue;
    let travelled=0,next=12;
    for(let i=0;i<sw.p.length-1;i++){
      const a=sw.p[i],b=sw.p[i+1],len=distance(a,b);
      if(!len)continue;
      for(const [j,start,end] of sw.spans){
        if(j!==i)continue;
        while(next<travelled+end*len){
          const t=(next-travelled)/len;
          next+=24;
          if(t<start+4/len||t>end-4/len)continue;
          const center=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
          const ra=road.p[i],rb=road.p[i+1];
          if(!ra||!rb)continue;
          const rx=ra[0]+(rb[0]-ra[0])*t,rz=ra[1]+(rb[1]-ra[1])*t;
          const dx=rx-center[0],dz=rz-center[1],l=Math.hypot(dx,dz);
          if(!l)continue;
          const p=[center[0]+dx/l*sw.w*.35,center[1]+dz/l*sw.w*.35];
          if(distance(p,home)>RADIUS-5)continue;
          const mx=((p[0]%TILE)+TILE)%TILE,mz=((p[1]%TILE)+TILE)%TILE;
          if(Math.min(mx,mz,TILE-mx,TILE-mz)<6)continue;
          if(roadSegments.some(s=>s.id!==sw.road_id&&near(p,s.a,s.b,s.r)))continue;
          if(data.crosswalks.some(c=>near(p,...c.p,8)))continue;
          if(routeSegments.some(([a,b])=>near(p,a,b,1.65)))continue;
          if(data.buildings.some(b=>touches(p,b.p,3)))continue;
          if(data.water.some(w=>touches(p,w.p,2)))continue;
          if(candidates.some(c=>distance(c,p)<14))continue;
          const scale=.82+((Math.abs(Math.floor(p[0]*13+p[1]*7))%17)/100);
          candidates.push([p[0],p[1],contact(...p)-.01,scale]);
        }
      }
      travelled+=len;
    }
  }
  return candidates.sort((a,b)=>distance(a,home)-distance(b,home)).slice(0,48);
}

// Journey ground includes a 12.5 cm walking allowance on bare terrain. Place
// street furniture at the actual surface instead, retaining deck/sidewalk height.
export function createStreetContact(data,ground){
  const floor=createJourneyGround(data,ground);
  const roads=data.roads.flatMap(r=>r.p.slice(1).map((b,i)=>({a:r.p[i],b,w:r.w})));
  return (x,z)=>{
    const base=ground(x,z),height=floor(x,z);
    if(height>base+.125001)return height-.009;
    const p=[x,z];
    let width=Infinity,best=Infinity;
    for(const r of roads){
      if(!near(p,r.a,r.b,r.w/2))continue;
      const d=nearest(x,z,r.a,r.b)[0];
      if(d<best){best=d;width=r.w;}
    }
    return base+(Number.isFinite(width)?(width<4 ? .065 : .11):0);
  };
}
function disposeOwned(group){
  group.userData.unregisterLamps?.();
  const geometries=new Set(),materials=new Set(),textures=new Set();
  group.traverse(obj=>{
    if(!obj.isMesh)return;
    if(obj.isInstancedMesh)obj.dispose();
    if(obj.userData.sharedStreetTree)return;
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

export function clearStreetTrees(trees,tile){
  const obstacles=[...tile.details.points,...tile.details.derived].map(o=>o.placement||o.p);
  return trees.filter(t=>!obstacles.some(p=>distance(p,t)<5)&&
    !tile.trees.some(p=>distance(p,t)<5));
}

function furnitureTile(context,data,home,surface,buildStreetFurniture,trees,treeResources){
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
  // Lamp heads sit 1.45 m out along the arm (see street_lamp prototype). The
  // sky layer draws their dusk glow and ground pools in two shared draws.
  const heads=derived.filter(o=>o.class==='street_lamp'&&o.face).map(o=>{
    const [x,z]=o.placement||o.p,y=surface(x,z),[fx,fz]=o.face;
    return {head:[x+fx*1.45,y+5.85,z+fz*1.45],ground:[x+fx*1.45,y,z+fz*1.45],radius:3.8};
  });
  if(heads.length)group.userData.unregisterLamps=registerLamps(context,heads);
  if(treeResources&&trees.length){
    // Keep clearance around all mapped furniture and storefronts. Candidates
    // near a stream boundary are excluded before this tile is loaded.
    const valid=clearStreetTrees(trees,data);
    if(valid.length){
      const mesh=new T.InstancedMesh(treeResources.geometry,treeResources.material,valid.length);
      mesh.userData.sharedStreetTree=true;
      valid.forEach(([x,z,y,scale],i)=>{
        const m=new T.Matrix4().makeRotationY((x+z)*1.7)
          .scale(new T.Vector3(scale,scale,scale)).setPosition(x,y,z);
        mesh.setMatrixAt(i,m);
      });
      mesh.computeBoundingSphere();group.add(mesh);
    }
  }
  return group;
}

function makeTreeResources(T){
  const pieces=[
    [new T.CylinderGeometry(.13,.21,3.7,6).translate(0,1.75,0),0x77543a],
    // Uneven crowns, like the far trees'; no extra triangles or draw calls.
    [lumpy(new T.IcosahedronGeometry(1.65,0).scale(1,1.05,1).translate(0,4.5,0),.24,.8),0x528444],
    [lumpy(new T.IcosahedronGeometry(1.15,0).rotateY(.7).translate(.85,4.1,.25),.28,.8),0x67974d]
  ];
  const pos=[],rgb=[];
  for(const [piece,[shape,color]] of pieces.entries()){
    const g=shape.index?shape.toNonIndexed():shape,c=new T.Color(color),a=g.attributes.position;
    for(let i=0;i<a.count;i++){
      // Crowns darken underneath.
      const k=piece?.58+.42*Math.max(0,Math.min(1,(a.getY(i)-3)/2.8)):1;
      pos.push(a.getX(i),a.getY(i),a.getZ(i));rgb.push(c.r*k,c.g*k,c.b*k);
    }
    if(g!==shape)g.dispose();
    shape.dispose();
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geometry.computeVertexNormals();
  const material=new T.MeshLambertMaterial({vertexColors:true});
  return {geometry,material,dispose(){geometry.dispose();material.dispose();}};
}

export function streetscapeLayer(context,buildStreetFurniture){
  const home=context.transform.anchor,bounds=[home[0],home[1],home[0],home[1]];
  context.sidewalkPath=createSidewalkPaths(context.data,context.ground,()=>context.journeyRoutes);
  const crossings=context.data.crosswalks.filter(c=>near(home,...c.p,RADIUS));
  context.streetscapeCrossings=new Set(crossings.map(c=>c.id));
  const pavement=pavementLayer();
  return {
    id:'streetscape',region:bounds,minDist:0,maxDist:RADIUS,
    build(c){
      const group=new c.THREE.Group(),contact=createStreetContact(c.data,c.ground);
      // One shared-material mesh for the near-home zebra markings.
      const zebra=pavement.build(c,{sidewalks:[],crosswalks:trimOverlaps(c.data.crosswalks).filter((bars,i)=>bars&&context.streetscapeCrossings.has(c.data.crosswalks[i].id))});
      if(zebra)group.add(zebra);
      group.userData.zebra=zebra;
      const candidates=streetTreeCandidates(c.data,home,contact);
      const trees=candidates.length?makeTreeResources(c.THREE):null,leases=[];
      for(const tile of c.data.stream.tiles){
        const [l,t,r,b]=tile.bounds;
        if(Math.hypot(Math.max(l-home[0],0,home[0]-r),Math.max(t-home[1],0,home[1]-b))>RADIUS)continue;
        const local=candidates.filter(([x,z])=>Math.floor(x/TILE)+','+Math.floor(z/TILE)===tile.key);
        const part=streamedTile(c,tile,data=>furnitureTile(c,data,home,contact,buildStreetFurniture,local,trees),disposeOwned);
        group.add(part);leases.push(part);
      }
      group.userData.leases=leases;group.userData.trees=trees;
      return group;
    },
    dispose(group){
      for(const part of group.userData.leases)part.release();
      group.userData.zebra?.geometry.dispose();
      group.userData.trees?.dispose();
    }
  };
}

// Read-only list of static street props for journey obstacle avoidance.
// Entries are {x,z,r,kind} in world metres; r is the footprint radius.
const PROP_RADIUS={
  'highway=trailhead':.32,
  'derived:street_lamp':.3,'derived:bench':.8,'highway=traffic_signals':.3,'highway=bus_stop':.5,
  'emergency=fire_hydrant':.25,'natural=tree':.4,'amenity=shelter':1,'amenity=drinking_water':.3,
  'amenity=telephone':.5,'amenity=bicycle_parking':.5,'amenity=parcel_locker':.6,'amenity=toilets':1,
  'amenity=charging_station':.5,'emergency=defibrillator':.3,'amenity=bicycle_rental':.5,'barrier=gate':.4
};
export function streetObstacles(data,home=null){
  const out=[],add=(p,r,kind)=>{if(p&&r)out.push({x:p[0],z:p[1],r,kind});};
  for(const o of data.details?.points??[])add(o.placement||o.p,PROP_RADIUS[o.class],o.class);
  for(const o of data.details?.derived??[])add(o.placement||o.p,PROP_RADIUS['derived:'+o.class],o.class);
  if(home)for(const t of streetTreeCandidates(data,home,()=>0))add(t,.4,'street_tree');
  return out;
}
