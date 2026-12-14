// 量距工具使用模型牆體幾何吸附，平面 SVG 重繪後會重新掛上標記。

export const SNAP_CM = 14;

export function measure(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  return { d: Math.hypot(dx, dy), dx: Math.abs(dx), dy: Math.abs(dy) };
}

export function formatMeasure({ d, dx, dy }) {
  const r = v => Math.round(v);
  if (r(dx) === 0 || r(dy) === 0) return `${r(d)} cm`;
  return `${r(d)} cm（↔ ${r(dx)}・↕ ${r(dy)}）`;
}

// Kept for existing callers that provide explicit points.
export function snapPoint(p, candidates, radius = SNAP_CM) {
  let best = null, bestD = radius;
  for (const c of candidates) {
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d <= bestD) { best = c; bestD = d; }
  }
  return best ? { x: best.x, y: best.y, snapped: true } : { x: p.x, y: p.y, snapped: false };
}

const dot = (a, b) => a.x * b.x + a.y * b.y;
const cross = (a, b) => a.x * b.y - a.y * b.x;
const isOpening = o => ['door', 'window', 'slide'].includes(o.type) || (o.type === 'canopy' && o.name?.includes('窗'));
const pointOn = (w, t, side, u) => {
  const dx = w.x1 - w.x0, dy = w.y1 - w.y0, len = Math.hypot(dx, dy) || 1;
  return { x: w.x0 + dx * u - dy / len * t / 2 * side, y: w.y0 + dy * u + dx / len * t / 2 * side };
};
function inside(p, poly) {
  // Treat points on room edges as inside; endpoint probes often land on them.
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length];
    const dx = x1 - x0, dy = y1 - y0, crossValue = (p.x - x0) * dy - (p.y - y0) * dx;
    if (Math.abs(crossValue) < 1e-5 && p.x >= Math.min(x0, x1) - 1e-5 && p.x <= Math.max(x0, x1) + 1e-5 && p.y >= Math.min(y0, y1) - 1e-5 && p.y <= Math.max(y0, y1) + 1e-5) return true;
  }
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p.y) !== (yj > p.y) && p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
const inRoom = (p, rooms) => (rooms || []).some(r => inside(p, r.points || []));

