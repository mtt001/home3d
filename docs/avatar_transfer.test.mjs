// Reproduce taps while an exercise is still in progress. The lesson timer
// starts on the new stance, independently of how many support changes it takes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise, FITNESS, footU, standPose} from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';

const flat = f => f.u - footU(f.toe) <= .025;
const reach = angle => 19 * Math.cos(angle) - 6.3 * Math.sin(angle);
const tip = f => [f.s, f.f + reach(f.toe)];
const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
function lesson(id, seconds, dt) {
  const e = createExercise({routine:FITNESS, coached:true});
  e.start();
  if (id === 'calf') e.goTo('stretch-set');
  assert.ok(e.goTo(id));
  for (let n = 0; n < 20 / dt; n++) {
    const frame=e.update(dt);
    if (!frame.preparing && frame.seconds + 1e-8 >= seconds) return e;
  }
  assert.fail('did not start ' + id);
}

function checkFooting(e, next, dt) {
  const initial = structuredClone(e.state.pose);
  const anchor = initial.feet.map(f => flat(f) ? tip(f) : null);
  const lifted = new Set();
  if (next === 'stop') e.stop();
  else {
    if (e.routine!==FITNESS && FITNESS.some(m => m.id===next)) assert.ok(e.goTo('fitness-set'));
    assert.ok(e.goTo(next),next);
  }
  for (let tick=0; tick<7/dt; tick++) {
    const s=e.update(dt);
    const p=s.pose;
    if (s.preparing && !s.ending) {
      assert.equal(s.seconds,0);
      assert.equal(s.count,0);
    }
    assert.ok(p.hop || p.feet.some(flat), 'retain one support outside a jump');
    for(const [i,f] of p.feet.entries()){
      assert.ok(f.u >= footU(f.toe)-.04,'shoe below floor');
      if(!flat(f)) {
        anchor[i]=null;
        if(f.u - footU(f.toe)>1) lifted.add(i);
      } else {
        anchor[i] ??= tip(f);
        assert.ok(dist(anchor[i],tip(f))<.25, 'the planted toe slid during '+next);
      }
    }
    if (!s.active || !s.ending && s.seconds > 0) {
      if (next==='stop') assert.deepEqual(p, standPose());
      return lifted;
    }
  }
  assert.fail('could not finish transition into ' + next);
}

test('change stance with a support step, never sliding two planted shoes together', () => {
  for (const hz of [30,60,120]) {
    const dt=1/hz;
    for (const [id,seconds] of [['squat',1.3],['lunge',1.7],['lunge',5.1],['jacks',.50],['calf',6],['march',.8],['heelRaise',1.2],['jog-set',.17],['jog-set',.009],['jog-set',.313]]) {
      for (const dest of ['squat','jog-set','pushup','stop']) {
        if (dest===id) continue;
        const e=lesson(id,seconds,dt);
        const steps=checkFooting(e,dest,dt);
        if (id==='lunge' && dest==='stop') {
          assert.ok(steps.has(seconds>4?1:0), 'bring the leading foot back');
        }
      }
    }
  }
});

test('a new tap in mid-air cannot stop or restart the flight', () => {
  for (const time of [.17,.255,.68,.76]) {
    const dt=1/60;
    const uninterrupted=lesson('jacks',time,dt);
    const changed=lesson('jacks',time,dt);
    assert.ok(changed.state.pose.hop>0);
    assert.ok(changed.goTo('squat'));
    for (let i=0;i<18;i++) {
      if (i===1) assert.ok(changed.goTo('jog-set'));
      if (i===2) changed.stop();
      const a=uninterrupted.update(dt).pose;
      const b=changed.update(dt).pose;
      assert.ok(Math.abs(a.pu-b.pu)<1e-5);
      for(const [j,foot] of b.feet.entries()){
        assert.ok(Math.abs(a.feet[j].s-foot.s)<1e-5);
        assert.ok(Math.abs(a.feet[j].u-foot.u)<1e-5);
      }
      if (!a.hop) break;
    }
    for (let i=0;i<150 && changed.running;i++) changed.update(dt);
    assert.deepEqual(changed.state.pose,standPose());
  }
});

