import test from 'node:test';
import assert from 'node:assert/strict';
import { audit } from '../tools/motion_qa.mjs';
import { sheet } from '../tools/motion_sheet.mjs';

const skip =
  !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) &&
  'Requires local Three r160 and GLTFLoader';
test('4C motion replay · support, blending, contact and route clearance', { skip }, async () => {
  const { rows, shots, stances } = await audit();
  const scenarios = new Map(rows.map((row) => [row.name, row]));
  assert.equal(scenarios.size, 22);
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
    if (name !== 'window') assert.ok(row.approach <= 60 && row.paw <= 2 && row.pawSlide <= 2);
  }
  const t = scenarios.get('transition');
  for (const ms of [t.stopMs, t.bendMs]) assert.ok(ms >= 200 && ms <= 750);
  for (const name of ['transition', 'seated', 'crouched']) assert.ok(scenarios.get(name).angular <= 900);
  assert.ok(stances.some((s) => s.id.startsWith('paw')));
  assert.ok(stances.some((s) => s.name === 'transition' && s.frame < 90));
  assert.equal(sheet(shots).match(/<text x="10" y="20">/g).length, rows.length);
});
