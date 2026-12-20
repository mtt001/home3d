import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { turnTo } from '../docs/fpv_route.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const gap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const ankleY = 4.72; // ankle joint at neutral sole contact

// A 180-degree map tap should open the turn with the inside shoe, then
// transfer weight over alternating supports. Measure bones, not targets.
async function sample({ hz = 60, target, tap, go = false, cancelAt = Infinity }) {
  const { avatar, feet, THREE } = await load();
  const dt = 1 / hz, result = [];
  let yaw = 0, speed = 0, distance = 0;
  avatar.hide();
  for (let i = -hz; i < 2 * hz; i++) {
    const turn = turnTo(yaw, -avatar.root.rotation.y, i < 0 ? 0 : target, dt);
    yaw = turn.yaw;
    if (go && i >= 0 && turn.gap < .17) {
      speed = Math.min(115, speed + 400 * dt);
      distance += speed * dt;
    }
    const x = distance * Math.sin(target), z = -distance * Math.cos(target);
    avatar.update({ visible: true, x, z, dt, walkDistance: distance, walking: !!speed,
      yaw: i < 0 || i >= cancelAt ? 0 : tap ? turn.bodyYaw : target, time: (i + hz) * dt });
    if (i < -1) continue;
    avatar.root.updateMatrixWorld(true);
    const q = -avatar.root.rotation.y;
    const pose = feet.map((foot, index) => {
      const p = new THREE.Vector3().setFromMatrixPosition(foot.matrixWorld);
      const lat = -((p.x-x)*Math.cos(q)+(p.z-z)*Math.sin(q)) * (index ? -1 : 1);
      const e = foot.matrixWorld.elements;
      return { p, lat, heading: Math.atan2(-e[8], e[10]) - q };
    });
    result.push({ q, pose, speed });
  }
  return result;
}

test('half turns transfer weight without crossed shoes, double flight or twisted ankles', { skip }, async () => {
  for (const hz of [30, 60, 120]) for (const sign of [-1, 1]) {
    const target = sign * Math.PI;
    const frames = await sample({ hz, target, tap: hz !== 60 });
    const steps = [];
    for (let i = 1; i < frames.length; i++) {
      const { pose } = frames[i], prev = frames[i-1].pose;
      assert.ok(pose.some(f => Math.abs(f.p.y - ankleY) < .01), 'one planted shoe');
      assert.ok(pose[0].lat + pose[1].lat > 20, 'stance width');
      for (const [j, f] of pose.entries()) {
        assert.ok(f.lat > 7, ['foot crossed the pelvis midline',i,j,hz,sign,f.lat].join(' '));
        assert.ok(f.p.y >= ankleY-.02 && f.p.y < ankleY+6);
        assert.ok(gap(f.heading, frames[0].pose[j].heading) < 1.17, ['ankle twisted under hip',i,j,hz,sign].join(' '));
        const delta = f.p.distanceTo(prev[j].p);
        assert.ok(delta * hz < 300, 'swing discontinuity');
        if (Math.max(f.p.y, prev[j].p.y) <= ankleY + .002) assert.ok(delta < .05);
        if (f.p.y > ankleY + 1 && prev[j].p.y <= ankleY + 1) steps.push(j);
      }
    }
    assert.equal(steps[0], sign === 1 ? 1 : 0, [hz, sign, steps].join("/"));
    assert.ok(steps.length >= 3 && steps.length <= 5 && steps.every((s,i) => s !== steps[i-1]));
    assert.ok(gap(frames.at(-1).q, target) < .001);
  }
});

test('fine adjustments keep soles still and turning into a stride preserves foot separation', { skip }, async () => {
  for (const sign of [-1,1]) {
    const micro = await sample({ target: .10 * sign, tap: true });
    for (const {pose} of micro) for (const [j,f] of pose.entries()) {
      assert.ok(f.p.distanceTo(micro[0].pose[j].p) < .02);
    }
    for (const target of [sign*Math.PI, sign*Math.PI/2]) {
      const frames = await sample({target, tap:true, go:true});
      assert.ok(frames.at(-1).speed === 115);
      for(let i=1; i<frames.length; i++) {
        const {pose} = frames[i];
        if (frames[i].speed && !frames[i-1].speed) {
          assert.ok(pose.some(f => Math.abs(f.p.y - ankleY) < .01));
          for (const [j,f] of pose.entries())
            assert.ok(Math.abs(f.p.y-frames[i-1].pose[j].p.y) < 1.5, 'stamp on launch');
        }
        for (const [j,f] of pose.entries()) {
          assert.ok(f.lat > 4.5, [target, i, j, f.lat].join("/"));
          assert.ok(f.p.distanceTo(frames[i-1].pose[j].p) < 8, 'step into walking');
        }
      }
    }
  }
});

test('changing your mind mid-turn bends the current step instead of snapping back', { skip }, async () => {
  for (const cancelAt of [9, 13, 26, 30]) {
    const frames = await sample({target:Math.PI, tap:false, cancelAt});
    for (let i=1; i<frames.length; i++) for (const [j,f] of frames[i].pose.entries()) {
      assert.ok(f.lat > 2, 'crossed stance after changing direction');
      assert.ok(f.p.distanceTo(frames[i-1].pose[j].p) < 5);
    }
    assert.ok(gap(frames.at(-1).q,0) < .001);
  }
});

test('after turning to a counter the last bit of facing drift cannot displace props', {skip}, async () => {
  for (const hz of [30, 60, 120]) {
    const frames = await sample({ hz, target: Math.PI, tap: false });
    const atCounter = frames[Math.ceil(hz * 1.25) + 1];
    // A prop 50 cm from the torso should stay on its mark to 0.1 mm.
    assert.ok(50 * gap(atCounter.q, Math.PI) < .01, hz + ' Hz: ' + atCounter.q);
  }
});
