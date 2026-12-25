// How a prop meets the skinned hand: the nearest gap, and how deep any of the prop is inside it.
export function handMeter(T, root, side) {
  const mesh = root.getObjectByName('outfit-baked');
  const wanted = new RegExp(`^outfit-(hand-fingers|finger|nail|thumb|smooth-hand|continuous-sleeve)-${side}(-|$)`);
  const index = mesh.geometry.index;
  const parts = mesh.userData.parts.filter((p) => wanted.test(p.name));
  const v = new T.Vector3(), ray = new T.Ray(), hit = new T.Vector3(), near = new T.Vector3();
  // The finger tubes are open at their joints: a point is inside only if two of three rays say so.
  const dirs = [[0.57, 0.62, 0.54], [-0.7, 0.2, 0.69], [0.1, -0.95, -0.3]].map((d) => new T.Vector3(...d).normalize());
  let tris = [];
  function pose() {
    root.updateMatrixWorld(true);
    const vertices = new Map();
    tris = parts.map((p) => {
      const list = [], box = new T.Box3();
      for (let i = p.indexStart; i < p.indexStart + p.indexCount; i += 3) {
        const tri = new T.Triangle();
        for (const [k, key] of [[0, 'a'], [1, 'b'], [2, 'c']]) {
          const vertexIndex = index.getX(i + k);
          let vertex = vertices.get(vertexIndex);
          if (!vertex) {
            vertex = mesh.localToWorld(mesh.getVertexPosition(vertexIndex, new T.Vector3()));
            vertices.set(vertexIndex, vertex);
          }
          tri[key].copy(vertex);
          box.expandByPoint(tri[key]);
        }
        if (tri.getArea() > 1e-5) list.push(tri);
      }
      return { name: p.name, list, box, solid: !/nail|sleeve/.test(p.name) };
    });
  }
  // Distance from a world point to the skin, negative by the depth when it is inside a part.
  function signed(point) {
    let gap = Infinity, depth = 0;
    for (const part of tris) {
      if (part.box.distanceToPoint(point) > Math.min(gap, 3)) continue;
      let near2 = Infinity;
      for (const tri of part.list) near2 = Math.min(near2, tri.closestPointToPoint(point, near).distanceToSquared(point));
      const d = Math.sqrt(near2);
      if (part.solid && d > depth && dirs.filter((dir) => {
        ray.set(point, dir);
        return part.list.filter((tri) => ray.intersectTriangle(tri.a, tri.b, tri.c, false, hit)).length % 2;
      }).length > 1) depth = d;
      gap = Math.min(gap, d);
    }
    return depth > 0 ? -depth : gap;
  }
  return {
    pose,
    signed,
    /** points: world points on the prop's surface. */
    measure(points) {
      let gap = Infinity, depth = 0;
      for (const p of points) {
        const d = signed(p);
        if (d < 0) { depth = Math.max(depth, -d); gap = 0; } else gap = Math.min(gap, d);
      }
      return { gap, depth };
    },
  };
}
// World points over a mesh's surface, about `step` cm apart.
export function surface(T, object, step = 0.4) {
  const out = [];
  object.updateWorldMatrix(true, true);
  object.traverse((m) => {
    if (!m.isMesh || !m.visible) return;
    const pos = m.geometry.attributes.position, index = m.geometry.index;
    const n = index ? index.count : pos.count;
    const at = (i) => new T.Vector3().fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(m.matrixWorld);
    for (let i = 0; i < n; i += 3) {
      const a = at(i), b = at(i + 1), c = at(i + 2);
      const k = Math.min(24, Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / step)));
      for (let u = 0; u <= k; u++) for (let w = 0; w <= k - u; w++)
        out.push(a.clone().multiplyScalar(1 - (u + w) / k).addScaledVector(b, u / k).addScaledVector(c, w / k));
    }
  });
  return out;
}
