import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('the drawn trunk moves forward over the feet during both sofa transfers', {skip}, async()=>{
  const {avatar,THREE:T,bone}=await load(),dt=1/60;
  const p=n=>bone(n).getWorldPosition(new T.Vector3());
  const lean=()=>{
    const hip=p('upperlegl').add(p('upperlegr')).multiplyScalar(.5);
    const shoulder=p('upperarml').add(p('upperarmr')).multiplyScalar(.5);
    const across=p('upperlegr').sub(p('upperlegl')).setY(0).normalize();
    const forward=new T.Vector3(across.z,0,-across.x);
    const trunk=shoulder.sub(hip);
    return Math.atan2(trunk.dot(forward),trunk.y)*180/Math.PI;
  };
  avatar.hide();
  const peaks=[0,0];
  for(let i=0;i<300;i++){
    const seated=i>=90&&i<180;
    avatar.update({x:seated?-49:0,z:seated?-79.5:0,yaw:-Math.PI/2,seated,seatOffset:1,visible:true,dt});
    if(i>=90&&i<150)peaks[0]=Math.max(peaks[0],lean());
    if(i>=180&&i<240)peaks[1]=Math.max(peaks[1],lean());
  }
  for(const peak of peaks)assert.ok(peak>=38&&peak<=55,`drawn trunk peak ${peak.toFixed(1)} degrees`);
});

test('sofa transfers keep each supporting shoe planted', {skip}, async()=>{
  const {avatar,THREE:T,bone}=await load(),dt=1/60;
  const feet=['footl','footr'].map(n=>bone(n));
  avatar.hide();
  let previous=null, worst=0;
  const starts=[null,null];
  for(let i=0;i<300;i++){
    const seated=i>=90&&i<180;
    avatar.update({x:seated?-49:0,z:seated?-79.5:0,yaw:-Math.PI/2,
      seated,seatOffset:1,visible:true,dt});
    const now=feet.map(f=>f.getWorldPosition(new T.Vector3()));
    for(let j=0;j<2;j++){
      if(now[j].y>5.2){starts[j]=null;continue}
      if(!starts[j]||!previous||previous[j].y>5.2)starts[j]=now[j].clone();
      worst=Math.max(worst,Math.hypot(now[j].x-starts[j].x,now[j].z-starts[j].z));
    }
    previous=now;
  }
  assert.ok(worst<1,`supporting ankle moved ${worst.toFixed(2)} cm`);
});
