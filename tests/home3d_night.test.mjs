import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {DUSK,stepDusk,duskTarget,resetDusk,registerLamps,lampRegistry} from '../docs/world/layers/dusk.js';
import {windowLit,createBuildingStreetIndex,buildDetailedBuildings} from '../docs/world/layers/buildings_detail.js';
import {isHomeBuilding} from '../docs/world/layers/buildings.js';
import {parkLampSpots} from '../docs/world/layers/park.js';
import {skyLayer} from '../docs/world/layers/sky.js';
import {World} from '../docs/world/world.js';

const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);

test('dusk fade takes about one second both ways and morning is unlit',()=>{
  resetDusk();
  assert.equal(duskTarget('morning'),0);assert.equal(duskTarget('dusk'),1);
  for(let i=0;i<30;i++)stepDusk(1/60,1);
  assert.ok(DUSK.value>.45&&DUSK.value<.55);
  for(let i=0;i<31;i++)stepDusk(1/60,1);
  assert.equal(DUSK.value,1);
  for(let i=0;i<61;i++)stepDusk(1/60,0);
  assert.equal(DUSK.value,0);
});

test('lit windows are deterministic and 30-50% per building',()=>{
  for(const seed of [1,77,12345,987654321,4242424242]){
    let lit=0,n=0;
    for(let e=0;e<4;e++)for(let f=0;f<12;f++)for(let i=0;i<12;i++){
      const v=windowLit(seed,e,f,i);n++;
      assert.equal(v,windowLit(seed,e,f,i));
      if(v){lit++;assert.ok(v>=.55&&v<=1);}
    }
    assert.ok(lit/n>.22&&lit/n<.58,`seed ${seed}: ${lit/n}`);
  }
});

test('lamp registry unregisters and park lights cover benches, decks and gates',()=>{
  const ctx={},r=lampRegistry(ctx),off=registerLamps(ctx,[{head:[0,5,0],ground:[0,0,0]}]);
  assert.equal(r.sources.size,1);off();assert.equal(r.sources.size,0);
  const spots=parkLampSpots([{kind:'bench',p:[0,0],angle:0},{kind:'bench',p:[9,9]},{kind:'rest',p:[5,5]},{kind:'gate',p:[1,1],angle:0},{kind:'sign',p:[2,2]}]);
  assert.equal(spots.length,3);assert.ok(spots.flat().every(Number.isFinite));
});

t3('buildings carry a per-window lit mask with no extra draw call',()=>{
  const base=JSON.parse(readFileSync(new URL('../docs/walk3d/stream250/base.json',import.meta.url)));
  const tile=JSON.parse(readFileSync(new URL('../docs/walk3d/stream250/'+base.stream.tiles[0].file,import.meta.url)));
  const items=tile.buildings.filter(b=>!isHomeBuilding(b)).slice(0,25);
  const meshes=buildDetailedBuildings(T,()=>20,items,createBuildingStreetIndex(base));
  assert.equal(meshes.length,2);
  const mask=meshes[1].geometry.attributes.aLit.array;
  assert.equal(mask.length,meshes[1].geometry.attributes.position.count);
  const lit=mask.filter(v=>v>0).length,glass=mask.length;
  assert.ok(lit>0&&lit<glass*.2);
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>#include <project_vertex>',fragmentShader:'#include <emissivemap_fragment>#include <dithering_fragment>'};
  meshes[1].material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uDusk,DUSK);assert.match(shader.fragmentShader,/vLit \* uDusk/);
  const far={uniforms:{},vertexShader:'#include <begin_vertex>#include <project_vertex>',fragmentShader:'#include <emissivemap_fragment>#include <dithering_fragment>'};
  meshes[0].material.onBeforeCompile(far);assert.match(far.fragmentShader,/uDusk/);
  for(const m of meshes){m.geometry.dispose();m.material.dispose();}
});

