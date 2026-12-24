import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { makeDogBrain } from './dog_brain.js';
import { heldAtEdge } from './life_night.js';

const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const DT = 1 / 30;

// A dog on the floor, roughly: a 46 cm spine with 11 cm of body around it.
const spine = (p) => Array.from({ length: 24 }, (_, i) => {
  const s = i - 11.5;
  return { x: p.x + 2 * s * Math.cos(p.heading), y: p.y + 2 * s * Math.sin(p.heading) };
});
const inside = (q, f, margin) => {
  const c = Math.cos(f.angle || 0), s = Math.sin(f.angle || 0), dx = q.x - f.x, dy = q.y - f.y;
  return Math.abs(c * dx + s * dy) < f.w / 2 + margin && Math.abs(-s * dx + c * dy) < f.d / 2 + margin;
};

for (const entry of ['sleep', 'wake'])
  test(`waking from ${entry}, the dogs greet him without meeting each other or the folding chair`, () => {
    const furniture = structuredClone(m.furniture), nav = createNav(m, () => furniture);
    const life = station('sleep', furniture, nav, nav.spawn());
    const brew = station('brew', furniture, nav, life.end);
    const chair = furniture.find((f) => f.id === '客廳-3');
    const brain = makeDogBrain(m, furniture);
    const run = (id, from, to, each = () => {}) => {
      let held = from;
      for (let i = Math.round(from * 30); i < to * 30; i++) {
        const t = id === 'sleep' ? (held = heldAtEdge(held, DT)) : i * DT;   // as owner_life does
        brain.setLivingRoom({ life: true, needs: true, hour: 6, owner: life.seat,
          ownerActivity: { ...life.seat, id, itemId: life.itemId, t } });
        brain.update(DT);
        each(brain.poses, t);
      }
    };
    if (entry === 'sleep') run('sleep', 0, 30);
    run('wake', 0, 23, (poses, t) => {
      if (poses.some((p) => p.sofa || p.elevation > 1)) return;
      const [a, b] = poses.map(spine);
      const gap = Math.min(...a.map((q) => Math.min(...b.map((r) => Math.hypot(q.x - r.x, q.y - r.y)))));
      assert.ok(gap > 14, `dogs ${gap.toFixed(0)} cm apart at ${t.toFixed(2)} s`);
      for (const q of b) assert.ok(!inside(q, chair, 1), `莎拉 in the chair at ${t.toFixed(2)} s`);
      // While he pets them both are still, one each side of his knees and within reach.
      if (t > 9 && t < 15) for (const [i, p] of poses.entries()) {
        assert.ok(p.speed < 1);
        assert.ok(Math.abs(life.seat.x - p.x) < 90 && Math.abs(Math.abs(life.seat.y - p.y) - 20) < 9, `${i} ${p.x},${p.y}`);
      }
    });
    // Afterwards 莎拉 is out of the way he walks.
    const route = [life.end, ...brew.path].slice(0, 30);
    for (const q of spine(brain.poses[1])) {
      const clear = Math.min(...route.map((r) => Math.hypot(q.x - r.x, q.y - r.y)));
      assert.ok(clear > 20, `${clear.toFixed(0)} cm from his way`);
    }
  });
