import test from 'node:test';
import assert from 'node:assert/strict';

const T=process.env.HOME3D_THREE_MODULE?await import(process.env.HOME3D_THREE_MODULE):null;
const skip=!T&&'needs HOME3D_THREE_MODULE';
const {createFrameInstances}=await import('./frame_instances.js');

function box(scene,{x=0,color='#ffffff',visible=true,map=null,custom=false,instanced=false}={}){
  const geometry=new T.BoxGeometry(2,3,4);
  const material=new T.MeshLambertMaterial({color,map});
  const mesh=instanced
    ?new T.InstancedMesh(geometry,material,1)
    :new T.Mesh(geometry,material);
  mesh.position.x=x;
  mesh.visible=visible;
  if(custom)mesh.onBeforeRender=()=>{};
  scene.add(mesh);
  return mesh;
}

function setup(){
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(70,1,1,500);
  camera.position.z=100;camera.updateMatrixWorld();
  const instances=createFrameInstances(T,scene);
  const batch=()=>scene.children.find(o=>o.isInstancedMesh&&o.name==='Frame boxes');
  return {scene,camera,instances,batch};
}

test('combines eligible Lambert boxes across colors and dimensions, preserving instance colors',{skip},()=>{
  const {scene,camera,instances,batch}=setup();
  const sources=[];
  for(let i=0;i<7;i++)sources.push(box(scene,{x:i*5,color:['#cc2233','#22aa44','#3344cc'][i%3]}));
  scene.updateMatrixWorld();instances.begin(camera);
  const merged=batch();
  assert.ok(merged?.isInstancedMesh,'one temporary InstancedMesh is added');
  assert.equal(merged.count,7);
  assert.ok(sources.every(m=>m.layers.mask===0),'source meshes are hidden while batched');
  const colors=new Set();
  for(let i=0;i<merged.count;i++){const c=new T.Color();merged.getColorAt(i,c);colors.add(c.getHex());}
  assert.deepEqual(colors,new Set(sources.map(m=>m.material.color.getHex())));
  instances.end();
  assert.ok(sources.every(m=>m.visible));
  assert.equal(merged.visible,false);
});

test('each frame rebuilds transforms after movement and restores original layer masks',{skip},()=>{
  const {scene,camera,instances,batch}=setup();
  const a=box(scene,{x:1}), b=box(scene,{x:8});
  a.layers.set(2);b.layers.set(2);camera.layers.enable(2);
  const layers=[a.layers.mask,b.layers.mask];
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  scene.updateMatrixWorld();instances.begin(camera);
  const merged=batch();
  const first=new T.Matrix4();merged.getMatrixAt(0,first);
  a.position.x=31;scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  instances.end();
  assert.deepEqual([a.layers.mask,b.layers.mask],layers);
  scene.updateMatrixWorld();instances.begin(camera);
  const second=new T.Matrix4();batch().getMatrixAt(0,second);
  assert.notDeepEqual(second.elements,first.elements,'moved source is recaptured on the next frame');
  instances.end();
  assert.equal(a.visible,true);assert.equal(b.visible,true);
});

test('skips hidden, differently textured, and custom-rendered meshes while batching existing instances',{skip},()=>{
  const {scene,camera,instances,batch}=setup();
  const eligible=[];
  for(let i=0;i<6;i++)eligible.push(box(scene,{x:i*4}));
  const hidden=box(scene,{visible:false});
  const mapA=new T.Texture(),mapB=new T.Texture();
  const texturedA=box(scene,{map:mapA}),texturedB=box(scene,{map:mapB});
  const custom=box(scene,{custom:true});
  const existing=box(scene,{x:40,instanced:true});
  scene.updateMatrixWorld();instances.begin(camera);
  assert.equal(batch().count,7,'six boxes and one existing unit instance are included');
  assert.equal(hidden.visible,false);
  assert.equal(texturedA.layers.mask,1);assert.equal(texturedB.layers.mask,1);
  assert.equal(custom.layers.mask,1);assert.equal(existing.layers.mask,0);
  instances.end();
  assert.ok(eligible.every(m=>m.visible));
  assert.equal(existing.layers.mask,1);
  assert.equal(batch(),undefined);
  instances.dispose();
  assert.ok(eligible.every(m=>m.visible),'dispose leaves source visibility restored');
});

test('tight culling restores moving instances when they re-enter the view',{skip},()=>{
  const {scene,camera,instances}=setup();
  const mesh=box(scene,{instanced:true});
  mesh.geometry=new T.BoxGeometry(1,100,1);
  mesh.boundingSphere=new T.Sphere(new T.Vector3(),200);
  for(const x of [90,0]){
    mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(x,0,0));
    mesh.instanceMatrix.needsUpdate=true;
    scene.updateMatrixWorld();instances.begin(camera);
    assert.equal(mesh.layers.mask,x?0:1);
    instances.end();
    assert.equal(mesh.layers.mask,1);
  }
});

test('foliage instances preserve scale, excluding edited geometry and transparent surfaces',{skip},()=>{
  const {scene,camera,instances}=setup();
  const leaves=[1,3,2,2].map(radius=>{
    const leaf=new T.InstancedMesh(new T.DodecahedronGeometry(radius,1),new T.MeshLambertMaterial(),1);
    scene.add(leaf);return leaf;
  });
  leaves[2].geometry.translate(1,0,0);
  leaves[3].material.transparent=true;
  scene.updateMatrixWorld();instances.begin(camera);
  const group=scene.children.find(o=>o.name==='Frame foliage');
  assert.equal(group.count,2);
  const m=new T.Matrix4();group.getMatrixAt(1,m);
  assert.equal(m.elements[0],3);
  assert.deepEqual(leaves.map(o=>o.layers.mask),[0,0,1,1]);
  instances.end();
  assert.deepEqual(leaves.map(o=>o.layers.mask),[1,1,1,1]);
});

test('large batches cull offscreen boxes but preserve edge intersections and shadow casters',{skip},()=>{
  const {scene,camera,instances,batch}=setup();
  const facade=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),32);
  for(let i=0;i<32;i++)facade.setMatrixAt(i,new T.Matrix4().makeTranslation(200+i,0,0));
  facade.setMatrixAt(0,new T.Matrix4().makeScale(16,1,1).setPosition(75,0,0));
  facade.castShadow=true;
  scene.add(facade);
  box(scene).castShadow=true;
  scene.updateMatrixWorld();
  for(const [shadow,count] of [[false,2],[true,33],[false,2]]){
    instances.begin(camera,shadow);
    assert.equal(batch().count,count);
    instances.end();
    assert.equal(facade.count,32);
  }
  instances.dispose();
});
