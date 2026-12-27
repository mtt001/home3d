import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('free walking arms swing in opposition with a soft elbow', {skip}, async(t)=>{
  const {avatar,THREE:T,bone}=await load(),dt=1/60;
  const p=n=>bone(n).getWorldPosition(new T.Vector3());
  const arms=[[],[]],elbows=[],opposed=[];
  avatar.hide();
  for(let i=0;i<90;i++)avatar.update({freeWalk:true,x:0,z:0,yaw:0,visible:true,dt});
  for(let i=0;i<210;i++){
    const d=(i+1)*135*dt;
    avatar.update({freeWalk:true,x:0,z:-d,yaw:0,walking:true,walkDistance:d,visible:true,dt});
    if(i<60)continue;
    const across=p('upperarmr').sub(p('upperarml')).setY(0).normalize();
    const forward=new T.Vector3(across.z,0,-across.x);
    for(const [j,s] of ['l','r'].entries()){
      const upper=p('lowerarm'+s).sub(p('upperarm'+s));
      const lower=p('palm'+s).sub(p('lowerarm'+s));
      arms[j].push(Math.atan2(upper.dot(forward),-upper.y)*180/Math.PI);
      elbows.push(180-upper.clone().negate().angleTo(lower)*180/Math.PI);
    }
    const foot=p('footl').sub(p('footr')).dot(forward);
    if(Math.abs(foot)>20)opposed.push(foot*(arms[0].at(-1)-arms[1].at(-1))<0);
  }
  const ranges=arms.map(a=>Math.max(...a)-Math.min(...a));
  const mean=elbows.reduce((a,b)=>a+b,0)/elbows.length;
  t.diagnostic(`shoulder ranges ${ranges.map(x=>x.toFixed(1))}°, mean elbow ${mean.toFixed(1)}°`);
  for(const range of ranges){
    assert.ok(range>=18&&range<=34,`drawn shoulder swing ${range.toFixed(1)} degrees`);
  }
  assert.ok(mean>=27&&mean<=42,`mean elbow flexion ${mean.toFixed(1)}`);
  assert.ok(opposed.filter(Boolean).length>opposed.length*.85,'arms oppose the legs');
});
