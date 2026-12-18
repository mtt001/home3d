/** Summarize per-frame browser performance samples. */
export function summarize(samples) {
  const percentile = (values, p) => {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.ceil(p * sorted.length) - 1];
  };
  const valid = Array.isArray(samples) ? samples : [];
  const ms = valid.map(s => s.ms).filter(Number.isFinite);
  const heaps = valid.map(s => s.heap).filter(Number.isFinite);
  return {
    fps50: percentile(ms.map(v => 1000 / v).filter(Number.isFinite), 0.5),
    fps95: percentile(ms.map(v => 1000 / v).filter(Number.isFinite), 0.95),
    ms95: percentile(ms, 0.95),
    calls95: percentile(valid.map(s => s.calls).filter(Number.isFinite), 0.95),
    tri95: percentile(valid.map(s => s.triangles).filter(Number.isFinite), 0.95),
    heapMax: heaps.length ? Math.max(...heaps) : null,
  };
}

/** Return the three slowest frames, separated by at least 500 ms. */
export function slowest(samples) {
  const ranked = [...(Array.isArray(samples) ? samples : [])]
    .filter(s => Number.isFinite(s.ms))
    .sort((a, b) => b.ms - a.ms);
  const picked = [];
  for (const frame of ranked) {
    if (picked.every(other => Number.isFinite(frame.t) && Number.isFinite(other.t) && Math.abs(frame.t - other.t) >= 500)) {
      picked.push(frame);
      if (picked.length === 3) break;
    }
  }
  return picked;
}
