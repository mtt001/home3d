import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
test('a distant seat target cannot stretch the drawn shin', {skip: !process.env.HOME3D_THREE_MODULE}, async()=>{
  const {avatar,bone,THREE:T}=await load();
  const p=n=>bone(n).getWorldPosition(new T.Vector3());
  for(let i=0;i<120;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60});
  const length=()=>p('lowerlegl').distanceTo(p('footl'));
  const rest=length();
  for(let i=0;i<110;i++){
    avatar.update({x:95,z:0,yaw:0,seated:true,seatOffset:8,visible:true,dt:1/60});
    avatar.root.updateMatrixWorld(true);
    assert.ok(Math.abs(length()/rest-1)<=.01, 'shin length '+length());
  }
});
