import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNav } from './fpv_nav.js';
import { houseStation } from './life_house.js';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);

test('hands travel between the folded pieces at a natural speed', { skip }, async (t) => {
  const { avatar, bone, THREE: T } = await load();
  const pose = houseStation('takein', model.furniture, nav, { x: 700, y: 300 });
  const leg = pose.stops.findIndex(s => s.kind === 'fold'), stop = pose.stops[leg];
  const palms = ['l', 'r'].map(s => bone('palm' + s));
  const inverse = new T.Matrix4(), at = new T.Vector3();
  const draw = (time, dt) => {
    avatar.update({ visible: true, dt, x: stop.end.x, z: stop.end.y, yaw: stop.yaw,
      time, life: { ...pose, leg, t: stop.at + time, weight: 1, choreography: true, origin: { x: 0, y: 0 } } });
    avatar.root.updateMatrixWorld(true);
  };
  draw(0, .1);
  await import('./life_chores_rig.js');
  await new Promise(done => setTimeout(done, 100));
  for (const hz of [60, 30, 10]) {
    const last = [null, null];
    let peak = 0, step = 0;
    for (let f = 0; f < 12 * hz; f++) {
      draw(f / hz, 1 / hz);
      inverse.copy(avatar.root.matrixWorld).invert();
      for (let h = 0; h < 2; h++) {
        palms[h].getWorldPosition(at).applyMatrix4(inverse);
        if (last[h] && f / hz >= .85 && f / hz < 11.9) {
          const distance = at.distanceTo(last[h]);
          step = Math.max(step, distance);
          peak = Math.max(peak, distance * hz);
        }
        (last[h] ??= new T.Vector3()).copy(at);
      }
    }
    t.diagnostic(hz + ' Hz: ' + peak.toFixed(2) + ' cm/s, ' + step.toFixed(2) + ' cm/step');
    assert.ok(peak <= 250, hz + ' Hz: ' + peak.toFixed(2) + ' cm/s');
    if (hz === 60) assert.ok(step <= 4, step.toFixed(2) + ' cm in one frame');
  }
});

test('take-in wrists and palms follow the forearms and panels', { skip }, async (t) => {
  const { avatar, bone, THREE: T } = await load();
  const pose = houseStation('takein', model.furniture, nav, { x: 700, y: 300 });
  const v = () => new T.Vector3(), a = v(), b = v(), c = v(), q = new T.Quaternion();
  const hands = ['l', 'r'].map(s => [bone('lowerarm' + s), bone('palm' + s), bone('fseg-' + s + '-1-a')]);
  let wrist = 0, palm = 0, speed = 0, where = '';
  for (let leg = 0; leg < pose.stops.length; leg++) {
    const stop = pose.stops[leg], last = [null, null], duration = leg === 3 ? 12 : 4;
    // On the page he walks between the stops; here he stands half a second first.
    for (let f = -30; f < duration * 60; f++) {
      const time = Math.max(0, f / 60);
      avatar.update({ visible: true, dt: 1/60, x: stop.end.x, z: stop.end.y, yaw: stop.yaw,
        time, life: { ...pose, leg, t: stop.at + time, weight: 1, choreography: true, origin: { x: 0, y: 0 } } });
      if (f === -30) { await import('./life_chores_rig.js'); await new Promise(done => setTimeout(done, 100)); }
      avatar.root.updateMatrixWorld(true);
      for (let h = 0; h < 2; h++) {
        const [fore, hand, knuckle] = hands[h];
        hand.getWorldPosition(a);
        fore.getWorldPosition(b).subVectors(a, b).normalize();
        knuckle.getWorldPosition(c).sub(a).normalize();
        if (time > .1 && time < duration - .1) wrist = Math.max(wrist, b.angleTo(c) * 180 / Math.PI);
        if (leg === 3 && time > 1 && time % 4 < 3.1) {
          hand.getWorldQuaternion(q);
          palm = Math.max(palm, c.set(0, 0, -1).applyQuaternion(q).angleTo(b.set(0, -1, 0)) * 180 / Math.PI);
        }
        if (last[h] && time > .1) { const v60 = a.distanceTo(last[h]) * 60; if (v60 > speed) { speed = v60; where = leg + ' at ' + time.toFixed(2); } }
        (last[h] ??= v()).copy(a);
      }
    }
  }
  t.diagnostic('wrist ' + wrist.toFixed(2) + '°, palm ' + palm.toFixed(2) + '°, speed ' + speed.toFixed(2) + ' cm/s, stop ' + where);
  assert.ok(wrist <= 35, 'wrist ' + wrist);
  assert.ok(palm <= 40, 'palm ' + palm);
  assert.ok(speed <= 250, 'speed ' + speed);
});
