import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// After the throw he only watches: the eyes follow the ball and the dog, the arms hang as when he stands.
test('watching the ball turns his head and leaves his arms alone',{skip},async()=>{
  const {avatar,bone,THREE:T}=await load(),dt=1/60;
  const pose=watch=>{
    avatar.hide();
    for(let f=0;f<120;f++)avatar.update({x:0,z:0,yaw:0,walking:false,visible:true,dt,time:f*dt,watch});
    avatar.root.updateMatrixWorld(true);
    const at=n=>avatar.root.worldToLocal(bone(n).getWorldPosition(new T.Vector3()));
    const face=new T.Vector3(0,0,1).applyQuaternion(bone('head').getWorldQuaternion(new T.Quaternion()));
    return {hands:['palml','palmr','lowerarml','lowerarmr'].map(at),face};
  };
  const still=pose(null);
  const seen=pose({phase:'pick',age:1,gazeTarget:new T.Vector3(200,20,-160)});
  still.hands.forEach((p,i)=>assert.ok(p.distanceTo(seen.hands[i])<2,'joint '+i+' moves '+p.distanceTo(seen.hands[i]).toFixed(1)+' cm'));
  assert.ok(still.face.angleTo(seen.face)*180/Math.PI>20,'the head does not follow');
});
