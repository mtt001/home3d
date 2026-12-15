import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createBuildingStreetIndex,describeBuilding,buildingEdges,buildDetailedBuildings,shopBays} from '../docs/world/layers/buildings_detail.js';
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

test('mapped institutions and businesses use their respective palettes',()=>{
  for(const [name,kind] of [
    ['學生宿舍 (女)','school'],['大湖派出所','public'],['大湖分隊','public'],
    ['內湖捷運站','public'],['黃石公廟','public'],['AIT台北辦事處','public'],
    ['波諾義大利料理','commercial'],['鐵花棧町多肉文化市集','commercial']
  ]){
    const b=all.find(b=>b.n===name);
    assert.ok(b,name);
    assert.equal(describeBuilding(b,index).kind,kind,name);
  }
});

test('levels and explicit use take precedence over inference',()=>{
  const b={id:'test',p:[[0,0],[10,0],[10,10],[0,10]],h:15,b:0};
  const idx=createBuildingStreetIndex({roads:[],buildings:[]});
  assert.equal(describeBuilding({...b,tags:{'building:levels':'4'},'building:levels':3,levels:2},idx).levels,4);
  assert.equal(describeBuilding({...b,'building:levels':'3',levels:2},idx).levels,3);
  assert.equal(describeBuilding({...b,levels:2},idx).levels,2);
  assert.equal(describeBuilding(b,idx).levels,5);
  assert.equal(describeBuilding({...b,tags:{building:'house',shop:'bakery'}},idx).kind,'commercial');
  assert.equal(describeBuilding({...b,tags:{building:'house'}},idx).kind,'residential');
});

test('shop bays reach the local ground on sloping streets',()=>{
  const e={a:[0,0],b:[12,0],n:[0,1],len:12,depth:1};
  const bays=shopBays(e,(x,z)=>x*.2+z*.3);
  assert.ok(bays.length>1);
  assert.ok(bays.every((b,i)=>b.base<b.columnBase&&b.columnBase<b.y&&(!i||b.y>bays[i-1].y)));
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
