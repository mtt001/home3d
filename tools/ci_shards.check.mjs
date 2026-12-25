import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { makeShards } from './ci_shards.mjs';

const files = ['tools', 'docs', 'docs/world', 'tests'].flatMap(dir =>
  readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.test.mjs'))
    .map(entry => `${dir}/${entry.name}`));
assert.ok(files.length > 0);
const times = JSON.parse(readFileSync(new URL('./ci_times.json', import.meta.url), 'utf8'));
for (const mode of ['plain', 'three']) {
  assert.ok(times[mode]);
  const bins = makeShards(files, times[mode]);
  assert.deepEqual(bins.flatMap(bin => bin.files).sort(), [...files].sort());
  assert.deepEqual(makeShards([...files].reverse(), times[mode]), bins);
  for (const bin of bins) {
    const known = bin.files.map(path => times[mode][path]);
    for (let i = 1; i < known.length; i++) {
      if (Number.isFinite(known[i - 1]) && Number.isFinite(known[i])) {
        assert.ok(known[i - 1] >= known[i]);
      }
    }
  }
}
const synthetic = Object.fromEntries([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n, i) => [`f${String(i).padStart(2, '0')}`, n]));
assert.deepEqual(makeShards(Object.keys(synthetic), synthetic).map(bin => bin.load), [13, 13, 13, 13, 13, 13]);
assert.deepEqual(makeShards(['b', 'a', 'c'], { a: 5, b: 5 }).slice(0, 3).map(bin => bin.files), [['a'], ['b'], ['c']]);
assert.throws(() => makeShards(['a', 'a']));
console.log(`Shard checks passed for ${files.length} files in both modes`);
