// Reusable, non-shadowing FPV shoe prints in shared plan/world centimetres.
const POOL_SIZE = 12;
const LIFETIME = 2.6;
const SOLE = [
  [-4.6, 8.8], [-5.4, 5.2], [-5.2, 0], [-6.7, -4.2], [-6.4, -9.3],
  [-4.6, -14.5], [-1.8, -18.1], [0, -19], [1.8, -18.1], [4.6, -14.5],
  [6.4, -9.3], [6.7, -4.2], [5.2, 0], [5.4, 5.2], [4.6, 8.8],
  [2.4, 10], [-2.4, 10]
];

function inside(x, y, points) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i], [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, den = dx * dx + dy * dy;
  const t = den ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / den)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function orient(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
function intersects(a, b, c, d) {
  return orient(a, b, c) * orient(a, b, d) <= 0 && orient(c, d, a) * orient(c, d, b) <= 0;
}
function polygonTouchesRect(points, rect) {
  if (inside(0, 0, points)) return true;
  if (points.some(([x, y]) => Math.abs(x) <= rect.hw && Math.abs(y) <= rect.hd)) return true;
  const corners = [[-rect.hw, -rect.hd], [rect.hw, -rect.hd], [rect.hw, rect.hd], [-rect.hw, rect.hd]];
  if (corners.some(([x, y]) => inside(x, y, points))) return true;
  for (let i = 0; i < points.length; i++) for (let j = 0; j < 4; j++) {
    if (intersects(points[i], points[(i + 1) % points.length], corners[j], corners[(j + 1) % 4])) return true;
  }
  return false;
}
function shape(THREE, points, mirrorY = false) {
  const path = new THREE.Shape();
  const map = ([x, y]) => [x, mirrorY ? -y : y];
  path.moveTo(...map(points[0]));
  for (const point of points.slice(1)) path.lineTo(...map(point));
  path.closePath();
  return new THREE.ShapeGeometry(path);
}
function ellipse(THREE, rx, rz, x, z, segments = 20) {
  const points = [];
  for (let i = 0; i < segments; i++) {
    const a = Math.PI * 2 * i / segments;
    points.push([x + Math.cos(a) * rx, z + Math.sin(a) * rz]);
  }
  return shape(THREE, points, true);
}
function treadGeometry(THREE) {
  const shape = new THREE.Shape();
  for (const z of [-12, -9.2, -6.4, -3.6, 0.3, 3.1, 5.9]) {
    const width = z > 1 ? 3.5 : 4.3;
    shape.moveTo(-width, z - 0.28); shape.lineTo(width, z - 0.28);
    shape.lineTo(width, z + 0.28); shape.lineTo(-width, z + 0.28); shape.closePath();
  }
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.scale(1, -1, 1);
  return geometry;
}

export function createFootprints({THREE, scene, M, cx, cy, nav, getFurniture = () => []}) {
  const rooms = (M?.rooms || []).filter(r => Array.isArray(r.points) && r.points.length >= 3);
  const walls = [...(M?.walls || []), ...(M?.openings || []).filter(o => ['window', 'tvwall', 'cabinet', 'pier'].includes(o.type) || (o.type === 'door' && /大門|玄關/.test(o.name || '')))];
  const finishes = M?.floorFinishes || [];
  const soleGeometry = shape(THREE, SOLE, true);
  const heelGeometry = ellipse(THREE, 3.6, 4.1, 0, 4.2);
  const foreGeometry = ellipse(THREE, 4.7, 5.5, 0, -8.4);
  const tread = treadGeometry(THREE);
  const slotMaterial = (color, extra = {}) => new THREE.MeshBasicMaterial({color, transparent:true, opacity:0, depthWrite:false, side:THREE.DoubleSide, ...extra});
  const pool = Array.from({length:POOL_SIZE}, () => {
    const root = new THREE.Group(); root.visible = false; root.renderOrder = 20;
    const soleMat = slotMaterial('#4b281c');
    const edgeMat = slotMaterial('#b58b6b');
    const heelMat = slotMaterial('#603522');
    const foreMat = slotMaterial('#653a24');
    const treadMat = slotMaterial('#c39b78');
    const make = (geometry, material, order) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = order; mesh.castShadow = false; mesh.receiveShadow = false;
      root.add(mesh); return mesh;
    };
    const outline = make(soleGeometry, edgeMat, 19);
    outline.scale.set(1.055, 1.025, 1);
    outline.position.y = 0.012;
    make(soleGeometry, soleMat, 20);
    make(heelGeometry, heelMat, 22);
    make(foreGeometry, foreMat, 22);
    make(tread, treadMat, 23);
    scene.add(root);
    return {root, materials:[soleMat, edgeMat, heelMat, foreMat, treadMat], age:LIFETIME};
  });
  let cursor = 0;

  function footprintAt(x, y, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // Local sole points toward plan -Y; yaw follows FPV's positive-right convention.
    return SOLE.map(([lx, lz]) => [x + lx * c - lz * s, y + lx * s + lz * c]);
  }
  function canStamp(points) {
    const room = rooms.find(r => {
      if (!points.every(([x, y]) => inside(x, y, r.points))) return false;
      for (let i = 0; i < points.length; i++) for (const t of [0.25, 0.5, 0.75]) {
        const a = points[i], b = points[(i + 1) % points.length];
        if (!inside(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r.points)) return false;
      }
      return true;
    });
    if (!room) return false;
    for (const wall of walls) {
      if (![wall.x0, wall.y0, wall.x1, wall.y1].every(Number.isFinite)) continue;
      const a = [wall.x0, wall.y0], b = [wall.x1, wall.y1];
      if (inside(a[0], a[1], points) || points.some((p, i) => intersects(p, points[(i + 1) % points.length], a, b)) ||
        points.some((p, i) => segmentDistance(p[0], p[1], ...a, ...b) < (Number(wall.t) || 0) / 2)) return false;
    }
    const furniture = getFurniture?.() || [];
    for (const f of furniture) {
      if (!f || f.hidden === true || f.visible === false || f.category === 'dog' || (Number(f.elev) || 0) > 0 ||
          !Number.isFinite(f.x) || !Number.isFinite(f.y) || !(f.w > 0) || !(f.d > 0) || Math.max(f.w, f.d) < 45 ||
          (f.h || 0) < 24 || ['windowac','curtain','wallshelf','wallfan','painting','wallclock','doordeco','pullup'].includes(f.category)) continue;
      const angle = Number(f.angle) || 0, c = Math.cos(angle), s = Math.sin(angle);
      const local = points.map(([x, y]) => { const dx = x - f.x, dy = y - f.y; return [dx * c + dy * s, -dx * s + dy * c]; });
      if (polygonTouchesRect(local, {hw:f.w / 2, hd:f.d / 2})) return false;
    }
    return true;
  }

  function stamp({x, y, yaw = 0, side} = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(yaw) || !['left', 'right'].includes(side)) return false;
    const points = footprintAt(x, y, yaw);
    if (!canStamp(points)) return false;
    const slot = pool[cursor]; cursor = (cursor + 1) % pool.length;
    const onFinish = finishes.find(f => Array.isArray(f.points) && points.every(([px, py]) => inside(px, py, f.points)));
    slot.root.position.set(x - cx, onFinish ? 0.56 : 0.035, y - cy);
    slot.root.rotation.y = -yaw;
    const mirror = side === 'left' ? -1 : 1;
    slot.root.scale.set(mirror, 1, 1);
    slot.age = 0; slot.root.visible = true;
    for (const material of slot.materials) material.opacity = 0.88;
    return true;
  }
  function update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    for (const slot of pool) {
      if (slot.age >= LIFETIME) continue;
      slot.age = Math.min(LIFETIME, slot.age + dt);
      const opacity = 0.88 * (1 - slot.age / LIFETIME);
      for (const material of slot.materials) material.opacity = opacity;
      if (slot.age >= LIFETIME) slot.root.visible = false;
    }
  }
  function clear() { for (const slot of pool) { slot.age = LIFETIME; slot.root.visible = false; } }
  return {stamp, update, clear};
}
