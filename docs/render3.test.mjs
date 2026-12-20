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
