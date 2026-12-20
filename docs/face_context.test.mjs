import {test} from 'node:test';
import assert from 'node:assert/strict';
import {expressionClock} from './face_context.js';
import {makePose,movePose,ROUTINE} from './avatar_exercise.js';

test('dog greeting eases into concentration and scans the desk',()=>{
  const tick=expressionClock(), dt=1/60;
  let state, prev=0;
  for(let i=0;i<100;i++){
    state=tick(dt,null,45);
    assert.ok(state.smile-prev<.07);
    prev=state.smile;
  }
  assert.ok(state.smile>.99);
  const scans=[];
  for(let i=0;i<240;i++)scans.push(tick(dt,{id:'desk',weight:1},45).look);
  assert.ok(state.smile<.001 && state.focus>.99);
  assert.ok(Math.max(...scans)-Math.min(...scans)>.01);
});

test('night yawn opens once, eases out when interrupted and stays off during daylight',()=>{
  const tick=expressionClock(), run=night=>tick(1/60,null,Infinity,0,null,1,false,night);
  let peak=0, last=0;
  for(let i=0;i<600;i++){
    const y=run(true).yawn;
    assert.ok(Math.abs(y-last)<.025);
    peak=Math.max(peak,y); last=y;
  }
  assert.ok(peak>.93 && last<.001);
  for(let i=0;i<600;i++)assert.ok(run(false).yawn<.001);
  for(let i=0;i<280;i++)run(true);
  assert.ok(tick(1/60,null,Infinity,1,{trunk:.7}).yawn>.75);
  for(let i=0;i<60;i++)tick(1/60,null,Infinity,1,{trunk:.7});
  assert.ok(run(false).yawn<.002);
});

test('deep squat increases load; jog retains effort through alternating steps',()=>{
  const tick=expressionClock(), pose=makePose();
  const sample=(move,t)=>tick(1/60,null,Infinity,1,movePose(pose,move,t)).effort;
  for(let i=0;i<90;i++)sample(ROUTINE[0],0);
  const top=sample(ROUTINE[0],0);
  for(let i=0;i<90;i++)sample(ROUTINE[0],1.3);
  assert.ok(sample(ROUTINE[0],1.3)>top+.35);
  for(let i=0;i<180;i++)assert.ok(sample({id:'jog'},i/60)>.54);
});

test('loaded close rig opens a mouth at night and resets it on a cut to daytime', {
  skip:!process.env.THREE_MODULE&&!process.env.HOME3D_THREE_MODULE
},async t=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,THREE:T,bone}=await load();
  const old=globalThis.document;
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old;});
  const button={textContent:'光線：夜晚'};
  globalThis.document={getElementById:id=>id==='daylightToggle'?button:null};
  const mesh=avatar.root.getObjectByName('outfit-baked'), fit=bone('head').getObjectByName('head-fit');
  const mouth=mesh.userData.parts.find(p=>p.name==='outfit-mouth-opening');
  const pos=mesh.geometry.attributes.position, cam=new T.PerspectiveCamera();
  const separation=()=>new T.Vector3().fromBufferAttribute(pos,mouth.vertexStart+9)
    .distanceTo(new T.Vector3().fromBufferAttribute(pos,mouth.vertexStart+mouth.vertexCount-10));
  const tick=()=>{
    avatar.update({x:0,z:0,yaw:0,dt:1/30,visible:true});
    cam.position.copy(fit.localToWorld(new T.Vector3(0,0,2)));
    cam.updateMatrixWorld();
    mesh.onBeforeRender(null,null,cam);
  };
  for(let i=0;i<140;i++)tick();
  assert.ok(separation()>.045);
  button.textContent='光線：白天';
  for(let i=0;i<100;i++)tick();
  assert.ok(separation()<.00001);
});
