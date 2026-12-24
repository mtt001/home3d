// Ball trees by the pavement: uneven, darker underneath, in the same draw call as the other blobs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {makeKit,buildMeshes} from './layers/detail_kit.js';

const three=process.env.HOME3D_THREE_MODULE;

test('crown blobs share the blobs\' one draw call and only they are marked',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three));
  const kit=makeKit();
  kit.blob('front',0,0,0,400,280,350,0x385b3e,true);
  kit.blob('front',900,0,0,13,1,13,0x777b78);
  const group=new T.Group(),made=buildMeshes(T,group,kit,{front:{color:0xffffff}});
  assert.equal(made.length,1);
  assert.deepEqual([...made[0].geometry.attributes.crown.array],[1,0]);
  assert.equal(made[0].geometry.index?.count??made[0].geometry.attributes.position.count,240);
  const shader={vertexShader:'void main(){\n#include <color_vertex>\n#include <begin_vertex>\n}'};
  made[0].material.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/transformed \*=/);
  const plain=makeKit();plain.blob('front',0,0,0,13,1,13,0x777b78);
  assert.equal(buildMeshes(T,new T.Group(),plain,{front:{color:0xffffff}})[0].geometry.attributes.crown,undefined);
});
