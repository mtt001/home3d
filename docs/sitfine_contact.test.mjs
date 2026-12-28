import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { browsing } from './life_pad.js';

const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);
const update = (avatar,id,t,lap=0) => avatar.update({
  x:0,z:0,yaw:0,visible:true,dt:1/30,seated:true,seatOffset:42,
  life:{id,t,weight:Math.min(1,t/1.5),readerLap:lap,choreography:true}
});

test('a visible full book is already in both hands at pickup', {skip}, async () => {
  const {avatar,THREE:T,bone}=await load(), v=()=>new T.Vector3();
  let visible=0;
  for(let i=0;i<=90;i++){
    update(avatar,'read',i/30);
    const frame=avatar.root.getObjectByName('life-reader');
    if(!frame?.visible || !frame.parent.visible)continue;
    visible++;
    for(const side of ['l','r']){
      const p=frame.worldToLocal(bone('palm'+side).getWorldPosition(v()));
      assert.ok(Math.abs(Math.abs(p.x)-18)<3 && Math.abs(p.y+8)<3 && Math.abs(p.z+3)<3,
        side+' visible book wrist '+p.toArray());
    }
  }
  assert.ok(visible>5);
});

test('supporting palms face the back cover and fingers stay close behind it', {skip}, async () => {
  const {avatar,THREE:T,bone}=await load(), v=()=>new T.Vector3();
  for(let i=0;i<=360;i++){
    update(avatar,'read',i/30,1);
    if(i<90 || i%15 || (i/30)%10>4 && (i/30)%10<8)continue;
    const frame=avatar.root.getObjectByName('life-reader');
    for(const side of ['l','r']){
      const palm=avatar.root.getObjectByName('Palm'+side.toUpperCase());
      const q=frame.getWorldQuaternion(new T.Quaternion()).invert()
        .multiply(palm.getWorldQuaternion(new T.Quaternion()));
      assert.ok(v().set(0,0,-1).applyQuaternion(q).z>.9,side+' palm faces cover');
      for(let f=0;f<4;f++){
        const p=frame.worldToLocal(bone('fseg-'+side+'-'+f+'-c').getWorldPosition(v()));
        assert.ok(p.z>=-2 && p.z<=-.35,side+f+' behind cover '+p.toArray());
      }
    }
  }
});

