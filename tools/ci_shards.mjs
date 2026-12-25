import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const comparePath = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function makeShards(files, timings = {}) {
  if (new Set(files).size !== files.length) throw new Error('Duplicate file paths');
  const valid = value => Number.isFinite(value) && value > 0;
  const measured = Object.values(timings).filter(valid).sort((a, b) => a - b);
  const fallback = measured.length ? measured[Math.floor(measured.length / 2)] : 1000;
  const weighted = files.map(path => ({
    path,
    weight: Object.hasOwn(timings, path) && valid(timings[path]) ? timings[path] : fallback,
  })).sort((a, b) => b.weight - a.weight || comparePath(a.path, b.path));
  const bins = Array.from({ length: 6 }, () => ({ load: 0, files: [] }));
  for (const { path, weight } of weighted) {
    let index = 0;
    for (let i = 1; i < bins.length; i++) {
      if (bins[i].load < bins[index].load) index = i;
    }
    bins[index].files.push(path);
    bins[index].load += weight;
  }
  return bins;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, shard, ...files] = process.argv.slice(2);
  if (!['plain', 'three'].includes(mode) || !/^[1-6]$/.test(shard ?? '') || !files.length) {
    throw new Error('Usage: node tools/ci_shards.mjs plain|three 1..6 FILE...');
  }
  const times = JSON.parse(readFileSync(new URL('./ci_times.json', import.meta.url), 'utf8'));
  if (!times[mode] || typeof times[mode] !== 'object') throw new Error('Missing timing mode');
  const paths = makeShards(files, times[mode])[Number(shard) - 1].files;
  if (paths.length) process.stdout.write(paths.join('\n') + '\n');
}
