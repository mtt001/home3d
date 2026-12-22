import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { station, direct } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { makeDogBrain } from './dog_brain.js';

const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const DT = 1 / 30;

// Screen position (-1..1) of a plan point at height h through the life camera:
// 73 degrees tall, on an iPad landscape screen (1376x1032).
function project(anchor, v, p, h) {
  const eye = [v.dx, v.y, v.dz];
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const unit = (a) => a.map((x) => x / Math.hypot(...a));
  const f = unit(sub([v.targetX, v.targetY, v.targetZ], eye));
  const r = unit([-f[2], 0, f[0]]);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = sub([p.x - anchor.x, h, p.y - anchor.y], eye);
  const depth = dot(d, f), t = Math.tan((73 * Math.PI) / 360);
  assert.ok(depth > 0);
  return { x: dot(d, r) / (depth * t * (4 / 3)), y: dot(d, u) / (depth * t) };
}

test('wake: his head and both dogs stay in the picture for the whole reel', () => {
  const furniture = structuredClone(m.furniture), nav = createNav(m, () => furniture);
  const life = station('sleep', furniture, nav, nav.spawn());
  const wake = station('wake', furniture, nav, life.end);
  const brain = makeDogBrain(m, furniture);
  const anchor = wake.seat;
  for (let i = 0; i < 44 * 30; i++) {
    const t = i * DT;
    brain.setLivingRoom({ life: true, needs: true, hour: 6, owner: wake.seat,
      ownerActivity: { ...wake.seat, id: 'wake', itemId: wake.itemId, t } });
    brain.update(DT);
    if (i % 15 || t < 9) continue;
    const v = direct({ dx: 0, dz: 100, y: 150, targetY: 80 }, anchor, m.walls, { ...wake, t, weight: 1 });
    const seen = [['head', anchor, 140], ...brain.poses.map((p, k) => [`dog ${k + 1}`, p, (p.elevation || 0) + 28])];
    for (const [name, p, h] of seen) {
      const q = project(anchor, v, p, h);
      assert.ok(Math.abs(q.x) < 0.97 && Math.abs(q.y) < 0.97,
        `${name} at ${t.toFixed(1)} s: ${q.x.toFixed(2)}, ${q.y.toFixed(2)}`);
    }
  }
});
