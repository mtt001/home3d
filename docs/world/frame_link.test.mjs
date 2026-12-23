import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createFrameInstances} from './frame_instances.js';

const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const T=path?await import(pathToFileURL(path).href):null;
const skip=!path;

function setup(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,4/3,1,10000);
  camera.position.set(0,400,900);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const paint=new T.MeshLambertMaterial({color:0xff0000});
  const meshes=[...Array(6)].map((_,i)=>{const m=new T.Mesh(new T.BoxGeometry(5,5,5),paint);m.position.x=i*10;scene.add(m);return m;});
  scene.updateMatrixWorld(true);
  const post={name:'post'},calls=[];let target=null;
  const renderer={getRenderTarget:()=>target,setRenderTarget:v=>{target=v;},
    compileAsync(proxy){const list=[];proxy.traverse(o=>list.push(o));let resolve;const done=new Promise(r=>resolve=r);calls.push({list,target,resolve});return done;}};
  const frames=createFrameInstances(T,scene,renderer);
  const frame=()=>{target=post;frames.begin(camera);
    const drawn={batches:scene.children.filter(o=>o.name==='Frame boxes'&&o.visible).length,originals:meshes.filter(m=>m.layers.mask).length};
    target=null;frames.end();return drawn;};
  return {meshes,paint,calls,frames,frame,post,renderer};
}

test('a new batch is drawn only once its shader is linked; until then the originals are',{skip},async()=>{
  const s=setup();
  assert.deepEqual(s.frame(),{batches:0,originals:6});
  assert.equal(s.calls.length,1);
  assert.equal(s.calls[0].list[0].name,'Frame boxes');
  assert.equal(s.calls[0].target,s.post,'linked for the target it is drawn into');
  assert.equal(s.renderer.getRenderTarget(),null);
  assert.deepEqual(s.frame(),{batches:0,originals:6});
  assert.equal(s.calls.length,1,'asked for once');
  s.calls[0].resolve();await null;await null;
  assert.deepEqual(s.frame(),{batches:1,originals:0});
  assert.ok(s.meshes.every(m=>m.layers.mask),'masks are put back');
  s.frames.dispose();
});

test('a batch dropped while linking is freed only after the link',{skip},async()=>{
  const s=setup();s.frame();
  const mesh=s.calls[0].list[0];let freed=0;
  mesh.material.addEventListener('dispose',()=>freed++);
  s.frames.dispose();
  assert.equal(freed,0);
  s.calls[0].resolve();await null;await null;
  assert.equal(freed,1);
});

test('the page hands the renderer to the frame batches',()=>{
  assert.match(readFileSync(new URL('../index.html',import.meta.url),'utf8'),/createFrameInstances\?\.\(THREE,scene,renderer\)/);
});