test('a late change of plan on the way in or out of a plank stays continuous', () => {
  const e=lesson('lunge',1.7,1/60);
  const taps=new Map([[0,'plank'],[9,'lunge'],[23,'plank'],[135,'march'],[167,'pushup'],[460,'jog-set'],[734,'stop']]);
  for(let i=0;i<1100;i++) {
    const last=e.snapshot(), action=taps.get(i);
    if (action==='stop') e.stop();
    else if (action) assert.ok(e.goTo(action), action);
    const {pose}=e.update(1/60);
    for (const [j,f] of pose.feet.entries()) {
      const old=last.feet[j];
      assert.ok(Math.hypot(old.f-f.f,old.u-f.u,old.s-f.s)<4,'foot discontinuity on frame '+i);
    }
    if(!e.running)break;
  }
  assert.ok(!e.running);
});

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('the visible rig takes the front foot off the floor to return from either long lunge', {skip},async()=>{
  const {avatar,feet,THREE}=await load(), dt=1/60;
  for (const side of [0,1]) {
    const e=lesson('lunge',1.7+side*3.4,dt);
    avatar.hide();
    const anchors=[null,null];
    let steps=0;
    for (let n=-60;n<=130;n++) {
      if(!n)e.stop();
      const frame=n>=0?e.update(dt):e.state;
      avatar.update({x:0,z:0,yaw:0,time:(n+60)*dt,exercise:frame,visible:true,dt});
      if (n< -1) continue;
      avatar.root.updateMatrixWorld(true);
      for(const [i,b] of feet.entries()) {
        const pos=b.getWorldPosition(new THREE.Vector3());
        const f=frame.pose.feet[i];
        assert.ok(pos.y>=4,'foot sank below floor');
        const toe=[pos.x, -pos.z+reach(f.toe)];
        if (flat(f)) {
          anchors[i] ??= toe;
          assert.ok(dist(anchors[i],toe)<.8,'slip in skeletal shoe '+i+' on frame '+n);
        } else {
          anchors[i]=null;
          if (pos.y>11 && i===side) steps++;
        }
      }
      if (!e.running)break;
    }
    assert.ok(steps>5,'the leading shoe visibly lifts');
  }
});

// Sample the rendered shoes, including their rounded toes. Joint heights
// alone cannot detect a longer outsole penetrating the exercise floor.
test('on a heel raise and in plank the soles stay in contact at different headings', {skip}, async () => {
  const {avatar, feet, THREE} = await load(), dt = 1 / 60;
  const mesh = avatar.root.getObjectByName('outfit-baked');
  const soles = feet.map((bone, i) => {
    const part = mesh.userData.parts.find(p => p.name === 'outfit-sneaker-sole-' + 'lr'[i]);
    const inverse = mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(bone)];
    return Array.from({length: part.vertexCount}, (_, j) => new THREE.Vector3()
      .fromBufferAttribute(mesh.geometry.attributes.position, part.vertexStart + j)
      .applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse));
  });
  const v = new THREE.Vector3();
  for (const [move, yaw, duration] of [['heelRaise', .71, 2.4], ['plank', -2.3, .6]]) {
    avatar.hide();
    const e = lesson(move, 0, dt);
    for (let i = -42; i < duration / dt; i++) {
      const frame = i > 0 ? e.update(dt) : e.state;
      avatar.update({visible: true, x: 137, z: 42, yaw, exercise: frame, dt, time: (42+i)*dt});
      if (i < 0) continue;
      avatar.root.updateMatrixWorld(true);
      for (const [j, foot] of feet.entries()) {
        const m = foot.matrixWorld;
        let lowest = Infinity;
        for (const vertex of soles[j]) lowest = Math.min(lowest, v.copy(vertex).applyMatrix4(m).y);
        assert.ok(lowest >= -.06 && lowest < .45, move + ' shoe ' + j + ' ground error ' + lowest);
      }
    }
  }
});

