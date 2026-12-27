import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { houseStation } from './life_house.js';
import { createNav } from './fpv_nav.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);

test('vacuum pushes change the drawn torso angle', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const s = houseStation('vacuum', model.furniture, nav, { x: 700, y: 300 });
  const leg = s.stops.findIndex(x => x.kind === 'sweep'), stop = s.stops[leg];
  const angles = [];
  for (const t of [0, 2, 3, 4, 5]) {
    const life = { ...s, leg, t: stop.at + t, weight: 1, choreography: true };
    for (let i = 0; i < 4; i++) avatar.update({ x: stop.end.x, z: stop.end.y,
      yaw: stop.yaw, visible: true, dt: 0.1, life });
    avatar.root.updateMatrixWorld(true);
    const chest = bone('torso').getWorldPosition(new T.Vector3());
    const hip = bone('hips').getWorldPosition(new T.Vector3());
    angles.push(chest.sub(hip).angleTo(new T.Vector3(0, 1, 0)));
  }
  assert.ok(Math.max(...angles) - Math.min(...angles) > 0.035, JSON.stringify(angles));
});
