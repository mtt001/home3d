import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTransform,homeFootprint,World} from './world.js';
import {createTerrainContext} from './layers/terrain.js';
import {createSidewalkPaths,createStreetContact,streetTreeCandidates,clearStreetTrees,streetscapeLayer} from './layers/streetscape.js';
import {prepareJourneyRoutes,createJourneyGround} from './journey_route.js';
import {roadsLayer} from './layers/roads.js';
import {pavementLayer} from './layers/pavement.js';

const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const data=read('../walk3d/stream250/base.json');
const transform=createTransform(homeFootprint(data),data.grid,0),home=transform.anchor;
const terrain=createTerrainContext({MeshLambertMaterial:class{},DoubleSide:2},data,transform);
const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
function segmentDistance(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  return distance(p,[a[0]+t*dx,a[1]+t*dz]);
}

test('lazy journey API uses shared repaired routes and ground elevations',()=>{
  const path=createSidewalkPaths(data,terrain.ground);
  assert.equal(path(-1),null);assert.equal(path(1.5),null);
  const routes=prepareJourneyRoutes(data),floor=createJourneyGround(data,terrain.ground);
  for(let i=0;i<routes.length;i++){
    const points=path(i);
    assert.equal(points.length,routes[i].p.length);
    points.forEach(([x,y,z],k)=>{
      assert.deepEqual([x,z],routes[i].p[k]);
      assert.equal(y,floor(x,z));
    });
    assert.notEqual(points,path(i));
  }
});

test('street contact follows terrain on bare ground and shared sidewalk heights',()=>{
  const contact=createStreetContact(data,terrain.ground),floor=createJourneyGround(data,terrain.ground);
  assert.equal(contact(10000,10000),terrain.ground(10000,10000));
  const sw=data.sidewalks.find(s=>s.spans.some(([i,a,b])=>b-a>.9&&distance(s.p[i],home)<390));
  const [i,a,b]=sw.spans.find(([i,a,b])=>b-a>.9&&distance(sw.p[i],home)<390);
  const t=(a+b)/2,x=sw.p[i][0]*(1-t)+sw.p[i+1][0]*t,z=sw.p[i][1]*(1-t)+sw.p[i+1][1]*t;
  assert.ok(Math.abs(contact(x,z)-(floor(x,z)-.009))<1e-6);
});

test('limited curb trees clear mapped routes and crossings and avoid tile seams',()=>{
  const trees=streetTreeCandidates(data,home,createStreetContact(data,terrain.ground));
  assert.ok(trees.length>0&&trees.length<=48);
  const routes=prepareJourneyRoutes(data);
  for(const p of trees){
    assert.ok(distance(p,home)<400&&p.every(Number.isFinite));
    for(const c of data.crosswalks)assert.ok(segmentDistance(p,...c.p)>8);
    for(const r of routes)for(let i=1;i<r.p.length;i++)
      assert.ok(segmentDistance(p,r.p[i-1],r.p[i])>1.65);
    for(const v of p.slice(0,2)){
      const m=((v%250)+250)%250;
      assert.ok(m>=6&&m<=244);
    }
  }
});

test('streamed tree placement clears real storefronts and furniture',()=>{
  const trees=streetTreeCandidates(data,home,createStreetContact(data,terrain.ground));
  let count=0;
  for(const tile of data.stream.tiles){
    const local=trees.filter(([x,z])=>Math.floor(x/250)+','+Math.floor(z/250)===tile.key);
    if(!local.length)continue;
    const contents=read('../walk3d/stream250/'+tile.file);
    for(const p of clearStreetTrees(local,contents)){
      count++;
      for(const o of [...contents.details.points,...contents.details.derived])
        assert.ok(distance(p,o.placement||o.p)>=5);
    }
  }
  assert.ok(count>0&&count<=48);
});

test('existing roads include rendered zebra markings from pavement',()=>{
  class Geometry{
    attributes={};
    setAttribute(name,a){this.attributes[name]=a;}
    computeVertexNormals(){}
  }
  class Attribute{constructor(array,size){this.array=array;this.size=size;}}
  class Mesh{constructor(geometry,material){this.geometry=geometry;this.material=material;this.children=[];}add(o){this.children.push(o);}}
  const T={BufferGeometry:Geometry,Float32BufferAttribute:Attribute,Mesh,
    Color:class{constructor(c){this.r=c;this.g=0;this.b=0;}}};
  const context={...terrain,THREE:T},roads=roadsLayer();
  const tile=roads.region(context).find(t=>t.pavement?.crosswalks.length);
  assert.ok(tile);
  const obj=roads.build(context,tile),walk=obj.children[0]??obj;
  assert.ok(walk.geometry.attributes.color.array.includes(0xfffdf1));
});

