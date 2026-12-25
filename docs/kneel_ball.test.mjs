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

// Muzzle positions relative to the owner, sampled from the two real fetch scenes.
test('both dogs receive a forward offer with a supported free hand', {skip}, async()=>{
  const {avatar,THREE:T,bone}=await load();
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  const distance=(p,a,b)=>{
    const d=b.clone().sub(a), u=Math.max(0,Math.min(1,p.clone().sub(a).dot(d)/d.lengthSq()));
    return p.distanceTo(a.clone().addScaledVector(d,u));
  };
  for(const [x,y,z] of [[10.86,28.24,-33.87],[-33.01,25.56,.23]]){
    const target=new T.Vector3(x,y,z);
    for(let i=0;i<120;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,
      play:{phase:'give',underhand:false,age:1,weight:1,bend:1,target}});
    const hand=at('palmr'),fore=at('lowerarmr'),free=at('palml');
    const ball=bone('palmr').localToWorld(new T.Vector3(0,.24,0));ball.y+=5.5;
    const gaze=new T.Vector3(0,0,1).applyQuaternion(bone('head').getWorldQuaternion(new T.Quaternion()))
      .angleTo(target.clone().sub(at('head')))*180/Math.PI;
    const thighs=['l','r'].map(s=>[at('upperleg'+s),at('lowerleg'+s)]);
    const clearance=Math.min(...thighs.map(([a,b])=>distance(hand,a,b)),...thighs.map(([a,b])=>distance(fore,a,b)));
    const support=distance(free,...thighs[0]);
    console.log('REAL_OFFER', {target:target.toArray(),ball:ball.distanceTo(target),gaze,clearance,support});
    assert.ok(ball.distanceTo(target)<3,'ball reaches the muzzle');
    assert.ok(gaze<25,'eyes follow the muzzle');
    assert.ok(clearance>12,'reaching arm clears both thighs');
    assert.ok(support<17,'free hand rests on the raised thigh');
  }
});

test('omitting yaw during a give does not accumulate the offer turn', {skip}, async()=>{
  const {avatar,THREE:T}=await load();
  const target=new T.Vector3(-33,25.56,.23);
  const opts={x:0,z:0,visible:true,dt:1/60,play:{phase:'give',age:1,weight:1,bend:1,target}};
  avatar.update({...opts,yaw:0});
  for(let i=0;i<60;i++) avatar.update(opts);
  assert.ok(Math.abs(avatar.root.rotation.y)<1.6,'offer remains within turn limit');
});
