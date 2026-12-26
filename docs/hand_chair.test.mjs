import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {inspect} from './hand_contact_geometry.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

test('plain chair supports both palms across seat heights', {skip}, async()=>{
  const {avatar,THREE:T,bone}=await load();
  const failures=[];
  for(const seatOffset of [0,1,3,5,6,8.2,13.5]){
    avatar.hide();
    const base={x:0,y:0,z:0,yaw:0,visible:true,dt:1/30,seatOffset};
    for(let i=0;i<60;i++)avatar.update({...base,seated:false});
    for(let i=0;i<105;i++)avatar.update({...base,seated:true});
    const {hands}=inspect(T,avatar.root,['l','r']);
    const at=n=>bone(n).getWorldPosition(new T.Vector3());
    for(const side of ['l','r']){
      const wrist=new T.Vector3(0,1,0).applyQuaternion(bone('palm'+side).getWorldQuaternion(new T.Quaternion()))
        .angleTo(at('palm'+side).sub(at('lowerarm'+side)))*180/Math.PI;
      const spread=Math.abs(at('lowerarm'+side).x)-Math.abs(at('upperarm'+side).x);
      if(wrist>=36)failures.push(`offset ${seatOffset} ${side} wrist ${wrist}`);
      if(spread>=(seatOffset<5?8.7:6.2))failures.push(`offset ${seatOffset} ${side} spread ${spread}`);
      if(hands[side].crossings)failures.push(`offset ${seatOffset} ${side} crosses cloth`);
      if(!(hands[side].min>=0&&hands[side].min<1))failures.push(`offset ${seatOffset} ${side} cloth gap ${hands[side].min}`);
    }
  }
  assert.deepEqual(failures,[]);
});
