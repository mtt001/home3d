import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTransform,homeFootprint,World,distanceToRegion} from './world.js';
import {createTerrainContext} from './layers/terrain.js';
import {lanesLayer,laneNetwork,laneObstacles,laneTileContent,laneScooters,routeSegments,footprintClear,isLane,LANE} from './layers/lanes.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const transform=createTransform(homeFootprint(data),data.grid,0);
class Geo{attributes={};setAttribute(k,v){this.attributes[k]=v;}computeVertexNormals(){}dispose(){this.disposed=true;}}
const Mock={
  Color:class{constructor(c){this.c=c;this.r=1;this.g=1;this.b=1;}},DoubleSide:2,BufferGeometry:Geo,
  Float32BufferAttribute:class{constructor(a){this.array=a;this.count=a.length/3;}},
  MeshLambertMaterial:class{constructor(o){Object.assign(this,o);}dispose(){}},
  Group:class{constructor(){this.children=[];this.userData={};}add(o){this.children.push(o);}
    traverse(f){f(this);this.children.forEach(c=>c.traverse?c.traverse(f):f(c));}},
  Mesh:class{constructor(g,m){this.geometry=g;this.material=m;this.isMesh=true;}},
  InstancedMesh:class{constructor(g,m,n){this.geometry=g;this.material=m;this.count=n;this.isMesh=true;this.isInstancedMesh=true;
    this.instanceMatrix={array:new Float32Array(n*16)};}setColorAt(){}dispose(){}}
};
const T=process.env.HOME3D_THREE_MODULE?await import(process.env.HOME3D_THREE_MODULE):Mock;
const context=createTerrainContext(T,data,transform);
context.THREE=T;
const net=laneNetwork(data),segs=routeSegments(context);

test('only sidewalk-less 4-6.5 m lanes are dressed',()=>{
  const walked=new Set(data.sidewalks.map(s=>s.road_id));
  assert.ok(net.lanes.length>40);
  for(const l of net.lanes){
    const r=data.roads.find(r=>r.id===l.id);
    assert.ok(isLane(r,walked)&&!walked.has(l.id)&&r.w>=4&&r.w<=6.5);
  }
  assert.ok(net.junctions.some(j=>j.main));
});

test('content is deterministic, finite and stays at lane height',()=>{
  const tile=net.tiles.find(t=>t.items.length>20);
  const a=laneTileContent(net,context.ground,tile,segs),b=laneTileContent(net,context.ground,tile,segs);
  assert.deepEqual(a,b);
  assert.ok(a.pos.length>3000&&a.pos.length===a.col.length&&a.pos.every(Number.isFinite));
});

test('no scooter, in any tile, stands on the journey walking strip',()=>{
  let total=0;
  for(const lane of net.lanes)for(const s of laneScooters(net,lane,segs)){
    total++;
    assert.ok(footprintClear(s.x,s.z,s.tx/Math.hypot(s.tx,s.tz),s.tz/Math.hypot(s.tx,s.tz),.9,.3,segs,LANE.routeClear-1e-6));
    for(const [a,b] of segs){
      const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((s.x-a[0])*dx+(s.z-a[1])*dz)/(dx*dx+dz*dz||1)));
      assert.ok(Math.hypot(s.x-a[0]-dx*t,s.z-a[1]-dz*t)>=.6+.3-1e-6,'scooter centre keeps 0.9 m from the route');
    }
  }
  assert.ok(total>20,'scooters exist: '+total);
});

test('at most 8 draw calls for any viewpoint, and tiles release cleanly',()=>{
  const layer=lanesLayer();
  const tiles=layer.region(context);
  const xs=tiles.flatMap(t=>[t.bounds[0],t.bounds[2]]),zs=tiles.flatMap(t=>[t.bounds[1],t.bounds[3]]);
  let worst=0,tris=0;
  const cache=new Map();
  for(let x=Math.min(...xs);x<=Math.max(...xs);x+=50)for(let z=Math.min(...zs);z<=Math.max(...zs);z+=50){
    let calls=0;
    for(const tile of tiles){
      if(distanceToRegion(x,z,tile.bounds)>layer.maxDist)continue;
      if(!cache.has(tile.key))cache.set(tile.key,layer.build(context,tile));
      cache.get(tile.key).traverse(m=>{if(m.isMesh)calls++;});
    }
    worst=Math.max(worst,calls);
  }
  assert.ok(worst>=2&&worst<=8,'worst draw calls '+worst);
  for(const g of cache.values()){
    g.traverse(m=>{if(m.isMesh){const p=m.geometry.attributes.position.count/3;tris+=m.isInstancedMesh?p*m.count:p;}});
    layer.dispose(g);
  }
  assert.ok(tris>0);
});

test('layer registers after streetscape in world.js',()=>{
  const s=readFileSync(new URL('./world.js',import.meta.url),'utf8');
  assert.ok(s.indexOf("lanes.js")>s.indexOf('streetscapeLayer(context,streetscape)'));
  const w=new World({root:{add(){},remove(){}},context});
  w.addLayer(lanesLayer());assert.ok(w.layers.has('lanes'));
});

