import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {refineFace,bindFaceExpression} from '../docs/dog_fur_shape.js';
import {sculptFace} from '../docs/dog_naturals.js';
const three=process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE;
for(const dog of ['maji','sara'])test(dog+' refined face stays finite and unchanged at rest and during repeated expressions',{skip:!three},async()=>{
  const T=await import(three);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(three)));
  const bytes=readFileSync(new URL('../docs/assets/dogs/'+dog+'-sculpt-v4.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  const mesh=scene.getObjectByName('head');
  refineFace(T,mesh,dog==='sara');
  const flex=bindFaceExpression(mesh,sculptFace(mesh,dog==='sara'));
  const p=mesh.geometry.attributes.position;
  for(const blink of [0,.5,1,0]){
    flex(0,0,blink,1,0);
    assert.ok(p.array.every(Number.isFinite));
    const version=p.version;
    flex(0,0,blink,1,0);
    assert.equal(p.version,version);
  }
  flex(0,.5,1,1,.2);
  const version=p.version;
  for(let i=0;i<300;i++)flex(0,.5,1,1,.2);
  assert.equal(p.version,version);
  assert.ok(p.array.every(Number.isFinite));
  flex(.1,.5); // fetch_bite supplies two arguments
  assert.ok(p.array.every(Number.isFinite));
});
