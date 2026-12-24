import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {scan,render,actions,clearance} from './fitness_pose_preview.mjs';
const skip=!process.env.HOME3D_THREE_MODULE;
test('sample every exercise on the real rig', {skip}, async()=>{
 const results=await scan();
 assert.equal(results.length,actions.length);
 for(const {id,frames} of results){
  assert.equal(frames.length,12,id);
  for(const {points} of frames)for(const p of Object.values(points))assert.ok(p.every(Number.isFinite),id);
 }
 const limits={yoWarrior:1.4,kneeTouch:1.4,bdjBow:1.45,tcCloud:1.75,tcMane:1.6};
 const measurements=Object.fromEntries(results.map(m=>[m.id,clearance(m)]));
 for(const [id,min] of Object.entries(limits))
  assert.ok(measurements[id]>=min,`${id}: clearance ${measurements[id].toFixed(3)} < ${min}`);
 if(process.env.FITNESS_EVIDENCE){
  render(results,process.env.FITNESS_EVIDENCE);
  writeFileSync(process.env.FITNESS_EVIDENCE+'/joints.json',JSON.stringify(results));
  writeFileSync(process.env.FITNESS_EVIDENCE+'/clearance.json',JSON.stringify(measurements,null,2));
 }
});

test('both elbows follow continuous paths at 60 fps across all five corrected moves',{skip},async t=>{
  const {load}=await import('./motion_fixture.mjs');
  const {makePose,movePose,moveLength}=await import('../docs/avatar_exercise.js');
  const {avatar,THREE,bone}=await load();
  let time=0;
  const peaks={};
  for(const id of ['yoWarrior','kneeTouch','bdjBow','tcCloud','tcMane']){
    const move=actions.find(m=>m.id===id),pose=makePose();
    let prev,max=0,frame=0;
    // Settle the rig at the first pose before measuring the move itself.
    for(let f=-60;f<moveLength(move)*60;f++){
      movePose(pose,move,Math.max(f,0)/60);
      avatar.update({x:0,z:0,yaw:0,dt:1/60,time:time+=1/60,visible:true,exercise:{pose}});
      avatar.root.updateMatrixWorld(true);
      const elbows=['lowerarml','lowerarmr'].map(n=>bone(n).getWorldPosition(new THREE.Vector3()));
      if(f>0) for(const [i,p] of elbows.entries()){
        const d=p.distanceTo(prev[i]);
        if(d>max){max=d;frame=f;}
      }
      prev=elbows;
    }
    t.diagnostic(id+' max cm/frame '+max+' at '+frame);
    peaks[id]={max,frame};
  }
  if(process.env.FITNESS_EVIDENCE) writeFileSync(process.env.FITNESS_EVIDENCE+'/peaks.json',JSON.stringify(peaks));
  for(const [id,{max,frame}] of Object.entries(peaks))
    assert.ok(max<2.5,id+' '+max+' cm at frame '+frame);
});
