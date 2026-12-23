import { PET_REACH } from '../docs/dog_play.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { obstacles } from '../docs/dog_toys.js';
import { audit, penetration } from '../tools/motion_qa.mjs';
import { sheet } from '../tools/motion_sheet.mjs';

const skip =
  !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) &&
  'Requires local Three r160 and GLTFLoader';
test('4C motion replay · support, blending, contact and route clearance', { skip }, async () => {
  const { rows, shots, stances } = await audit();
  const scenarios = new Map(rows.map((row) => [row.name, row]));
  assert.equal(scenarios.size, 24);
  for (const row of rows) {
    assert.equal(row.fail, 'PASS', JSON.stringify(row));
    if (row.name !== 'guide') {
      assert.ok(row.floor <= 2 && row.slide <= 2, 'both floor and stance samples required for ' + row.name);
    }
    if (row.name.startsWith('life-') || ['window', 'guide'].includes(row.name)) {
      assert.equal(row.owner, 0);
      assert.equal(row.dog, 0);
    }
  }
  for (const name of ['狗-1', '狗-2', 'window']) {
    const row = scenarios.get(name);
    assert.ok(row.hand <= 5);
    if (name !== 'window') assert.ok(row.approach <= PET_REACH + 6 && row.paw <= 2 && row.pawSlide <= 2);
  }
  for (const [name, key, phases] of [
    ['fetch', 'ball', 'race/return/drop'],
    ['tug', 'rope', 'invite/tug/drop'],
  ]) {
    const row = scenarios.get(name);
    assert.equal(row.phases, phases);
    assert.equal(row[key], 0);
    assert.ok(row.minGap >= 0);
    assert.equal(row.owner, 0);
    assert.equal(row.dog, 0);
    assert.ok(row.paw <= 2 && row.pawSlide <= 2);
    for (const id of ['狗-1', '狗-2'])
      assert.ok(stances.some(s => s.name === name && s.id.startsWith('paw' + id)));
  }
  assert.ok(scenarios.get('tug').force > 0 && scenarios.get('tug').force <= 26);
  const t = scenarios.get('transition');
  for (const ms of [t.stopMs, t.bendMs]) assert.ok(ms >= 200 && ms <= 750);
  for (const name of ['transition', 'seated', 'crouched']) assert.ok(scenarios.get(name).angular <= 900);
  assert.ok(stances.some((s) => s.id.startsWith('paw')));
  assert.ok(stances.some((s) => s.name === 'transition' && s.frame < 90));
  assert.equal(sheet(shots).match(/<text x="10" y="20">/g).length, rows.length);
});

test('toy clearance detects rotated furniture, wall and floor crossings but permits overflight', () => {
  const boxes = obstacles({
    active: [{ x: 10, y: 30, w: 40, d: 8, h: 20, angle: Math.PI / 2 }],
    walls: [{ x0: 60, y0: 0, x1: 60, y1: 100, t: 4 }],
  });
  function depth(x, y, z) {
    let max = 0;
    penetration({ x, y, z }, 3, boxes, (_, v) => { max = Math.max(max, v); }, 'ball');
    return max;
  }
  assert.ok(Math.abs(depth(16, 10, 45) - 1) < 1e-9);
  assert.equal(depth(16, 24, 45), 0);
  assert.equal(depth(64, 90, 50), 1);
  assert.equal(depth(35, 1, 5), 2);
});
