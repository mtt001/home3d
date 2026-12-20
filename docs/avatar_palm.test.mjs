// Sample finger direction relative to the actual palm, not an authored pose.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createExercise,FITNESS} from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const spread=values=>Math.max(...values)-Math.min(...values);
const stepChange=values=>Math.max(...values.slice(1).map((n,i)=>Math.abs(n-values[i])));
async function probes() {
  const {avatar,bone,THREE:T}=await load();
  const aim=node=>new T.Vector3(0,1,0).applyQuaternion(node.getWorldQuaternion(new T.Quaternion()));
  const readers=['l','r'].map(side=>{
    const wrist=bone('palm'+side), finger=bone('fseg-'+side+'-1-c');
    return ()=>aim(wrist).angleTo(aim(finger))*180/Math.PI;
  });
  avatar.hide();
  return (dt,t,extra)=>{
    avatar.update({visible:true,dt,time:t,x:0,z:0,yaw:0,...extra});
    return readers.map(read=>read());
  };
}

test('jogging has a loose, alternating hand shape and blends into rest without a one-frame release', {skip},async t=>{
  for(const hz of [30,60,120]){
    const sample=await probes(),dt=1/hz;
    const coach=createExercise({routine:FITNESS,coached:true});
    coach.start();assert.ok(coach.goTo('jog-set'));
    const a=[],b=[],exit=[];
    for(let f=-hz;f<hz*5;f++){
      if(f===hz*3)coach.stop();
      const state=coach.update(dt);
      const [l,r]=sample(dt,(f+hz)*dt,{exercise:state.active?state:null});
      if(f>=0 && f<hz*3){a.push(l);b.push(r)}
      if(f>=2*hz)exit.push(l);
    }
    for(const hand of [a,b]){
      assert.ok(Math.min(...hand)>93 && Math.max(...hand)<146,'loose fingers around the palm');
      assert.ok(spread(hand)>8 && spread(hand)<30,'subtle changes of tension');
    }
    const sums=a.map((n,i)=>n+b[i]);
    assert.ok(spread(sums)<1,'opposite arm swing');
    assert.ok(stepChange(exit)*hz<500,'no reopening on the last frame');
    assert.ok(exit.at(-1)>50 && exit.at(-1)<67,'back at natural rest');
    t.diagnostic(hz+' Hz, peak change '+stepChange(exit).toFixed(2)+'°');
  }
});

test('a hand on a leash keeps its grip while the free fingers move with the walking arm', {skip},async()=>{
  const sample=await probes(),held=[],free=[];
  for(let f=0;f<185;f++){
    const [l,r]=sample(1/60,f/60,{walking:true,z:-2*f,walkDistance:2*f,holdLeash:[1,0]});
    if(f>59){held.push(l);free.push(r)}
  }
  assert.ok(spread(held)<.1,'handle must stay secure');
  assert.ok(spread(free)>6&&spread(free)<19,'free grip should relax');
  assert.ok(stepChange(free)<1.6);
});

test('pausing freezes the hands and switching to pushups opens both support palms', {skip},async()=>{
  const sample=await probes(),dt=1/60;
  const coach=createExercise({routine:FITNESS,coached:true});coach.start();
  assert.ok(coach.goTo('jog-set'));
  const frame=i=>sample(dt,i*dt,{exercise:coach.update(dt)});
  for(let i=0;i<83;i++)frame(i);
  assert.ok(coach.coach('pause'));
  const held=[];
  for(let i=83;i<123;i++)held.push(frame(i)[0]);
  assert.ok(spread(held)<.05);
  assert.ok(coach.coach('pause'));
  assert.ok(coach.goTo('fitness-set'));
  assert.ok(coach.goTo('pushup'));
  const support=[];
  for(let i=123;i<423;i++){
    const curls=frame(i);
    if(coach.state.pose.hands.every(hand=>hand.floor>=.999))support.push(...curls);
  }
  assert.ok(support.length>50);
  assert.ok(support.every(a=>a<28),'palms stay open for floor support');
});
