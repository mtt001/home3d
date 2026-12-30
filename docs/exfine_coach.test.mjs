import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise,FITNESS} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('coach skip eases into brush knee',{skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const nodes=['palml','palmr','lowerarml','lowerarmr'].map(bone);
  const p=nodes.map(()=>new T.Vector3()),old=p.map(()=>new T.Vector3());
  const show=s=>{
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,exercise:s?.active?s:null});
    avatar.root.updateMatrixWorld(true);
    nodes.forEach((b,i)=>b.getWorldPosition(p[i]));
  };
  for(let i=0;i<60;i++)show(null);
  const ex=createExercise({routine:FITNESS,coached:true});
  ex.start();ex.goTo('taichi-set');ex.goTo('tcCrane');
  let skipped=false,max=0,done=false,preparing=0;
  for(let i=0;i<1200;i++){
    const s=ex.update(1/60);show(s);
    if(skipped&&s.preparing)preparing++;
    if(skipped)for(let j=0;j<p.length;j++)max=Math.max(max,60*p[j].distanceTo(old[j]));
    p.forEach((v,j)=>old[j].copy(v));
    if(!skipped&&!s.preparing&&s.move==='tcCrane'&&s.seconds>=.25){
      assert.equal(ex.coach('skip'),true);skipped=true;
    }
    if(skipped&&!s.preparing&&s.move==='tcBrush'&&s.seconds>=.1){done=true;break;}
  }
  assert.ok(done);
  assert.ok(preparing/60>=1.35,'entry passage too short: '+preparing/60);
  assert.ok(max<150,'coach transition '+max+' cm/s');
});
