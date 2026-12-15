import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {
  SUMMIT,LOOKOUT,aitFootprint,landmarkFeatures,landmarksLayer,createLandmarkTreeFilter,frontageBays
} from '../docs/world/layers/landmarks.js';
import {parkFeatures} from '../docs/world/layers/park.js';
import {World,createTransform,homeFootprint,distanceToRegion} from '../docs/world/world.js';
import {createTerrainContext} from '../docs/world/layers/terrain.js';
import {waterTerrainGrid} from '../docs/world/layers/water.js';
import {gridHeight} from '../docs/walk3d/terrain_minimap.js';

// Use THREE_MODULE or an installed package when the QA build is absent.
const qa='/tmp/HOME3D-ENV-E5/qa/r160/build/three.module.js';
const threePath=process.env.THREE_MODULE??(existsSync(qa)?qa:'three');
let T=null;
try{T=await import(threePath.startsWith('/')?pathToFileURL(threePath).href:threePath);}
catch(error){if(process.env.THREE_MODULE)throw error;}
const data=JSON.parse(readFileSync(new URL('../docs/walk3d/stream250/base.json',import.meta.url)));
const features=landmarkFeatures(data);
const ground=(x,z)=>gridHeight(data.grid,x,z);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function project(p,a,b){
  const x=b[0]-a[0],z=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z||1)));
  return distance(p,[a[0]+x*t,a[1]+z*t]);
}
const segments=rs=>rs.flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b,r]));
const trail=segments(data.roads.filter(r=>r.n==='白鷺鷥山親山步道'));
const roads=segments(data.roads);
const routes=segments(data.routes);
const minDist=(p,segs)=>Math.min(...segs.map(([a,b])=>project(p,a,b)));
const byKind=k=>features.filter(f=>f.kind===k);

test('summit deck, approach and trail treatments follow the mapped trail',()=>{
  assert.equal(byKind('lookout').length,1);
  assert.ok(distance(byKind('lookout')[0].p,SUMMIT)<15);
  assert.ok(minDist(byKind('approach')[0].b,trail)<.01);
  const pieces=byKind('trail');
  assert.ok(pieces.length>100);
  assert.ok(pieces.every(f=>minDist(f.p,trail)<.1));
  const steep=pieces.filter(f=>Math.abs(ground(...f.a)-ground(...f.b))/distance(f.a,f.b)>.1);
  assert.ok(steep.length>20&&steep.length<pieces.length);
  const existing=parkFeatures(data);
  for(const f of pieces){
    for(const e of existing.filter(e=>e.kind==='boardwalk'||e.kind==='rest'||e.kind==='gate'))
      for(const p of e.line??[e.p])assert.ok(distance(f.p,p)>4.5);
  }
  assert.ok(byKind('acacia').length>100&&byKind('bamboo').length>30);
  for(const f of [...byKind('acacia'),...byKind('bamboo')]){
    assert.ok(minDist(f.p,routes)>=2.7);
    assert.ok(!roads.some(([a,b,r])=>project(f.p,a,b)<r.w/2+2.3-1e-8));
    assert.ok(distance(f.p,LOOKOUT)>=9);
  }
  const keep=createLandmarkTreeFilter(data);
  assert.equal(keep(...SUMMIT),false);
  assert.equal(keep(...data.routes[0].p[30]),false);
  assert.equal(keep(900,100),true);
});

test('AIT skin uses the stream footprint and Dahu curb details follow mapped roads',()=>{
  const full=JSON.parse(readFileSync(new URL('../docs/walk3d/world.json',import.meta.url)));
  const original=full.buildings.find(b=>b.id==='building:504920548');
  assert.deepEqual(aitFootprint(data).p,original.p);
  assert.equal(byKind('ait').length,1);
  assert.deepEqual(byKind('ait')[0].polygon,original.p);
  const map=new Map(data.roads.map(r=>[r.id,r]));
  const curb=byKind('curb').filter(f=>map.get(f.source)?.n?.startsWith('大湖街'));
  assert.ok(curb.length>10);
  for(const f of curb){
    const r=map.get(f.source),d=minDist(f.p,segments([r]));
    assert.ok(Math.abs(d-r.w/2-1.1)<.25);
    assert.ok(minDist(f.p,segments([{p:data.routes[1].p.slice(22,72)}]))<=13);
  }
});

