import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {buildBuildingCore} from '../docs/building_core.js';
import {createEntryFade,entryGlassOn,joinsEntry} from '../docs/entry_fade.js';

const read=file=>readFileSync(new URL('../docs/'+file,import.meta.url),'utf8');
const model=JSON.parse(read('model.json'));
const door=model.openings.find(o=>o.style==='entry');
const three=process.env.HOME3D_THREE_MODULE;

test('only the two adjoining walls join the apartment entrance',()=>{
  const walls=model.walls.filter(w=>joinsEntry(w,door));
  assert.equal(walls.length,2);
  assert.ok(walls.every(w=>w.x0===door.x0 && w.x1===door.x1));
  assert.equal(joinsEntry({...door,x1:door.x0+20},door),false);
});

test('entry is opaque on foot, during journeys, in XR and with glass off',()=>{
  assert.equal(entryGlassOn(true,false,false,false),true);
  for(const args of [[false],[true,true],[true,false,true],[true,false,false,true]])
    assert.equal(entryGlassOn(...args),false);
});

test('actual entry leaf, handle, header, jambs and landing cladding fade without changing other floors',{skip:!three},async()=>{
  const THREE=await import(pathToFileURL(three).href);
  const {meshes}=buildBuildingCore(THREE,new THREE.Group()).userData.detail;
  const entry=meshes.filter(m=>m.userData.entryFacade);
  assert.deepEqual(entry.map(m=>m.name).sort(),['Core entry dark','Core entry solid','Core entry wall']);
  // The home's own wall ends on the same plane; the cladding stands clear of it, on the corridor side.
  for(const m of entry)assert.ok(m.position.x>=.4&&m.position.x<=1,m.name);
  const html=read('index.html');
  // Exercise the actual opening builder with only the entrance in the plan.
  const start=html.indexOf('const leafMat =');
  const end=html.indexOf("} else if (o.type === 'canopy')",start);
  assert.ok(start>0 && end>start);
  const make=new Function('THREE','M','OPEN','openRoot','wallMat','cx','cy','entryMeshes',
    'const headers=[],exteriorOpeningHeaders=[];'+html.slice(start,end)+'}}');
  const root=new THREE.Group(),paint=new THREE.MeshLambertMaterial();
  make(THREE,model,[door],root,paint,0,0,entry);
  root.traverse(o=>{if(o.isMesh)assert.ok(entry.includes(o),'unregistered leaf, hardware, header or jamb');});
  assert.ok(entry.length>12);
  const sync=createEntryFade(entry);
  sync(true);
  for(const m of entry){
    assert.ok(m.material.transparent && m.material.opacity===.18 && !m.material.depthWrite);
    assert.equal(m.castShadow,false);
  }
  assert.equal(paint.opacity,1);
  assert.equal(meshes.find(m=>m.name==='Core detail wall').material.opacity,1);
  sync(false);
  assert.ok(entry.every(m=>m.material.opacity===1 && !m.material.transparent && m.material.depthWrite));
});

test('returning from FPV does not bake opaque entrance walls into static render batches',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const {createHomePerformance}=await import('../docs/world/home_performance.js');
  const scene=new T.Scene(),openRoot=new T.Group(),lowerFloors=new T.Group(),furnitureRoot=new T.Group();
  scene.add(openRoot,lowerFloors,furnitureRoot);
  const paint=new T.MeshLambertMaterial();
  for(let i=0;i<12;i++)openRoot.add(new T.Mesh(new T.BoxGeometry(5,100,5),paint));
  const frame=openRoot.children.slice(0,3);
  const sync=createEntryFade(frame);
  const perf=createHomePerformance({THREE:T,scene,openRoot,lowerFloors,furnitureRoot,homeObjects:[furnitureRoot]});
  perf.setWorld(true);
  perf.setFpv(true);
  perf.setFpv(false);
  sync(true);
  assert.ok(frame.every(m=>m.visible && m.material.opacity===.18));
  assert.ok(openRoot.children.slice(3).some(m=>!m.visible),'ordinary static pieces still batch');
});
