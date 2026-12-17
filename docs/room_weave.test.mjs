import test from 'node:test';
import assert from 'node:assert/strict';
import { surfaceMap } from './room_weave.js';

test('surfaceMap returns cached neutral procedural linen and tile textures', (t) => {
  const previous = globalThis.document;
  const ops = [];
  const context = new Proxy({}, { get: (_, key) => (...args) => ops.push([key, ...args]) });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  class CanvasTexture { constructor(image) { this.image = image; } }
  const T = { CanvasTexture, SRGBColorSpace: 'srgb' };
  try {
    const linen = surfaceMap(T, 'linen');
    assert.ok(linen);
    assert.equal(linen.image.width, 128);
    assert.equal(linen.image.height, 128);
    assert.equal(linen.colorSpace, 'srgb');
    assert.equal(surfaceMap(T, 'linen'), linen);
    const tile = surfaceMap(T, 'tile');
    assert.ok(tile);
    assert.equal(surfaceMap(T, 'tile'), tile);
    assert.notEqual(tile, linen);
    assert.ok(ops.some(([op]) => op === 'arc'));
    assert.equal(surfaceMap(T, 'unknown'), null);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});

test('surfaceMap safely returns null without a browser canvas', () => {
  const previous = globalThis.document;
  try {
    delete globalThis.document;
    assert.equal(surfaceMap({ CanvasTexture: class {} }, 'linen'), null);
  } finally { if (previous !== undefined) globalThis.document = previous; }
});

import {indoorFinish,setRoomSurfaces} from './living_finish.js';
import * as weave from './room_weave.js';
test('tile repeat is in plan cm; fabrics and reflective finishes remain distinct',()=>{
  const T={RepeatWrapping:1000,MeshStandardMaterial:class{constructor(o){Object.assign(this,o)}}};
  setRoomSurfaces({...weave,surfaceMap:()=>({repeat:{set(x,y){this.xy=[x,y]}}})});
  try{
    const tile=indoorFinish(T,'tile','#fff'),linen=indoorFinish(T,'linen','#fff');
    assert.deepEqual(tile.map.repeat.xy,[1/30,1/30]);
    assert.deepEqual(linen.map.repeat.xy,[2,2]);
    assert.ok(linen.roughness>tile.roughness);
    for(const kind of ['metal','glass']){
      const shader={fragmentShader:'#include <opaque_fragment>'};
      indoorFinish(T,kind).onBeforeCompile(shader);
      assert.match(shader.fragmentShader,/reflect\(/);
      assert.match(shader.fragmentShader,/#include <opaque_fragment>/);
    }
  }finally{setRoomSurfaces(null)}
});
