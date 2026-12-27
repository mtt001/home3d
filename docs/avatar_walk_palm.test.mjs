import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('walking palms face the thighs with thumbs forward', {skip}, async()=>{
  const {avatar,bone,THREE:T}=await load();
  const p=n=>bone(n).getWorldPosition(new T.Vector3());
  let inward=1,thumb=1;
  for(const yaw of [0,1.2]){
    avatar.hide();
    for(let i=0;i<150;i++){
      avatar.update({freeWalk:true,x:0,z:-i*1.833,yaw,walking:true,walkDistance:i*1.833,visible:true,dt:1/60});
      if(i<80)continue;
      const across=p('upperlegr').sub(p('upperlegl')).setY(0).normalize();
      const forward=new T.Vector3(across.z,0,-across.x);
      for(const side of ['l','r']){
        const q=bone('palm'+side).getWorldQuaternion(new T.Quaternion());
        const normal=new T.Vector3(0,0,-1).applyQuaternion(q);
        inward=Math.min(inward,normal.dot(across)*(side==='l'?1:-1));
        thumb=Math.min(thumb,p('thumb1'+side).sub(p('palm'+side)).normalize().dot(forward));
      }
    }
  }
  assert.ok(inward>.92,`least inward palm alignment ${inward.toFixed(3)}`);
  assert.ok(thumb>.7,`least forward thumb alignment ${thumb.toFixed(3)}`);
});
