import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExercise, FITNESS, STRETCH, makePose, movePose } from './avatar_exercise.js';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const toDeg = 180/Math.PI;

test('a push-up keeps the neck with the trunk, including the low hold', () => {
  for (const id of ['plank','pushup']) {
    const move = FITNESS.find(m=>m.id===id);
    for (let i=0; i<=120; i++) {
      const p=movePose(makePose(),move,i*2.5/120);
      assert.ok(Math.abs(p.headUp)*toDeg < 5, 'upward look breaking trunk alignment');
      assert.ok(p.hands.every(h=>h.floor===1));
    }
  }
});

test('the clothed head follows exercise pitch at arbitrary headings, retaining side tilt', {skip}, async () => {
  const {avatar,bone,THREE} = await load();
  const head=bone('head'), neck=bone('neck');
  const v=()=>new THREE.Vector3();
  const centre=prefix=>bone(prefix+'l').getWorldPosition(v()).lerp(bone(prefix+'r').getWorldPosition(v()),.5);
  const cases=[['squat',0],['squat',1.4],['jacks',.1],['jog',.4],['lunge',1],
    ['plank',4],['pushup',1.25],['reach',4],['hinge',5],['sideReach',4],['sideReach',16]];
  let time=0;
  for (const [k,[id,t]] of cases.entries()) {
    const move=[...FITNESS,...STRETCH].find(m=>m.id===id) ?? {id};
    const pose=movePose(makePose(),move,t);
    const yaw=.828+k*1.47, forward=v().set(Math.sin(yaw),0,-Math.cos(yaw));
    avatar.hide();
    for (let n=0;n<45;n++) {
      time+=1/30;
      avatar.update({x:9,z:111,yaw,visible:true,time,dt:1/30,exercise:{pose}});
    }
    avatar.root.updateMatrixWorld(true);
    const gaze=v().set(0,0,1).transformDirection(head.matrixWorld);
    const up=v().set(0,1,0).transformDirection(head.matrixWorld);
    const axis=head.getWorldPosition(v()).sub(neck.getWorldPosition(v())).normalize();
    const pitch=Math.atan2(gaze.y,gaze.dot(forward));
    assert.ok(Math.abs(pitch-pose.headUp+pose.trunk)*toDeg < 2, id+' raised the chin');
    assert.ok(Math.abs(gaze.dot(axis)) < .04, id+' face pitched away from neck');
    if (id==='sideReach') {
      const delta=up.dot(v().set(-Math.cos(yaw),0,-Math.sin(yaw)));
      assert.ok(Math.abs(delta)>.2 && delta*pose.waist>0, 'side tilt retained');
    }
    if (id==='pushup' || id==='plank') {
      const trunk=centre('upperarm').sub(centre('upperleg')).normalize();
      assert.ok(Math.abs(gaze.dot(trunk))<.1);
      assert.ok(axis.angleTo(trunk)*toDeg<5);
    }
  }
});

test('jogging returns to a level gaze without a second chin lift on the way to idle', {skip}, async () => {
  const {avatar,bone,THREE}=await load();
  const gaze = new THREE.Vector3(), head=bone('head');
  let time=0;
  for (const hz of [30,60,120]) {
    const dt=1/hz, yaw=hz*.059;
    const coach=createExercise({routine:FITNESS,coached:true});
    const samples=[];
    avatar.hide();
    let end=false;
    for(let i=0;i<hz*6;i++) {
      if(i===hz) {
        coach.start();
        assert.ok(coach.goTo('jog-set'));
      }
      if(i===hz*4) { coach.stop(); end=true; }
      const state=coach.update(dt,end);
      avatar.update({x:0,z:0,yaw,visible:true,time:time+=dt,dt,walking:false,exercise:state.active?state:null});
      avatar.root.updateMatrixWorld(true);
      gaze.set(0,0,1).transformDirection(head.matrixWorld);
      const tilt=Math.asin(gaze.y)*toDeg;
      if(i>=hz*.9) samples.push(tilt);
      if(i>=hz*3&&i<hz*4) assert.ok(tilt < -2 && tilt > -6, 'watch ahead of the shoes at '+hz);
    }
    assert.ok(Math.max(...samples)<2.1, 'no late chin bob at '+hz+' Hz, max '+Math.max(...samples));
    const rate = Math.max(...samples.slice(1).map((p,i)=>hz*Math.abs(p-samples[i])));
    assert.ok(rate<48,'head handoff under 48 degrees per second, got '+rate);
  }
});
