import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {FITNESS,makePose,movePose} from './avatar_exercise.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('lunge hands stay apart in front of the chest on both sides', {skip}, async t=>{
  const {avatar,bone,THREE:T}=await load(),move=FITNESS.find(m=>m.id==='lunge');
  const p=makePose(),V=()=>new T.Vector3(),at=n=>V().setFromMatrixPosition(bone(n).matrixWorld);
  let closest=Infinity,elbow=180;
  for(let i=-30;i<=408;i++){
    const sec=Math.max(0,i)/60;
    movePose(p,move,sec);
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,exercise:{pose:p}});
    if(i<0||sec%move.repTime<.95||sec%move.repTime>2.45)continue;
    avatar.root.updateMatrixWorld(true);
    const a=at('palml'),b=at('fingersl'),c=at('palmr'),d=at('fingersr');
    for(let j=0;j<=12;j++)for(let k=0;k<=12;k++)
      closest=Math.min(closest,a.clone().lerp(b,j/12).distanceTo(c.clone().lerp(d,k/12)));
    for(const s of ['l','r'])
      elbow=Math.min(elbow,at('upperarm'+s).sub(at('lowerarm'+s)).angleTo(at('palm'+s).sub(at('lowerarm'+s)))*180/Math.PI);
  }
  t.diagnostic(`hand separation ${closest.toFixed(2)} cm, elbow ${elbow.toFixed(1)} degrees`);
  assert.ok(closest>6,'hands overlap in the drawn lunge: '+closest.toFixed(2)+' cm');
  assert.ok(elbow>55,'elbows fold too far');
});
