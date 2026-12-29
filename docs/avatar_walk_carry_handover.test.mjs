import test from 'node:test';
import assert from 'node:assert/strict';

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('walking hands hand over a lead and umbrella at a continuous speed', {skip:!three},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,bone,THREE:T}=await load(),scene=avatar.root.parent;
  const palms=[bone('palml'),bone('palmr')],now=new T.Vector3();
  const last=[new T.Vector3(),new T.Vector3()];
  let most=0;
  for(let f=0;f<300;f++){
    scene.userData.leashSide=f<90?-1:1;
    scene.userData.umbrella=f>=150&&f<220;
    avatar.update({x:0,z:-165*f/60,yaw:0,visible:true,walking:true,walkDistance:4000+165*f/60,dt:1/60,holdLeash:[1,1]});
    avatar.root.updateMatrixWorld(true);
    palms.forEach((p,i)=>{
      p.localToWorld(now.set(0,.18,0));
      if(f>30)most=Math.max(most,now.distanceTo(last[i]));
      last[i].copy(now);
    });
  }
  assert.ok(most<=6,'hand moved '+most.toFixed(2)+' cm');
});
