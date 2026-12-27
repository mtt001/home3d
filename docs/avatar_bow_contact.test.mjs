import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {BADUANJIN,makePose,movePose} from './avatar_exercise.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('the bow crosses one wrist in front of the other without overlapping hands', {skip},async t=>{
  const {avatar,bone,THREE:T}=await load(),move=BADUANJIN.find(m=>m.id==='bdjBow'),p=makePose();
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  let min=Infinity,when=0;
  for(let i=-30;i<=move.repTime*move.reps*60;i++){
    const sec=Math.max(0,i)/60;movePose(p,move,sec);
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,exercise:{pose:p}});
    if(i<0)continue;
    const phase=(sec/move.repTime)%1;
    if(!(phase>.07&&phase<.31||phase>.79&&phase<.98))continue;
    const a=at('palml'),b=at('fingersl'),c=at('palmr'),d=at('fingersr');
    for(let j=0;j<=10;j++)for(let k=0;k<=10;k++){
      const dist=a.clone().lerp(b,j/10).distanceTo(c.clone().lerp(d,k/10));
      if(dist<min){min=dist;when=sec;}
    }
  }
  t.diagnostic(`crossed hand centre lines ${min.toFixed(2)} cm at ${when.toFixed(2)}s`);
  assert.ok(min>5,'hands pass through each other');
});
