import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {groundCover,inPolygon,polygonDistance,segmentDistance} from './layers/vegetation.js';
import {treeForm,treesLayer} from './layers/trees.js';
import {duckSpots,shoreField,waterLayer,waterLevel,waterTerrainGrid} from './layers/water.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const lake=data.water.find(w=>w.n==='大湖');
const cover=groundCover(data);
test('ground cover is deterministic and clears mapped surfaces',()=>{
  assert.deepEqual(groundCover(data),cover);
  assert.ok(cover.some(o=>o.kind==='grass')&&cover.some(o=>o.kind==='shrub'));
  for(const {p} of cover){
    for(const o of [...data.buildings,...data.water]){
      assert.ok(!inPolygon(p,o.p));
      assert.ok(polygonDistance(p,o.p)>=1-1e-8);
    }
    for(const r of [...data.roads,...data.routes,...data.sidewalks]){
      const radius=data.roads.includes(r)?r.w/2+.45:data.routes.includes(r)?1.8:r.w/2+.2;
      for(let i=1;i<r.p.length;i++)assert.ok(segmentDistance(p,r.p[i-1],r.p[i])>=radius-1e-8);
    }
  }
});
test('species and ducks are stable and stay in their intended areas',()=>{
  const forms=new Set();
  for(let x=-1000;x<400;x+=13)for(let z=-1300;z<200;z+=17)forms.add(treeForm(data,x,z,0));
  assert.equal(forms.size,4);
  const bridge=data.roads.find(r=>r.n==='錦帶橋');
  const spots=duckSpots(lake.p,bridge.p);
  assert.equal(spots.length,3);
  for(const p of spots){
    assert.ok(inPolygon(p,lake.p));
    assert.ok(polygonDistance(p,lake.p)>=9);
    assert.ok(segmentDistance(p,...bridge.p)>=12);
  }
  assert.equal(waterLevel(lake),15.6);
  const grid=waterTerrainGrid(data);
  assert.notEqual(grid.h,data.grid.h);
  assert.equal(grid.h.length,data.grid.h.length);
});
test('r160 instancing, lake shader uniforms, animation and disposal',async t=>{
  if(!process.env.HOME3D_THREE_MODULE){t.skip('Set HOME3D_THREE_MODULE to a Three.js module path');return;}
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const {texture}=shoreField(T,lake.p,32);
  assert.equal(texture.image.data.length,32*32*4);texture.dispose();
  const layer=waterLayer(),tile=layer.region({data}).find(t=>t.water===lake);
  const group=layer.build({THREE:T,data},tile);
  const surface=group.children[0],ducks=group.children[1];
  assert.equal(surface.position.y,15.6);assert.equal(ducks.count,3);
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',
    fragmentShader:'#include <color_fragment>\n#include <normal_fragment_maps>\n#include <fog_fragment>'};
  surface.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/lakeShore/);
  assert.match(shader.fragmentShader,/#include <fog_fragment>/);
  assert.match(shader.vertexShader,/vLakeXZ = position.xz/);
  const before=ducks.instanceMatrix.array.slice();
  group.userData.animate(1,{time:10});
  assert.equal(shader.uniforms.lakeTime.value,10);
  assert.notDeepEqual(ducks.instanceMatrix.array,before);
  let disposed=0;
  for(const o of group.children){
    o.geometry.addEventListener('dispose',()=>disposed++);
    o.material.addEventListener('dispose',()=>disposed++);
  }
  layer.dispose(group);assert.equal(disposed,4);
  const tree=treesLayer(),context={THREE:T,data,ground:()=>0,
    loadTile:async()=>({trees:[[100,100,0,1],[110,100,1,1]]})};
  const part=tree.build(context,{key:'test',bounds:[-20,-20,20,20]});
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.ok(part.children.length);
  tree.dispose(part);assert.equal(part.children.length,0);
});

test('mountain DEM selects unflowered crowns or bamboo and street trees clear the home',async()=>{
  const {roadsideTrees}=await import('./layers/trees.js');
  const {homeEnvelope}=await import('./layers/vegetation.js');
  assert.ok([3,4].includes(treeForm(data,-10,-515,0)));
  assert.equal(treeForm(data,0,0,4),0);
  const home=homeEnvelope(data),trees=roadsideTrees(data);
  assert.ok(trees.length>0);
  assert.ok(trees.some(p=>p[2]===4)&&trees.some(p=>p[2]===5));
  for(const [x,z,type,s] of trees){
    assert.ok(x<home[0]||x>home[2]||z<home[1]||z>home[3]);
    assert.ok(s>=.95&&s<=1.25);
    for(const b of data.buildings)assert.ok(!inPolygon([x,z],b.p)&&polygonDistance([x,z],b.p)>=3);
  }
  for(const {p:[x,z]} of cover)
    assert.ok(x<home[0]||x>home[2]||z<home[1]||z>home[3]);
});
