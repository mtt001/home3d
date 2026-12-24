import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) && 'Requires local Three r160';

async function play(id, from, to, sample) {
  const { load } = await import('../tools/motion_fixture.mjs');
  const { station } = await import('./owner_life.js');
  const { createNav } = await import('./fpv_nav.js');
  const { applyKitchenPhoto } = await import('./kitchen_photo.js');
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav = createNav(model, () => model.furniture), spot = station(id, model.furniture, nav, nav.spawn());
  const { avatar, bone, THREE } = await load(), dt = 1 / 30;
  for (let t = 0; t <= to; t += dt) {
    avatar.update({ visible: true, dt, x: spot.end.x, z: spot.end.y, yaw: spot.yaw || 0, seated: !!spot.seat,
      life: { ...spot, id, t, weight: Math.min(1, t * 1.6), choreography: true } });
    if (t < from) continue;
    avatar.root.updateMatrixWorld(true);
    sample(bone, THREE);
  }
}

test('at the stove the shoulders turn with the stirring', { skip }, async () => {
  const turns = [];
  await play('cook', 7, 11, (bone, T) => {
    const a = bone('upperarml').getWorldPosition(new T.Vector3()), b = bone('upperarmr').getWorldPosition(new T.Vector3());
    turns.push((Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI + 360) % 360);
  });
  const range = Math.max(...turns) - Math.min(...turns);
  assert.ok(range > 2 && range < 12, `shoulders turn ${range.toFixed(1)} degrees`);
});
