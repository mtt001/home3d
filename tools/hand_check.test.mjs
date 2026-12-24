import test from 'node:test';
import assert from 'node:assert/strict';
import { auditHands } from './hand_check.mjs';

const FIXED = ['drink', 'brew', 'fridge', 'wake'];

test('4C hands: deterministic real-rig samples track wrist improvement without losing prop contact', {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)}, async () => {
  const audit = await auditHands();
  assert.equal(audit.sampleIntervalSeconds, 0.1);
  assert.equal(audit.perFrameIntervalSeconds, 1 / 60);
  assert.equal(audit.rows.length, 22);
  for (const row of audit.rows) {
    assert.equal(row.status, 'supported', row.id);
    assert.equal(row.samples, 181, `${row.id}: expected inclusive 0..18 s samples`);
    assert.ok(row.maxFrameJumpCm <= 6, `${row.id}: ${row.maxFrameJumpCm.toFixed(2)} cm per frame`);
    assert.ok(Number.isInteger(row.elbowFlip)&&Number.isFinite(row.wristTwistDeg));
    if(row.heldSamples)assert.ok(Number.isFinite(row.contactCm)&&Number.isFinite(row.propPenetrationCm));
    if(row.id==='fridge')assert.ok(Number.isFinite(row.contactCm)&&row.contactCm<.1);
  }
  assert.ok(audit.rows.filter(r=>r.heldSamples>0).length>=14);
  assert.ok(audit.rows.every((r,i)=>!i||audit.rows[i-1].severity>=r.severity));
  // The saucer constrains wrist rotation. Keep the thumb and pads in contact
  // and guard the measured improvement, separately from the natural target.
  const cup=audit.rows.find(r=>r.id==='coffee');
  assert.ok(cup.wristSideDeg<50 && cup.contactCm!=null && cup.contactCm<.1);
  // Rigid props cannot follow a clamped palm without losing pad contact.
  // Keep the measured reduction vs 119.08 / 62.72 degrees during pickup.
  // Brush: 48.4 was measured with a first grip that could flip his wrist 170 degrees in one frame; 56.8 without.
  for (const [id,side,flex] of [['brush',57.5,52],['balcony',57.1,80]]) {
    const row=audit.rows.find(r=>r.id===id);
    assert.ok(row.wristSideDeg<side && row.flexion<flex && row.extension<70,id);
    assert.ok(row.contactCm!=null && row.contactCm<.1,id);
  }
  for (const id of FIXED) {
    const row = audit.rows.find((r) => r.id === id);
    assert.ok(row.extension<=70.01,id);
    assert.ok(row.wristFlexExtDeg <= 75.01, `${id}: flex/extension ${row.wristFlexExtDeg.toFixed(2)}°`);
    assert.ok(row.wristSideDeg <= 30.01, `${id}: side bend ${row.wristSideDeg.toFixed(2)}°`);
  }
});
