import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';

test('free indoor walking supports a nearly straight knee at mid-stance', {skip:!process.env.HOME3D_THREE_MODULE}, async () => {
  const {avatar,bone,feet,THREE:T}=await load();
  const pos=n=>bone(n).getWorldPosition(new T.Vector3());
  const rad=180/Math.PI;
  for(let i=0;i<150;i++) avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60});
  const stand=(pos('upperlegl').y+pos('upperlegr').y)/2;
  const frames=[];
  for(let i=0;i<420;i++){
    avatar.update({x:0,z:-i*110/60,yaw:0,walking:true,freeWalk:true,walkDistance:i*110/60,visible:true,dt:1/60});
    avatar.root.updateMatrixWorld(true);
    if(i<180)continue;
    const hip=pos('upperlegl').lerp(pos('upperlegr'),.5);
    const knee=180-pos('upperlegl').sub(pos('lowerlegl')).angleTo(pos('footl').sub(pos('lowerlegl')))*rad;
    frames.push({forward:hip.z-feet[0].getWorldPosition(new T.Vector3()).z,knee,hip:hip.y});
  }
  const peaks=[];
  for(let i=2;i<frames.length-2;i++)
    if(frames[i].forward>15 && frames[i].forward>=frames[i-1].forward && frames[i].forward>frames[i+1].forward && (!peaks.length||i-peaks.at(-1)>18))peaks.push(i);
  assert.ok(peaks.length>=2);
  const end=peaks.at(-1),start=peaks.at(-2);
  const at=f=>frames[Math.round(start+(end-start)*f)];
  assert.ok(at(0).knee>=3 && at(0).knee<=10, 'heel strike '+at(0).knee);
  assert.ok(at(.1).knee<=18, 'loading '+at(.1).knee);
  assert.ok(at(.3).knee<=10.5, 'mid-stance '+at(.3).knee);
  assert.ok(at(.7).knee>=55 && at(.7).knee<=68, 'swing '+at(.7).knee);
  const average=frames.reduce((a,f)=>a+f.hip,0)/frames.length;
  assert.ok(stand-average<2.2, 'pelvis drop '+(stand-average));
  const step=110*(end-start)/120;
  assert.ok(step>=62 && step<=66, 'step '+step);
});
