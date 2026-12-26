// Finishing touches on the sculpted dogs, loaded with their models (dog_rig.js).
export function dressPart(THREE, mesh, name, isSara) {
  if (name === 'tail') featherTail(THREE, mesh, isSara);
  if (name === 'head' && !isSara) deepenTan(mesh);
}

// 瑪吉's ears and eye patches are a clear tan in the photos; the sculpt has them almost cream. Only
// vertices that already carry some tan change, by how much they carry, so the white stays white.
function deepenTan(mesh) {
  const g = mesh.geometry, c = g.attributes.color;
  if (!c) return;
  const color = g.attributes.color = c.clone();
  for (let i = 0; i < c.count; i++) {
    const r = c.getX(i), gr = c.getY(i), b = c.getZ(i);
    if (r < .2 || gr >= r) continue;   // eyes, nose, mouth and white
    const t = Math.min(1, Math.max(0, (1 - b / r - .12) / .3));
    if (t) color.setXYZ(i, r * (1 - .08 * t), gr * (1 - .22 * t), b * (1 - .34 * t));
  }
}

// Their tails are full plumes (reference photos), not the smooth tube of the sculpt. Push the surface out
// along its normals, most in the middle and little at the root and tip, ragged like long hair. The same
// triangles; vertices split along a seam move together, so no crack opens.
function featherTail(THREE, mesh, isSara) {
  if (!mesh.geometry.attributes.normal) return;
  const g = mesh.geometry = mesh.geometry.clone(), p = g.attributes.position, n = g.attributes.normal;
  const key = i => `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`, normals = new Map();
  let long = 1, ahead = 1, high = 1;
  for (let i = 0; i < p.count; i++) {
    const k = key(i), sum = normals.get(k) || normals.set(k, new THREE.Vector3()).get(k);
    sum.x += n.getX(i); sum.y += n.getY(i); sum.z += n.getZ(i);
    long = Math.max(long, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)));
    ahead = Math.max(ahead, p.getX(i)); high = Math.max(high, p.getY(i));
  }
  // The plume curls forward over the back, so its end is the part furthest ahead.
  const end = new THREE.Vector3(); let ends = 0;
  for (let i = 0; i < p.count; i++) if (p.getX(i) > ahead - 1.2 && p.getY(i) > high * .35) {
    end.x += p.getX(i); end.y += p.getY(i); end.z += p.getZ(i); ends++;
  }
  end.divideScalar(ends || 1);
  const full = isSara ? 1.15 : 1.2, out = new Float32Array(p.count * 3);
  const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = Math.hypot(x, y, z) / long, d = normals.get(key(i)).normalize();
    const ragged = Math.sin(x * 2.3 + y * 1.3) * Math.sin(y * 2.1 - z * 1.9);
    // Full in the middle, then a long even taper to a wisp at the end.
    const far = Math.hypot(x - end.x, y - end.y, z - end.z), tip = 1 - ease(0, 7, far);
    const push = full * ease(.08, .42, s) * ease(3, 13, far) * (1 + .5 * ragged) - 1.3 * tip;
    out.set([x + d.x * push, y + d.y * push, z + d.z * push], 3 * i);
  }
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g.computeBoundingSphere();
}
