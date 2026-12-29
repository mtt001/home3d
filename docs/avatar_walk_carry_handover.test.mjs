import test from 'node:test';
import assert from 'node:assert/strict';

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('walking hands hand over a lead and umbrella at a continuous speed', {skip:!three},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,bone,THREE:T}=await load(),scene=avatar.root.parent;
  const palms=[bone('palml'),bone('palmr')],now=new T.Vector3();
  const last=[new T.Vector3(),new T.Vector3()];
  let most=0,back=1e9;
  for(const speed of [165,450])for(let f=0;f<300;f++){
    scene.userData.leashSide=f<90?-1:1;
    scene.userData.umbrella=f>=150&&f<220;
    avatar.update({x:0,z:-speed*f/60,yaw:0,visible:true,walking:true,walkDistance:4000+speed*f/60,dt:1/60,holdLeash:[1,1]});
    avatar.root.updateMatrixWorld(true);
    palms.forEach((p,i)=>{
      p.localToWorld(now.set(0,.18,0));now.z+=speed*f/60;   // as seen from his body
      if(f>30)most=Math.max(most,now.distanceTo(last[i]));
      if(f>30)back=Math.min(back,-now.z);
      last[i].copy(now);
    });
  }
  assert.ok(most<=5.2,'hand moved '+most.toFixed(2)+' cm');
  assert.ok(back>-20,'a hand trailed '+(-back).toFixed(1)+' cm behind him');
});

test('the hand that takes the umbrella turns into its hold',{skip:!three},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,bone,THREE:T}=await load(),scene=avatar.root.parent,palms=[bone('palml'),bone('palmr')];
  // The same walk twice: without an umbrella, and with one opened after two seconds.
  const walk=from=>{
    scene.userData.umbrella=false;scene.userData.leashSide=0;
    for(let i=0;i<30;i++)avatar.update({x:9999,z:0,yaw:0,visible:false,walking:false,walkDistance:0,dt:1/60,holdLeash:[1,1]});
    const turns=[];
    for(let f=0;f<300;f++){
      const d=165*f/60;
      scene.userData.umbrella=f>=from;
      avatar.update({x:0,z:-d,yaw:0,visible:true,walking:true,walkDistance:4000+d,dt:1/60,holdLeash:[1,1]});
      avatar.root.updateMatrixWorld(true);
      turns.push(palms.map(p=>p.getWorldQuaternion(new T.Quaternion())));
    }
    scene.userData.umbrella=false;scene.userData.leashSide=0;
    return turns;
  };
  const dry=walk(1e9),rain=walk(120);let least=180;
  for(let f=210;f<300;f++)least=Math.min(least,dry[f][1].angleTo(rain[f][1])*180/Math.PI);
  assert.ok(least>=40,'the umbrella hand has turned only '+least.toFixed(0)+' degrees');
});
