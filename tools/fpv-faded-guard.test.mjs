import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src = readFileSync(new URL('../docs/fpv.js', import.meta.url), 'utf8');
test('fpv.js declares faded before tap targeting uses faded.has', () => {
  if (/faded\.has\(/.test(src)) assert.match(src, /\b(const|let|var)\s+faded\b/);
});
test('sightline exposes has() for faded meshes', () => {
  const orbit = readFileSync(new URL('../docs/fpv_orbit.js', import.meta.url), 'utf8');
  assert.match(orbit, /has:\s*object\s*=>\s*faded\.has\(object\)/);
});
