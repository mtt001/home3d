// Motion quality on the actual owner rig, complementing the cadence and
// metronome checks. A beat is a single footfall, not two steps.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise, FITNESS, makePose, movePose, footU} from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const jog={id:'jog'};

test('jog transfers load to the planted shoe and brings the opposite arm forward',()=>{
  const o=makePose();
  for (let i=0;i<180;i++){
    const swing=i%2, support=1-swing;
    movePose(o,jog,(i+.5)/3);
    assert.ok(o.feet[swing].u-footU(o.feet[swing].toe)>3);
    assert.ok(o.feet[support].u<=footU(0));
    assert.ok(o.shift*o.feet[support].s>0,'lean over stance leg');
    assert.ok(o.hands[support].f-o.hands[swing].f>12,'opposite arm leads');
    movePose(o,jog,(i+1)/3);
    assert.ok(Math.abs(o.shift)<.001,'through centre at stance change');
    assert.ok(o.feet.every(f=>f.u<=footU(0)+.001));
  }
  // A reused pose must release the jogging-only arm controls.
  for (const m of FITNESS){
    movePose(o,jog,.1);
    movePose(o,m,.2);
    if(m.id==='march'){assert.ok(o.run>0&&o.run<1,'the march swings the same loose fists, eased in');continue;}
    if(m.id==='lunge'){movePose(o,m,m.repTime/2);assert.equal(o.run,1,'loose fists at the bottom of the lunge');continue;}
    assert.equal(o.run,0,m.id);
  }
});

test('interrupted jog releases its loose fists and elbow guides gradually',()=>{
  for(const hz of [30,60,120]){
    const ex=createExercise({routine:FITNESS,coached:true});
    ex.start();ex.goTo('jog-set');
    for(let i=0;i<2.4*hz;i++)ex.update(1/hz);
    assert.equal(ex.state.pose.run,1);
    // The FPV movement list changes when the programme tab is tapped.
    assert.ok(ex.goTo('fitness-set'));
    ex.update(0);
    assert.ok(ex.goTo('pushup'));
    let weight=1;
    for(let i=0;i<2*hz;i++){
      const k=ex.update(1/hz).pose.run;
      assert.ok(k>=0&&k<=weight&&weight-k<4/hz,'abrupt arm reset at '+hz+' Hz');
      weight=k;
    }
    assert.equal(weight,0);
  }
});

test('visible jog keeps elbows relaxed, follows the other knee and clears both sides of the torso', {skip},async t=>{
  const {avatar,THREE,bone}=await load();
  const at=b=>b.getWorldPosition(new THREE.Vector3());
  const joints=['l','r'].map(s=>['upperarm','lowerarm','palm','upperleg','lowerleg','foot'].map(n=>bone(n+s)));
  const p=makePose();
  const deg=180/Math.PI;
  for(const [yaw,hz] of [[.46,30],[-1.7,60],[2.75,120]]){
    avatar.hide();
    const F=new THREE.Vector3(Math.sin(yaw),0,-Math.cos(yaw));
    const X=new THREE.Vector3(-F.z,0,F.x);
    let active=0,opposite=0,lo=180,hi=0,clearance=Infinity,extension=180;
    const last=[];
    for(let i=-hz;i<hz*2;i++){
      movePose(p,jog,Math.max(0,i)/hz);
      avatar.update({x:-53,z:200,yaw,dt:1/hz,time:(i+hz)/hz,visible:true,exercise:{pose:p}});
      if(i<0)continue;
      const points=joints.map(side=>side.map(at));
      for (const [j,[shoulder,elbow,hand,hip,knee,foot]] of points.entries()){
        const angle=shoulder.clone().sub(elbow).angleTo(hand.clone().sub(elbow))*deg;
        lo=Math.min(lo,angle);hi=Math.max(hi,angle);
        const side=elbow.clone().sub(shoulder).dot(X)*(j?1:-1);
        clearance=Math.min(clearance,side);
        assert.ok(side>=1&&side<10,'tuck the elbows without clipping '+side);
        if(i%(hz/3)===0)extension=Math.min(extension,hip.clone().sub(knee).angleTo(foot.clone().sub(knee))*deg);
        if(last[j]) assert.ok(hand.distanceTo(last[j])<136/hz,'wrist discontinuity at '+hz);
        last[j]=hand;
      }
      const delta=k=>points[0][k].clone().sub(points[1][k]).dot(F);
      if(Math.abs(delta(4))>3){
        active++;
        if(delta(2)*delta(4)<0)opposite++;
      }
    }
    t.diagnostic(JSON.stringify({hz,lo,hi,opposite,active,clearance,extension}));
    assert.ok(lo>=66&&hi<=95,"bent past a right angle, drawn back beside the ribs");
    assert.ok(extension>155&&extension<173,'soft knees, not a squat');
    assert.ok(active>hz && opposite>=.93*active,'check arm/leg phase');
  }
});

