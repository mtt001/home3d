import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parkFeatures,parkLayer} from './layers/park.js';
import {World,createTransform,homeFootprint} from './world.js';
import {createTerrainContext} from './layers/terrain.js';

const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const base=read('../walk3d/stream250/base.json');
const source=read('../walk3d/world.json');
const features=parkFeatures(base);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function segment(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  return distance(p,[a[0]+t*dx,a[1]+t*dz]);
}
function inside(p,poly){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }
  return hit;
}

test('mapped bridge, interpreted lake and mountain details use the stream index',()=>{
  const bridge=features.find(f=>f.kind==='bridge');
  assert.deepEqual(bridge.ends,base.roads.find(r=>r.n==='錦帶橋').p);
  for(const kind of ['pavilion','willow','rail','reflection','gate','sign','stone','boardwalk','rest'])
    assert.ok(features.some(f=>f.kind===kind),kind);
  assert.equal(features.find(f=>f.kind==='sign').label,'白鷺鷥山親山步道');
  assert.deepEqual(base.water.find(w=>w.n==='大湖').p,source.water.find(w=>w.n==='大湖').p);
  for(const f of features.filter(f=>f.kind!=='bridge'))assert.equal(f.confidence,'推估');
  const lake=base.water.find(w=>w.n==='大湖');
  for(const f of features.filter(f=>f.kind==='rail')){
    assert.ok(!inside(f.p,lake.p));
    assert.ok(Math.min(...lake.p.map((a,i)=>segment(f.p,a,lake.p[(i+1)%lake.p.length])))<12);
  }
  for(const f of features.filter(f=>f.kind==='boardwalk'))
    for(const p of f.line)assert.ok(base.roads.filter(r=>r.n==='白鷺鷥山親山步道')
      .some(r=>r.p.slice(1).some((b,i)=>segment(p,r.p[i],b)<.02)));
});

test('furniture is in mapped green space along each of the three routes',()=>{
  for(let i=0;i<3;i++){
    const benches=features.filter(f=>f.kind==='bench'&&f.route===i);
    assert.ok(benches.length);
    assert.ok(features.some(f=>f.kind==='bin'&&f.route===i));
    for(const f of benches){
      const park=base.green.find(g=>g.id===f.source);
      assert.ok(inside(f.p,park.p));
      const path=base.routes[i].p;
      assert.ok(Math.min(...path.slice(1).map((b,k)=>segment(f.p,path[k],b)))<5);
      for(const r of base.roads)for(let k=1;k<r.p.length;k++)
        assert.ok(segment(f.p,r.p[k-1],r.p[k])>=r.w/2+1-1e-6);
    }
  }
});

test('spatial regions unload at 600 m and on disable',()=>{
  const layer=parkLayer(),context={data:base},tiles=layer.region(context);
  assert.ok(tiles.length>1);
  assert.equal(layer.maxDist,600);
  assert.equal(layer.region(context),tiles);
  let built=0,disposed=0;
  const children=new Set();
  const world=new World({context,root:{add:o=>children.add(o),remove:o=>children.delete(o)}});
  world.addLayer({...layer,build:(_,tile)=>({tile:tile.key,n:++built}),dispose:()=>disposed++});
  const [l,t,r,b]=tiles[0].bounds,x=(l+r)/2,z=(t+b)/2;
  world.setEnabled(true);world.update(x,z);
  assert.ok(children.size>0);
  const n=built;world.update(x,z);assert.equal(built,n);
  world.update(10000,10000);assert.equal(children.size,0);assert.equal(disposed,n);
  world.update(x,z);world.setEnabled(false);assert.equal(children.size,0);assert.equal(disposed,built);
});

test('real Three geometry builds and releases every region',async t=>{
  // Supply a local Three.js module to exercise the same API as the page.
  if(!process.env.HOME3D_THREE_MODULE){t.skip('Set HOME3D_THREE_MODULE to a Three.js module path');return;}
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const transform=createTransform(homeFootprint(base),base.grid,0);
  const context=createTerrainContext(T,base,transform);
  const layer=parkLayer();
  let triangles=0,meshes=0,released=0;
  for(const tile of layer.region(context)){
    const group=layer.build(context,tile);
    group.traverse(o=>{
      if(!o.isMesh)return;
      meshes++;
      const p=o.geometry.attributes.position;
      assert.ok(p.count>0);
      for(const v of p.array)assert.ok(Number.isFinite(v));
      triangles+=p.count/3;
      o.geometry.addEventListener('dispose',()=>released++);
    });
    layer.dispose(group);
  }
  assert.ok(meshes>0&&triangles>0&&triangles<50000);
  assert.equal(released,meshes);
});
