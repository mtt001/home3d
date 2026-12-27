import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {MOBILITY,makePose,movePose} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('hip flexor stretch keeps fingertips at the sides of the hips', {skip},async t=>{
  const {avatar,bone,THREE:T}=await load(),move=MOBILITY.find(m=>m.id==='hipFront'),p=makePose();
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  let lateral=Infinity,vertical=Infinity,count=0;
  for(let i=-35;i<=280;i++){
    const sec=Math.max(0,i)/60;movePose(p,move,sec);
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,exercise:{pose:p}});
    if(i<0||sec<3.2||sec>4.5)continue;
    const l=at('upperlegl'),r=at('upperlegr'),side=l.clone().sub(r).normalize(),mid=l.clone().lerp(r,.5);
    for(const [s,sign] of [['l',1],['r',-1]]){
      const tip=at('fingers'+s).sub(mid);
      lateral=Math.min(lateral,sign*tip.dot(side));vertical=Math.min(vertical,tip.y);
    }
    count++;
  }
  t.diagnostic(`frames ${count}, lateral fingertip ${lateral.toFixed(2)} cm, height above hip ${vertical.toFixed(2)} cm`);
  assert.ok(count>30);
  assert.ok(lateral>19&&vertical>0,'fingers point into the pelvis');
});
