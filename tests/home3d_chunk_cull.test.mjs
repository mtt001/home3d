import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {clipStaticBatch} from '../docs/world/layers/clip_static.js';

const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);

function batchMesh(){
  const positions=[];
  for(let chunk=0;chunk<16;chunk++){
    const x=chunk<8?-100:100;
    for(let tri=0;tri<192;tri++){
      positions.push(x,0,-10,x+1,0,-10,x,1,-10);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.drawRange={start:0,count:Infinity};
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial());
  clipStaticBatch(T,mesh);
  return mesh;
}

function updateDrawRange(mesh,camera,x,width=40){
  camera.position.set(x,0,0);
  camera.aspect=width/40;
  camera.lookAt(x,0,-10);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  mesh.onBeforeRender({},null,camera);
}

t3('static batch draw range includes only chunks visible to the updated camera',()=>{
  const mesh=batchMesh(),camera=new T.PerspectiveCamera(60,1,0.1,1000);
  updateDrawRange(mesh,camera,-100);
  assert.equal(mesh.geometry.drawRange.count,8*192*3);
  assert.equal(mesh.geometry.drawRange.start,0);
  updateDrawRange(mesh,camera,100);
  assert.equal(mesh.geometry.index.getX(0),8*192*3);
  assert.equal(mesh.geometry.drawRange.count,8*192*3);
  updateDrawRange(mesh,camera,0,2000);
  assert.equal(mesh.geometry.drawRange.count,16*192*3);
  mesh.geometry.dispose();mesh.material.dispose();
});

t3('single triangle static geometry remains unchanged',()=>{
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,0,-10,1,0,-10,0,1,-10],3));
  geometry.drawRange={start:0,count:Infinity};
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial());
  clipStaticBatch(T,mesh);
  const camera=new T.PerspectiveCamera();camera.position.set(0,0,0);camera.lookAt(0,0,-10);
  camera.updateMatrixWorld(true);camera.updateProjectionMatrix();
  mesh.onBeforeRender({},null,camera);
  assert.equal(geometry.drawRange.count,Infinity);
  geometry.dispose();mesh.material.dispose();
});

t3('picking outside the last view and XR use the complete mesh',()=>{
  const m=batchMesh(),cam=new T.PerspectiveCamera(60,1,.1,1000);
  updateDrawRange(m,cam,100);
  const ray=new T.Raycaster(new T.Vector3(-99.9,.1,0),new T.Vector3(0,0,-1));
  assert.ok(ray.intersectObject(m).length>0);
  assert.equal(m.geometry.drawRange.count,8*192*3);
  m.onBeforeRender({xr:{isPresenting:true}},null,cam);
  assert.equal(m.geometry.drawRange.count,16*192*3);
});
