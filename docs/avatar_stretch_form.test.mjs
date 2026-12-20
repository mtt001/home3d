// Test what is visible on the clothed avatar as well as its exercise targets.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise,FITNESS,STRETCH,MOBILITY,makePose,movePose,footU} from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const stretches=[...STRETCH,MOBILITY.find(m=>m.id==='upperBack')];
const interval=1/60;
function hold(id,seconds=4,dt=interval) {
  const ex=createExercise({routine:FITNESS,coached:true});
  ex.start();
  assert.ok(ex.goTo(id==='upperBack'?'mobility-set':'stretch-set'));
  assert.ok(ex.goTo(id));
  for(let i=0;i<30/dt;i++) if(ex.update(dt).seconds>=seconds) return ex;
  assert.fail('did not reach '+id);
}

test('upper stretches release through the arm path and can be interrupted twice without a pop',()=>{
  for (const hz of [30,60,120]) for(const id of ['reach','sideReach','shoulder','chest','upperBack']){
    const dt=1/hz;
    const ex=hold(id,id==='sideReach'||id==='shoulder'?16:4,dt);
    const last=ex.snapshot().hands.map(h=>({...h}));
    assert.ok(ex.coach('pause'));
    assert.ok(ex.coach('repeat'));
    for(let i=0;i<hz*6&&ex.running;i++) {
      if(i===Math.round(hz*.23)) assert.ok(ex.goTo('jog-set'));
      if(i===Math.round(hz*.47)) ex.stop();
      const {pose}=ex.update(dt);
      for(let j=0;j<2;j++){
        const h=pose.hands[j], start=last[j];
        assert.ok(Math.hypot(start.s-h.s,start.f-h.f,start.u-h.u)<190*dt,id+' hand '+j);
        Object.assign(start,h);
      }
    }
    assert.equal(ex.running,false);
    assert.equal(Math.abs(ex.state.pose.cross),0);
    assert.equal(Math.abs(ex.state.pose.waist),0);
    ex.start(); assert.equal(ex.update(dt).move,'squat');
  }
});

test('coaching names the moving limb on both sides and releases it before the switch',()=>{
  for(const [id,stage,first,second,release] of [
    ['calf',.72,'右腳往前踏穩','左腳往前踏穩','慢慢收回前腳'],
    ['shoulder',2.4,'右手輕托上臂','左手輕托上臂','鬆開手，慢慢放下'],
    ['sideReach',2.3,'向右側彎，雙腳踩穩','向左側彎，雙腳踩穩','慢慢放下手臂']
  ]){
    const half=STRETCH.find(m=>m.id===id).seconds/2;
    assert.equal(hold(id,stage).state.tip,first);
    assert.equal(hold(id,half-.7).state.tip,release);
    assert.equal(hold(id,half+stage).state.tip,second);
  }
});

test('calf stretch starts its weight transfer after the lead foot lands and holds the back heel',()=>{
  const m=STRETCH.find(m=>m.id==='calf');
  for(let side=0;side<2;side++){
    let planted=false;
    for(let i=0;i<=240;i++){
      const p=movePose(makePose(),m,side*m.seconds/2+i/60);
      const a=p.feet[side],b=p.feet[1-side];
      assert.equal(a.toe,0);
      assert.ok(Math.abs(a.u-footU(0))<.04);
      if(b.f-a.f>=51.99&&b.u<=footU(0))planted=true;
      if(p.trunk>0)assert.ok(planted);
    }
    assert.ok(planted);
  }
});

