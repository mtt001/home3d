import test from 'node:test';
import assert from 'node:assert/strict';
import {portraitLighting} from './room_portrait.js';

// Vectors are only stored as uniforms here, so no Three is needed.
class V{constructor(x=0,y=0,z=0,w=0){Object.assign(this,{x,y,z,w})}}
const T={Vector2:V,Vector3:V,Vector4:V};
const HEAD='varying float vRough;\n#include <opaque_fragment>';
function compiled({dog=false,userData={},source=HEAD}={}){
  const material={isMeshStandardMaterial:true,metalness:0,userData,
    onBeforeCompile(){},customProgramCacheKey:()=>'k'};
  portraitLighting(T,{map:{},power:{value:new V()}},0,0).apply(material,dog);
  const shader={uniforms:{},fragmentShader:source};
  material.onBeforeCompile(shader);
  return shader.fragmentShader;
}
const evening=code=>code.match(/float evening=(.*);/)[1];

test('the photographed head gets the lamp-light lift, found by its colour',()=>{
  // The head has a roughness of its own, so the outfit's skin test misses it.
  assert.match(evening(compiled({userData:{portraitShader:true}})),/^smoothstep\([^)]*diffuseColor\.r-diffuseColor\.b\)/);
  assert.match(evening(compiled()),/^skin\*/);
});
test('the lift follows the lamps, fades in daylight and leaves the dogs alone',()=>{
  assert.match(evening(compiled()),/clamp\(bulb\*1\.6-day,0\.,1\.\)$/);
  assert.match(evening(compiled({dog:true,source:'#include <opaque_fragment>'})),/^0\.\*/);
});

test('his hair takes no room sheen: it looked wet and blue, with white triangles far off',async()=>{
  const {readFile}=await import('node:fs/promises');
  const source=await readFile(new URL('./room_portrait.js',import.meta.url),'utf8');
  assert.match(source,/portrait\?'step\(detail\.w,-\.5\)'/);
});
