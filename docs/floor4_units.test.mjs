// The neighbouring flats are faint ghost walls: two draws in all, scaled with the wall height.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildFloor4Units} from './floor4_units.js';

const lib=process.env.HOME3D_THREE_MODULE;
test('the neighbours are one mesh per material and follow the wall height',{skip:!lib},async()=>{
  const T=await import(lib);
  globalThis.document={createElement:()=>({getContext:()=>({fillText(){}})})};
  const data=JSON.parse(readFileSync(new URL('./floor4_units.json',import.meta.url),'utf8'));
  const units=buildFloor4Units(T,new T.Scene(),data,0,0,[]);
  const meshes=units.root.children.filter(o=>o.isMesh);
  assert.equal(meshes.length,2);
  const top=()=>{units.root.updateMatrixWorld(true);const b=new T.Box3();for(const m of meshes)b.expandByObject(m);return [b.min.y,b.max.y];};
  const tallest=Math.max(...data.units4.flatMap(u=>u.walls.map(w=>w.h)));
  assert.deepEqual(top().map(Math.round),[0,Math.round(tallest)]);
  units.setWallScale(.25);
  assert.deepEqual(top().map(Math.round),[0,Math.round(tallest*.25)]);
  delete globalThis.document;
});
