// Optional soft leashes. They are visual only and never affect either dog.
export function isSafeLeashPath(start, end, rooms, walls) {
  const inRoom = (x, y, room) => {
    const pts = room?.points || [];
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi || 1e-9) + xi) inside = !inside;
    }
    return inside;
  };
  const room = (rooms || []).find(candidate => inRoom(start.x, start.y, candidate));
  if (!room || !inRoom(end.x, end.y, room)) return false;
  const orient = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSegment = (p, q, r) => q.x >= Math.min(p.x, r.x) - 1e-9 && q.x <= Math.max(p.x, r.x) + 1e-9 && q.y >= Math.min(p.y, r.y) - 1e-9 && q.y <= Math.max(p.y, r.y) + 1e-9;
  const intersects = (a, b, c, d) => {
    const o1 = orient(a,b,c), o2 = orient(a,b,d), o3 = orient(c,d,a), o4 = orient(c,d,b);
    if (o1 * o2 < 0 && o3 * o4 < 0) return true;
    return (Math.abs(o1) < 1e-9 && onSegment(a,c,b)) || (Math.abs(o2) < 1e-9 && onSegment(a,d,b)) ||
      (Math.abs(o3) < 1e-9 && onSegment(c,a,d)) || (Math.abs(o4) < 1e-9 && onSegment(c,b,d));
  };
  return !(walls || []).some(w => {
    const c = { x:w.x0, y:w.y0 }, d = { x:w.x1, y:w.y1 };
    return intersects(start, end, c, d);
  });
}
export function createAvatarLeashes({ THREE, scene, bones, avatarRoot }) {
  const material = [0x18344d, 0x9dbb38].map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.78 }));
  const meshes = material.map((mat, index) => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mesh.name = `avatar-leash-${index ? 'sala' : 'maji'}`;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });
  const hands = [bones.palml, bones.palmr];
  const hide = () => meshes.forEach(mesh => { mesh.visible = false; });
  function update({ enabled = false, dogs = [], cx = 0, cy = 0, rooms = [], walls = [] } = {}) {
    avatarRoot.updateMatrixWorld(true);
    if (!enabled || hands.some(hand => !hand)) { hide(); return; }
    const namedDogs = [dogs.find(d => /狗-1|瑪吉|magi/i.test(`${d.id} ${d.name}`)), dogs.find(d => /狗-2|莎拉|sala|sarah/i.test(`${d.id} ${d.name}`))];
    const handPoints = hands.map(hand => hand.getWorldPosition(new THREE.Vector3()));
    meshes.forEach((mesh, index) => {
      const dog = namedDogs[index];
      const plan = dog && { x:dog.x, y:dog.y };
      const avatarPlan = { x:avatarRoot.position.x + cx, y:avatarRoot.position.z + cy };
      const startPlan = { x:avatarPlan.x, y:avatarPlan.y }, endPlan = plan;
      if (!dog || !Number.isFinite(dog.x) || !Number.isFinite(dog.y) || Math.hypot(plan.x - startPlan.x, plan.y - startPlan.y) > 240 || !isSafeLeashPath(startPlan, endPlan, rooms, walls)) { mesh.visible = false; return; }
      const harnessOffset = (Number(dog.d) || 58) * 0.082;
      const heading = Number(dog.heading) || 0;
      const harnessX = dog.x + Math.cos(heading) * harnessOffset;
      const harnessY = dog.y + Math.sin(heading) * harnessOffset;
      const start = handPoints[index], end = new THREE.Vector3(harnessX - cx, Math.max(18, (Number(dog.h) || 42) * 0.85), harnessY - cy);
      const distance = start.distanceTo(end), sag = Math.min(36, distance * 0.16);
      const points = Array.from({ length:9 }, (_, i) => {
        const t = i / 8;
        return new THREE.Vector3().lerpVectors(start, end, t).add(new THREE.Vector3(0, -Math.sin(Math.PI * t) * sag, 0));
      });
      const old = mesh.geometry;
      mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, 1.7, 5, false);
      old.dispose();
      mesh.visible = true;
    });
  }
  function dispose() { hide(); meshes.forEach(mesh => { scene.remove(mesh); mesh.geometry.dispose(); }); material.forEach(mat => mat.dispose()); }
  return { update, hide, dispose };
}
