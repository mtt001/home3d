import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createTransform,homeFootprint} from './world.js';
import {createTerrainContext} from './layers/terrain.js';
import {softClumps} from './layers/landmarks.js';
import {farGeometry} from './layers/trees.js';

const three=process.env.HOME3D_THREE_MODULE;
const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));

test('a dirt trail writes its own alpha, so its edge thins into the ground',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three));
  const {roadMaterial}=createTerrainContext(T,data,createTransform(homeFootprint(data),data.grid,0));
  assert.ok(roadMaterial.alphaToCoverage&&!roadMaterial.transparent);
  // Coverage only: the canvas keeps its alpha, or the page's light background glows along every trail.
  assert.equal(roadMaterial.blending,T.CustomBlending);
  assert.deepEqual([roadMaterial.blendSrc,roadMaterial.blendDst,roadMaterial.blendSrcAlpha,roadMaterial.blendDstAlpha],
    [T.OneFactor,T.ZeroFactor,T.ZeroFactor,T.OneFactor]);
  const shader={vertexShader:T.ShaderLib.lambert.vertexShader,fragmentShader:T.ShaderLib.lambert.fragmentShader,uniforms:{}};
  roadMaterial.onBeforeCompile(shader);
  // three writes alpha 1 for an opaque material in <opaque_fragment>, which would cut the edge hard again.
  assert.ok(!shader.fragmentShader.includes('#include <opaque_fragment>'));
  assert.match(shader.fragmentShader,/gl_FragColor=vec4\(outgoingLight,diffuseColor\.a\)/);
});

test('hill clumps soften their light without cutting holes, and leave the canes alone',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three)),material=softClumps(new T.MeshLambertMaterial());
  const shader={vertexShader:'',fragmentShader:T.ShaderLib.lambert.fragmentShader,uniforms:{}};
  const discards=shader.fragmentShader.split('discard').length;
  material.onBeforeCompile(shader);
  assert.equal(shader.fragmentShader.split('discard').length,discards);
  assert.match(shader.fragmentShader,/diffuseColor\.g>diffuseColor\.r\*1\.55/);
  assert.match(material.customProgramCacheKey(),/^soft-clumps-v1/);
});

test('a far mapped tree is an uneven two-lobe crown, darker below, with its wood marked',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three)),g=farGeometry(T);
  const {position,wood,color}=g.attributes;
  assert.equal(wood.count,position.count);
  assert.ok(position.count/3<=64,'stays cheap');
  let low=[0,0],high=[0,0];
  for(let i=0;i<position.count;i++){
    if(wood.getX(i))continue;
    const side=position.getY(i)<4.6?low:position.getY(i)>7?high:null;
    if(side){side[0]+=color.getY(i);side[1]++;}
  }
  assert.ok(low[0]/low[1]<.85*high[0]/high[1]);
  g.dispose();
});
