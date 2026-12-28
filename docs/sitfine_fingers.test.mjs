import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
const skip=!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);
test('relaxed seated fingers curl gently with a stagger and thumb close to the palm', {skip},async()=>{
  const {avatar,THREE:T,bone}=await load(),v=()=>new T.Vector3();
  for(const id of ['tv','music']){
    for(let i=0;i<=720;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,seated:true,seatOffset:42,
      life:{id,seat:{},t:i/60,weight:Math.min(1,i/90),choreography:true}});
    for(const side of ['l','r']){
      const palm=bone('palm'+side);
      const depths=[];
      for(let f=0;f<4;f++){
        const tip=palm.worldToLocal(bone('fseg-'+side+'-'+f+'-c').getWorldPosition(v()));
        depths.push(bone('fseg-'+side+'-'+f+'-a').quaternion.angleTo(new T.Quaternion()));
      }
      // The TV hand still holds the remote after pressing it. Its grip is
      // tighter than the free hand resting on the thigh.
      const remote=id==='tv'&&side==='r';
      assert.ok(depths.every(d=>d>.55&&d<(remote?1.35:1.15)),'curl '+id+' '+side+' '+depths);
      assert.ok(depths[3]-depths[0]>(remote?.2:.4),'stagger '+depths);

    }
  }
});
