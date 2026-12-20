import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExercise, FITNESS, DIMS, standPose } from './avatar_exercise.js';
import { load } from '../tools/motion_fixture.mjs';

const dt=1/60;
const start=(id='pushup')=>{
  const e=createExercise({routine:FITNESS,coached:true});
  e.start();
  assert.ok(e.goTo(id));
  return e;
};
const advance=(e,s)=>{
  for(let k=0;k<Math.round(s/dt);k++)e.update(dt);
};
const between=(a,b)=>Math.hypot(a.s-b.s,a.f-b.f,a.u-b.u);
const tip=f=>f.f+19*Math.cos(f.toe)-6.3*Math.sin(f.toe);

test('coached floor exercises: narrow the stance one shoe at a time, hinge, then alternate the supporting hand',()=>{
  for (const id of ['pushup','plank']) {
    const ex=start(id);
    const swing=[], step=[];
    let contact=false, prev, foot, toes;
    for(let i=0;i<360;i++){
      const s=ex.update(dt), p=s.pose;
      if(!s.preparing)break;
      assert.equal(s.count,0);
      assert.equal(s.seconds,0);
      const lifted=p.feet.findIndex(f=>f.u>DIMS.ankle+.08);
      if(!contact&&lifted!==-1&&lifted!==foot)step.push(lifted);
      foot=lifted;
      if(!contact && p.hands.every(h=>h.u<=DIMS.palmU+.001)) {
        contact=true;
        toes=p.feet.map(tip);
      }
      if(!contact)continue;
      assert.equal(s.move,id);
      assert.ok(p.hands.some(h=>h.u<=DIMS.palmU+.001));
      for(const [j,f] of p.feet.entries()) {
        assert.ok(Math.abs(tip(f)-toes[j])<.01);
        const h=p.hands[j];
        if(h.u>DIMS.palmU+.01 && swing.at(-1)!==j)swing.push(j);
        if(h.u===DIMS.palmU && prev?.hands[j].u===DIMS.palmU)
          assert.ok(between(h,prev.hands[j])<.001, 'the supporting palm must not slide');
      }
      prev=ex.snapshot();
    }
    assert.deepEqual(step,[0,1]);
    assert.deepEqual(swing,[0,1,0,1,0]);
    assert.ok(ex.state.seconds<dt+.001);
    assert.equal(ex.state.count,id==='pushup'?1:0);
    assert.ok(ex.state.pose.hands.every(h=>h.f>130 && h.floor===1));
  }
});

test('support targets stay within the reach of the owner rig on the way down and back',()=>{
  const ex=start();
  for(let i=0;i<800;i++){
    if(i===375)ex.stop();
    const {pose:p,active}=ex.update(dt);
    if (!active) break;
    for(let j=0;j<2;j++){
      const sign=j===0?1:-1, h=p.hands[j], f=p.feet[j];
      const u=p.pu+DIMS.torso*Math.cos(p.trunk), forward=p.pf+DIMS.torso*Math.sin(p.trunk);
      const arm=Math.hypot(h.u-u,h.f-forward,h.s-p.shift-sign*DIMS.shoulderS);
      const leg=Math.hypot(f.u-p.pu,f.f-p.pf,f.s-p.shift-sign*9);
      assert.ok(arm<=DIMS.arm+.01 && leg<=DIMS.leg+.01, 'unreachable palm or ankle at '+i);
      assert.ok(f.u>=DIMS.ankle && h.u>=DIMS.palmU-.001);
    }
  }
  assert.equal(ex.running,false);
  assert.equal(ex.rising,false);
  assert.deepEqual(ex.state.pose,standPose());
});

test('interruptions reverse the plant sequence from its real position, including a stop during a rep',()=>{
  for(const at of [.2,.8,1.6,2.8,3.6,4.5,4.72,5.05,6.1,7.2]){
    for(const mode of ['stop','rest','jog-set']){
      const ex=start();
      advance(ex,at);
      let p=ex.snapshot();
      if(mode==='stop')ex.stop();
      else assert.ok(ex.goTo(mode));
      if(at>1 && mode==='stop')assert.ok(ex.rising);
      for(let i=0;i<380;i++){
        const s=ex.update(dt);
        for(const group of ['hands','feet'])for(const [j,f] of s.pose[group].entries()){
          assert.ok(between(f,p[group][j])<3.7, 'jump '+mode+' at '+at+' s, frame '+i);
        }
        if(!s.active||s.seconds>0&&!s.ending)break;
        p=ex.snapshot();
      }
      if(mode==='stop') assert.ok(!ex.running);
      else assert.equal(ex.state.move,mode==='rest'?'rest':'jog');
    }
  }
});

test('switch from push-up to plank stays down and a changed mind during hand walk-back never skips to standing',()=>{
  const e=start();
  advance(e,6.16);
  e.goTo('plank');
  for(let i=0;i<80;i++) {
    const p=e.update(dt).pose;
    assert.ok(p.hands.every(h=>h.floor===1 && h.u===DIMS.palmU));
  }
  e.goTo('squat');
  advance(e,1.7);
  const old=e.snapshot();
  assert.ok(e.goTo('pushup'));
  const p=e.update(0).pose;
  assert.deepEqual(p,old);
  advance(e,2.4);
  assert.ok(!e.state.preparing);
  e.stop(); advance(e,1.45);
  const rising=e.snapshot();
  e.start();
  assert.deepEqual(e.update(0).pose,rising);
  advance(e,6);
  assert.equal(e.state.move,'squat');
  assert.ok(!e.state.preparing && !e.state.ending);
});

test('real owner rig: loaded palms remain on the floor and knees do not hit it during the walk-out', {
  skip:!(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
},async()=>{
  const {avatar,THREE,bone}=await load(), ex=start();
  let planted=0, peakTurn=0;
  const last=[null,null];
  for(let i=0;i<720;i++){
    if(i===390)ex.stop();
    const state=ex.update(dt);
    if(!state.active)break;
    avatar.update({x:0,z:0,yaw:0,visible:true,dt,exercise:{pose:state.pose}});
    avatar.root.updateMatrixWorld(true);
    for (const [j,side] of ['l','r'].entries()) {
      const h=state.pose.hands[j], n=bone('palm'+side);
      const orientation=n.getWorldQuaternion(new THREE.Quaternion());
      if(last[j] && i>25)peakTurn=Math.max(peakTurn,last[j].angleTo(orientation));
      last[j]=orientation;
      assert.ok(bone('lowerleg'+side).getWorldPosition(new THREE.Vector3()).y>1);
      if (h.u>DIMS.palmU+.001 || h.floor<.999)continue;
      const actual=n.getWorldPosition(new THREE.Vector3());
      const face=n.localToWorld(new THREE.Vector3(0,.2,-.075));
      assert.ok(Math.abs(face.y)<2, 'palm height '+face.y+' at '+i);
      assert.ok(Math.hypot(actual.z+h.f,actual.x+h.s)<1.6,'planted wrist at '+i);
      planted++;
    }
  }
  assert.ok(planted>400);
  assert.ok(peakTurn<Math.PI/18, 'wrist turns at most 10 degrees/frame at 60 Hz, got '+peakTurn*180/Math.PI);
});
