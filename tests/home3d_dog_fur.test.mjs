import test from 'node:test';
import assert from 'node:assert/strict';
import {coat} from '../docs/dog_naturals.js';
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
  for(const name of ['body','tail','head','front-near-hip']){
    const holder=new T.Group(),src=scene.getObjectByName(name);
    holder.name='sculpt-'+name;
    holder.add(new T.Mesh(src.geometry,src.material.clone()));root.add(holder);coat(holder.children[0]);
  }
  const step=dress(T,root,2,dog==='sara'),layers=root.getObjectsByProperty('name','dog-fins');
  assert.equal(layers.length,2);
  const shaderFor=name=>{
    const shader={...T.ShaderLib.standard,uniforms:{}};
    root.getObjectByName('sculpt-'+name).children[0].material.onBeforeCompile(shader);
    return shader;
  };
  const face=shaderFor('head'),rib=shaderFor('body'),pad=shaderFor('front-near-hip');
  assert.match(face.fragmentShader,/catchlight/);
  assert.match(face.vertexShader,/pinna/);
  assert.match(rib.fragmentShader,/flank/);
  assert.match(rib.vertexShader,/transformed=coatCurve/);
  const fin={...T.ShaderLib.standard,uniforms:{}};
  layers[0].material.onBeforeCompile(fin);
  assert.match(fin.vertexShader,/coatCurve\(mix/);
  assert.equal(fin.uniforms.flexion,rib.uniforms.flexion);
  assert.equal(fin.uniforms.settle,rib.uniforms.settle);
  const whisk=root.getObjectByName('dog-whiskers');
  step(1,{speed:98,phase:2,cameraDistance:85});
  step(.1,{cameraDistance:85});
  assert.ok(whisk.visible&&face.uniforms.jaw.value>.2&&rib.uniforms.effort.value>.1);
  assert.ok(pad.uniforms.pressure.value>.8);
  assert.deepEqual(layers.map(l=>l.geometry.instanceCount),[3900,850]);
  const mat=layers[0].parent.material,rough=mat.roughness;
  step(1,{activity:'shake',cameraDistance:200});
  assert.ok(mat.roughness<rough&&layers[0].geometry.instanceCount<3900);
  step(16,{cameraDistance:600});
  assert.ok(!whisk.visible&&face.uniforms.jaw.value<.01);
  assert.equal(mat.roughness,rough);assert.ok(layers.every(l=>!l.visible));
  for(const l of layers){
    assert.ok(l.geometry.attributes.tint.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1.001));
    assert.equal(l.geometry.attributes.position.count,3);
  }
});

import {frameMeter} from '../docs/dog_fur_meter.js';
test('render meter discards warmup and hidden frames',()=>{
  const output={style:{}},doc={body:{append(){}},createElement:()=>output};
  const tick=frameMeter('medium',doc);
  for(let i=1;i<=300;i++)tick(16*i);
  assert.match(output.textContent,/medium.*p50 16.00.*p95 16.00/);
  doc.hidden=true;tick(4820);assert.match(output.textContent,/暖機/);
});

import {posture} from '../docs/dog_fur_motion.js';
test('counterbalance follows the stride, sleep settles the coat, rolling releases it',()=>{
  for(const sara of [true,false]){
    const motion={settle:{},sleep:{},flexion:{},sideCurl:{}};
    const pose=posture(sara,motion);
    const sample=(gait,travel,rest,roll)=>{
      const head={position:{y:0,z:0},rotation:{x:0,y:0,z:0}},tail={rotation:{y:0,z:0}};
      pose(head,tail,gait,1,travel,rest,rest,roll,42);
      return {head,tail};
    };
    const a=sample(1.5,1,0,0);
    assert.ok(motion.flexion.value>0&&a.tail.rotation.y<0);
    const b=sample(1.5+Math.PI,1,0,0);
    assert.ok(motion.flexion.value<0&&b.tail.rotation.y>0);
    const asleep=sample(0,0,1,0);
    assert.ok(asleep.head.position.y<0&&motion.settle.value===1&&motion.sleep.value===1);
    sample(0,0,1,1);
    assert.equal(motion.settle.value,0);
  }
});
