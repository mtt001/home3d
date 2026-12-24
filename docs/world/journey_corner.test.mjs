import test from 'node:test';
import assert from 'node:assert/strict';
import { createJourney } from './journey.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) && 'Requires local Three r160';

test('the corner in the building lobby: neither shoe jumps', { skip }, async () => {
  const { load } = await import('../../tools/motion_fixture.mjs');
  const { THREE, avatar, bone } = await load();
  const J = createJourney({ access: 'stairs', route: { p: [[0, 0], [1, 1], [0, 0]], total: 10 },
    toScene: (x, y, z) => [x * 100, y * 100, z * 100], ground: () => 0 });
  const down = J.segments.filter((s) => s.type === 'stairs')[1], dt = 1 / 60;
  avatar.hide();
  let yaw = null, want = 0, last = null, most = 0, when = 0;
  for (let t = down.start - 3; t < down.start - .3; t += dt) {
    J.seek(t);
    const s = J.sample(), [x, y, z] = s.position;
    if (Math.hypot(s.direction[0], s.direction[2]) > .2) want = Math.atan2(s.direction[0], -s.direction[2]);
    yaw = yaw == null ? want : yaw + Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * (1 - Math.exp(-14 * dt));
    avatar.update({ x, z, yaw, walking: s.moving, walkDistance: s.walkDistance, visible: true, dt });
    avatar.root.position.y = y;
    avatar.root.updateMatrixWorld(true);
    const feet = ['footl', 'footr'].map((n) => bone(n).getWorldPosition(new THREE.Vector3()));
    if (last && t > down.start - 2) feet.forEach((p, i) => { const d = p.distanceTo(last[i]); if (d > most) { most = d; when = t - down.start; } });
    last = feet;
  }
  assert.ok(most < 14, `a shoe moved ${most.toFixed(1)} cm in one frame at ${when.toFixed(2)} s`);
});
