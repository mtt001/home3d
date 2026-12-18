// HOME3D-PERF-RECHECK: pins the savings found when the street/night/vehicle layers were re-measured.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {World} from '../docs/world/world.js';
import {skyLayer} from '../docs/world/layers/sky.js';
import {resetDusk} from '../docs/world/layers/dusk.js';
import {attachAvatarOutfit} from '../docs/avatar_outfit.js';

const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');

t3('the world sky dome is skipped while the walk draws its own covering dome, and the stars keep following the camera',()=>{
  resetDusk();
  const selector={value:'morning'},hud={hidden:false,querySelector:()=>selector};
  globalThis.document={querySelector:()=>hud,getElementById:()=>({textContent:''})};
  try{
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(),root=new T.Group();
    camera.position.set(700,50,-300);camera.updateMatrixWorld(true);
    const transform={altitude:20,sceneToWorld:(x,y,z)=>[x/100,y/100,z/100]};
    const context={THREE:T,transform};
    const world=new World({root,context});
    world.addLayer(skyLayer({scene,camera,cx:0,cy:0}));world.setEnabled(true);world.update(0,0);
    const group=world.layers.get('sky').loaded.get('all'),dome=group.children[0],calls=()=>world.stats().sky.calls;
    world.animate(.1);
    const walking=calls();assert.ok(dome.visible);
    context.journeyActive=true;world.animate(.1);
    assert.equal(dome.visible,false,'covered dome must not be drawn during the walk');
    assert.equal(calls(),walking-1,'exactly one full-screen draw saved');
    const stars=group.children.find(o=>o.isPoints);
    assert.ok(stars&&stars.parent===group,'stars hang off the group, not the hidden dome');
    assert.ok(stars.position.distanceTo(dome.position)<1e-9,'stars follow the dome centre');
    context.journeyActive=false;world.animate(.1);assert.ok(dome.visible);assert.equal(calls(),walking);
  }finally{delete globalThis.document;}
});

t3('the baked 39k-triangle outfit is frustum culled by a sphere that still covers every bone',()=>{
  const normalized=new T.Group(),bones={};
  const make=(name,parent,x,y,z)=>{const b=new T.Bone();b.name=name;b.position.set(x,y,z);parent.add(b);bones[name.toLowerCase()]=b;return b;};
  const torso=make('Torso',normalized,0,0,0);
  for(const [side,sign] of [['L',1],['R',-1]]){
    const upper=make('UpperArm.'+side,torso,sign*.48,.55,0),lower=make('LowerArm.'+side,upper,sign*.12,-.7,0);
    make('Palm.'+side,lower,0,-.75,0);
  }
  normalized.updateMatrixWorld(true);
  attachAvatarOutfit({THREE:T,normalized,bones});
  const outfit=torso.children.find(o=>o.name==='outfit-baked');
  assert.ok(outfit,'outfit baked');
  assert.equal(outfit.frustumCulled,true);
  const sphere=outfit.geometry.boundingSphere;assert.ok(sphere&&sphere.radius>0);
  for(const b of Object.values(bones)){
    const p=new T.Vector3().setFromMatrixPosition(b.matrixWorld);
    assert.ok(p.distanceTo(sphere.center)<=sphere.radius,'bone '+b.name+' inside the cull sphere');
  }
});

test('traffic batches are culled by the box around their moving cars, not drawn whole',()=>{
  const src=read('docs/world/layers/traffic.js');
  assert.doesNotMatch(src,/mesh\.frustumCulled=false/,'vehicle batches must be frustum culled');
  assert.match(src,/mesh\.boundingSphere=new T\.Sphere\(\)/);
  assert.match(src,/b\.box\.getCenter\(sphere\.center\)/,'sphere refreshed from the cars every animate');
});

test('the four walk pool lights are hidden in the morning so lit materials run one point light, not five',()=>{
  const src=read('docs/world/journey_lighting.js');
  assert.match(src,/lights\.forEach\(l=>\{l\.visible=dusk;\}\)/);
  assert.match(src,/Array\.from\(\{length:4\}/,'pool size stays fixed (no recompiles while lit)');
  assert.doesNotMatch(src,/fixtures\.filter\(/,'no per-frame array + sort for the nearest ceiling fixture');
});