test('success street frontage follows existing footprint edges with sheltered bays',()=>{
  const fronts=byKind('frontage').filter(f=>f.district===3);
  assert.ok(fronts.length>=15);
  const success=segments(data.roads.filter(r=>r.n==='成功路五段'));
  for(const f of fronts){
    assert.ok(minDist(f.p,success)<=30);
    assert.ok(minDist(f.p,segments([data.routes[2]]))<=55);
    assert.ok(f.depth>=.55&&f.depth<=2.15);
    assert.ok(data.buildings.some(b=>b.p.some((p,i)=>
      distance(p,f.a)<.001&&distance(b.p[(i+1)%b.p.length],f.b)<.001)));
  }
  assert.ok(fronts.some(f=>f.len>15&&f.depth>=1.8));
  assert.ok(features.every(f=>f.confidence==='推估'));
});

test('arcade bays follow local grades and Dahu has varied cleared seating and planting',()=>{
  let stepped=false;
  for(const f of byKind('frontage')){
    const bays=frontageBays(f,ground);
    assert.ok(bays.every(b=>b.y>b.base&&b.y-b.base<3));
    assert.ok(bays.every((b,i)=>!i||Math.abs(b.l-bays[i-1].r)<1e-8));
    if(bays.some((b,i)=>i&&Math.abs(b.y-bays[i-1].y)>.1))stepped=true;
  }
  assert.ok(stepped);
  const curb=byKind('curb');
  for(const style of ['bench','treePlanter','planter'])
    assert.ok(curb.some(f=>f.style===style));
  for(const f of curb){
    assert.ok(minDist(f.p,routes)>=2.1);
    if(f.style!=='smallPlanter')assert.ok(minDist(f.p,routes)>3);
  }
});

test('registered layer filters shared stream trees without changing the source',async()=>{
  const tile={trees:[[...SUMMIT,0,1],[900,100,1,1]]};
  const c={data,loadTile:async()=>tile};
  landmarksLayer(c);
  const loaded=await c.loadTile('test');
  assert.deepEqual(loaded.trees,[[900,100,1,1]]);
  assert.equal(tile.trees.length,2);
});

test('real Three geometry, spatial loading, LOD and disposal across three routes',
  {skip:!T&&'Set THREE_MODULE to a local Three.js module'},()=>{
  const transform=createTransform(homeFootprint(data),data.grid,0);
  const context=createTerrainContext(T,{...data,grid:waterTerrainGrid(data)},transform);
  const root=new T.Group(),world=new World({root,context,disposeObject:()=>{}});
  const layer=landmarksLayer();
  world.addLayer(layer);world.setEnabled(true);
  const scenes=[LOOKOUT,[-470,-690],[-402,-865],[-32,-1008],[38,-1040]];
  let disposed=0,totalMeshes=0;
  const seen=new WeakSet();
  for(const [x,z] of scenes){
    world.update(x,z);
    const stats=world.stats().landmarks;
    assert.ok(stats.tiles>0&&stats.calls>0&&stats.triangles>0);
    assert.ok(stats.calls<250);
    for(const [key,obj] of world.layers.get('landmarks').loaded){
      const tile=layer.region(context).find(t=>t.key===key);
      assert.ok(distanceToRegion(x,z,tile.bounds)<=500);
      const [l,t,r,b]=tile.bounds;
      assert.ok(Math.hypot(r-l,b-t)<=100, 'batch extent must keep all geometry within 600 m');
      obj.traverse(mesh=>{
        if(!mesh.isMesh||seen.has(mesh))return;
        seen.add(mesh);totalMeshes++;
        const pos=mesh.geometry.getAttribute('position');
        assert.ok(pos.count>0&&pos.count%3===0);
        assert.ok(pos.array.every(Number.isFinite));
        mesh.geometry.addEventListener('dispose',()=>disposed++);
      });
    }
  }
  world.update(...LOOKOUT);
  let lod=null;root.traverse(o=>{if(o.isLOD&&!lod)lod=o;});
  assert.ok(lod);
  const camera=new T.PerspectiveCamera();
  camera.position.set(0,0,0);root.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  lod.update(camera);
  assert.equal(lod.levels.filter(l=>l.object.visible).length,1);
  camera.position.set(1000000,0,1000000);camera.updateMatrixWorld(true);
  lod.update(camera);
  assert.equal(lod.getCurrentLevel(),1);
  assert.equal(lod.levels[0].object.visible,false);
  assert.equal(lod.levels[1].object.visible,true);
  world.update(10000,10000);
  assert.equal(root.children.length,0);
  world.setEnabled(false);
  assert.equal(disposed,totalMeshes);
});
