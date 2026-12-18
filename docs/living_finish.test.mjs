import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {makeWindowFurniture} from './living_window.js';
import {paddedBox,windowFan,fan,batchParts,quilt,ledgeDetails} from './living_finish.js';
import {makeLivingTable} from './living_table.js';
const file=process.env.HOME3D_THREE_MODULE;
const T=file?await import(pathToFileURL(file)):null;
const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
test('window fan clears coffee table and left window pier',()=>{
 const f=windowFan,t=m.furniture.find(f=>f.id==='客廳-4');
 assert.ok(f.x-f.w/2>659.2 && f.y+f.w/2<t.y-t.w/2);
});
test('room assemblies retain realistic bounds and batch small details',{skip:!T},()=>{
 const ctx=new Proxy({},{get:()=>()=>{}});
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 try{
  const bounds=g=>new T.Box3().setFromObject(g);
  const table=new T.Group();makeLivingTable(T,table);batchParts(T,table);
  assert.equal(bounds(table).min.y,0);assert.ok(bounds(table).max.y<70);
  assert.equal(table.children.length,2);assert.equal(bounds(table).max.z,42);
  const rack=new T.Group(),curtain=new T.Group(),stand=new T.Group(),cloth=new T.Group(),ledge=new T.Group();
  assert.ok(!makeWindowFurniture(T,rack,{id:'unrelated'}));
  for(const [g,id] of [[rack,'客廳掃描-10'],[curtain,'客廳-6']]){
    const f=m.furniture.find(f=>f.id===id);
    assert.ok(makeWindowFurniture(T,g,f,f.w,f.d,f.h));batchParts(T,g);assert.ok(g.children.length<=2);
  }
  assert.ok(bounds(rack).max.x<=31 && bounds(rack).min.y>=-.001);
  assert.ok(bounds(curtain).max.y<=220 && bounds(curtain).min.y===0);
  fan(T,stand,40,101);assert.ok(bounds(stand).max.y<=101);
  quilt(T,cloth,71,77,80);assert.ok(bounds(cloth).min.y>0);
  ledgeDetails(T,ledge,0,65,169,242.8,147,55);assert.ok(bounds(ledge).min.y>=55);
 }finally{delete globalThis.document;}
});

test('rounded bedding keeps the measured envelope and central dog contact height',{skip:!T},async()=>{
  const {blankets,blanketThickness}=await import('./dog_sofa.js');
  for(const [w,h,d] of [[94,14,187],...blankets.map(([, ,z,w,d])=>[w,blanketThickness(z),d])]){
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d));
    const before=new T.Box3().setFromObject(mesh);
    paddedBox(T,mesh,3,h!==14);
    assert.ok(new T.Box3().setFromObject(mesh).equals(before));
    const ray=new T.Raycaster(new T.Vector3(0,30,0),new T.Vector3(0,-1,0));
    assert.equal(ray.intersectObject(mesh)[0].point.y,h/2);
    ray.ray.origin.set(w/2-.2,30,d/2-.2);
    assert.equal(ray.intersectObject(mesh).length,0);
  }
});
