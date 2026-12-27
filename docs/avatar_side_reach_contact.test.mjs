import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {DYNAMIC,makePose,movePose} from './avatar_exercise.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('dynamic side reaches keep the overhead elbow open on both sides', {skip}, async t=>{
  const {avatar,bone,THREE:T}=await load(),move=DYNAMIC.find(m=>m.id==='dynSide'),pose=makePose();
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  let min=180,when=0,detail=[];
  for(let i=-30;i<=600;i++){
    const sec=Math.max(0,i)/60;
    movePose(pose,move,sec);
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,exercise:{pose}});
    if(i<0)continue;
    for(let j=0;j<2;j++){
      if(pose.hands[j].u<140)continue;
      const s=j?'r':'l',el=at('lowerarm'+s);
      const a=at('upperarm'+s).sub(el).angleTo(at('palm'+s).sub(el))*180/Math.PI;
      if(a<min){min=a;when=sec;detail=[s,pose.hands[j].s,pose.hands[j].f,pose.hands[j].u,at('upperarm'+s).distanceTo(at('palm'+s))];}
    }
  }
  t.diagnostic(`minimum overhead elbow ${min.toFixed(1)}° at ${when.toFixed(2)}s ${detail.map(x=>typeof x==='number'?x.toFixed(1):x)}`);
  assert.ok(min>60,'overhead arm folds back on itself');
});