// Build finite inside-face projections, inside-face intersections and openings.
export function buildSnapCandidates(model) {
  const walls = model?.walls || [], openings = model?.openings || [], rooms = model?.rooms || [];
  const candidates = [], sides = new Map();
  const add = (p, kind, priority) => candidates.push({ ...p, kind, priority });
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i], dx = w.x1 - w.x0, dy = w.y1 - w.y0, len = Math.hypot(dx, dy);
    if (!len) continue;
    const validSides = [-1, 1].filter(side => inRoom(pointOn(w, (w.t || 0) + 2, side, .5), rooms));
    sides.set(i, validSides.length ? validSides : [-1, 1]);
    for (const side of sides.get(i)) {
      // Wall ends are finite inside-face corners; projections never extend the wall.
      add(pointOn(w, w.t || 0, side, 0), '牆角', 2);
      add(pointOn(w, w.t || 0, side, 1), '牆角', 2);
    }
  }
  for (const o of openings) {
    if (!isOpening(o)) continue;
    if (!Number.isFinite(o.x0) || !Number.isFinite(o.x1)) continue;
    const dx = o.x1 - o.x0, dy = o.y1 - o.y0, len = Math.hypot(dx, dy) || 1;
    const kind = o.type === 'window' || (o.type === 'canopy' && o.name?.includes('窗')) ? '窗邊' : '門邊';
    const wall = walls.find(w => {
      const wx = w.x1 - w.x0, wy = w.y1 - w.y0;
      return Math.abs(cross({ x: wx, y: wy }, { x: o.x0 - w.x0, y: o.y0 - w.y0 })) < 1 && Math.abs(cross({ x: wx, y: wy }, { x: dx, y: dy })) < 1;
    });
    const thickness = o.t || wall?.t || 0;
    const nx = -dy / len, ny = dx / len;
    for (const [x, y] of [[o.x0, o.y0], [o.x1, o.y1]]) {
      for (const side of [-1, 1]) {
        const p = { x: x + nx * thickness / 2 * side, y: y + ny * thickness / 2 * side };
        const along = x === o.x0 && y === o.y0 ? 1 : -1;
        const probe = { x: p.x + nx * side * .5 + dx / len * along, y: p.y + ny * side * .5 + dy / len * along };
        if (o.type === 'canopy' || !rooms.length || inRoom(probe, rooms)) add(p, kind, 0);
      }
    }
    if (o.type === 'slide') {
      for (const side of [-1, 1]) {
        const a = { x: o.x0 + nx * thickness / 2 * side, y: o.y0 + ny * thickness / 2 * side };
        const b = { x: o.x1 + nx * thickness / 2 * side, y: o.y1 + ny * thickness / 2 * side };
        const probe = { x: (a.x + b.x) / 2 + nx * side, y: (a.y + b.y) / 2 + ny * side };
        if (!rooms.length || inRoom(probe, rooms)) candidates.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, kind, priority: 0, segment: [a, b] });
      }
    }
  }
  // Intersections of finite, parallel-offset wall faces form the true inside corner.
  for (let i = 0; i < walls.length; i++) for (let j = i + 1; j < walls.length; j++) {
    const a = walls[i], b = walls[j], ad = { x: a.x1 - a.x0, y: a.y1 - a.y0 }, bd = { x: b.x1 - b.x0, y: b.y1 - b.y0 };
    const den = cross(ad, bd); if (Math.abs(den) < 1e-6) continue;
    for (const sa of sides.get(i) || [-1, 1]) for (const sb of sides.get(j) || [-1, 1]) {
      const ap = pointOn(a, a.t || 0, sa, 0), bp = pointOn(b, b.t || 0, sb, 0);
      const delta = { x: bp.x - ap.x, y: bp.y - ap.y };
      const ua = cross(delta, bd) / den, ub = cross(delta, ad) / den;
      if (ua < -1e-5 || ua > 1.00001 || ub < -1e-5 || ub > 1.00001) continue;
      const p = { x: ap.x + ad.x * ua, y: ap.y + ad.y * ua };
      if (inRoom(p, rooms)) add(p, '牆角', 1);
    }
  }
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i], dx = w.x1 - w.x0, dy = w.y1 - w.y0, len2 = dx * dx + dy * dy;
    if (!len2) continue;
    const len = Math.sqrt(len2), intervals = openings.filter(isOpening).flatMap(o => {
      const odx = o.x1 - o.x0, ody = o.y1 - o.y0;
      if (Math.abs(cross({ x: dx, y: dy }, { x: o.x0 - w.x0, y: o.y0 - w.y0 })) > 1 || Math.abs(cross({ x: dx, y: dy }, { x: odx, y: ody })) > 1) return [];
      const u0 = ((o.x0 - w.x0) * dx + (o.y0 - w.y0) * dy) / len2, u1 = ((o.x1 - w.x0) * dx + (o.y1 - w.y0) * dy) / len2;
      return [{ lo: Math.max(0, Math.min(u0, u1)), hi: Math.min(1, Math.max(u0, u1)) }].filter(v => v.hi > v.lo);
    }).sort((a, b) => a.lo - b.lo);
    const spans = []; let cursor = 0;
    for (const interval of intervals) { if (interval.lo > cursor) spans.push([cursor, interval.lo]); cursor = Math.max(cursor, interval.hi); }
    if (cursor < 1) spans.push([cursor, 1]);
    for (const side of sides.get(i) || [-1, 1]) {
      for (const [lo, hi] of spans) {
        const a = pointOn(w, w.t || 0, side, lo), b = pointOn(w, w.t || 0, side, hi);
        add(a, '牆角', 2); add(b, '牆角', 2);
        candidates.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, kind: '牆面', priority: 3, segment: [a, b] });
      }
    }
  }
  return candidates;
}

export function snapToModel(p, model, radius = SNAP_CM, candidates = buildSnapCandidates(model)) {
  let best = null, bestD = radius, bestPriority = Infinity;
  for (const c of candidates) {
    let q = c;
    if (c.segment) {
      const [a, b] = c.segment, ab = { x: b.x - a.x, y: b.y - a.y };
      const u = Math.max(0, Math.min(1, dot({ x: p.x - a.x, y: p.y - a.y }, ab) / dot(ab, ab)));
      q = { ...c, x: a.x + ab.x * u, y: a.y + ab.y * u };
    }
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= radius && (c.priority < bestPriority || (c.priority === bestPriority && d < bestD))) { best = q; bestD = d; bestPriority = c.priority; }
  }
  return best ? { x: best.x, y: best.y, snapped: true, kind: best.kind } : { x: p.x, y: p.y, snapped: false, kind: '未吸附' };
}

