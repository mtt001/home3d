import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('kneeling ball offer keeps the hand clear and near the mouth', {skip}, async()=>{
  const {avatar,THREE:T,bone}=await load();
  const v=()=>new T.Vector3(), at=n=>bone(n).getWorldPosition(v());
  const target=new T.Vector3(4,40,-48);
  const head=bone('head'), torso=bone('spine2')||bone('torso');
  const relative=()=>torso.getWorldQuaternion(new T.Quaternion()).invert().multiply(head.getWorldQuaternion(new T.Quaternion()));
  const neutral=relative();
  for(let i=0;i<90;i++) avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,
    play:{phase:'give',underhand:false,age:1,weight:1,bend:1,target}});
  const hand=at('palmr'), fore=at('lowerarmr'), hip=at('upperlegr'), knee=at('lowerlegr');
  const line=knee.clone().sub(hip), u=Math.max(0,Math.min(1,hand.clone().sub(hip).dot(line)/line.lengthSq()));
  const ball=bone('palmr').localToWorld(new T.Vector3(0,.24,0)); ball.y+=5.5;
  const metrics={handThigh:hand.distanceTo(hip.clone().addScaledVector(line,u)),ballMouth:ball.distanceTo(target),
    foreThigh:fore.distanceTo(hip.clone().addScaledVector(line,.5)),freeHand:at('palml').distanceTo(at('lowerlegl')),
    headHeight:at('head').y,neckHeight:at('neck').y,headTurn:relative().angleTo(neutral)*180/Math.PI,
    gaze: new T.Vector3(0,0,1).applyQuaternion(head.getWorldQuaternion(new T.Quaternion())).angleTo(target.clone().sub(at('head')).normalize())*180/Math.PI};
  console.log('KNEEL_AFTER',JSON.stringify(metrics));
  assert.ok(metrics.handThigh>12 && metrics.foreThigh>12, 'hand and forearm clear the thigh');
  assert.ok(metrics.ballMouth<3, 'ball meets the muzzle');
  assert.ok(metrics.freeHand<17, 'free hand supports the raised thigh');
  assert.ok(metrics.headTurn<65, 'head remains within a comfortable turn');
});
