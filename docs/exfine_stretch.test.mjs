import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise,FITNESS} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('stretch stops keep both wrists below 120 cm per second',{skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const palms=['palml','palmr'].map(bone),p=palms.map(()=>new T.Vector3()),old=p.map(()=>new T.Vector3());
  const peaks=[];
  function show(s){
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,exercise:s?.active?s:null});
    avatar.root.updateMatrixWorld(true);
    palms.forEach((b,i)=>b.getWorldPosition(p[i]));
  }
  for(const [program,id,at] of [['stretch-set','reach',6],['mobility-set','triceps',20.8],['mobility-set','hipFront',4.8]]){
    for(let i=0;i<60;i++)show(null);
    const ex=createExercise({routine:FITNESS,coached:true});ex.start();ex.goTo(program);ex.goTo(id);
    let stopped=false,max=0;
    for(let frame=0;frame<4000;frame++){
      const s=ex.update(1/60);show(s);
      if(stopped)for(let i=0;i<2;i++)max=Math.max(max,60*p[i].distanceTo(old[i]));
      p.forEach((v,i)=>old[i].copy(v));
      if(!stopped&&!s.preparing&&s.move===id&&s.seconds>=at-1e-8){ex.stop();stopped=true;}
      if(stopped&&!s.active)break;
    }
    assert.ok(stopped,id+' was not reached');peaks.push([id,max]);
  }
  for(const [id,max] of peaks)assert.ok(max<120,id+' '+max+' cm/s');
});
