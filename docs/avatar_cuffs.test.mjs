import test from 'node:test';
import assert from 'node:assert/strict';
import * as exercise from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';
import * as form from './fpv_workout.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const roll=exercise.WARMUP.find(m=>m.id==='shoulderRoll');
const dt=1/60;
const vectorRange=a=>Math.max(...a)-Math.min(...a);
const sample=(m,t)=>exercise.movePose?.(exercise.makePose?.(),m,t);

test('shoulder view moves toward eye height once per set and stays steady through the circles',()=>{
  const lens=form.createFormView?.();
  const base={dx:0,dz:198,y:110,targetX:0,targetZ:0,targetY:90};
  const plan={dt,point:{x:0,y:0},yaw:0,orbit:{yaw:0,pitch:0,scale:1},clip:()=>1,aspect:4/3};
  const shot=(move,t)=>lens.frame(base,{...plan,state:{active:true,move,pose:sample(roll,t)}});
  for(let i=0;i<160;i++)shot('warmMarch',0);
  const start=shot('warmMarch',0);
  let y=start.y;
  for(let i=0;i<200;i++){
    const next=shot('shoulderRoll',i*dt);
    assert.ok(Math.abs(next.y-y)<1.7);
    y=next.y;
  }
  assert.ok(y>start.y+28&&y<164);
  for(let i=0;i<360;i++)assert.ok(Math.abs(shot('shoulderRoll',i*dt).y-y)<.03);
  for(let i=0;i<200;i++)shot('kneeBend',0);
  assert.ok(Math.abs(shot('kneeBend',0).y-start.y)<.03);
  lens.reset();lens.setMode('follow');
  assert.equal(shot('shoulderRoll',.5),base);
});

test('both shoulders roll visibly while the face stays level and the collarbone settles without drift', {skip},async t=>{
  const {avatar,THREE:T,bone}=await load();
  avatar.hide();t.after(()=>avatar.hide());
  const head=bone('head'),c=['l','r'].map(k=>bone('shoulder'+k));
  const curves=c.map(()=>[]);
  let time=0;
  function render(pose,step=dt) {
    avatar.update({x:0,z:0,time:time+=step,visible:true,dt:step,yaw:0,exercise:{pose}});
    avatar.root.updateMatrixWorld(true);
  }
  for(let f=-24;f<=6*60;f++){
    render(sample(roll,Math.max(0,f*dt)));
    if(f<0)continue;
    const forward=new T.Vector3(0,0,1).transformDirection(head.matrixWorld);
    assert.ok(forward.y<.03&&forward.y>-.12,'head tilted '+forward.y);
    for(const [i,k]of ['l','r'].entries()){
      const v=bone('upperarm'+k).getWorldPosition(new T.Vector3()).sub(bone('upperleg'+k).getWorldPosition(new T.Vector3()));
      const path=curves[i];
      if(path.length)assert.ok(v.distanceTo(path.at(-1))<1,'socket jump');
      path.push(v);
    }
  }
  for(const path of curves){
    assert.ok(vectorRange(path.map(v=>v.y))>3.5);
    assert.ok(vectorRange(path.map(v=>v.z))>5);
    assert.ok(path[90].y>path[0].y+3&&path[270].y>path[180].y+3);
  }
  // The idle clip also moves the shoulders. Sample at the same clip
  // time, not the bind pose, before and after repeated lifted frames.
  render(sample(exercise.FITNESS[0],0),0);
  const initial=c.map(b=>b.position.clone());
  render(sample(roll,1.5),0);
  const high=c.map(b=>b.position.clone());
  for(let i=0;i<25;i++)render(sample(roll,1.5),0);
  for(const [i,b]of c.entries()){
    assert.ok(b.position.distanceTo(initial[i])>.04);
    assert.ok(b.position.distanceTo(high[i])<1e-5,'drifting shoulder blade');
  }
  render(sample(exercise.FITNESS[0],0),0);
  for(const [i,b]of c.entries())assert.ok(b.position.distanceTo(initial[i])<1e-5,'collarbone stays raised');
});

test('home cuff and sock clear the floor while the shoe contains the ankle, even with heel raised', {skip},async t=>{
  const {avatar,THREE:T,bone}=await load();
  avatar.hide();t.after(()=>avatar.hide());
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const legs=['l','r'].map(k=>{
    const part=mesh.userData.parts.find(p=>p.name==='outfit-continuous-trouser-'+k);
    assert.ok(part?.vertexCount);
    return {foot:bone('foot'+k),end:part.vertexStart+part.vertexCount};
  });
  const jog=exercise.createExercise?.({routine:exercise.FITNESS,coached:true});jog.start();jog.goTo('jog-set');
  const all=exercise.WARMUP.concat(exercise.FITNESS,jog.routine);
  const v=new T.Vector3(),footInv=new T.Matrix4();
  let time=0;
  for(const id of ['heelDig','squat','lunge','jog','pushup','walk']){
    const move=all.find(x=>x.id===id);
    if(id!=='walk')assert.equal(move.id,id);
    for(let f=-24;f<=120;f+=3){
      const pose=move?sample(move,Math.max(0,f*dt)):null;
      avatar.update({x:0,z:move?0:-2*f,yaw:0,time:time+=3*dt,dt:3*dt,visible:true,
        walking:!move,walkDistance:move?0:2*(24+f),exercise:move?{pose}:null});
      avatar.root.updateMatrixWorld(true);
      if(f<0)continue;
      for(const {foot,end} of legs){
        footInv.copy(foot.matrixWorld).invert();
        for(let i=end-11*18;i<end;i++){
          mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
          assert.ok(v.y>1,id+' trouser below sole '+v.y);
          if(i<end-18)continue;
          v.applyMatrix4(footInv);
          assert.ok(Math.abs(v.x+.015)<.095 && v.y>-.055 && v.y<.13 && v.z>.025 && v.z<.105,
            id+' sock leaves shoe collar');
        }
      }
    }
  }
});

test('floor probes see the tailored hands, not unreferenced stock fingers', {skip}, async()=>{
  const {avatar}=await load();
  const stock=avatar.root.getObjectByName('Cylinder002');
  const g=stock.geometry, {position,skinIndex,skinWeight,normal}=g.attributes;
  const visible=new Set(g.index.array);
  assert.ok(visible.size && Math.max(...visible)<position.count);
  for(const a of Object.values(g.attributes))assert.equal(a.count,position.count);
  assert.ok(normal.normalized && normal.array instanceof Int16Array);
  for(let i=0;i<position.count;i++){
    assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<.01);
    if(visible.has(i))continue;
    let w=0;
    for(let j=0;j<4;j++){
      const bone=stock.skeleton.bones[skinIndex.array[4*i+j]];
      if(/^(palm|middlehand|fingers|thumb[12])[._]?[lr]$/i.test(bone.name))w+=skinWeight.array[4*i+j];
    }
    assert.ok(w<.55,'a discarded hand would bias the floor measurement');
  }
});
