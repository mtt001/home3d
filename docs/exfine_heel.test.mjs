import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise,FITNESS} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('heel dig keeps the wrist path continuous',{skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const palms=['palml','palmr'].map(bone), now=[new T.Vector3(),new T.Vector3()], prev=now.map(()=>new T.Vector3());
  const results=[];
  for(const fps of [30,60]){
    const ex=createExercise({routine:FITNESS,coached:true});ex.start();ex.goTo('warmup-set');ex.goTo('heelDig');
    let best={step:0},old=false,oldHands=null;
    for(let i=0;i<fps*8;i++){
      const s=ex.update(1/fps);
      avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/fps,exercise:s});
      avatar.root.updateMatrixWorld(true);
      palms.forEach((p,j)=>p.getWorldPosition(now[j]));
      if(!s.preparing&&s.move==='heelDig'&&s.seconds>2&&old){
        for(let j=0;j<2;j++){
          const step=now[j].distanceTo(prev[j]);
          if(step>best.step)best={step,side:j,frame:i,seconds:s.seconds,phase:s.seconds%1,
            before:prev[j].toArray(),after:now[j].toArray(),oldHands,newHands:s.pose.hands.map(h=>[h.s,h.f,h.u])};
        }
      }
      now.forEach((v,j)=>prev[j].copy(v));
      oldHands=s.pose.hands.map(h=>[h.s,h.f,h.u]);
      old=!s.preparing&&s.move==='heelDig';
    }
    console.log('HEEL',fps,JSON.stringify(best));
    assert.ok(best.step*fps<200, 'heel palm step '+best.step+' cm at '+fps+' fps');
  }
  for(const {fps,step} of results) assert.ok(step*fps<200,'heel palm speed '+step*fps+' cm/s');
});
