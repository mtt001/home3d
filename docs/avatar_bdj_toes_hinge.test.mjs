import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {BADUANJIN,makePose,movePose} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('reach for the feet hinges at the hips with soft knees', {skip},async t=>{
  const {avatar,bone,THREE:T}=await load(),move=BADUANJIN.find(m=>m.id==='bdjToes'),p=makePose();
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  let knee=180,hand=0,count=0;
  const time=move.repTime*1.75;
  for(let i=-40;i<=30;i++){
    movePose(p,move,time+Math.max(0,i)/600);
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,exercise:{pose:p}});
    if(i<0)continue;
    for(const s of ['l','r']){
      const hip=at('upperleg'+s),k=at('lowerleg'+s),foot=at('foot'+s);
      knee=Math.min(knee,hip.clone().sub(k).angleTo(foot.clone().sub(k))*180/Math.PI);
      hand=Math.max(hand,at('palm'+s).distanceTo(foot));
    }
    count++;
  }
  t.diagnostic(`minimum knee ${knee.toFixed(1)}°, maximum wrist to ankle ${hand.toFixed(1)} cm`);
  assert.ok(count>20&&knee>140,'knees fold into a squat during the hinge');
  assert.ok(hand<30,'hands should reach toward the feet');
});
