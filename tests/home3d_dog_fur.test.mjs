import test from 'node:test';
import assert from 'node:assert/strict';
import {density,dress,furTier} from '../docs/dog_fur.js';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

test('fur tier and distance control the instance budget',()=>{
  assert.deepEqual(['0','low','medium','high'].map(v=>furTier('?dogFur='+v)),[0,0,1,2]);
  for(const tier of [0,1,2]){
    let previous=1;
    for(let d=0;d<500;d++){
      const value=density(tier,d);
      assert.ok(value>=0&&value<=previous);
      previous=value;
    }
    assert.equal(previous,0);
  }
});
const three=process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE;
for(const dog of ['maji','sara'])test(dog+' sculpt instances preserve pigments and dry after shaking',{skip:!three},async()=>{
  const T=await import(three);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(three)));
  const bytes=readFileSync(new URL('../docs/assets/dogs/'+dog+'-sculpt-v3.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  const root=new T.Group();
  for(const name of ['body','tail','head']){
    const holder=new T.Group(),src=scene.getObjectByName(name);
    holder.name='sculpt-'+name;
    holder.add(new T.Mesh(src.geometry,src.material.clone()));root.add(holder);
  }
  const step=dress(T,root,2),layers=root.getObjectsByProperty('name','dog-fins');
  assert.equal(layers.length,2);
  step(.1,{cameraDistance:85});
  assert.deepEqual(layers.map(l=>l.geometry.instanceCount),[3900,850]);
  const mat=layers[0].parent.material,rough=mat.roughness;
  step(1,{activity:'shake',cameraDistance:200});
  assert.ok(mat.roughness<rough&&layers[0].geometry.instanceCount<3900);
  step(16,{cameraDistance:600});
  assert.equal(mat.roughness,rough);assert.ok(layers.every(l=>!l.visible));
  for(const l of layers){
    assert.ok(l.geometry.attributes.tint.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1.001));
    assert.equal(l.geometry.attributes.position.count,3);
  }
});
