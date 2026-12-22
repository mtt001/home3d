import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {makeSocks} from './life_socks.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

test('he goes to bed in socks and gets the same shoes back',{skip},async()=>{
  const {avatar}=await load();
  avatar.update({x:0,z:0,yaw:0,dt:1/30,visible:true});
  const mesh=avatar.root.getObjectByName('outfit-baked'),a=mesh.geometry.attributes;
  const shoes=mesh.userData.parts.filter(p=>p.name.includes('sneaker'));
  assert.ok(shoes.length>=4&&shoes.every(p=>/-[lr]$/.test(p.name)),shoes.map(p=>p.name).join());
  const before=[a.position,a.color,a.aRough].map(x=>x.array.slice()),socks=makeSocks(avatar.root);
  const version=a.color.version;
  socks(false);assert.equal(a.color.version,version);
  socks(true);
  const inShoe=i=>shoes.some(p=>i>=p.vertexStart&&i<p.vertexStart+p.vertexCount*(p.doubleSided?2:1));
  for(let i=0;i<a.color.count;i++){
    const changed=a.color.array[3*i]!==before[1][3*i]||a.position.array[3*i]!==before[0][3*i];
    if(!inShoe(i))assert.ok(!changed,'only the shoes change');
    else assert.ok(Math.abs(a.color.array[3*i]-.46)<1e-6);
  }
  const once=a.color.version;socks(true);assert.equal(a.color.version,once,'no upload per frame');
  socks(false);
  [a.position,a.color,a.aRough].forEach((x,k)=>assert.deepEqual(x.array,before[k]));
});