export function installPlanMeasure({ planEl, barEl, model }) {
  if (!planEl || !barEl || !model) return null;
  const candidates = buildSnapCandidates(model);
  const NS = 'http://www.w3.org/2000/svg';
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'planMeasureToggle';
  button.textContent = '📏 量距'; button.setAttribute('aria-pressed', 'false');
  button.title = '點兩點量距離，可拖曳端點；靠近牆角或門窗邊會吸附';
  const readout = document.createElement('span');
  readout.className = 'planMeasureReadout'; readout.setAttribute('role', 'status');
  const style = document.createElement('style');
  style.textContent = `.planMeasureToggle{margin:0 8px 0 0;padding:6px 12px;min-height:36px;border:1px solid #c9d6e3;border-radius:999px;background:#fff;color:#1f3b57;font:600 14px system-ui,sans-serif;cursor:pointer}
.planMeasureToggle[aria-pressed=true]{background:#1e3c72;color:#fff;border-color:#1e3c72}
.planMeasureReadout{font:700 15px system-ui,sans-serif;color:#c0392b;margin-right:10px}
#plan.measuring svg{cursor:crosshair;touch-action:none}`;
  document.head.append(style); barEl.prepend(button, readout);
  let on = false, pts = [], drag = -1, layer = null;
  const svg = () => planEl.querySelector('svg');
  const toPlan = event => { const m = svg()?.getScreenCTM(); if (!m) return null; const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(m.inverse()); return { x: p.x, y: p.y }; };
  const cmPerPx = () => { const m = svg()?.getScreenCTM(); return m ? 1 / Math.abs(m.a || 1) : 1; };
  function ensureLayer() { const s = svg(); if (!s) return null; if (layer && layer.ownerSVGElement === s) return layer; layer = document.createElementNS(NS, 'g'); layer.setAttribute('class', 'plan-measure'); layer.setAttribute('pointer-events', 'none'); s.append(layer); return layer; }
  function el(name, attrs) { const n = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; }
  function draw() {
    const g = ensureLayer(); if (!g) return; g.replaceChildren();
    if (!on) { readout.textContent = ''; return; }
    const k = cmPerPx();
    if (pts.length === 2) {
      const [a, b] = pts, mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, m = measure(a, b);
      g.append(el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: '#fff', 'stroke-width': 7 * k, 'stroke-linecap': 'round' }));
      g.append(el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: '#e0302a', 'stroke-width': 3 * k, 'stroke-dasharray': `${10 * k} ${6 * k}` }));
      const label = el('text', { x: mid.x, y: mid.y - 10 * k, 'text-anchor': 'middle', 'font-size': 18 * k, 'font-weight': 800, fill: '#e0302a', stroke: '#fff', 'stroke-width': 4 * k, 'paint-order': 'stroke' });
      label.textContent = `${Math.round(m.d)} cm`; g.append(label);
      readout.textContent = `${formatMeasure(m)}（${a.kind}－${b.kind}）`;
    } else readout.textContent = pts.length ? `再點第二點（${pts[0].kind}）` : '點第一點';
    for (const p of pts) g.append(el('circle', { cx: p.x, cy: p.y, r: 9 * k, fill: p.snapped ? '#1e3c72' : '#fff', stroke: '#e0302a', 'stroke-width': 3 * k }));
  }
  function place(event) { const p = toPlan(event); return p && snapToModel(p, model, SNAP_CM * Math.max(1, cmPerPx() / 2), candidates); }
  planEl.addEventListener('pointerdown', event => {
    if (!on || !svg()?.contains(event.target)) return; const raw = toPlan(event); if (!raw) return; event.preventDefault();
    drag = pts.findIndex(p => Math.hypot(p.x - raw.x, p.y - raw.y) <= 22 * cmPerPx());
    if (drag < 0) { const p = place(event); if (!p) return; if (pts.length >= 2) pts = []; pts.push(p); drag = pts.length - 1; }
    try { planEl.setPointerCapture(event.pointerId); } catch {} draw();
  });
  planEl.addEventListener('pointermove', event => { if (!on || drag < 0) return; const p = place(event); if (p) { pts[drag] = p; draw(); } });
  const end = () => { drag = -1; };
  planEl.addEventListener('pointerup', end); planEl.addEventListener('pointercancel', end);
  button.addEventListener('click', () => { on = !on; pts = []; drag = -1; button.setAttribute('aria-pressed', String(on)); button.textContent = on ? '📏 量距中・點此結束' : '📏 量距'; planEl.classList.toggle('measuring', on); draw(); });
  new MutationObserver(() => { if (layer && layer.ownerSVGElement !== svg()) { layer = null; draw(); } }).observe(planEl, { childList: true });
  return { get active() { return on; }, get points() { return pts.slice(); } };
}