// Geometry hashes recorded from the unoptimised builder (full route scan per footprint): the spatial index and per-lane caches must not change a vertex.
import {createHash} from 'node:crypto';
import {warmLanes} from './layers/lanes.js';
const tileHash=c=>createHash('sha1').update(Buffer.from(new Float64Array(c.pos).buffer)).update(Buffer.from(new Float64Array(c.col).buffer))
  .update(JSON.stringify(c.scooters)).digest('hex').slice(0,10);
test('the shop edge stays clear for both rendering and collision',()=>{
  warmLanes(net,context);
  const lane=net.lanes.find(l=>l.id==='road:420466835');
  assert.equal(lane.w,6);
  let checked=0,opposite=0;
  lane.pts.slice(1).forEach((b,i)=>{
    const a=lane.pts[i],z=(a.z+b.z)/2;
    if(z<=-15||z>=27)return;
    const east=Math.sign(a.nx);
    assert.equal(lane.types[east][i].type,'none');
    const west=lane.types[-east][i].type;
    if(z>8&&z<24)assert.notEqual(west,'wall','west shop frontage must stay visible');
    if(z>6.5&&west!=='none')opposite++;
    if(z>6.5)checked++;
  });
  assert.ok(checked>=10&&opposite>0);
});
// Tile -1,0 includes the west verge drain grates and pots on the raised return.
// Independent all-lane clearance checks live in parking_clearance.test.mjs.
test('lane tile geometry matches the recorded output and each tile builds in well under a frame budget',()=>{
  const expected={'-4,-3':'9a7b720eb2','-3,-4':'54d9b3e242','-1,-6':'03194d20b9','-3,0':'a95eb4ad7c','0,-3':'f5732d0be6','-1,0':'4b2bcd3f36','1,0':'91e3ddcefb','-1,-7':'7b7c018cc7'};
  warmLanes(net,context);
  let worst=0;
  // -3,-4 and 0,-3 were re-recorded when hedges and rails across the walking route were left open (routeCuts).
  // -4,-3, -3,-4 and -3,0 were re-recorded when planting standing out on a crossing road was left out (net.onRoad).
  // All re-recorded when hedges got a battered, uneven profile (same triangle counts).
  // At zebra crossings the lane no longer paints a second strip over the road.
  // -1,0 and 0,-3 again when the drain grates got a rim and dull bars.
  // All re-recorded for one drain every 5 to 8 m and the round leafy pots.
  const trimmed={'-3,-4':'afab846d05','0,-3':'3738e4ae1a'};
  for(const [key,hash] of Object.entries(expected)){
    const tile=net.tiles.find(t=>t.key===key);assert.ok(tile,'tile '+key);
    const t0=performance.now(),content=laneTileContent(net,context.ground,tile,segs);worst=Math.max(worst,performance.now()-t0);
    assert.equal(tileHash(content),trimmed[key]??hash,'tile '+key);
    if(trimmed[key]){
      const original=laneTileContent({...net,crosswalks:[]},context.ground,tile,segs);
      assert.equal(tileHash(original),hash,'unchanged outside crossing trim '+key);
      assert.ok(content.pos.length<original.pos.length);
    }
  }
  if(process.env.HOME3D_TIMING==='1') assert.ok(worst<60,'worst warm tile '+worst.toFixed(1)+' ms (about 9 ms on the reference Mac; 170-900 ms before)');
});

test('no planted hedge, rail or wall of a lane stands out on the road it meets',()=>{
  laneObstacles(net,segs);
  const bad=[];
  const dist=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);};
  const roads=data.roads.filter(r=>!r.br&&r.w>=4&&!['footway','path','steps','pedestrian','cycleway'].includes(r.k));
  for(const lane of net.lanes)for(const side of [-1,1])lane.types?.[side].forEach((t,i)=>{
    if(!['hedge','rail','wall'].includes(t.type))return;
    const A=lane.pts[i],B=lane.pts[i+1],o=side*(lane.w/2+.35),x=(A.x+B.x)/2+A.nx*o,z=(A.z+B.z)/2+A.nz*o;
    if(roads.some(r=>r.id!==lane.id&&r.p.slice(1).some((b,k)=>dist(x,z,r.p[k],b)<r.w/2-.3)))bad.push(lane.id+':'+i);
  });
  assert.deepEqual(bad,[]);
});

test('the gutter has a drain every 5 to 8 metres, plain between',async()=>{
  const {grateAt}=await import('./layers/lanes.js');
  for(const lane of [{h:1},{h:99}])for(const side of [-1,1]){
    const found=[];
    for(let s=0;s<200;s+=1.25){const g=grateAt(lane,s,s+1.25,side);if(g!=null)found.push(g);}
    assert.ok(found.length>=28&&found.length<=33,'drains '+found.length);
    for(let i=1;i<found.length;i++){const d=found[i]-found[i-1];assert.ok(d>=5&&d<=8,'spacing '+d);}
  }
});
