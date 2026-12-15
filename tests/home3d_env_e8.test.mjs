import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createBuildingStreetIndex,describeBuilding,buildingEdges,buildDetailedBuildings} from '../docs/world/layers/buildings_detail.js';
import {buildingsLayer,isHomeBuilding} from '../docs/world/layers/buildings.js';

const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const base=JSON.parse(readFileSync(new URL('../docs/walk3d/stream250/base.json',import.meta.url)));
const tiles=base.stream.tiles.map(t=>JSON.parse(readFileSync(new URL('../docs/walk3d/stream250/'+t.file,import.meta.url))));
const all=tiles.flatMap(t=>t.buildings),index=createBuildingStreetIndex(base);
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);

test('uses mapped footprints, stable inference and street-facing shop clearance',()=>{
  const descriptions=all.map(b=>describeBuilding(b,index));
  assert.ok(descriptions.some(d=>d.shop));
  assert.ok(descriptions.some(d=>d.pitched));
  assert.ok(all.some(isHomeBuilding));
  for(let i=0;i<all.length;i++){
    const d=descriptions[i],b=all[i];
    assert.deepEqual(d,describeBuilding(b,index));
    assert.ok(d.levels>=1&&d.tint&&d.roof);
    if(d.shop){
      assert.ok(d.shop.depth>=.55&&d.shop.depth<=1.35);
      assert.ok(!/^(大湖街|成功路五段)/.test(d.shop.road.n??''));
      assert.ok(buildingEdges(b.p).some(e=>e.a===d.shop.a&&e.b===d.shop.b));
    }
    if(d.pitched)assert.ok(d.levels<=3&&b.p.length===4);
  }
});

test('use tags and mapped POIs select school and public palettes',()=>{
  const p=[[0,0],[10,0],[10,10],[0,10]],b={id:'test',p,h:9,b:0};
  const idx=createBuildingStreetIndex({roads:[],buildings:[]});
  assert.equal(describeBuilding({...b,tags:{building:'school'}},idx).kind,'school');
  const publicIndex=createBuildingStreetIndex({roads:[],buildings:[],poi:[{p:[5,5],k:'hospital'}]});
  assert.equal(describeBuilding(b,publicIndex).kind,'public');
});

t3('batched base and camera-distance detail have finite geometry and dispose',()=>{
  const items=all.filter(b=>!isHomeBuilding(b)).slice(0,8);
  const meshes=buildDetailedBuildings(T,()=>20,items,index);
  assert.equal(meshes.length,2);
  const detail=meshes[1],shader={vertexShader:'#include <project_vertex>',fragmentShader:'#include <dithering_fragment>'};
  detail.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/modelViewMatrix/);
  assert.match(shader.fragmentShader,/265.0, 300.0/);
  for(const m of meshes){
    assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(m.geometry.attributes.position.count%3===0);
  }
  const camera=new T.PerspectiveCamera();
  detail.updateMatrixWorld();camera.position.set(0,30,0);
  detail.onBeforeRender(null,null,camera);assert.ok(detail.geometry.drawRange.count>0);
  camera.position.set(5000,0,5000);
  detail.onBeforeRender(null,null,camera);assert.equal(detail.geometry.drawRange.count,0);
  for(const m of meshes){m.geometry.dispose();m.material.dispose();}
});

t3('streamed tile releases geometry and late loads never attach',async()=>{
  let resolve;
  const pending=new Promise(r=>resolve=r);
  const context={THREE:T,data:base,ground:()=>20,loadTile:()=>pending};
  const layer=buildingsLayer(),group=layer.build(context,base.stream.tiles[0]);
  layer.dispose(group);
  resolve({buildings:all.slice(0,1)});
  await new Promise(r=>setImmediate(r));
  assert.equal(group.children.length,0);
});