test('in the run, the march and the lunge the elbows stay by the ribs',{skip},async()=>{
  // Owner 12/29: the elbows stuck out, up to 60 degrees in the lunge.
  const {avatar,THREE,bone}=await load(), a=new THREE.Vector3(), e=new THREE.Vector3(), pose=makePose();
  for(const [move,most,mean] of [[jog,14,11],[FITNESS.find(m=>m.id==='march'),14,11],[FITNESS.find(m=>m.id==='lunge'),30,15]]){
    for(let i=0;i<60;i++)avatar.update({x:0,z:0,yaw:0,time:i/60,dt:1/60,visible:true,exercise:null});
    let sum=0,n=0;
    for(let i=0;i<60*8;i++){
      movePose(pose,move,i/60);
      avatar.update({x:0,z:0,yaw:0,time:1+i/60,dt:1/60,visible:true,exercise:{pose}});
      if(i<90||i%3)continue;
      avatar.root.updateMatrixWorld(true);
      for(const [s,k] of [['l',-1],['r',1]]){
        bone('upperarm'+s).getWorldPosition(a);bone('lowerarm'+s).getWorldPosition(e);
        const out=Math.atan2((e.x-a.x)*k,a.y-e.y)*180/Math.PI;sum+=out;n++;
        assert.ok(out<most,`${move.id} ${s} elbow ${out.toFixed(0)} deg out at ${(i/60).toFixed(1)} s`);
      }
    }
    assert.ok(sum/n<mean,`${move.id} mean ${(sum/n).toFixed(1)}`);
  }
});

test('the arms of the lunge swing out and back, they are not flung',{skip},async()=>{
  const {avatar,THREE,bone}=await load(), at=new THREE.Vector3(), pose=makePose(), m=FITNESS.find(x=>x.id==='lunge');
  const last={},before={};let fast=0,jerk=0;
  for(let i=0;i<60;i++)avatar.update({x:0,z:0,yaw:0,time:i/60,dt:1/60,visible:true,exercise:null});
  for(let i=0;i<=60*m.repTime*2+90;i++){
    movePose(pose,m,i/60);
    avatar.update({x:0,z:0,yaw:0,time:1+i/60,dt:1/60,visible:true,exercise:{pose}});
    avatar.root.updateMatrixWorld(true);
    for(const s of ['l','r']){
      bone('palm'+s).getWorldPosition(at);
      if(last[s]&&i>90){const v=at.distanceTo(last[s])*60;fast=Math.max(fast,v);if(before[s]!==undefined)jerk=Math.max(jerk,Math.abs(v-before[s]));before[s]=v;}
      last[s]=at.clone();
    }
  }
  assert.ok(fast<200,`hand ${fast.toFixed(0)} cm/s`);assert.ok(jerk<30,`changes ${jerk.toFixed(0)} cm/s in one frame`);
});
