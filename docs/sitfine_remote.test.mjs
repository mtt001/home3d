import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
const skip=!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);
test('television retains the tray and lifts the handset before resting', {skip},async()=>{
  const {avatar,THREE:T}=await load(),v=()=>new T.Vector3();
  let start,lift,rest;
  for(let i=0;i<=1200;i++){
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,seated:true,seatOffset:42,
      life:{id:'tv',seat:{},t:i/60,weight:Math.min(1,i/90),choreography:true}});
    if(i===180||i===360||i===1200){
      const remote=avatar.root.getObjectByName('life-remote'),tray=avatar.root.getObjectByName('life-remote-tray');
      assert.ok(remote&&tray,'handset and tray remain in the scene');
      if(i===180)start=remote.getWorldPosition(v());
      if(i===360)lift=remote.getWorldPosition(v());
      if(i===1200)rest=remote.getWorldPosition(v());
    }
  }
  assert.ok(start.distanceTo(lift)>12,'handset lifts to point at the screen');
  assert.ok(rest.distanceTo(lift)>12,'handset returns toward the lap');
});
