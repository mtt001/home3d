// Landscape and pedestrian approach only; site.js supplies roads and site base.
// Shared local centimeters: northwest origin, +X east, +Z south, Y=0 grade.
export function buildGarden(THREE, root) {
  const mat = (c, extra = {}) => new THREE.MeshLambertMaterial({ color: c, ...extra });
  const stone = mat(0x777a73), pale = mat(0xc6c2b7), ivory = mat(0xeee9dc);
  const green = [0x345d38, 0x467443, 0x62864b].map(c => mat(c));
  const red = mat(0x9c4937), soil = mat(0x403b31);
  const add = (geo, material, x, y, z) => {
    const o = new THREE.Mesh(geo, material);
    o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; root.add(o); return o;
  };
  const box = (w, h, d, x, y, z, material) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z);

  // North-west planted court: a semicircular head with a short straight south edge.
  // ShapeGeometry's local Y becomes world -Z after rotation, so author it as -Z.
  const bed = new THREE.Shape();
  bed.moveTo(0, 1630);
  bed.lineTo(880, 1630);
  bed.lineTo(880, 2240);
  bed.absarc(440, 2240, 440, 0, Math.PI, false);
  bed.lineTo(0, 1630);
  bed.closePath();
  const soilGeo = new THREE.ShapeGeometry(bed, 48); soilGeo.rotateX(-Math.PI / 2); add(soilGeo, soil, 0, 1, 0);

  // Pale low edging traces the rounded head and its straight sides.
  const edge = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 8, -2680), new THREE.Vector3(440, 8, -2680),
    new THREE.Vector3(690, 8, -2600), new THREE.Vector3(850, 8, -2440),
    new THREE.Vector3(880, 8, -2240), new THREE.Vector3(850, 8, -2040),
    new THREE.Vector3(690, 8, -1830), new THREE.Vector3(440, 8, -1630),
    new THREE.Vector3(0, 8, -1630),
  ]);
  add(new THREE.TubeGeometry(edge, 72, 5, 6, false), pale, 0, 0, 0);

  // White fence follows the garden's curved outer edge, clear of the ramp opening.
  const fencePoints = [];
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + Math.PI * i / 24;
    fencePoints.push(new THREE.Vector3(440 + 430 * Math.cos(a), 0, -2240 + 430 * Math.sin(a)));
  }
  const postGeo = new THREE.BoxGeometry(5, 58, 5);
  fencePoints.forEach((p, i) => {
    const post = add(postGeo, ivory, p.x, 29, p.z);
    if (i < fencePoints.length - 1) {
      const q = fencePoints[i + 1], dx = q.x - p.x, dz = q.z - p.z;
      const rail = box(Math.hypot(dx, dz), 4, 4, (p.x + q.x) / 2, 48, (p.z + q.z) / 2, ivory);
      rail.rotation.y = -Math.atan2(dz, dx);
    }
  });

  // Layered clipped hedge, green shrubs and red-leaf accents stay within x=0..880.
  const dummy = new THREE.Object3D();
  const hedgePlacements = [];
  for (let i = 0; i < 9; i++) hedgePlacements.push([80 + i * 84, -2640, 34]);
  for (let i = 0; i < 8; i++) hedgePlacements.push([72 + i * 86, -1668, 34]);
  const hedge = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), green[1], hedgePlacements.length);
  hedgePlacements.forEach(([x, z, s], i) => {
    dummy.position.set(x, s * .75, z); dummy.scale.set(s * 1.3, s * .85, s); dummy.rotation.y = i * 1.9;
    dummy.updateMatrix(); hedge.setMatrixAt(i, dummy.matrix);
  });
  hedge.instanceMatrix.needsUpdate = true; hedge.castShadow = true; root.add(hedge);
  const shrubs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), green[0], 14);
  const redLeaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), red, 8);
  for (let i = 0; i < 14; i++) {
    const x = 90 + (i % 7) * 108, z = -2530 + Math.floor(i / 7) * 800;
    dummy.position.set(x, 30, z); dummy.scale.set(28, 34, 25); dummy.rotation.y = i * 1.3; dummy.updateMatrix(); shrubs.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + Math.PI * (i + .5) / 8;
    dummy.position.set(440 + 350 * Math.cos(a), 62, -2240 + 350 * Math.sin(a));
    dummy.scale.set(44, 58, 40); dummy.rotation.y = a; dummy.updateMatrix(); redLeaves.setMatrixAt(i, dummy.matrix);
  }
  shrubs.instanceMatrix.needsUpdate = true; shrubs.castShadow = true; root.add(shrubs);
  redLeaves.instanceMatrix.needsUpdate = true; redLeaves.castShadow = true; root.add(redLeaves);

  // Broad square paving joins the west pedestrian door to the north lobby.
  // Its north end stops before the lobby steps, which project to z=-430.
  box(1090, 4, 680, 545, 2, -790, stone);
  const paver = new THREE.BoxGeometry(98, 2, 98);
  for (let x = 8; x < 1080; x += 108) {
    for (let z = -1110; z <= -490; z += 108) {
      const tile = add(paver, ivory, x, 5, z);
      tile.rotation.y = ((Math.floor(x / 108) + Math.floor(Math.abs(z) / 108)) % 2 ? .025 : -.025);
    }
  }
  return root;
}
