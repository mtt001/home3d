import test from 'node:test';
import assert from 'node:assert/strict';
import { auditHands } from './hand_check.mjs';

const FIXED = ['brush', 'balcony', 'drink', 'brew', 'fridge'];

test('4C hands: deterministic real-rig samples keep eligible worst wrists in range', async () => {
  const audit = await auditHands();
  assert.equal(audit.sampleIntervalSeconds, 0.1);
  assert.equal(audit.perFrameIntervalSeconds, 1 / 60);
  assert.equal(audit.rows.length, 21);
  for (const row of audit.rows) {
    assert.equal(row.status, 'supported', row.id);
    assert.equal(row.samples, 181, `${row.id}: expected inclusive 0..18 s samples`);
    assert.ok(row.maxFrameJumpCm <= 6, `${row.id}: ${row.maxFrameJumpCm.toFixed(2)} cm per frame`);
    // These need explicit per-prop grip points and room-space prop colliders before they can be scored.
    assert.equal(row.elbowFlip, null);
    assert.equal(row.propPenetrationCm, null);
    if (row.id === 'fridge') {
      assert.ok(row.contactCm < 0.1, `fridge grip: ${row.contactCm?.toFixed(3)} cm`);
      assert.match(row.contactDefinition, /real fridge pull cylinder/);
    } else {
      assert.equal(row.contactCm, null);
      assert.match(row.contactDefinition, /^unavailable:/);
    }
  }
  for (const id of FIXED) {
    const row = audit.rows.find((r) => r.id === id);
    assert.ok(row.wristFlexExtDeg <= 75.01, `${id}: flex/extension ${row.wristFlexExtDeg.toFixed(2)}°`);
    assert.ok(row.wristSideDeg <= 30.01, `${id}: side bend ${row.wristSideDeg.toFixed(2)}°`);
  }
});
