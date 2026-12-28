import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyPoseGuard} from './journey_pose_guard.js';

const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('the guard limits repeated-time turns and changes to the normalized rig',{skip:!three},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE:T,avatar,bone}=await load();
  avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60});
  const root=avatar.root,guard=createJourneyPoseGuard(T,root);
  const joints=['head','hips','palmr','palml','footr','footl'].map(bone);
  const points=()=>{root.updateMatrixWorld(true);return joints.map(b=>new T.Vector3().setFromMatrixPosition(b.matrixWorld));};
  const before=points(),rotation=root.quaternion.clone(),headQ=joints[0].getWorldQuaternion(new T.Quaternion());
  guard.step(0);
  let group=joints[0];while(group.parent!==root)group=group.parent;
  root.position.x+=40;root.rotation.y+=1;group.position.x+=12;
  // The guard must not update every mesh for each binary-search trial.
  const update=root.updateMatrixWorld;root.updateMatrixWorld=()=>{throw Error('whole-tree update')};
  try{guard.step(0,true);}finally{root.updateMatrixWorld=update;}
  const after=points();
  after.forEach((p,i)=>assert.ok(p.distanceTo(before[i])<=(i>=4?8:6),joints[i].name));
  assert.ok(root.quaternion.angleTo(rotation)<=Math.PI/30);
  assert.ok(joints[0].getWorldQuaternion(new T.Quaternion()).angleTo(headQ)<=Math.PI/30);
});

test('he never falls behind his own walk: fast, at 30 fps and out of the house',{skip:!three},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE:T,avatar}=await load(),root=avatar.root;
  for(const [speed,fps] of [[1,60],[1,30],[1,20],[5,60],[5,30],[20,60]])for(const home of [true,false]){
    const guard=createJourneyPoseGuard(T,root),story=speed/fps;
    let x=0,phase=0;
    root.position.set(0,0,0);guard.step(0);
    for(let f=1;f<=120;f++){
      x+=165*story;phase+=165*story;
      avatar.update({x,z:0,yaw:Math.PI/2,visible:true,walking:true,walkDistance:phase,playback:speed,dt:1/fps});
      guard.step(f*story,true,null,home,story);
      assert.ok(Math.abs(root.position.x-x)<.01,`${speed}x at ${fps} fps, home ${home}: ${(x-root.position.x).toFixed(1)} cm behind`);
      if(!home)assert.ok(!guard.pending,`${speed}x at ${fps} fps: the walk itself is held back at frame ${f}`);
    }
  }
});
