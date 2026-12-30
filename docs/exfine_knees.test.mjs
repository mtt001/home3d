import test from 'node:test';
import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import * as E from './avatar_exercise.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const sets={fitness:E.FITNESS,warmup:E.WARMUP,stretch:E.STRETCH,mobility:E.MOBILITY,
  baduanjin:E.BADUANJIN,dynamic:E.DYNAMIC,taichi:E.TAICHI,yoga:E.YOGA,
  jog:[{id:'jog',repTime:2/3,reps:3}],cool:[{id:'easeMarch',repTime:2/3,reps:450}],...Object.fromEntries(Object.entries(E.AREAS).map(([k,v])=>['area-'+k,v.moves]))};

test('core knee taps retain their own period after the warm-up count', {skip}, async()=>{
  const {avatar,THREE:T,bone}=await load();
  const bones=['lowerlegl','lowerlegr','footl','footr'].map(bone);
  const p=bones.map(()=>new T.Vector3()),old=p.map(v=>v.clone()),velocity=p.map(v=>v.clone());
  function show(s){
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,exercise:s?.active?s:null});
    avatar.root.updateMatrixWorld(true);
    bones.forEach((b,i)=>b.getWorldPosition(p[i]));
  }
  for(let part=0;part<10;part++){
    const ex=E.createExercise({routine:E.FITNESS,coached:true});
    ex.start();ex.goTo('core-set');ex.goTo('kneeTouch');
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:0,snap:()=>{},time:0});
    for(let i=0;i<60;i++)show(null);
    let s;
    for(let i=0;i<2400;i++){
      old.forEach((v,j)=>v.copy(p[j]));s=ex.update(1/60);show(s);
      p.forEach((v,j)=>velocity[j].subVectors(v,old[j]));
      if(!s.preparing&&s.move==='kneeTouch'&&s.seconds>=30+(part+.5)/5-1e-8)break;
    }
    assert.ok(s.seconds>=30,'core tap reached the second count range');
    ex.stop();old.forEach((v,j)=>v.copy(p[j]));s=ex.update(1/60);show(s);
    for(let j=0;j<4;j++){
      const change=Math.hypot(p[j].x-old[j].x-velocity[j].x,p[j].y-old[j].y-velocity[j].y,p[j].z-old[j].z-velocity[j].z);
      assert.ok(change<=1,'core tap velocity change '+change+' cm');
    }
  }
});

test('stop knee and foot velocity changes at ten points',{skip:skip||!process.env.EXFINE_KNEES_OUT},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const exceeds=[];
  const bones=['lowerlegl','lowerlegr','footl','footr'].map(bone);
  const p=bones.map(()=>new T.Vector3()),old=p.map(v=>v.clone()),velocity=p.map(v=>v.clone());
  function show(s){
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,exercise:s?.active?s:null});
    avatar.root.updateMatrixWorld(true);
    bones.forEach((b,i)=>b.getWorldPosition(p[i]));
  }
  for(const [set,moves] of Object.entries(sets))for(let index=0;index<moves.length;index++){
    const m=moves[index],cycle=m.repTime?Math.min(m.repTime*2,E.moveLength(m)):m.seconds;
    if(process.env.EXFINE_KNEES_MOVE&&!process.env.EXFINE_KNEES_MOVE.split(',').includes(m.id))continue;
    let best={change:0};
    for(let part=0;part<10;part++){
      const fraction=(part+.5)/10;
      const ex=E.createExercise({routine:set==='cool'?moves:E.FITNESS,coached:true});
      ex.start();
      const program=set.startsWith('area-')?(set==='area-stretch'?'stretch-area-set':set.slice(5)+'-set'):set+'-set';
      if(!['fitness','cool'].includes(set))assert.ok(ex.goTo(program));
      if(index)assert.ok(ex.goTo(m.id));
      avatar.update({x:0,z:0,yaw:0,visible:true,dt:0,snap:()=>{},time:0});
      for(let i=0;i<60;i++)show(null);
      let stopping=false,frame=0;
      for(let i=0;i<(cycle+30)*60;i++){
        old.forEach((v,j)=>v.copy(p[j]));
        const s=ex.update(1/60);show(s);
        for(let j=0;j<4;j++){
          const dx=p[j].x-old[j].x,dy=p[j].y-old[j].y,dz=p[j].z-old[j].z;
          const change=Math.hypot(dx-velocity[j].x,dy-velocity[j].y,dz-velocity[j].z);
          if(stopping&&change>best.change)best={change,fraction,frame,j};
          velocity[j].set(dx,dy,dz);
        }
        if(stopping){frame++;if(!s.active)break;}
        else if(!s.preparing&&s.move===m.id&&s.seconds>=cycle*fraction-1e-8){ex.stop();stopping=true;}
      }
      assert.ok(stopping,set+' '+m.id);
    }
    appendFileSync(process.env.EXFINE_KNEES_OUT,JSON.stringify({set,move:m.id,...best})+'\n');
    if(best.change>1)exceeds.push(set+'/'+m.id+' '+best.change.toFixed(2));
  }
  assert.equal(exceeds.length,0,'over 1 cm/frame velocity change: '+exceeds.join(', '));
});
