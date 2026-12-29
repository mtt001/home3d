// Getting up: both shoes stay on their spots until he stands, and only then does he step away.
import { applyKitchenPhoto } from './kitchen_photo.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { createLife, station, storyAt, storyDay } from './owner_life.js';
import { createNav } from './fpv_nav.js';
const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
applyKitchenPhoto(M.furniture);
const nav = createNav(M, () => M.furniture);
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) && 'no Three.js';
function runtime(begin) {
  const win = globalThis.window, doc = globalThis.document;
  try {
    globalThis.window = { addEventListener() {} };
    globalThis.document = { createElement: () => ({ style: {} }) };
    return createLife({ host: { append() {}, dataset: {} }, begin, stop() {}, select: storyAt });
  } finally { globalThis.window = win; globalThis.document = doc; }
}
const WAIT = +process.env.WAIT || 9;   // out of bed he first swings his legs over the edge
const seats = [...new Set(storyDay.map(r => r[1]))].filter(id => id !== 'sleep' && station(id, M.furniture, nav, nav.spawn())?.seat);

for (const [name, fps] of [['60 fps', 60], ['30 fps', 30]]) {
  test('feet stay planted until he stands, at every seat, ' + name, { skip }, async () => {
    const { avatar, bone, THREE: T } = await load();
    const hip = bone('hips') || bone('body'), feet = [bone('footl'), bone('footr')], v = new T.Vector3(), dt = 1 / fps;
    assert.ok(hip && feet.every(Boolean) && seats.length >= 4, String(seats));
    for (const id of seats) {
      const row = storyDay.find(r => r[1] === id), a = station(id, M.furniture, nav, nav.spawn());
      const life = runtime(i => i === id ? { ...a, path: [] } : { id: i, path: [{ x: 0, y: 0 }] });
      const frame = () => {
        life.tick(dt, true, false);
        const seat = life.sitting?.seat, s = life.stance, end = a.end ?? a.seat;
        const p = seat || { x: end.x + (s?.dx ?? 0), y: end.y + (s?.dy ?? 0) };
        avatar.update({ visible: true, dt, x: p.x, z: p.y, yaw: a.yaw ?? a.seat.yaw, seated: !!seat, seatOffset: seat?.seatOffset,
          life: life.pose, footing: s?.feet && { ...s.feet, x: s.feet.x, z: s.feet.y } });
      };
      life.replay((row[0] - 8) * 3600000 + 1000);
      for (let i = 0, on = 0; i < 14 * fps && on < (id === 'wake' ? WAIT : 2) * fps; i++) { frame(); if (life.sitting) on++; }
      assert.ok(life.sitting, id + ' sits');
      life.cancel();
      const from = feet.map(f => f.getWorldPosition(new T.Vector3())), low = hip.getWorldPosition(v).y;
      const track = [];
      for (let i = 0; i < 3 * fps; i++) {
        frame();
        track.push({ y: hip.getWorldPosition(v).y, slip: Math.max(...feet.map((f, k) => f.getWorldPosition(v).distanceTo(from[k]))),
          at: [hip, ...feet].map(b => b.getWorldPosition(new T.Vector3())) });
      }
      const top = track.at(-1).y, up = track.findIndex(f => f.y > low + .9 * (top - low)) / fps;
      const slip = Math.max(...track.slice(0, Math.floor(up * fps)).map(f => f.slip));
      const after = Math.min(...track.slice(Math.ceil(1.05 * fps)).map(f => f.y));
      if (process.env.SHOW) console.log(id, name, 'dip', (top - after).toFixed(1));
      if (process.env.SHOW) console.log(id, name, 'up', up.toFixed(2), 'slip', slip.toFixed(2), 'step', [0, 1, 2].map(k => Math.max(...track.slice(1).map((f, i) => f.at[k].distanceTo(track[i].at[k]))).toFixed(1)).join('/'));
      assert.ok(top - low > 8, id + ' rose ' + (top - low));
      assert.ok(up > .45 && up < 1.3, id + ' stands after ' + up);
      assert.ok(after > top - 5, id + ' lunges away from the seat, hips down ' + (top - after));
      assert.ok(slip < 1.6, id + ' shoe moved ' + slip + ' cm while rising');
    }
  });
}

// He may first put the remote back, or be sent to something else: the frame he leaves the seat belongs to the rise too.
for (const [name, go] of [['told to stand', l => l.cancel(true)], ['sent elsewhere', l => l.ask('cook')], ['stopped', l => l.cancel()]]) {
  for (const fps of [60, 10]) test('no jump off the seat, ' + name + ', ' + fps + ' fps', { skip }, () => {
    for (const id of ['tv', 'eat', 'desk'].filter(i => seats.includes(i))) {
      const row = storyDay.find(r => r[1] === id), a = station(id, M.furniture, nav, nav.spawn()), dt = 1 / fps, end = a.end ?? a.seat;
      const life = runtime(i => i === id ? { ...a, path: [] } : { id: i, path: [{ x: 0, y: 0 }] });
      const at = () => { life.tick(dt, false, false); const s = life.sitting?.seat, d = life.stance; return s ? { x: s.x, y: s.y } : { x: end.x + (d?.dx ?? 0), y: end.y + (d?.dy ?? 0) }; };
      let p = null, left = null, gone = 0, seated = true;
      life.replay((row[0] - 8) * 3600000 + 1000);
      for (let i = 0, on = 0; i < 14 * fps && on < 4 * fps; i++) { p = at(); if (life.sitting) on++; }
      assert.ok(life.sitting, id);
      go(life);
      for (let i = 0; i < 12 * fps; i++) {
        const q = at(), step = Math.hypot(q.x - p.x, q.y - p.y);
        // From the seat to the spot his feet stand on is the seat's own offset; the body eases over it.
        if (seated && !life.sitting) { left = Math.hypot(q.x - end.x, q.y - end.y); assert.ok(life.rising && life.leaving, id + ' does not rise'); }
        else assert.ok(step < 50 * dt + .5, id + ' jumps ' + step.toFixed(1) + ' cm');
        if (!life.sitting && !life.leaving) { gone = i; break; }
        p = q; seated = !!life.sitting;
      }
      assert.ok(left > 5, id + ' appears at the walking point: ' + left);
      assert.ok(gone && Math.hypot(p.x - end.x, p.y - end.y) < 1, id + ' is called free while still ' + Math.hypot(p.x - end.x, p.y - end.y).toFixed(0) + ' cm away');
    }
  });
}
