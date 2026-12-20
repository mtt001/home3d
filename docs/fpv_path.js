const CELL = 8;
const MAX_EXPANSIONS = 18000;
const DIRECTIONS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const key = (x, y) => `${x},${y}`;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function snap(nav, point) {
  const gx = Math.round(point.x / CELL), gy = Math.round(point.y / CELL);
  if (nav.free(gx * CELL, gy * CELL)) return { gx, gy };
  let best = null, bestDistance = 15.0001;
  for (let y = gy - 2; y <= gy + 2; y++) for (let x = gx - 2; x <= gx + 2; x++) {
    const p = { gx: x, gy: y }, d = Math.hypot(x * CELL - point.x, y * CELL - point.y);
    if (d <= 15 && d < bestDistance && nav.free(x * CELL, y * CELL)) { best = p; bestDistance = d; }
  }
  return best;
}
function lineClear(nav, a, b) {
  if (nav.clearsFurniture?.(a, b) === false) return false;
  const length = dist(a, b), n = Math.max(1, Math.ceil(length / 2));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (!nav.free(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}
function simplify(nav, path) {
  if (path.length < 3) return path;
  const out = [path[0]];
  let anchor = 0;
  while (anchor < path.length - 1) {
    let next = path.length - 1;
    while (next > anchor + 1 && !lineClear(nav, path[anchor], path[next])) next--;
    out.push(path[next]); anchor = next;
  }
  return out;
}

export function findPath(nav, start, goal) {
  if (!nav?.free || !start || !goal) return [];
  const from = snap(nav, start), to = snap(nav, goal);
  if (!from || !to) return [];
  if (from.gx === to.gx && from.gy === to.gy) return [];
  const fromKey = key(from.gx, from.gy), goalKey = key(to.gx, to.gy);
  const open = [from], came = new Map(), g = new Map([[fromKey, 0]]), closed = new Set();
  const heuristic = p => Math.hypot(p.gx - to.gx, p.gy - to.gy);
  let found = false, expanded = 0;
  while (open.length && expanded++ < MAX_EXPANSIONS) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[best].f) best = i;
    const cur = open.splice(best, 1)[0], ck = key(cur.gx, cur.gy);
    if (closed.has(ck)) continue;
    if (ck === goalKey) { found = true; break; }
    closed.add(ck);
    for (const [dx, dy] of DIRECTIONS) {
      const nx = cur.gx + dx, ny = cur.gy + dy, nk = key(nx, ny);
      if (closed.has(nk) || !nav.free(nx * CELL, ny * CELL)) continue;
      if (dx && dy && (!nav.free((cur.gx + dx) * CELL, cur.gy * CELL) || !nav.free(cur.gx * CELL, (cur.gy + dy) * CELL))) continue;
      const a = { x: cur.gx * CELL, y: cur.gy * CELL }, b = { x: nx * CELL, y: ny * CELL };
      if (!lineClear(nav, a, b)) continue;
      const cost = g.get(ck) + Math.hypot(dx, dy);
      if (cost >= (g.get(nk) ?? Infinity)) continue;
      came.set(nk, ck); g.set(nk, cost); open.push({ gx: nx, gy: ny, f: cost + heuristic({ gx: nx, gy: ny }) });
    }
  }
  if (!found) return [];
  const raw = [];
  for (let at = goalKey; at !== fromKey; at = came.get(at)) {
    const [gx, gy] = at.split(',').map(Number); raw.push({ x: gx * CELL, y: gy * CELL });
    if (!came.has(at)) return [];
  }
  raw.reverse();
  // Simplify from the actual feet. Using the first grid node as the anchor
  // leaves a sideways 1–8 cm step even on an entirely clear floor.
  const route = simplify(nav, [start, ...raw]).slice(1);
  const sampled = [];
  let previous = start;
  for (const point of route) {
    const steps = Math.max(1, Math.ceil(dist(previous, point) / 4));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, sample = { x: previous.x + (point.x - previous.x) * t, y: previous.y + (point.y - previous.y) * t };
      if (!nav.free(sample.x, sample.y)) return [];
      sampled.push(sample);
    }
    previous = point;
  }
  return sampled;
}
