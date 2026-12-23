import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {getHeapStatistics} from 'node:v8';
import {createFrameInstances} from './world/frame_instances.js';

const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path;
const T=path?await import(pathToFileURL(path).href):null;

function room(count){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,4/3,1,10000);
  camera.position.set(0,400,900);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const paint=[new T.MeshLambertMaterial({color:0xff0000}),new T.MeshLambertMaterial({color:0x00ff00})];
  const meshes=[...Array(count)].map((_,i)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(5,5,5),paint[i%2]);
    mesh.position.set(i%40*10-200,0,(i/40|0)*10-100);scene.add(mesh);return mesh;
  });
  scene.updateMatrixWorld(true);
  return {scene,camera,paint,meshes,frames:createFrameInstances(T,scene)};
}
const batches=scene=>scene.children.filter(o=>o.name==='Frame boxes');

test('a change to a mesh or its material shows in the next frame',{skip},()=>{
  const {scene,camera,paint,meshes,frames}=room(6),masks=meshes.map(m=>m.layers.mask);
  const drawn=()=>{frames.begin(camera);const list=batches(scene).map(b=>b.count).sort();frames.end();return list;};
  assert.deepEqual(drawn(),[6]);                 // one Lambert batch, both colours
  paint[1].opacity=.5;                           // same object, another setting
  assert.deepEqual(drawn(),[3,3]);
  paint[1].opacity=1;
  assert.deepEqual(drawn(),[6]);
  meshes[0].material=new T.MeshBasicMaterial();  // alone in its batch: drawn by itself
  assert.deepEqual(drawn(),[5]);
  scene.remove(meshes[1],meshes[2]);
  assert.deepEqual(drawn(),[3]);
  assert.deepEqual(meshes.map(m=>m.layers.mask),masks);
  frames.dispose();
});

// The batch name was built anew for every box on every frame (about 800 bytes a
// box), which was most of the page's garbage and its pauses.
test('a still room packs without making garbage',{skip},()=>{
  const {camera,frames}=room(800);
  const frame=()=>{frames.begin(camera);frames.end();};
  for(let i=0;i<200;i++)frame();
  let grown=0,heap=getHeapStatistics().used_heap_size;
  for(let i=0;i<300;i++){frame();const now=getHeapStatistics().used_heap_size;grown+=Math.max(0,now-heap);heap=now;}
  assert.ok(grown/300<60*1024,`${Math.round(grown/300/1024)} KB per frame`);
  frames.dispose();
});
