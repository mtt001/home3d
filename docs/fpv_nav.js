// First-person navigation on the apartment's centimetre plan coordinates.
// Plan +y points down the page; yaw 0 faces -y and positive yaw turns right.
// The bin stands on the back balcony, just past the kitchen door: nobody's way leads there, and the open door hides none of it.
export const TRASH_BIN = {x:10,y:540,w:26,d:26,h:46,solid:true};

export function createNav(M, getFurniture = () => []) {
  const R = 13;                    // approximate shoulder radius, in cm
  const WALL_PAD = 1.5;
  const STEP = 4;                   // collision sampling keeps fast steps from tunnelling
  let furniture = [];

  const rooms = (M.rooms || []).filter(r => Array.isArray(r.points) && r.points.length >= 3);
  const walls = (M.walls || []).filter(w => Number.isFinite(w.x0) && Number.isFinite(w.y0));
  const openings = Array.isArray(M.openings) ? M.openings : [];
  const openingWalls = openings.filter(o => ['window', 'tvwall', 'cabinet', 'pier'].includes(o.type) ||
    (o.type === 'door' && /大門|玄關/.test(o.name || '')));
  const blockingWalls = [...walls, ...openingWalls];

  function insidePoly(x, y, points) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i], [xj, yj] = points[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function segDistance(px, py, x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, den = dx * dx + dy * dy;
    const t = den ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / den)) : 0;
    return Math.hypot(px - x0 - t * dx, py - y0 - t * dy);
  }
  function roomAt(x, y) { return rooms.some(r => insidePoly(x, y, r.points)); }
  function nearRoom(x, y, pad) {
    if (roomAt(x, y)) return true;
    for (const r of rooms) for (let i = 0, j = r.points.length - 1; i < r.points.length; j = i++) {
      if (segDistance(x, y, ...r.points[j], ...r.points[i]) <= pad) return true;
    }
    return false;
  }
  function furnitureBlocks(f) {
    if (!f || f.hidden === true || f.visible === false || f.category === 'dog' ||
        !Number.isFinite(f.x) || !Number.isFinite(f.y)) return false;
    // Raised items such as wall cabinets and wall mounted equipment are above the walking plane.
    if ((Number(f.elev) || 0) > 0) return false;
    if (!(f.w > 0) || !(f.d > 0)) return false;
    if (Math.max(f.w, f.d) < 45 && !f.solid) return false;   // solid: a small thing that still stands in the way
    // Wall mounted and near-flat decor does not occupy walking space.
    if ((f.h || 0) < 24 || ['windowac', 'curtain', 'wallshelf', 'wallfan', 'painting', 'wallclock', 'doordeco', 'pullup'].includes(f.category)) return false;
    return true;
  }
  function refresh() {
    const list = typeof getFurniture === 'function' ? getFurniture() : [];
    furniture = [...(Array.isArray(list) ? list : []), TRASH_BIN].filter(furnitureBlocks).map(f => {
      const a = Number(f.angle) || 0, c = Math.cos(a), s = Math.sin(a);
      const inBayWindow = f.category === 'studydesk' && rooms.some(r => r.name === '凸窗' && insidePoly(f.x, f.y, r.points));
      // Only the desk face toward bedroom 1 gets 9.5 cm of dog/person clearance.
      // For this model's pi-radian desk angle, bedroom-side is local -y.
      return { x: f.x, y: f.y, c, s, hw: f.w / 2 + R, hd: f.d / 2 + R,
        frontSide: inBayWindow ? -1 : 0, frontInset: inBayWindow ? 3.5 : 0 };
    });
  }
  function free(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !nearRoom(x, y, R)) return false;
    for (const w of blockingWalls) {
      const t = Math.max(0, Number(w.t) || 0) / 2 + WALL_PAD + R;
      if (segDistance(x, y, w.x0, w.y0, w.x1, w.y1) >= t) continue;
      return false;
    }
    for (const f of furniture) {
      const dx = x - f.x, dy = y - f.y;
      const lx = dx * f.c + dy * f.s, ly = -dx * f.s + dy * f.c;
      const minY = -f.hd + (f.frontSide === -1 ? f.frontInset : 0);
      const maxY = f.hd - (f.frontSide === 1 ? f.frontInset : 0);
      if (Math.abs(lx) < f.hw && ly > minY && ly < maxY) return false;
    }
    return true;
  }
  // Point samples can straddle the corner of a rotated cabinet. Clip the
  // entire shortcut to the same OPEN boxes as free(), in furniture space.
  function clearsFurniture(a, b) {
    for (const f of furniture) {
      const ax = a.x - f.x, ay = a.y - f.y, bx = b.x - f.x, by = b.y - f.y;
      const x = ax*f.c + ay*f.s, tx = bx*f.c + by*f.s;
      if (Math.min(x, tx) >= f.hw || Math.max(x, tx) <= -f.hw) continue;
      const y = -ax*f.s + ay*f.c, ty = -bx*f.s + by*f.c;
      const bottom = -f.hd + (f.frontSide === -1 ? f.frontInset : 0);
      const top = f.hd - (f.frontSide === 1 ? f.frontInset : 0);
      if (Math.min(y, ty) >= top || Math.max(y, ty) <= bottom) continue;
      if (x === tx || y === ty) return false;
      const x0 = (-f.hw - x)/(tx-x), x1 = (f.hw - x)/(tx-x);
      const y0 = (bottom - y)/(ty-y), y1 = (top - y)/(ty-y);
      if (Math.max(0,Math.min(x0,x1),Math.min(y0,y1)) <
          Math.min(1,Math.max(x0,x1),Math.max(y0,y1))) return false;
    }
    return true;
  }
  function spawn() {
    const entry = openings.find(o => o.type === 'door' && /大門|玄關/.test(o.name || ''));
    const mx = entry ? 914 : (M.rooms[0].points[0][0]);
    const my = entry ? 538 : (M.rooms[0].points[0][1]);
    let best = null, bestD = Infinity;
    // Search inward from the entry centre; the nearest free point becomes spawn.
    for (let radius = 0; radius <= 180; radius += 6) {
      for (let i = 0; i < 32; i++) {
        const a = 2 * Math.PI * i / 32, x = mx + radius * Math.cos(a), y = my + radius * Math.sin(a);
        if (free(x, y) && radius < bestD) { best = { x, y }; bestD = radius; }
      }
      if (best) break;
    }
    if (!best) {
      for (const room of rooms) {
        const c = room.points.reduce((v, p) => [v[0] + p[0] / room.points.length, v[1] + p[1] / room.points.length], [0, 0]);
        if (free(c[0], c[1])) { best = { x: c[0], y: c[1] }; break; }
      }
    }
    if (!best) best = { x: mx, y: my };
    const target = (M.rooms || []).find(r => /餐廳/.test(r.name || '')) || (M.rooms || []).find(r => /客廳/.test(r.name || ''));
    const c = target ? target.points.reduce((v, p) => [v[0] + p[0] / target.points.length, v[1] + p[1] / target.points.length], [0, 0]) : [best.x, best.y - 1];
    return { ...best, yaw: Math.atan2(c[0] - best.x, best.y - c[1]) };
  }
  function move(point, dx, dy) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return point;
    const distance = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(distance / STEP));
    let x = point.x, y = point.y;
    const stepX = dx / n, stepY = dy / n;
    for (let i = 0; i < n; i++) {
      const tx = x + stepX, ty = y + stepY;
      if (free(tx, ty)) { x = tx; y = ty; continue; }
      // Axis-separated retries let the player slide along a wall or cabinet.
      if (free(tx, y)) x = tx;
      if (free(x, ty)) y = ty;
    }
    return { x, y };
  }
  refresh();
  // Something now stands where he is (the Christmas tree): the closest free point, or `p` if it is free.
  function nearestFree(p, reach = 160) {
    if (free(p.x, p.y)) return p;
    for (let r = 4; r <= reach; r += 4) for (let k = 0; k < 32; k++) {
      const a = k * Math.PI / 16, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      if (free(x, y)) return { x, y };
    }
    return p;
  }
  return { spawn, move, free, refresh, clearsFurniture, nearestFree };
}
