import test from 'node:test';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise, WARMUP, STRETCH} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)||!process.env.EXFINE_MEASURE;
test('sample stretch interruption and heel dig speeds', {skip}, async()=>{
  const {avatar,THREE,bone}=await load();
  const groups=[['palml','palmr'],['lowerarml','lowerarmr'],['lowerlegl','lowerlegr'],['head']];
  const bones=groups.map(g=>g.map(bone));
  for(const fps of [30,60]) for(const id of ['reach','sideReach','shoulder','chest','hinge','calf','heelDig']){
    const max=[0,0,0,0], stops=[.25,.5,.75];
    for(const fraction of stops){
      const routine=id==='heelDig'?WARMUP:STRETCH;
      const move=routine.find(m=>m.id===id);
      const e=createExercise({routine,coached:true});e.start();e.goTo(id);
      let prev=null, elapsed=0, stopped=false;
      const length=move.seconds??move.repTime;
      for(let n=0;n<fps*(length*fraction+8);n++){
        const s=e.update(1/fps);
        avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/fps,exercise:s.active?{pose:s.pose,exitRemaining:s.exitRemaining}:null});
        const now=bones.map(g=>g.map(b=>b.getWorldPosition(new THREE.Vector3())));
        if(prev) for(let i=0;i<4;i++) for(let j=0;j<now[i].length;j++) max[i]=Math.max(max[i],now[i][j].distanceTo(prev[i][j])*fps);
        prev=now;
        if(!s.preparing&&s.move?.id===id) elapsed=s.seconds;
        if(!stopped&&elapsed>=length*fraction){e.stop();stopped=true;}
        if(stopped&&!s.active)break;
      }
    }
    console.log('EXFINE',fps,id,max.map(x=>x.toFixed(1)).join(','));
  }
});