test('leaving overhead jacks lowers both arms without an elbow flip', {skip}, async () => {
  const {avatar, bone, THREE} = await load(), dt = 1/60;
  const joints = ['l', 'r'].flatMap(s => ['upperarm', 'lowerarm', 'palm'].map(n => bone(n+s)));
  const current = new THREE.Quaternion();
  const previous = joints.map(() => new THREE.Quaternion());
  for (const dest of ['pushup', 'stop', 'jog-set']) {
    avatar.hide();
    const e = lesson('jacks', .25, dt);
    for (let tick = -45; tick < 105; tick++) {
      if (!tick) dest === 'stop' ? e.stop() : e.goTo(dest);
      const frame = tick >= 0 ? e.update(dt) : e.state;
      avatar.update({visible: true, dt, x: 0, z: 0, yaw: .32, time: (tick+45)*dt, exercise: frame});
      for (const [i, joint] of joints.entries()) {
        joint.getWorldQuaternion(current);
        if (tick >= 0) {
          const deg = previous[i].angleTo(current)*180/Math.PI;
          assert.ok(deg < 14, joint.name + ' jumped ' + deg + ' degrees at ' + tick + ' into ' + dest);
        }
        previous[i].copy(current);
      }
      if (!e.running) break;
    }
  }
});


test('the real idle clip blends in and out over multiple frames including the last update', {skip}, async () => {
  const {avatar, feet, bone, THREE} = await load();
  const watch = [...feet, bone('head'), bone('upperlegl'), bone('upperlegr')];
  for (const hz of [30, 60, 120]) {
    const dt = 1 / hz;
    avatar.hide();
    const e = createExercise({routine: FITNESS, coached: true});
    let last, finished = 0;
    for (let i = -hz; i <= 4*hz; i++) {
      if (!i) { e.start(); e.goTo('jacks'); }
      const frame = e.update(dt);
      if (frame.active && !frame.ending && !frame.preparing && frame.seconds >= .23) e.stop();
      if (i > 0 && !e.running) finished++;
      // FPV drops the pose immediately once the controller signals 'inactive'.
      avatar.update({visible: true, dt, x: 0, z: 0, yaw: 0, time: (i+hz)*dt, exercise: frame.active ? frame : null});
      const positions = watch.map(b => b.getWorldPosition(new THREE.Vector3()));
      if (i >= 0 && (i*dt <= .36 || finished)) {
        for (const [j, point] of positions.entries()) {
          const step = point.distanceTo(last[j]) * hz / 60;
          assert.ok(step < 1.1, watch[j].name + ' popped on ' + (finished ? 'exit' : 'entry') + ' at ' + hz + ' Hz');
        }
      }
      last = positions;
      if (finished > .4*hz) break;
    }
    assert.ok(finished > .4*hz, 'sample the entire return to idle');
  }
});

test('petting reach is calibrated standing even on the first frame out of a workout', {skip}, async()=>{
  const dt=1/60;
  for(const move of ['squat','plank','lunge']){
    const {avatar, bone, THREE} = await load();
    const target=new THREE.Vector3(0,40.4,-38);
    const common={x:0,z:0,yaw:0,dt,visible:true};
    const workout=lesson(move,1.3,dt);
    for(let i=0;i<60;i++) avatar.update({...common,exercise:workout.state});
    // No intervening standing frame. Later interactions must work too.
    for(let repetition=0;repetition<2;repetition++){
      for(let i=0;i<66;i++)
        avatar.update({...common,dogs:[{x:0,y:-52}],play:{phase:'pet',age:i*dt,weight:1,bend:1,target}});
      const wrist=bone('palmr').getWorldPosition(new THREE.Vector3());
      assert.ok(wrist.distanceTo(target)<10, move+' pet '+repetition+' wrist offset '+wrist.distanceTo(target));
      for(let i=0;i<42;i++)avatar.update(common);
    }
  }
});
