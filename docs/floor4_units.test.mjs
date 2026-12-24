// The neighbouring flats are faint ghost walls: a draw or two per flat, culled by piece, scaled with the wall height.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildFloor4Units} from './floor4_units.js';

const lib=process.env.HOME3D_THREE_MODULE;
test('the neighbours are one mesh per flat and material and follow the wall height',{skip:!lib},async()=>{
  const T=await import(lib);
  globalThis.document={createElement:()=>({getContext:()=>({fillText(){}})})};
  const data=JSON.parse(readFileSync(new URL('./floor4_units.json',import.meta.url),'utf8'));
  const scene=new T.Scene(),units=buildFloor4Units(T,scene,data,0,0,[]);
  const meshes=units.root.children.filter(o=>o.isMesh);
  assert.ok(meshes.length<=data.units4.length*2,`${meshes.length} meshes`);
  assert.ok(meshes.every(m=>m.onBeforeRender!==T.Object3D.prototype.onBeforeRender),'never taken into a batch');
  const top=()=>{units.root.updateMatrixWorld(true);const b=new T.Box3();for(const m of meshes)b.expandByObject(m);return [b.min.y,b.max.y];};
  const tallest=Math.max(...data.units4.flatMap(u=>u.walls.map(w=>w.h)));
  assert.deepEqual(top().map(Math.round),[0,Math.round(tallest)]);
  units.setWallScale(.25);
  assert.deepEqual(top().map(Math.round),[0,Math.round(tallest*.25)]);
  const camera=new T.PerspectiveCamera(45,1,1,100000),shown=(from,to)=>{
    camera.position.set(...from);camera.lookAt(...to);camera.updateMatrixWorld();
    scene.onBeforeRender(null,scene,camera);return meshes.filter(m=>m.visible).length;
  };
  assert.equal(shown([0,8000,1],[0,0,0]),meshes.length,'all seen from high above');
  assert.equal(shown([0,100,0],[0,9000,1]),0,'nothing drawn looking at the sky');
  delete globalThis.document;
});
