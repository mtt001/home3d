import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNav } from './fpv_nav.js';
import { station, createLife, day, storyDay } from './owner_life.js';
import { DAILY } from './life_daily.js';
import { placeDining } from './dining_placement.js';
import { applyKitchenPhoto } from './kitchen_photo.js';
import { withRoomPieces } from './rooms_floor.js';
import { withTree, setFestive, treeStands } from './christmas_tree.js';

// The layout a fresh browser starts with (index.html scanItems), with the Christmas tree up.
const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const items = M.furniture.map((f) => ({ ...f, visible: true }));
placeDining(items);
applyKitchenPhoto(items);
const scenes = [...new Set([...storyDay.map((r) => r[1]), ...day.map((r) => r[1]), ...Object.keys(DAILY)])];

test('from each room, tree standing, he can set out on every household scene', () => {
  setFestive(() => true);
  assert.ok(treeStands(items));
  const nav = createNav(M, () => withTree(withRoomPieces(items)));
  const before = [globalThis.window, globalThis.document];
  globalThis.window = { addEventListener() {} };
  globalThis.document = { createElement: () => ({ style: {} }) };
  try {
    const rooms = { living: { x: 700, y: 300 }, bedroom: { x: 170, y: 200 }, kitchen: { x: 300, y: 600 }, bath: { x: 150, y: 420 } };
    // The open floor nearest the middle of the room.
    for (const p of Object.values(rooms)) for (let r = 10; !nav.free(p.x, p.y) && r < 90; r += 10) for (let a = 0; a < 12; a++) {
      const q = { x: p.x + r * Math.cos(a * Math.PI / 6), y: p.y + r * Math.sin(a * Math.PI / 6) };
      if (nav.free(q.x, q.y)) { Object.assign(p, q); break; }
    }
    let start;
    const life = createLife({
      host: { append() {}, dataset: {} }, stop() {}, clock: () => Date.UTC(2026, 11, 1, 2),   // 10:00 in Taipei
      begin: (id) => station(id, items, nav, { ...start, yaw: 0 }),
    });
    const refused = Object.entries(rooms).flatMap(([room, at]) => {
      assert.ok(nav.free(at.x, at.y), room);
      start = at;
      return scenes.filter((id) => { life.reset(); return !life.ask(id); }).map((id) => room + ' ' + id);
    });
    assert.deepEqual(refused, []);
  } finally {
    [globalThis.window, globalThis.document] = before;
  }
});
