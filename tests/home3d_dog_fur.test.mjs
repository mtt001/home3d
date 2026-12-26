import test from 'node:test';
import assert from 'node:assert/strict';
import {coat} from '../docs/dog_naturals.js';
import {dress,furTier} from '../docs/dog_fur.js';
import {dressPart,dropHair,thinCoat} from '../docs/dog_looks.js';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

test('fur tier',()=>{
  assert.deepEqual(['0','low','medium','high'].map(v=>furTier('?dogFur='+v)),[0,0,1,2]);
});
test('a slow device is told apart from the iPad and the Mac',()=>{
  const win=(search,cores,memory)=>({location:{search},navigator:{hardwareConcurrency:cores,deviceMemory:memory}});
  assert.ok(!thinCoat(undefined)&&!thinCoat(win('',8))&&!thinCoat(win('',4))&&!thinCoat(win('?dogFur=medium',8,8)));
  for(const slow of [win('?dogFur=0',8),win('?dogFur=low',8),win('',2),win('',8,2)])assert.ok(thinCoat(slow));
});
const three=process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE;
for(const dog of ['maji','sara'])test(dog+' sculpt carries its own hair, sheds it on a slow device and dries after shaking',{skip:!three},async()=>{
  const T=await import(three);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(three)));
  const bytes=readFileSync(new URL('../docs/assets/dogs/'+dog+'-sculpt-v4.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  const root=new T.Group();
  for(const name of ['body','tail','head','front-near-hip']){
    const holder=new T.Group(),src=scene.getObjectByName(name);
    holder.name='sculpt-'+name;
    const mesh=new T.Mesh(src.geometry.clone(),src.material.clone());
    holder.add(mesh);root.add(holder);dressPart(T,mesh,name,dog==='sara');coat(mesh);
    const bare=new T.Mesh(src.geometry,src.material);dropHair(bare);
    assert.ok(bare.geometry.index.count<src.geometry.index.count,name+' keeps its hair');
  }
  const step=dress(T,root,2,dog==='sara');
  assert.equal(root.getObjectsByProperty('name','dog-fins').length,0);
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
  const whisk=root.getObjectByName('dog-whiskers');
  step(1,{speed:98,phase:2,cameraDistance:85});
  step(.1,{cameraDistance:85});
  assert.ok(whisk.visible&&rib.uniforms.effort.value>.1);
  assert.ok(pad.uniforms.pressure.value>.8);
  assert.match(rib.fragmentShader,/dogGrain/);
  const mat=root.getObjectByName('sculpt-body').children[0].material,rough=mat.roughness;
  step(1,{activity:'shake',cameraDistance:200});
  assert.ok(mat.roughness<rough);
  step(16,{cameraDistance:600});
  assert.ok(!whisk.visible);
  assert.equal(mat.roughness,rough);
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
