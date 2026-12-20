import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { stir } from './life_story.js';
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('4C stove: spatula sweeps the pan, clears the toss and follows the wrist', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const place = station('cook', model.furniture, nav, nav.spawn());
  const { avatar, THREE: T, bone } = await load();
  const pose = { ...place, weight: 1, choreography: true };
  const v = new T.Vector3(),
    edge = new T.Vector3(),
    eye = new T.Vector3(),
    ray = new T.Vector3(),
    last = new T.Vector3();
  let lifted = 0,
    wrist = 0,
    rim = Infinity;
  let lowest = Infinity,
    highest = -Infinity,
    n = 0,
    step = 0,
    error = 0,
    away = Infinity;
  for (let i = 0; i <= 889; i++) {
    const t = (pose.t = i / 60);
    avatar.update({ visible: true, dt: 1 / 60, x: place.end.x, z: place.end.y, yaw: place.yaw, life: pose });
    if (t < 5) continue;
    const { lift, toss } = stir(t);
    const pan = avatar.root.getObjectByName('life-wok-0').parent;
    const spatula = pan.parent.getObjectByName('life-R').children[0];
    for (const x of [-3.5, 3.5])
      for (const z of [-0.65, 0.65]) {
        pan.worldToLocal(spatula.localToWorld(v.set(x, -24, z)));
        if (Math.hypot(v.x - 18, v.z + 18) < 17) {
          if (spatula.parent.scale.x < 0.001) continue;
          rim = Math.min(rim, v.y + 2.2);
        }
      }
    if (t < 6.2 || t > 13.8) continue;
    wrist = Math.max(wrist, spatula.getWorldPosition(v).distanceTo(bone('palmr').getWorldPosition(ray)));
    spatula.localToWorld(edge.set(0, -24, 0));
    if (i > 372) step = Math.max(step, last.distanceTo(edge));
    last.copy(edge);
    pan.worldToLocal(edge);
    if (toss > 0.6) away = Math.min(away, edge.x - 18);
    if (lift > 0.01) continue;
    if (
      pan.children.some(
        (o) => o.name.startsWith('life-wok-') && o.position.y > 0.6 && o.position.distanceTo(edge) < 6,
      )
    )
      lifted++;
    const height = edge.y + 2.2;
    const radius = Math.hypot(edge.x - 18, edge.z + 18);
    lowest = Math.min(lowest, height);
    highest = Math.max(highest, height);
    if (height >= 0 && height < 1.2 && radius < 13) n++;
    const head = bone('head');
    head.localToWorld(eye.set(0, 0.211, 0.256));
    ray.set(0, -Math.sin(0.37), Math.cos(0.37)).transformDirection(head.matrixWorld);
    pan.localToWorld(v.set(18, 0, -18));
    error = Math.max(error, (ray.angleTo(v.sub(eye)) * 180) / Math.PI);
  }
  console.log({ lowest, highest, n, step, error, away, lifted, wrist, rim });
  assert.ok(rim >= 0 && lowest >= 0 && n > 190, 'cutting edge should stir at the surface');
  assert.ok(lifted > 50 && away > 15, 'carry pieces, then clear the flight path');
  assert.ok(step < 2 && wrist < 0.1 && error < 2);
});