t3('sky adds lamp glow, pools and stars only at dusk, within 3 extra draws',()=>{
  resetDusk();
  const selector={value:'morning'},hud={hidden:false,querySelector:()=>selector};
  const doc={querySelector:()=>hud,getElementById:()=>({textContent:''})};
  globalThis.document=doc;
  try{
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(),root=new T.Group();
    const transform={altitude:20,sceneToWorld:(x,y,z)=>[x/100,y/100,z/100]};
    const context={THREE:T,transform};
    const world=new World({root,context});
    world.addLayer(skyLayer({scene,camera,cx:0,cy:0}));world.setEnabled(true);world.update(0,0);
    const off=registerLamps(context,[{head:[1,6,1],ground:[1,0,1]},{head:[9,6,1],ground:[9,0,1]}]);
    const group=world.layers.get('sky').loaded.get('all');
    const cloud=()=>group.children[1].children[3].material.color.getHex();
    world.animate(.1);
    const morningCloud=cloud(),calls=()=>world.stats().sky.calls;
    assert.equal(calls(),5);assert.equal(group.userData.glow.group.visible,false);
    selector.value='dusk';
    for(let i=0;i<70;i++)world.animate(1/60);
    assert.equal(DUSK.value,1);
    assert.equal(group.userData.glow.group.visible,true);
    assert.equal(calls(),6); // + one instanced pool; glow and stars are Points
    const points=[];group.traverse(o=>{if(o.isPoints&&o.visible)points.push(o);});
    assert.equal(points.length,2);
    assert.equal(group.userData.glow.group.children.find(o=>o.isPoints).geometry.drawRange.count,2);
    assert.notEqual(cloud(),morningCloud);
    selector.value='morning';
    for(let i=0;i<70;i++)world.animate(1/60);
    assert.equal(DUSK.value,0);assert.equal(calls(),5);assert.equal(cloud(),morningCloud);
    off();world.setEnabled(false);assert.equal(DUSK.value,0);
  }finally{delete globalThis.document;}
});

t3('existing near and far facade draws share the solar clock, dim late and never rebuild',async()=>{
  const clock=await import('../docs/world/layers/night_clock.js');
  const base=JSON.parse(readFileSync(new URL('../docs/walk3d/stream250/base.json',import.meta.url)));
  const tile=JSON.parse(readFileSync(new URL('../docs/walk3d/stream250/'+base.stream.tiles[0].file,import.meta.url)));
  const meshes=buildDetailedBuildings(T,()=>20,tile.buildings.filter(b=>!isHomeBuilding(b)),createBuildingStreetIndex(base));
  assert.equal(meshes.length,2);
  const attr=meshes[1].geometry.attributes.aLit;
  const keys=attr.array.filter(k=>k>=1);
  assert.ok(keys.length>60);
  const shaders=meshes.map(m=>{
    const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <emissivemap_fragment>'};
    m.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.uCoverage,clock.windowCoverage);
    assert.match(shader.fragmentShader,/step\([^)]*uCoverage/);
    return shader;
  });
  // At full dusk and coverage the pane key must not amplify radiance.
  const near=shaders[1].fragmentShader;
  const gain=near.match(/uDusk \* glowWindow \* \(([\d.]+)\+([\d.]+)\*fract/);
  assert.ok(gain);
  assert.doesNotMatch(near,/vLit[^;]*\* glowWindow/);
  assert.ok(Number(gain[1])+Number(gain[2])<=1.6,'pre-clock warm window peak');
  const fraction=()=>keys.filter(k=>k-1<clock.windowCoverage.value).length/keys.length;
  try{
    clock.setSolarClock({minute:1200,elevation:-12});
    assert.ok(fraction()>.3&&fraction()<.62);
    assert.equal(shaders[1].uniforms.uSign.value,1);
    clock.setSolarClock({minute:180,elevation:-30});
    assert.ok(fraction()<.2);
    assert.equal(shaders[1].uniforms.uSign.value,0);
    clock.setSolarClock({minute:720,elevation:60});
    assert.equal(fraction(),0);
    assert.equal(attr.version,0);
  }finally{
    clock.setSolarClock(null);
    for(const m of meshes){m.geometry.dispose();m.material.dispose()}
  }
});
