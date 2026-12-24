// Shared helpers for the 1F detail plug-ins (courtyard, gate). Plan centimetres,
// X east, Z south, Y up. Items are plain data so layouts can be tested without
// Three.js; build() merges them into one InstancedMesh per finish.

export function makeKit() {
  const items = [], blobs = [];
  // Axis-aligned box from plan extents. `tint` overrides the finish colour per instance.
  const box = (finish, x0, x1, y0, y1, z0, z1, tint) => {
    if (!(x1 > x0 && y1 > y0 && z1 > z0)) throw Error('Invalid detail box ' + finish);
    items.push({finish, c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
      s: [x1 - x0, y1 - y0, z1 - z0], yaw: 0, tint});
  };
  // Box centred on (cx,cz); `len` runs along the heading yaw, `wid` across it.
  const rbox = (finish, cx, cz, y0, y1, len, wid, yaw, tint) => {
    if (!(len > 0 && wid > 0 && y1 > y0)) throw Error('Invalid detail box ' + finish);
    items.push({finish, c: [cx, (y0 + y1) / 2, cz], s: [len, y1 - y0, wid], yaw, tint});
  };
  // Ellipsoid (foliage) with radii rx, ry, rz.
  // crown: a tree's ball, drawn uneven and darker underneath (buildMeshes), in the same draw call as the other blobs.
  const blob = (finish, x, y, z, rx, ry, rz, tint, crown) => blobs.push({finish, c: [x, y, z], s: [rx, ry, rz], tint, crown});
  return {items, blobs, box, rbox, blob};
}

// Three.js yaw that turns local +X onto the plan direction (dx,dz).
export const headingYaw = (dx, dz) => Math.atan2(-dz, dx);

// Plan-view corner points of an item (used for clearance tests).
export function footprint(item) {
  const [cx, , cz] = item.c, [l, , w] = item.s, a = item.yaw, ca = Math.cos(a), sa = Math.sin(a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    const du = u * l / 2, dv = v * w / 2;
    return [cx + du * ca + dv * sa, cz - du * sa + dv * ca];
  });
}

// Shortest plan distance from point p to the polygon (0 when inside).
export function distanceToPolygon(p, poly) {
  let inside = false, best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    best = Math.min(best, distanceToSegment(p, a, b));
  }
  return inside ? 0 : best;
}

export function distanceToSegment(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len2 = dx * dx + dz * dz;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2)) : 0;
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
}

// Smallest gap between an item footprint and a polyline of [x,z] points.
export function clearance(item, polyline) {
  const poly = footprint(item);
  let best = Infinity;
  for (let i = 0; i < polyline.length; i++) {
    const a = polyline[i], b = polyline[Math.min(i + 1, polyline.length - 1)];
    // Sample the segment: polygon distance is not a smooth function of the segment alone.
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
    for (let k = 0; k <= n; k++) {
      const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
      best = Math.min(best, distanceToPolygon(p, poly));
    }
  }
  return best;
}

// Text on a canvas (procedural, no photo textures). Returns null where no DOM exists.
export function labelTexture(T, text, {bg = '#2f4a45', fg = '#f4ecd8', w = 256, h = 64} = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = fg; g.font = 'bold 36px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const texture = new T.CanvasTexture(canvas);
  if ('colorSpace' in texture && T.SRGBColorSpace) texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

// Plan->scene group used by every detail layer (matches lobby.js and landing.js).
export function detailGroup(T, transform) {
  const group = new T.Group(), [x, z] = transform.planToWorld(0, 0);
  group.position.set(x, transform.altitude - transform.gradeCm / 100, z);
  group.scale.setScalar(.01);
  return group;
}

// The corners of a crown ball move in and out (the same corner the same way, so it stays closed) and its underside
// is shaded, as on the far trees.
function crowned(T, geometry, material, list) {
  const own = geometry.clone(), look = material.clone();
  own.setAttribute('crown', new T.InstancedBufferAttribute(Float32Array.from(list, it => it.crown ? 1 : 0), 1));
  look.customProgramCacheKey = () => 'detail-crown';
  look.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float crown;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      if (crown > .5) {
        float seed = fract(sin(dot(position + instanceMatrix[3].xyz * .0137, vec3(12.71, 31.17, 7.47))) * 43758.5453);
        transformed *= 1. + .26 * (2. * seed - 1.);
        vColor.rgb *= .58 + .42 * smoothstep(-.8, .4, position.y);
      }`);
  };
  return [own, look];
}

// palette: finish -> {color, emissive?, emissiveIntensity?, opacity?}
export function buildMeshes(T, group, {items, blobs}, palette) {
  const cube = new T.BoxGeometry(1, 1, 1), ball = new T.IcosahedronGeometry(1, 1);
  const dummy = new T.Object3D(), color = new T.Color(), made = [];
  const materials = {};
  const material = finish => materials[finish] ??= (() => {
    const p = palette[finish];
    if (!p) throw Error('Unknown finish ' + finish);
    return new T.MeshLambertMaterial({color: 0xffffff,
      ...(p.emissive ? {emissive: p.emissive, emissiveIntensity: p.emissiveIntensity ?? 1} : {}),
      ...(p.opacity < 1 ? {transparent: true, opacity: p.opacity, depthWrite: false} : {})});
  })();
  function mesh(geometry, list, finish, rotated) {
    const m = new T.InstancedMesh(...(list.some(it => it.crown) ? crowned(T, geometry, material(finish), list) :
      [geometry, material(finish)]), list.length);
    m.name = 'detail ' + finish;
    list.forEach((it, i) => {
      dummy.position.set(...it.c);
      dummy.rotation.set(0, rotated ? it.yaw : 0, it.slope ?? 0);
      dummy.scale.set(...it.s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, color.setHex(it.tint ?? palette[finish].color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    group.add(m); made.push(m);
  }
  for (const finish of Object.keys(palette)) {
    const a = items.filter(i => i.finish === finish), b = blobs.filter(i => i.finish === finish);
    if (a.length) mesh(cube, a, finish, true);
    if (b.length) mesh(ball, b, finish, false);
  }
  return made;
}

export function disposeGroup(group) {
  const gs = new Set(), ms = new Set();
  group.traverse(o => {
    if (!o.isMesh) return;
    gs.add(o.geometry);
    for (const m of [].concat(o.material)) { ms.add(m); if (m.map) m.map.dispose(); }
  });
  gs.forEach(g => g.dispose()); ms.forEach(m => m.dispose());
}
