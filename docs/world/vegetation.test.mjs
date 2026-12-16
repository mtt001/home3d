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
test('shore dressing stays in the lake and leaves 錦帶橋 open',async()=>{
  const {shoreDressing}=await import('./layers/water.js');
  const bridge=data.roads.find(r=>r.n==='錦帶橋');
  const blocked=data.roads.filter(r=>r.br||r.n==='錦帶橋').flatMap(r=>r.p.slice(1).map((q,i)=>[r.p[i],q,r.n==='錦帶橋'?14:7]));
  const d=shoreDressing(lake.p,blocked);
  assert.deepEqual(shoreDressing(lake.p,blocked),d);
  assert.ok(d.rocks.length>200&&d.reeds.length>100&&d.egrets.length>=2&&d.egrets.length<=5);
  for(const o of [...d.rocks,...d.reeds,...d.egrets]){
    assert.ok(inPolygon(o.p,lake.p));
    assert.ok(segmentDistance(o.p,...bridge.p)>=14);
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
  // Surface, ducks, then shore stones, reeds and egrets (one instanced draw each).
  assert.equal(group.children.length,5);
  assert.ok(group.children.slice(2).every(o=>o.isInstancedMesh&&o.count>0));
  layer.dispose(group);assert.equal(disposed,2*group.children.length);
  const tree=treesLayer(),context={THREE:T,data,ground:()=>0,
    loadTile:async()=>({trees:[[300,300,0,1],[330,300,1,1]]})};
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

test('tree crowns clear site lanes, courtyard, extensions and every mapped building',async()=>{
  const {protectedSiteBounds,treePlacement,treeDimensions,roadsideTrees}=await import('./layers/trees.js');
  const site=protectedSiteBounds(data),[l,t,r,b]=site;
  assert.ok(Math.abs((r-l)-34.4)<1e-8);
  assert.ok(Math.abs((b-t)-75.99)<1e-8);
  // Interior of the 4A/4B extensions, courtyard, and all three site lanes.
  for(const [px,pz] of [[1800,1100],[-50,1300],[450,-850],[-500,0],[1000,-3100],[1000,3100]]){
    const x=l+(px+894)/100,z=t+(pz+3525)/100;
    assert.equal(treePlacement(data,[x,z,4,1]),null);
  }
  const synthetic={...data,buildings:[data.buildings.find(b=>b.p[0][0]===-4.8&&b.p[0][1]===5.8),
    {p:[[200,200],[210,200],[210,210],[200,210]]}]};
  for(const p of [[r+1,(t+b)/2,4,1],[r+7,(t+b)/2,4,100000],
    [214,205,4,100000],[205,205,4,1]])assert.equal(treePlacement(synthetic,p),null);
  for(const scale of [.001,1,100000]){
    const placement=treePlacement(synthetic,[300,300,4,scale]);
    assert.ok(placement);
    assert.ok(placement.height>=6-1e-8&&placement.height<=12+1e-8);
    assert.ok(placement.scaleXZ<=1.35);
    assert.equal(placement.radius,Math.max(3,treeDimensions[placement.form].radius)*placement.scaleXZ);
  }
  for(const s of [Infinity,NaN,-1,0])assert.equal(treePlacement(synthetic,[300,300,4,s]),null);
  for(const p of roadsideTrees(data))assert.ok(treePlacement(data,p));
  for(const bld of data.buildings){
    const [x,z]=bld.p[0];
    assert.equal(treePlacement(data,[x,z,4,1]),null);
  }
});

test('near and far tree instances have bounded, matching physical heights',async t=>{
  if(!process.env.HOME3D_THREE_MODULE){t.skip('Set HOME3D_THREE_MODULE to a Three.js module path');return;}
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const {treePlacement}=await import('./layers/trees.js');
  const points=[[300,300,4,1e9],[330,300,5,.00001]];
  const context={THREE:T,data,ground:()=>0,loadTile:async()=>({trees:points})};
  const layer=treesLayer(),part=layer.build(context,{key:'test',bounds:[280,280,350,320]});
  await new Promise(resolve=>setTimeout(resolve,0));
  let lod=null;part.traverse(o=>{if(o.isLOD&&!lod)lod=o;});
  const matrix=new T.Matrix4();
  assert.ok(lod?.isLOD);
  for(const level of lod.levels){
    const heights=[];
    level.object.traverse(mesh=>{
      if(!mesh.isInstancedMesh)return;
      mesh.geometry.computeBoundingBox();
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix);
        const box=mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
        heights.push(box.max.y);
      }
    });
    assert.equal(heights.length,2);
    for(const h of heights)assert.ok(h>=6-1e-5&&h<=12+1e-5);
    if(level===lod.levels[0])level.heights=heights.sort((a,b)=>a-b);
    else heights.sort((a,b)=>a-b).forEach((h,i)=>assert.ok(Math.abs(h-lod.levels[0].heights[i])<1e-5));
  }
  layer.dispose(part);
});

test('hill forest canopy fills wooded ground but keeps paths, buildings and water clear',async()=>{
  const {forestCanopy}=await import('./layers/trees.js');
  const all=data.stream.tiles.flatMap(t=>forestCanopy(data,t.bounds));
  assert.ok(all.length>3000);
  assert.deepEqual(forestCanopy(data,data.stream.tiles[0].bounds),forestCanopy(data,data.stream.tiles[0].bounds));
  assert.ok(new Set(all.map(o=>o.c)).size>=6);
  for(const o of all.filter((_,i)=>i%7===0)){
    const p=[o.x,o.z],reach=o.sx*1.15+1;
    for(const r of data.routes)for(let i=1;i<r.p.length;i++)assert.ok(segmentDistance(p,r.p[i-1],r.p[i])>=2.6+reach-1e-6);
    for(const r of data.roads)for(let i=1;i<r.p.length;i++)assert.ok(segmentDistance(p,r.p[i-1],r.p[i])>=r.w/2+1+reach-1e-6);
    for(const w of data.water)assert.ok(!inPolygon(p,w.p));
    assert.ok(o.lift-o.sy>=1.5);
  }
});
