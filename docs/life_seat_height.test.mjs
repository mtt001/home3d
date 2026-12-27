import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(M, () => M.furniture);

// Both shoes off the floor at once made the grounding pass press him down, a little more every frame:
// into the cushion as he let go of the seat, and up to 12 cm too low in what he did next (12/27).
test('getting up never presses him into the seat', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const p = new T.Vector3(), dt = 1 / 60;
  for (const [id, stay] of [['tv', 36], ['tv', 62], ['music', 36], ['pad', 36], ['read', 36], ['desk', 20]]) {
    const spot = station(id, M.furniture, nav, nav.spawn());
    const life = { ...spot, id, choreography: true };
    const sit = { visible: true, dt, x: spot.end.x, z: spot.end.y, yaw: spot.yaw || 0, seated: true };
    for (let i = 0; i < 5; i++) avatar.update({ ...sit, life: null });
    let seat, low = Infinity;
    for (let i = 0; i <= stay * 60; i++) {
      life.t = i * dt;
      const u = Math.max(0, Math.min(1, 1.6 * life.t, 1.6 * (stay - life.t)));
      life.weight = u * u * (3 - 2 * u);
      avatar.update({ ...sit, life });
      const y = bone('upperlegl').getWorldPosition(p).y;
      if (i === 120) seat = y;
      if (i > 120) low = Math.min(low, y);
    }
    assert.ok(seat - low < .8, `${id} ${stay} s: pressed ${(seat - low).toFixed(1)} cm into the seat`);
  }
});