test('near crossings have exactly one owner and preserve sidewalk ramps and journey alignment',()=>{
  let geometryDisposals=0,materialDisposals=0;
  class Geometry{
    attributes={};
    setAttribute(name,a){this.attributes[name]=a;}
    computeVertexNormals(){}
    dispose(){geometryDisposals++;}
  }
  class Attribute{constructor(array,size){this.array=array;this.size=size;}}
  class Group{
    children=[];userData={};
    add(o){this.children.push(o);}
    remove(o){this.children=this.children.filter(x=>x!==o);}
  }
  class Mesh extends Group{
    constructor(geometry,material){super();this.geometry=geometry;this.material=material;}
  }
  const T={Group,Mesh,BufferGeometry:Geometry,Float32BufferAttribute:Attribute,
    Color:class{constructor(c){this.r=c;this.g=0;this.b=0;}}};
  const material={dispose(){materialDisposals++;}};
  const context={...terrain,transform,THREE:T,roadMaterial:material,loadTile:()=>new Promise(()=>{})};
  const original=pavementLayer(),before=original.region(context);
  // Avoid tree construction here while keeping the actual crossing data.
  const streetContext={...context,data:{...data,sidewalks:[]}};
  const street=streetscapeLayer(streetContext,()=>{});
  context.streetscapeCrossings=streetContext.streetscapeCrossings;
  const roads=pavementLayer(),after=roads.region(context);
  const nearIds=context.streetscapeCrossings;
  assert.ok(nearIds.size>0&&nearIds.size<data.crosswalks.length);
  const group=street.build(streetContext),zebra=group.userData.zebra;
  assert.ok(zebra&&zebra.material===material);
  function quads(mesh,zebras){
    if(!mesh)return [];
    const {position,color}=mesh.geometry.attributes,out=[];
    for(let i=0;i<color.array.length;i+=18){
      if((color.array[i]===0xfffdf1)!==zebras)continue;
      out.push(position.array.slice(i,i+18).join(','));
    }
    return out;
  }
  const oldZebra=[],newZebra=[...quads(zebra,true)];
  for(const tile of before)oldZebra.push(...quads(original.build(context,tile),true));
  for(const tile of after){
    assert.ok(tile.crosswalks.every(c=>!nearIds.has(c.id)));
    const prior=before.find(t=>t.key===tile.key);
    const old=original.build(context,prior),current=roads.build(context,tile);
    assert.deepEqual(quads(current,false),quads(old,false)); // unchanged sidewalk ramps
    newZebra.push(...quads(current,true));
  }
  assert.deepEqual(newZebra.sort(),oldZebra.sort());
  assert.equal(new Set(newZebra).size,newZebra.length);
  const positions=zebra.geometry.attributes.position.array;
  for(let i=0;i<positions.length;i+=3){
    const [x,y,z]=positions.slice(i,i+3);
    assert.ok(Math.abs(y-terrain.ground(x,z)-.165)<1e-6);
  }
  const routes=prepareJourneyRoutes(data);
  let aligned=0;
  for(const c of data.crosswalks.filter(c=>nearIds.has(c.id))){
    const mid=[(c.p[0][0]+c.p[1][0])/2,(c.p[0][1]+c.p[1][1])/2];
    if(routes.some(r=>r.p.slice(1).some((b,i)=>segmentDistance(mid,r.p[i],b)<c.w/2+1)))aligned++;
  }
  assert.ok(aligned>0);
  street.dispose(group);
  assert.equal(geometryDisposals,1);
  assert.equal(materialDisposals,0);
});

test('camera exit releases streamed requests without generating duplicate pavement',async()=>{
  let requested=0,aborted=0;
  class Group{
    children=[];userData={};
    add(o){this.children.push(o);}
    remove(o){this.children=this.children.filter(x=>x!==o);}
  }
  // No candidates are needed to exercise streaming and disposal.
  const context={...terrain,data:{...data,sidewalks:[],crosswalks:[]},transform,THREE:{Group},loadTile:(_key,signal)=>{
    requested++;signal.addEventListener('abort',()=>aborted++);return new Promise(()=>{});
  }};
  const root=new Group(),world=new World({root,context});
  world.addLayer(streetscapeLayer(context,()=>{}));
  world.setEnabled(true);world.update(...home);
  assert.equal(world.stats().streetscape.calls,0);
  await Promise.resolve();assert.ok(requested>0);
  world.update(home[0]+401,home[1]);
  assert.equal(world.stats().streetscape.tiles,0);
  assert.equal(aborted,requested);
  assert.equal(root.children.length,0);
});
