import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {terrainColor,terrainLayer,createTerrainContext} from '../docs/world/layers/terrain.js';
import {skyLayer,skyPeriod} from '../docs/world/layers/sky.js';
import {World} from '../docs/world/world.js';
const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href);

test('terrain retains heights and continuous deterministic colors across tiles',()=>{
  const grid={nx:35,nz:3,x0:0,z0:0,step:10,h:Array.from({length:105},(_,i)=>40+i%35)};
  const transform={altitude:0,worldToPlan:()=>[10000,10000]};
  const c=createTerrainContext(T,{grid},transform);
  const layer=terrainLayer(),a=layer.build(c,c.tiles[0]),b=layer.build(c,c.tiles[1]);
  const ac=a.geometry.attributes.color,bc=b.geometry.attributes.color;
  assert.deepEqual([ac.getX(32),ac.getY(32),ac.getZ(32)],[bc.getX(0),bc.getY(0),bc.getZ(0)]);
  assert.equal(a.geometry.attributes.position.getY(32),c.grid.h[32]);
  assert.notDeepEqual(terrainColor(0,0,0,c.grid),terrainColor(0,0,150,c.grid));
  layer.dispose(a);layer.dispose(b);c.material.dispose();c.roadMaterial.dispose();
});

test('sky follows camera and reads daylight without changing scene or leaking on disable',()=>{
  const scene=new T.Scene(),sun=new T.DirectionalLight(),camera=new T.PerspectiveCamera();
  scene.fog=new T.Fog(0xcbe4ef,4500,14000);scene.add(sun);
  const root=new T.Group(),transform={altitude:20,sceneToWorld:(x,y,z)=>[x/100,y/100,z/100]};
  const world=new World({root,context:{THREE:T,transform}});
  world.addLayer(skyLayer({scene,camera,cx:0,cy:0}));world.setEnabled(true);world.update(0,0);
  const group=world.layers.get('sky').loaded.get('all'),sky=group.children[0];
  sun.position.set(760,430,650);assert.equal(skyPeriod(scene),'dusk');
  camera.position.set(100,200,300);world.animate(.1);
  assert.deepEqual(sky.position.toArray(),[1,2,3]);
  assert.equal(sky.material.uniforms.horizon.value.getHex(),0xf0a471);
  assert.ok(world.stats().sky.calls===5);
  let disposed=0;sky.geometry.addEventListener('dispose',()=>disposed++);
  world.setEnabled(false);assert.equal(disposed,1);assert.equal(root.children.length,0);
  assert.deepEqual(sun.position.toArray(),[760,430,650]);
});
