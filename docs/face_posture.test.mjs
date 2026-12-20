import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {movePose,makePose,ROUTINE} from './avatar_exercise.js';
import {balanceSquat} from './face_posture.js';

test('squat balance leaves the jog and floor exercises unchanged',()=>{
  for(const move of [ROUTINE[1],ROUTINE[4],{id:'jog'}]){
    for(let i=0;i<60;i++){
      const pose=movePose(makePose(),move,i/60);
      const before=structuredClone(pose);
      balanceSquat(pose);
      assert.deepEqual(pose,before);
    }
  }
});

const skip=!process.env.HOME3D_THREE_MODULE&&!process.env.THREE_MODULE;
test('cervical axis follows the back when seated, crouching, squatting and petting', {skip},async()=>{
  const {THREE:T,avatar,bone}=await load();
  const world=name=>bone(name).getWorldPosition(new T.Vector3());
  const pitch=name=>Math.asin(new T.Vector3(0,0,1).transformDirection(bone(name).matrixWorld).y);
  const squat=movePose(makePose(),ROUTINE[0],1.3);
  const original=structuredClone(squat);
  const target=new T.Vector3(0,40.4,-38);
  const cases={
    desk:{seated:true,life:{id:'desk',weight:1,t:2}},
    crouch:{crouched:true},
    squat:{exercise:{pose:squat}},
    pet:{dogs:[{x:0,y:-52}],play:{phase:'pet',age:1,weight:1,bend:1,target}}
  };
  for(const [label,pose] of Object.entries(cases)){
    for(let i=0;i<150;i++){
      avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,...pose});
      if(i<100)continue;
      avatar.root.updateMatrixWorld(true);
      const axis=world('head').sub(world('neck')).normalize();
      const spine=world('neck').sub(world('torso')).normalize();
      assert.ok(axis.angleTo(spine)<.20,label+' neck angle '+axis.angleTo(spine));
      if(label==='desk')assert.ok(pitch('torso')<0 && pitch('head')<-.05);
      if(label==='squat')assert.ok(pitch('head')>-.40 && pitch('head')<-.07);
      if(label==='pet')assert.ok(pitch('head')<pitch('torso') && world('palmr').distanceTo(target)<10);
    }
  }
  assert.deepEqual(squat,original,'input pose must not accumulate corrections');
});
