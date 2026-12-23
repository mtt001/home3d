import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise} from './avatar_exercise.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

test('slippers at home, socks in bed, the same sneakers outdoors and for a workout',{skip},async()=>{
  const {avatar,THREE:T}=await load();
  const step=extra=>avatar.update({x:0,z:0,yaw:0,dt:1/30,visible:true,...extra});
  step();
  const mesh=avatar.root.getObjectByName('outfit-baked'),a=mesh.geometry.attributes;
  const shoes=mesh.userData.parts.filter(p=>p.name.includes('sneaker'));
  assert.ok(shoes.length>=4&&shoes.every(p=>/-[lr]$/.test(p.name)),shoes.map(p=>p.name).join());
  const inShoe=i=>shoes.some(p=>i>=p.vertexStart&&i<p.vertexStart+p.vertexCount*(p.doubleSided?2:1));
  const snap=()=>[a.position,a.color,a.aRough].map(x=>x.array.slice());
  const sneakers=snap();
  const same=()=>snap().every((x,k)=>x.every((v,i)=>!inShoe(Math.floor(i/(k<2?3:1)))||v===sneakers[k][i]));
  const onlyShoes=()=>{for(let i=0;i<a.color.count;i++)if(!inShoe(i))assert.equal(a.color.array[3*i],sneakers[1][3*i]);};
  avatar.setGear({shoes:false});
  step();
  assert.ok(!same(),'slippers indoors');onlyShoes();
  for(const p of shoes.filter(p=>p.name.includes('sole')))
    for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++)
      assert.equal(a.position.array[3*i+1],sneakers[0][3*i+1],'the slipper stands on the same outsole');
  const version=a.color.version;step();assert.equal(a.color.version,version,'no upload per frame');
  const slippers=snap();
  step({seated:true,life:{id:'sleep',t:6,weight:1}});
  assert.ok(snap()[1].some((v,i)=>v!==slippers[1][i]),'socks in bed');onlyShoes();
  const workout=createExercise();workout.start();
  step({exercise:{pose:workout.update(1/30).pose}});
  assert.ok(same(),'sneakers for a workout');
  avatar.setGear({shoes:true});step();
  assert.ok(same(),'sneakers outdoors');
  const indoors=readFileSync(new URL('./fpv.js',import.meta.url),'utf8');
  assert.match(indoors,/setGear\?\.\(\{cap:false, pack:false, shoes:false\}\)/);
});