test('standing stretch holds on the rig keep heels grounded, support the upper arm and hinge at the hips', {skip},async t=>{
  const {avatar,THREE,bone}=await load();
  const yaw=.83, origin=new THREE.Vector3(53,0,-41),dt=1/30;
  const forward=new THREE.Vector3(Math.sin(yaw),0,-Math.cos(yaw));
  const right=new THREE.Vector3(-forward.z,0,forward.x);
  const point=b=>b.getWorldPosition(new THREE.Vector3());
  const angle=(a,b,c)=>a.clone().sub(b).angleTo(c.clone().sub(b))*180/Math.PI;
  const limbs=['l','r'].map(s=>['upperleg','lowerleg','foot','upperarm','lowerarm','palm'].map(n=>bone(n+s)));
  let error=0,minHeelKnee=180,frontKnee=0,minHinge=180,low=Infinity,high=0,minReach=180;
  for(const m of stretches)for(let side=0;side<(m.paired?2:1);side++){
    avatar.hide();
    const pose=makePose();
    for(let i=-16;i<119;i++){
      movePose(pose,m,side*m.seconds/2+Math.max(0,i)*dt);
      avatar.update({x:origin.x,z:origin.z,yaw,dt,visible:true,time:(i+16)*dt,exercise:{pose}});
      if(i<0)continue;
      const points=limbs.map(group=>group.map(point));
      for(let j=0;j<2;j++){
        const shoe=pose.feet[j];
        if(shoe.u>footU(shoe.toe)+.01)continue;
        const target=origin.clone().addScaledVector(forward,shoe.f).addScaledVector(right,-shoe.s);
        target.y=footU(shoe.toe);
        error=Math.max(error,points[j][2].distanceTo(target));
      }
      if(i<95)continue;
      const a=points[side],b=points[1-side];
      if(m.id==='calf'){
        minHeelKnee=Math.min(minHeelKnee,angle(...a));
        frontKnee=Math.max(frontKnee,angle(...b));
      }else if(m.id==='hinge'){
        minHinge=Math.min(minHinge,angle(...a),angle(...b));
        assert.ok(a[3].clone().sub(a[0]).dot(forward)>44);
      }else if(m.id==='sideReach'){
        assert.ok(Math.abs(a[0].y-b[0].y)<1,'pelvis stays level');
        assert.ok(Math.abs(a[3].y-b[3].y)>8,'spine bends above the hips');
        assert.ok(Math.min(angle(...a),angle(...b))>154);
      }else if(m.id==='shoulder'){
        const knuckles=b[5].clone().addScaledVector(new THREE.Vector3(0,1,0).applyQuaternion(
          limbs[1-side][5].getWorldQuaternion(new THREE.Quaternion())),8);
        const d=knuckles.distanceTo(a[4].clone().lerp(a[3],.21));
        low=Math.min(low,d);high=Math.max(high,d);
        assert.ok(angle(a[3],a[4],a[5])>155);
      }else if(m.id==='reach'||m.id==='upperBack'||m.id==='chest'){
        for(const arm of points)minReach=Math.min(minReach,angle(arm[3],arm[4],arm[5]));
      }
    }
  }
  t.diagnostic(JSON.stringify({error,minHeelKnee,frontKnee,minHinge,low,high,minReach}));
  assert.ok(error<.2,'flat shoe missed its floor mark');
  assert.ok(minHeelKnee>159&&frontKnee<135);
  assert.ok(minHinge>152);
  assert.ok(low>4.5&&high<8,'support hand should touch the sleeve');
  assert.ok(minReach>145);
});

test('switching from a stretch to jogging keeps the elbow and wrist on a continuous arc', {skip},async t=>{
  const {avatar,THREE,bone}=await load();
  const arms=['lowerarml','lowerarmr','palml','palmr'].map(bone);
  let delta=0,turn=0;
  for(const id of ['chest','reach','sideReach','shoulder']){
    const ex=hold(id,id==='sideReach'||id==='shoulder'?16:4);
    avatar.hide();
    let last=null;
    for(let i=-24;i<240;i++){
      if(!i)assert.ok(ex.goTo('jog-set'));
      const exercise=i<0?ex.state:ex.update(interval);
      avatar.update({x:0,z:0,yaw:.67,dt:interval,time:(i+24)*interval,exercise,visible:true});
      const frame=arms.map(b=>[b.getWorldPosition(new THREE.Vector3()),b.getWorldQuaternion(new THREE.Quaternion())]);
      if(i>=0)for(let j=0;j<4;j++){
        delta=Math.max(delta,frame[j][0].distanceTo(last[j][0]));
        if(j>=2)turn=Math.max(turn,frame[j][1].angleTo(last[j][1])*180/Math.PI);
      }
      last=frame;
      if(i>=0&&exercise.seconds>0)break;
    }
    assert.ok(ex.state.seconds>0&&ex.state.move==='jog');
  }
  t.diagnostic(JSON.stringify({delta,turn}));
  assert.ok(delta<3.5&&turn<12);
});
