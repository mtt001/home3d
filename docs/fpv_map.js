// Floating, plan-view orientation aid for first-person mode.
import { isCoarseQuery } from './touch_parity.js';

// Plan +y points down the page; yaw 0 faces -y and positive yaw turns right.
export function createMiniMap({ host, M, onNavigate = () => {}, onClear = () => {} }) {
  if (!host || !M) throw new TypeError('需要 host 與平面資料 M');
  const rooms = (M.rooms || []).filter(r => Array.isArray(r.points) && r.points.length >= 3);
  const openings = (M.openings || []).filter(o => o.type === 'door' &&
    [o.x0, o.y0, o.x1, o.y1].every(Number.isFinite));
  const all = rooms.flatMap(r => r.points);
  const minX = Math.min(...all.map(p => p[0])), maxX = Math.max(...all.map(p => p[0]));
  const minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]));
  const pad = Math.max(maxX - minX, maxY - minY) * 0.035;
  const view = `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`;
  const coarse = isCoarseQuery();
  // Fit the entire plan inside the radar circle, including its corner rooms.
  const diameter = Math.hypot(maxX - minX, maxY - minY) * 1.06;
  const radarView = `${(minX + maxX - diameter) / 2} ${(minY + maxY - diameter) / 2} ${diameter} ${diameter}`;
  const ns = 'http://www.w3.org/2000/svg';
  const root = document.createElement('div');
  root.className = 'fpv-mini-map';
  root.setAttribute('aria-label', '第一人稱平面位置圖');
  root.innerHTML = `<style>
    .fpv-mini-map{position:absolute;z-index:40;left:max(14px,env(safe-area-inset-left));top:max(14px,env(safe-area-inset-top));width:min(286px,38vw);min-width:0;color:#f7f5ee;font:500 12px/1.35 system-ui,-apple-system,"Noto Sans TC",sans-serif;pointer-events:auto;user-select:none;-webkit-user-select:none}
    .fpv-mini-map *{box-sizing:border-box}.fpv-mini-map .map-card{width:100%;overflow:hidden;border:1px solid #ffffff38;border-radius:17px;background:linear-gradient(145deg,#142126ed,#182b2ce8);box-shadow:0 12px 38px #06100d66,inset 0 1px #ffffff12;backdrop-filter:blur(16px);transition:width .2s,opacity .2s}
    .fpv-mini-map .head{height:43px;display:flex;align-items:center;gap:9px;padding:0 7px 0 12px;background:#ffffff08}.fpv-mini-map .live{width:7px;height:7px;flex:none;border-radius:50%;background:#a8dfbc;box-shadow:0 0 12px #a8dfbc99}.fpv-mini-map .title{flex:1;font-size:12px;font-weight:700;letter-spacing:.04em;white-space:nowrap}.fpv-mini-map .sub{color:#b5c8bd;font-size:10px;letter-spacing:.02em}.fpv-mini-map button{flex:none;width:40px;height:40px;padding:0;border:1px solid #ffffff27;border-radius:9px;color:#ecf4ed;background:#ffffff0c;font:inherit;font-size:15px;cursor:pointer}.fpv-mini-map button:hover{background:#ffffff20}.fpv-mini-map svg{display:block;width:100%;height:auto;padding:3px 12px 12px}.fpv-mini-map .floor{fill:#e7dfca;fill-opacity:.11;stroke:#d5ddcc;stroke-opacity:.82;stroke-width:1.3;stroke-linejoin:round;vector-effect:non-scaling-stroke}.fpv-mini-map .room-label{fill:#f2efe5;fill-opacity:.74;font:600 38px system-ui,sans-serif;text-anchor:middle;dominant-baseline:central;pointer-events:none}.fpv-mini-map .door{stroke:#f2bd80;stroke-width:2.4;stroke-linecap:round;vector-effect:non-scaling-stroke}.fpv-mini-map .door-dot{fill:#f2bd80; r:3}.fpv-mini-map .fov{fill:#89d8c2;fill-opacity:.27;stroke:#89d8c2;stroke-opacity:.78;stroke-width:1;stroke-linejoin:round;vector-effect:non-scaling-stroke}.fpv-mini-map .player{fill:#eafff4;stroke:#35c99d;stroke-width:2;vector-effect:non-scaling-stroke;filter:drop-shadow(0 2px 5px #07140f)}.fpv-mini-map .dog-mark{filter:drop-shadow(0 1px 3px #07140f)}.fpv-mini-map .legend{padding:0 14px 11px;color:#bdc9bf;font-size:10px;white-space:nowrap}.fpv-mini-map.collapsed{width:125px}.fpv-mini-map.collapsed .map-body,.fpv-mini-map.collapsed .sub{display:none}.fpv-mini-map.collapsed .head{height:40px;gap:4px;padding:0 5px}.fpv-mini-map.collapsed .title{font-size:10px;letter-spacing:0}.fpv-mini-map.radar .map-card{overflow:hidden;border-radius:50%}.fpv-mini-map.radar:not(.collapsed){width:clamp(210px,24vw,240px)!important;aspect-ratio:1;overflow:hidden;border:1px solid #f0b17e99;border-radius:50%;background:rgba(113,62,38,.48);backdrop-filter:blur(7px)}.fpv-mini-map.radar:not(.collapsed) .map-card{height:100%;border:0;background:transparent;box-shadow:none}.fpv-mini-map.radar:not(.collapsed) .map-body{position:relative;height:calc(100% - 40px);overflow:visible}.fpv-mini-map.radar:not(.collapsed) svg{position:absolute;left:12%;top:3%;width:76%;height:76%;padding:0}.fpv-mini-map.radar .head{position:relative;height:44px;justify-content:center;padding:0;background:transparent}.fpv-mini-map.radar .head .title,.fpv-mini-map.radar .head .live,.fpv-mini-map.radar .head .sub{display:none}.fpv-mini-map.radar .head button{position:absolute;z-index:3;left:50%;top:5px;transform:translateX(-50%);width:40px;height:34px;border:1px solid #ffffffa0;border-radius:13px;background:#17312ff2;color:#fff;font-size:17px;box-shadow:0 2px 7px #0009;touch-action:manipulation}.fpv-mini-map.radar .map-body{height:calc(100% - 44px)}.fpv-mini-map.radar.collapsed{width:56px!important;height:56px!important;aspect-ratio:1;overflow:visible;border-radius:50%}.fpv-mini-map.radar.collapsed .map-card{width:100%;height:100%;overflow:visible;border-radius:50%}.fpv-mini-map.radar.collapsed .head{height:100%}.fpv-mini-map.radar.collapsed .head button{top:11px;width:38px;height:34px}
    @media(max-width:600px){.fpv-mini-map.radar:not(.collapsed){width:clamp(104px,min(34vw,26vh),150px)!important}.fpv-mini-map.radar .head{height:36px}.fpv-mini-map.radar:not(.collapsed) .map-body{height:calc(100% - 36px)}.fpv-mini-map.radar:not(.collapsed) svg{top:1%;height:77%}.fpv-mini-map.radar .head button{width:38px;height:30px;top:3px}}
    @media(max-height:600px) and (orientation:landscape){.fpv-mini-map.radar:not(.collapsed){width:clamp(100px,18vh,150px)!important}}
    @media(max-width:520px){.fpv-mini-map{width:min(286px,calc(100% - 155px))}.fpv-mini-map.collapsed{width:125px}.fpv-mini-map .sub{display:none}.fpv-mini-map .head{gap:4px;padding:0 4px}.fpv-mini-map .title{font-size:11px;white-space:nowrap}.fpv-mini-map svg{padding:1px 4px 5px}.fpv-mini-map .room-label{font-size:48px}body:has(.fpv-mini-map.expanded) .fpv-input .instructions{display:none}}
    @media(max-height:470px){.fpv-mini-map{width:min(286px,calc(100% - 155px));min-width:0}.fpv-mini-map.collapsed{width:125px}.fpv-mini-map .head{height:40px}.fpv-mini-map svg{max-height:155px}}
    .fpv-mini-map.radar:not(.collapsed) .map-body{position:absolute;inset:0;height:100%;pointer-events:none}
    .fpv-mini-map.radar:not(.collapsed) svg{left:0;top:0;width:100%;height:100%;pointer-events:all;touch-action:none}
    .fpv-mini-map.radar .head{z-index:3;pointer-events:none}
    .fpv-mini-map.radar .head button{pointer-events:auto}
    .fpv-mini-map.radar .legend{display:none}
    @media(min-width:1200px) and (min-height:900px){
      .fpv-mini-map.radar:not(.collapsed){width:334px!important}
    }
    @media(max-width:600px){
      .fpv-mini-map.radar:not(.collapsed){overflow:visible}
      .fpv-mini-map.radar:not(.collapsed) .map-card{overflow:visible}
      .fpv-mini-map.radar:not(.collapsed) .head button{left:calc(100% + 4px);top:0;transform:none}
    }
  </style><div class="map-card"><div class="head"><span class="live"></span><span class="title">空間導覽</span><span class="sub">平面圖</span><button type="button" aria-label="收合平面圖" aria-expanded="true">⌃</button></div><div class="map-body"><svg viewBox="${coarse ? radarView : view}" role="img" aria-label="房間配置與目前朝向"></svg><div class="legend"><span style="color:#35c99d">●</span>人物　<span style="color:#42a5ff">●</span>瑪吉　<span style="color:#b7db45">●</span>莎拉</div></div></div>`;
  const card = root.querySelector('.map-card'), toggle = root.querySelector('button');
  const svg = root.querySelector('svg');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  function element(name, attrs = {}) {
    const node = document.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }
  for (const room of rooms) {
    const points = room.points.map(([x, y]) => `${x},${y}`).join(' ');
    svg.append(element('polygon', { points, class: 'floor' }));
    const center = room.points.reduce((v, p) => [v[0] + p[0] / room.points.length, v[1] + p[1] / room.points.length], [0, 0]);
    const label = element('text', { x: center[0], y: center[1], class: 'room-label' });
    const roomName = (room.name || '房間').replace(/[（(].*$/, '').trim();
    if (roomName && !roomName.includes('凸窗')) { label.textContent = roomName; svg.append(label); }
  }
  for (const door of openings) {
    svg.append(element('line', { x1: door.x0, y1: door.y0, x2: door.x1, y2: door.y1, class: 'door' }));
    svg.append(element('circle', { cx: (door.x0 + door.x1) / 2, cy: (door.y0 + door.y1) / 2, r: 8, class: 'door-dot' }));
  }
  const routeHalo = element('polyline', { class: 'route-halo', fill: 'none', stroke: '#14231f', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' });
  const routeLine = element('polyline', { class: 'route-line', fill: 'none', stroke: '#ffe044', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' });
  const destinationHalo = element('circle', { r: 36, class: 'route-dest-halo', fill: '#14231f', stroke: '#fff', 'stroke-width': 5, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none', visibility: 'hidden' });
  const destination = element('circle', { r: 29, class: 'route-dest', fill: '#ff604f', stroke: '#14231f', 'stroke-width': 4, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none', visibility: 'hidden' });
  const fov = element('path', { class: 'fov' }), player = element('circle', { r: 17, class: 'player' });
  const dogNodes = new Map(), dogColors = { '狗-1': '#42a5ff', '狗-2': '#b7db45' };
  svg.append(fov);
  function dogNode(id) {
    if (dogNodes.has(id)) return dogNodes.get(id);
    const group = element('g', { class: 'dog-mark', 'aria-hidden': 'true' });
    const color = dogColors[id] || '#42a5ff';
    group.append(
      element('ellipse', { cx: 0, cy: 3, rx: 7, ry: 6, fill: color, stroke: '#10211e', 'stroke-width': 1.5 }),
      element('circle', { cx: -5, cy: -5, r: 2.5, fill: color, stroke: '#10211e', 'stroke-width': 1 }),
      element('circle', { cx: 0, cy: -7, r: 2.5, fill: color, stroke: '#10211e', 'stroke-width': 1 }),
      element('circle', { cx: 5, cy: -5, r: 2.5, fill: color, stroke: '#10211e', 'stroke-width': 1 }),
    );
    svg.append(group); dogNodes.set(id, group); return group;
  }
  const stopLayer = element('g', { class: 'route-stops', 'pointer-events': 'none' });
  svg.append(routeHalo, routeLine, destinationHalo, destination, stopLayer, player);
  // Numbered stops for a multi-stop route; an empty list hides them.
  function setStops(list) {
    stopLayer.replaceChildren();
    for (const stop of Array.isArray(list) ? list : []) {
      if (!stop || !Number.isFinite(stop.x) || !Number.isFinite(stop.y)) continue;
      const g = element('g', { transform: `translate(${stop.x} ${stop.y})` });
      g.append(element('circle', { r: 26, fill: '#ffe044', stroke: '#14231f', 'stroke-width': 3, 'vector-effect': 'non-scaling-stroke' }));
      const label = element('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#14231f', 'font-size': 34, 'font-weight': 800, 'font-family': 'system-ui,sans-serif' });
      label.textContent = String(stop.n ?? ''); g.append(label); stopLayer.append(g);
    }
  }
  function setRoute(points) {
    const valid = Array.isArray(points) ? points.filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y)) : [];
    const value = valid.map(p => `${p.x},${p.y}`).join(' ');
    routeHalo.setAttribute('points', value); routeLine.setAttribute('points', value);
    const end = valid.at(-1);
    for (const marker of [destinationHalo, destination]) {
      if (end) { marker.setAttribute('cx', end.x); marker.setAttribute('cy', end.y); marker.removeAttribute('visibility'); }
      else marker.setAttribute('visibility', 'hidden');
    }
  }
  function contains(point, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
      if ((yi > point.y) !== (yj > point.y) && point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function hitRoom(p, tolerance) {
    // An actual room always wins over the touch margin of a neighbour.
    if (rooms.some(room => contains(p, room.points))) return p;
    let nearest = null, best = tolerance;
    for (const room of rooms) for (let i = 0; i < room.points.length; i++) {
      const a = room.points[i], b = room.points[(i + 1) % room.points.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const q = { x: a[0] + t * dx, y: a[1] + t * dy };
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d > best) continue;
      // Move just inside the selected polygon before planning.
      const len = Math.hypot(dx, dy) || 1;
      for (const sign of [1, -1]) {
        const inset = { x: q.x - sign * dy / len * 0.1, y: q.y + sign * dx / len * 0.1 };
        if (contains(inset, room.points)) { nearest = inset; best = d; break; }
      }
    }
    return nearest;
  }
  let press = null;
  svg.addEventListener('pointerdown', event => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const ctm = svg.getScreenCTM(); if (!ctm) return;
    clearTimeout(press?.hold);
    const scale = Math.hypot(ctm.a, ctm.b);
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, inverse: ctm.inverse(), tolerance: coarse && scale > 0 ? 7 / scale : 15, dragged: false, long: false };
    // Long-press (0.65 s, no drag) clears the whole multi-stop route.
    const held = press; held.hold = setTimeout(() => { if (press === held && !held.dragged) { held.long = true; onClear(); } }, 650);
    try { svg.setPointerCapture(event.pointerId); } catch {}
    event.stopPropagation();
  });
  svg.addEventListener('pointermove', event => { if (press?.id === event.pointerId) { if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 9) press.dragged = true; event.stopPropagation(); } });
  svg.addEventListener('pointerup', event => {
    const start = press; press = null; clearTimeout(start?.hold);
    if (start?.long) { event.stopPropagation(); event.preventDefault(); return; }
    if (!start || start.id !== event.pointerId || start.dragged || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9) return;
    event.stopPropagation();
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(start.inverse);
    const target = hitRoom(p, start.tolerance);
    if (!target) return;
    event.preventDefault(); onNavigate({ x: target.x, y: target.y });
  });
  for (const name of ['pointercancel', 'lostpointercapture']) svg.addEventListener(name, () => { clearTimeout(press?.hold); press = null; });
  svg.addEventListener('click', event => event.stopPropagation());
  root.classList.toggle('radar', coarse);
  let active = false, expanded = coarse || !matchMedia('(max-width: 520px), (max-height: 470px)').matches;
  let lastPaint = 0, pending = null, timer = 0;
  function render(point, yaw, dogs = []) {
    const validPoint = point && Number.isFinite(point.x) && Number.isFinite(point.y);
    if (validPoint && Number.isFinite(yaw)) {
    const half = 0.42, length = Math.max(maxX - minX, maxY - minY) * 0.105;
    const left = yaw - half, right = yaw + half;
    const x1 = point.x + Math.sin(left) * length, y1 = point.y - Math.cos(left) * length;
    const x2 = point.x + Math.sin(right) * length, y2 = point.y - Math.cos(right) * length;
    fov.setAttribute('d', `M ${point.x} ${point.y} L ${x1} ${y1} A ${length} ${length} 0 0 1 ${x2} ${y2} Z`);
    player.setAttribute('cx', point.x); player.setAttribute('cy', point.y);
    } else { fov.setAttribute('d', ''); player.setAttribute('visibility', 'hidden'); }
    if (validPoint) player.removeAttribute('visibility');
    const visibleDogs = new Set();
    for (const dog of Array.isArray(dogs) ? dogs : []) {
      if (!dog || dog.id == null || !Number.isFinite(dog.x) || !Number.isFinite(dog.y)) continue;
      const marker = dogNode(dog.id);
      marker.setAttribute('transform', `translate(${dog.x} ${dog.y})`);
      marker.removeAttribute('visibility'); visibleDogs.add(dog.id);
    }
    for (const [id, marker] of dogNodes) if (!visibleDogs.has(id)) marker.setAttribute('visibility', 'hidden');
  }
  function update(point, yaw, dogs = []) {
    if (!active) return;
    pending = [point, yaw, dogs];
    const wait = 50 - (performance.now() - lastPaint);
    if (wait <= 0) { render(...pending); pending = null; lastPaint = performance.now(); }
    else if (!timer) timer = setTimeout(() => { timer = 0; if (active && pending) { render(...pending); pending = null; lastPaint = performance.now(); } }, wait);
  }
  function setActive(value) { active = !!value; root.hidden = !active; if (!active) { if (timer) clearTimeout(timer); timer = 0; pending = null; player.setAttribute('visibility', 'hidden'); fov.setAttribute('d', ''); for (const marker of dogNodes.values()) marker.setAttribute('visibility', 'hidden'); } }
  function setExpanded(value) {
    expanded = !!value; root.classList.toggle('collapsed', !expanded); root.classList.toggle('expanded', expanded);
    toggle.textContent = expanded ? '⌃' : '⌄'; toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? '收合平面圖' : '展開平面圖');
  }
  let togglePointer = null, suppressPointerClick = false;
  toggle.addEventListener('pointerdown', event => { suppressPointerClick = false; togglePointer = event.isPrimary ? event.pointerId : null; event.stopPropagation(); });
  toggle.addEventListener('pointerup', event => {
    event.stopPropagation();
    if (togglePointer !== event.pointerId) return;
    togglePointer = null; suppressPointerClick = true;
    event.preventDefault(); setExpanded(!expanded);
  });
  toggle.addEventListener('pointercancel', () => { togglePointer = null; suppressPointerClick = false; });
  toggle.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation();
    if (event.detail !== 0 && suppressPointerClick) { suppressPointerClick = false; return; }
    suppressPointerClick = false; setExpanded(!expanded);
  });
  root.addEventListener('pointerdown', event => event.stopPropagation());
  root.hidden = true; host.append(root); setExpanded(expanded);
  return { update, setActive, setRoute, setStops };
}
