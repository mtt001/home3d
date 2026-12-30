import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise,FITNESS} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
async function measure(program,id,stopAt) {
  const {avatar,THREE:T,bone}=await load();
  const bones=['palml','palmr','lowerarml','lowerarmr'].map(bone);
  const now=bones.map(()=>new T.Vector3()),prev=bones.map(()=>new T.Vector3());
  const show=s=>{
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,exercise:s?.active?s:null});
    avatar.root.updateMatrixWorld(true);
    bones.forEach((b,i)=>b.getWorldPosition(now[i]));
  };
  for(let i=0;i<60;i++)show(null);
  const ex=createExercise({routine:FITNESS,coached:true});ex.start();ex.goTo(program);ex.goTo(id);
  let max=0,stopped=false;
  for(let i=0;i<1200;i++){
    const s=ex.update(1/60);show(s);
    if(i&&(stopAt===null||stopped)) for(let j=0;j<4;j++)max=Math.max(max,60*now[j].distanceTo(prev[j]));
    now.forEach((v,j)=>prev[j].copy(v));
    if(!s.preparing&&s.move===id&&!stopped){
      if(stopAt!==null&&s.seconds>=stopAt){ex.stop();stopped=true;}
      else if(stopAt===null&&s.seconds>.3)break;
    }
    if(stopped&&!s.active)break;
  }
  return max;
}
test('brush knee enters without an elbow jump',{skip},async()=>{
  const speed=await measure('taichi-set','tcBrush',null);
  assert.ok(speed<150,'entry '+speed+' cm/s');
});
test('knee tap returns without an elbow jump',{skip},async()=>{
  const speed=await measure('warmup-set','kneeTouch',.5);
  assert.ok(speed<120,'stop '+speed+' cm/s');
});
