// 量距工具 (wish list): measure a distance on the 2D plan. Toggle 📏, tap two
// points, drag either end to adjust. Points snap to wall corners/ends, so
// door widths and furniture gaps can be checked against known sizes.
// The plan SVG is rebuilt by drawPlan(); the overlay re-attaches itself.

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

// Snap to the nearest candidate within `radius` (plan cm); else keep p.
export function snapPoint(p, candidates, radius = SNAP_CM) {
  let best = null, bestD = radius;
  for (const c of candidates) {
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d <= bestD) { best = c; bestD = d; }
  }
  return best ? { x: best.x, y: best.y, snapped: true } : { x: p.x, y: p.y, snapped: false };
}

export function installPlanMeasure({ planEl, barEl }) {
  if (!planEl || !barEl) return null;
  const NS = 'http://www.w3.org/2000/svg';
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'planMeasureToggle';
  button.textContent = '📏 量距'; button.setAttribute('aria-pressed', 'false');
  button.title = '點兩點量距離，可拖曳端點；靠近牆角會自動吸附';
  const readout = document.createElement('span');
  readout.className = 'planMeasureReadout'; readout.setAttribute('role', 'status');
  const style = document.createElement('style');
  style.textContent = `.planMeasureToggle{margin:0 8px 0 0;padding:6px 12px;min-height:36px;border:1px solid #c9d6e3;border-radius:999px;background:#fff;color:#1f3b57;font:600 14px system-ui,sans-serif;cursor:pointer}
.planMeasureToggle[aria-pressed=true]{background:#1e3c72;color:#fff;border-color:#1e3c72}
.planMeasureReadout{font:700 15px system-ui,sans-serif;color:#c0392b;margin-right:10px}
#plan.measuring svg{cursor:crosshair;touch-action:none}`;
  document.head.append(style);
  barEl.prepend(button, readout);

  let on = false, pts = [], drag = -1, layer = null;
  const svg = () => planEl.querySelector('svg');
  const toPlan = (event) => {
    const s = svg(), m = s?.getScreenCTM(); if (!m) return null;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const cmPerPx = () => { const m = svg()?.getScreenCTM(); return m ? 1 / Math.abs(m.a || 1) : 1; };
  function candidates() {
    const out = [];
    for (const line of svg()?.querySelectorAll('line') || []) {
      const stroke = line.getAttribute('stroke'), w = +line.getAttribute('stroke-width') || 0;
      if (stroke === '#f1f1f1' || w < 4) continue;               // grid lines and thin marks
      const x1 = +line.getAttribute('x1'), y1 = +line.getAttribute('y1'), x2 = +line.getAttribute('x2'), y2 = +line.getAttribute('y2');
      if (![x1, y1, x2, y2].every(Number.isFinite)) continue;
      out.push({ x: x1, y: y1 }, { x: x2, y: y2 });
    }
    return out;
  }
  function ensureLayer() {
    const s = svg(); if (!s) return null;
    if (layer && layer.ownerSVGElement === s) return layer;
    layer = document.createElementNS(NS, 'g'); layer.setAttribute('class', 'plan-measure'); layer.setAttribute('pointer-events', 'none');
    s.append(layer); return layer;
  }
  function el(name, attrs) { const n = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; }
  function draw() {
    const g = ensureLayer(); if (!g) return;
    g.replaceChildren();
    if (!on) { readout.textContent = ''; return; }
    const k = cmPerPx();
    if (pts.length === 2) {
      const [a, b] = pts, mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      g.append(el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: '#fff', 'stroke-width': 7 * k, 'stroke-linecap': 'round' }));
      g.append(el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: '#e0302a', 'stroke-width': 3 * k, 'stroke-dasharray': `${10 * k} ${6 * k}` }));
      const text = `${Math.round(measure(a, b).d)} cm`;
      const label = el('text', { x: mid.x, y: mid.y - 10 * k, 'text-anchor': 'middle', 'font-size': 18 * k, 'font-weight': 800, fill: '#e0302a', stroke: '#fff', 'stroke-width': 4 * k, 'paint-order': 'stroke' });
      label.textContent = text; g.append(label);
      readout.textContent = formatMeasure(measure(a, b));
    } else readout.textContent = pts.length ? '再點第二點' : '點第一點';
    for (const p of pts) {
      g.append(el('circle', { cx: p.x, cy: p.y, r: 9 * k, fill: p.snapped ? '#1e3c72' : '#fff', stroke: '#e0302a', 'stroke-width': 3 * k }));
    }
  }
  function place(event) {
    const raw = toPlan(event); if (!raw) return null;
    return snapPoint(raw, candidates(), SNAP_CM * Math.max(1, cmPerPx() / 2));
  }
  planEl.addEventListener('pointerdown', event => {
    if (!on || !svg()?.contains(event.target)) return;
    const raw = toPlan(event); if (!raw) return;
    event.preventDefault();
    const grab = 22 * cmPerPx();
    drag = pts.findIndex(p => Math.hypot(p.x - raw.x, p.y - raw.y) <= grab);
    if (drag < 0) {
      const p = place(event); if (!p) return;
      if (pts.length >= 2) pts = [];
      pts.push(p); drag = pts.length - 1;
    }
    try { planEl.setPointerCapture(event.pointerId); } catch {}
    draw();
  });
  planEl.addEventListener('pointermove', event => {
    if (!on || drag < 0) return;
    const p = place(event); if (!p) return;
    pts[drag] = p; draw();
  });
  const end = () => { drag = -1; };
  planEl.addEventListener('pointerup', end); planEl.addEventListener('pointercancel', end);
  button.addEventListener('click', () => {
    on = !on; pts = []; drag = -1;
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? '📏 量距中・點此結束' : '📏 量距';
    planEl.classList.toggle('measuring', on); draw();
  });
  // drawPlan() replaces the SVG (checkboxes, dog dots): re-attach the overlay.
  new MutationObserver(() => { if (layer && layer.ownerSVGElement !== svg()) { layer = null; draw(); } })
    .observe(planEl, { childList: true });
  return { get active() { return on; }, get points() { return pts.slice(); } };
}
