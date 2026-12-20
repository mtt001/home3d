import test from 'node:test';
import assert from 'node:assert/strict';
import {normalPixels,threadSheen,basin,detail} from './room_weave.js';
test('timber normal follows grain and wraps seams without tilting flat boards',()=>{
  const pixels=new Uint8Array(64);
  assert.deepEqual([...normalPixels(pixels,4).slice(0,4)],[128,128,255,255]);
  pixels[13]=96;
  const tex=normalPixels(pixels,4);
  assert.ok(tex[0]>128&&tex[8]<128);
  assert.equal(tex[1],128);
});
test('steel and cloth share tier control and preserve final output conversion',()=>{
  for(const apply of [threadSheen,basin]){
    const material={},shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};
    apply(material);material.onBeforeCompile(shader);
    assert.equal(Object.values(shader.uniforms)[0],detail);
    assert.match(shader.fragmentShader,/#include <opaque_fragment>/);
  }
});

import {portraitLighting} from './room_portrait.js';
test('portrait light preserves authored fur hooks, idempotence and Low fallback',{skip:!process.env.THREE_MODULE},async()=>{
  const T=await import(process.env.THREE_MODULE);
  const gi={map:new T.Texture(),power:{value:new T.Vector3()}};
  const light=portraitLighting(T,gi,450,340);
  const fur=new T.MeshStandardMaterial(),skin=new T.MeshStandardMaterial();
  fur.onBeforeCompile=s=>s.uniforms.existing={value:1};
  fur.customProgramCacheKey=()=> 'coat';
  light.apply(fur,true);light.apply(skin,false);
  const version=fur.version;
  light.apply(fur,true);
  assert.equal(fur.version,version);
  assert.match(fur.customProgramCacheKey(),/^coat\/room-fur/);
  assert.notEqual(fur.customProgramCacheKey(),skin.customProgramCacheKey());
  for(const mat of [skin,fur]){
    const s={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader};
    mat.onBeforeCompile(s);
    assert.equal(s.uniforms.portraitPower,gi.power);
    assert.match(s.fragmentShader,/vec3 transmission/);
    if(mat===fur)assert.equal(s.uniforms.existing.value,1);
  }
  const eye=new T.MeshBasicMaterial();
  light.apply(eye,true);assert.equal(eye.version,0);
});

test('room dimmer follows companion lights-out and restores probe power without accumulating',{skip:!process.env.THREE_MODULE},async t=>{
  const T=await import(process.env.THREE_MODULE);
  const {createIndoorLight}=await import('./indoor_light.js');
  const {readFileSync}=await import('node:fs');
  const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>{}})})};
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous});
  const hemisphere=new T.HemisphereLight(),white=hemisphere.color.clone();
  const light=createIndoorLight({T,M,cx:450,cy:340,scene:new T.Scene(),renderer:{shadowMap:{render(){}}},sun:new T.DirectionalLight(),hemisphere});
  const shader={...T.ShaderLib.standard,uniforms:{}};
  light.wall.onBeforeCompile(shader);
  light.update({inside:true,furniture:false,day:.75,lamps:1,dt:.3,tier:{name:'iPad',samples:0}});
  const p=shader.uniforms.probePower.value,base=p.clone();
  assert.ok(base.x>0&&base.y>0);
  light.balance();light.dim(1);
  assert.ok(Math.abs(p.x-base.x*.06)<.00001);
  assert.equal(p.y,0);
  light.restoreBalance();
  assert.ok(p.equals(base));assert.ok(hemisphere.color.equals(white));
});

test('desk light tracks the shade after furniture rotation and fades when hidden',{skip:!process.env.THREE_MODULE},async t=>{
  const T=await import(process.env.THREE_MODULE);
  const {lamp}=await import('./room_weave.js');
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous});
  const desk=new T.Group(),scene=new T.Group();
  scene.add(desk);scene.position.set(-450,0,-340);
  desk.position.set(163,0,-36);
  desk.userData.lampUpdate=lamp(T,desk,-49,76,0);
  const light=portraitLighting(T,{map:null,power:{value:new T.Vector3()}},450,340);
  const mat=new T.MeshStandardMaterial(),shader={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader};
  light.apply(mat,true);mat.onBeforeCompile(shader);
  const v=shader.uniforms.portraitDesk.value;
  assert.equal(v.w,0);
  light.desk(desk,.1);
  assert.deepEqual(v.toArray().slice(0,3),[114,103,-36]);
  assert.ok(v.w>0&&v.w<1);
  desk.rotation.y=Math.PI;desk.position.x+=5;
  light.desk(desk,1);
  assert.equal(v.x,217);
  desk.visible=false;
  light.desk(desk,.1);
  assert.ok(v.w>0&&v.w<.5);
  light.desk(null,1);
  assert.ok(v.w<.001);
});

test('only owner hair uses the pigment-dependent rim gain in both outfit shaders',{skip:!process.env.THREE_MODULE},async()=>{
  const T=await import(process.env.THREE_MODULE);
  const light=portraitLighting(T,{map:null,power:{value:new T.Vector3()}},0,0);
  for(const [header,dog,mask] of [
    ['varying vec4 vBody; varying float vRough;',false,'step(1.5,vBody.w)'],
    ['varying float vRough;',false,'step(abs(vRough-.64),.005)'],
    ['',false,'step(abs(roughness-.64),.005)'],
    ['',true,'0.']
  ]){
    const mat=new T.MeshStandardMaterial();
    mat.onBeforeCompile=s=>{s.fragmentShader=header+s.fragmentShader};
    light.apply(mat,dog);
    const shader={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader};
    mat.onBeforeCompile(shader);
    const gain=shader.fragmentShader.split('\n').find(line=>line.includes('float sheenGain='));
    assert.ok(gain.endsWith(','+mask+');'));
    assert.match(shader.fragmentShader,/sheenGain\*fibre/);
    assert.match(shader.fragmentShader,/sheenGain\*rim/);
  }
});
