import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise,FITNESS} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
async function peak(id,stopAt){
  const {avatar,THREE:T,bone}=await load();
  const nodes=['palml','palmr','lowerarml','lowerarmr'].map(bone);
  const p=nodes.map(()=>new T.Vector3()),old=p.map(()=>new T.Vector3());
  function show(s){
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,exercise:s?.active?s:null});
    avatar.root.updateMatrixWorld(true);
    nodes.forEach((b,i)=>b.getWorldPosition(p[i]));
  }
  for(let i=0;i<60;i++)show(null);
  const ex=createExercise({routine:FITNESS,coached:true});
  ex.start();ex.goTo('yoga-set');ex.goTo(id);
  let stopped=false,max=0;
  for(let i=0;i<5000;i++){
    const s=ex.update(1/60);show(s);
    if(stopped||(stopAt===null&&!s.preparing&&s.move===id&&s.seconds>=8.5&&s.seconds<=10.7))
      for(let j=0;j<4;j++)max=Math.max(max,60*p[j].distanceTo(old[j]));
    p.forEach((v,j)=>old[j].copy(v));
    if(stopAt!==null&&!stopped&&!s.preparing&&s.move===id&&s.seconds>=stopAt-1e-8){ex.stop();stopped=true;}
    if(stopped&&!s.active)break;
    if(stopAt===null&&!s.preparing&&s.move===id&&s.seconds>10.7)break;
  }
  return max;
}
test('tree hands clear the head on the way down',{skip},async()=>{
  const speed=await peak('yoTree',null);
  assert.ok(speed<140,'tree transition '+speed+' cm/s');
});
test('floor yoga exits without an arm jump',{skip},async()=>{
  const speed=await peak('yoFloor',42);
  assert.ok(speed<170,'floor exit '+speed+' cm/s');
});
