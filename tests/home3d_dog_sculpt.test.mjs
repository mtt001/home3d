// HOME3D-TRIPO 12/19: sculpted dog coats must match the rig contract and stay inside the per-dog budget.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOG_SCULPT } from '../docs/dog_rig.js';

const docs = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const PARTS = ['body', 'head', 'tail', 'front-near-hip', 'front-far-hip', 'rear-near-hip', 'rear-far-hip'];

function readGlbJson(file) {
  const buf = fs.readFileSync(file);
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'GLB magic');
  const len = buf.readUInt32LE(12);
  assert.equal(buf.readUInt32LE(16), 0x4e4f534a, 'first chunk is JSON');
  return JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
}

for (const [dog, spec] of Object.entries(DOG_SCULPT)) {
  const file = spec.url ? path.join(docs, spec.url) : '';
  test(`${dog} sculpt: rig parts, budget and size`, { skip: !(file && fs.existsSync(file)) && `${dog} sculpt not shipped` }, () => {
    const size = fs.statSync(file).size;
    assert.ok(size <= 1.2e6, `${spec.url} is ${size} bytes`);
    const g = readGlbJson(file);
    const names = new Set((g.nodes || []).map(n => n.name));
    for (const p of PARTS) assert.ok(names.has(p), `missing node ${p}`);
    let tris = 0;
    for (const m of g.meshes || []) for (const pr of m.primitives) {
      const acc = g.accessors[pr.indices ?? pr.attributes.POSITION];
      tris += acc.count / 3;
    }
    // The hair that was 4,750 runtime fin triangles is in the file now; a slow device drops it (dog_looks.js).
    assert.ok(tris <= 19500, `${dog} sculpt has ${tris} triangles (cap 19500)`);
    assert.ok((g.materials || []).length <= 4, 'at most 4 materials');
    assert.ok(!(g.skins || []).length, 'rigid parts only: the procedural rig drives the motion');
    for (const im of g.images || []) assert.ok(im.bufferView !== undefined, 'textures embedded, no external files');
  });
}

test('every configured sculpt URL is shipped (no 404 on the live page)', () => {
  for (const [dog, spec] of Object.entries(DOG_SCULPT)) if (spec.url) assert.ok(fs.existsSync(path.join(docs, spec.url)), `${dog}: ${spec.url} missing`);
});
