const CELL = 8;
const MAX_EXPANSIONS = 18000;
const STRIDE = 4;   // cm between the points of a finished walk
const DIRECTIONS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const key = (x, y) => `${x},${y}`;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// A binary heap keeps selecting the next A* cell logarithmic even when a
// blocked seat requires searching most of the room. Of equal cells the oldest goes first,
// as in the plain list before it: another tie gives another way round, and the guide dog stalled on it.
const before = (a, b) => a.f < b.f || a.f === b.f && a.order < b.order;
class Frontier {
  constructor(first) { first.order = 0; this.items = [first]; this.count = 1; }
  get length() { return this.items.length; }
  push(p) {
    const a = this.items;
    let i = a.length;
    p.order = this.count++;
    a.push(p);
    while (i) {
      const parent = (i - 1) >> 1;
      if (before(a[parent], p)) break;
      a[i] = a[parent]; i = parent;
    }
    a[i] = p;
  }
  pop() {
    const a = this.items, first = a[0], last = a.pop();
    if (!a.length) return first;
    let i = 0;
    while (i * 2 + 1 < a.length) {
      let child = i * 2 + 1;
      if (child + 1 < a.length && before(a[child + 1], a[child])) child++;
      if (before(last, a[child])) break;
      a[i] = a[child]; i = child;
    }
    a[i] = last;
    return first;
  }
}

// The nearest free grid point. For the feet (`walked`) it must also be one he can step straight to,
// not one on the other side of a chair leg.
function snap(nav, point, cell, walked) {
  const gx = Math.round(point.x / cell), gy = Math.round(point.y / cell), reach = Math.ceil(15 / cell);
  const near = [];
  for (let y = gy - reach; y <= gy + reach; y++) for (let x = gx - reach; x <= gx + reach; x++) {
    const d = Math.hypot(x * cell - point.x, y * cell - point.y);
    // The point's own grid cell comes first, as it always has: on a tie (halfway between two cells)
    // another choice moves where he stands by 8 cm, and with it the dogs and the camera.
    if (d <= 15 && nav.free(x * cell, y * cell)) near.push({ gx: x, gy: y, d: x === gx && y === gy ? -1 : d });
  }
  near.sort((a, b) => a.d - b.d);
  const best = (walked && near.find(p => lineClear(nav, point, { x: p.gx * cell, y: p.gy * cell }))) || near[0];
  return best ? { gx: best.gx, gy: best.gy } : null;
}
function lineClear(nav, a, b) {
  if (nav.clearsFurniture?.(a, b) === false) return false;
  // Every 2 cm, and also at the very points the walk is made of (every 4 cm or less): a line that
  // grazed a corner between the first set and not the second was taken and then thrown away whole.
  const length = dist(a, b);
  for (const n of [Math.max(1, Math.ceil(length / 2)), Math.max(1, Math.ceil(length / STRIDE))])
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

// A gap between chairs can be wide enough to stand in and still fall between the 8 cm grid points.
// When the search dies close to the feet (or the first step is cut off), it is run again twice as fine.
export function* findPathSteps(nav, start, goal) {
  if (!nav?.free || !start || !goal) return [];
  const direct = yield* plan(nav, start, goal);
  // At the window he stands among furniture he moved aside. Asked away from there,
  // he first goes back the way he came in (12/28: every request failed as unreachable).
  const out = nav.exitTrail;
  if (direct.length || !out?.length) return direct;
  let at = -1, near = 25;
  out.forEach((p, i) => { const d = Math.hypot(p.x - start.x, p.y - start.y); if (d < near) { near = d; at = i; } });
  if (at < 0) return direct;
  const clear = out.at(-1), rest = yield* plan(nav, clear, goal);
  return rest.length || Math.hypot(clear.x - goal.x, clear.y - goal.y) < 8 ? [...out.slice(at + 1).map(p => ({x: p.x, y: p.y})), ...rest] : direct;
}

function* plan(nav, start, goal) {
  const first = yield* search(nav, start, goal, CELL);
  if (first.path) return first.path;
  return (first.hemmed && (yield* search(nav, start, goal, CELL / 2)).path) || [];
}

const HEMMED = 600;   // cells: fewer than this searched means he never got out of where he stands
function* search(nav, start, goal, CELL) {
  const from = snap(nav, start, CELL, true), to = snap(nav, goal, CELL);
  if (!from || !to) return { path: null, hemmed: !from };
  if (from.gx === to.gx && from.gy === to.gy) return { path: [] };
  const fromKey = key(from.gx, from.gy), goalKey = key(to.gx, to.gy);
  const open = new Frontier({ ...from, f: 0 }), came = new Map(), g = new Map([[fromKey, 0]]), closed = new Set();
  const heuristic = p => Math.hypot(p.gx - to.gx, p.gy - to.gy);
  let found = false, expanded = 0;
  while (open.length && expanded++ < MAX_EXPANSIONS * (8 / CELL) ** 2) {
    if (expanded % 8 === 0) yield;
    const cur = open.pop(), ck = key(cur.gx, cur.gy);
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
  if (!found) return { path: null, hemmed: expanded < HEMMED };
  const raw = [];
  for (let at = goalKey; at !== fromKey; at = came.get(at)) {
    const [gx, gy] = at.split(',').map(Number); raw.push({ x: gx * CELL, y: gy * CELL });
    if (!came.has(at)) return { path: null };
  }
  raw.reverse();
  // Simplify from the actual feet. Using the first grid node as the anchor
  // leaves a sideways 1–8 cm step even on an entirely clear floor.
  const route = simplify(nav, [start, ...raw]).slice(1);
  const sampled = [];
  let previous = start;
  for (const point of route) {
    const steps = Math.max(1, Math.ceil(dist(previous, point) / STRIDE));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, sample = { x: previous.x + (point.x - previous.x) * t, y: previous.y + (point.y - previous.y) * t };
      if (!nav.free(sample.x, sample.y)) return { path: null, hemmed: true };
      sampled.push(sample);
    }
    previous = point;
  }
  return { path: sampled };
}

// Synchronous callers use the identical search. Interactive seating advances it over frames.
export function findPath(nav, start, goal) {
  const steps = findPathSteps(nav, start, goal);
  let step; do { step = steps.next(); } while (!step.done);
  return step.value;
}
