// Street edge and courtyard landscape, in centimeters relative to the yard origin.
// The office, perimeter wall and gate are intentionally supplied by other modules.
export function buildGarden(THREE, root) {
  const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const stone = mat('#777a73');
  const capStone = mat('#96988f');
  const grout = mat('#c8c5ba');
  const ivory = mat('#eee9dc');
  const ivoryLight = mat('#f8f5ed');
  const asphalt = mat('#343936');
  const sidewalk = mat('#b8b5aa');
  const red = mat('#c84438');
  const yellow = mat('#dfbc46');
  const soil = mat('#403b31');
  const green = ['#345d38', '#467443', '#56834b', '#6d9654'].map(c => mat(c));
  const redLeaf = ['#8f3e49', '#a84c53', '#bd5b5b'].map(c => mat(c));
  const fern = ['#47764b', '#5c8955', '#739963'].map(c => mat(c));
  const add = (geometry, material, x, y, z, parent = root) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  };
  const box = (w, h, d, material, x, y, z) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z);

  // A continuous, shallow structural slab gives exposed lawn and pavement edges thickness.
  box(1900, 24, 2250, mat('#827f75'), 0, -16, 0);
  box(1900, 2, 2250, mat('#657b4e'), 0, -2, 0);

  // Street, curb and pedestrian sidewalk along the -z edge.
  box(1900, 6, 395, asphalt, 0, 2, -927.5);
  box(1900, 12, 190, sidewalk, 0, 6, -825);
  box(1900, 18, 20, capStone, 0, 9, -730);
  box(1900, 4, 10, red, 0, 15, -718);
  // Center line and restrained yellow curb/parking marks, batched by shared material.
  const markGeo = new THREE.BoxGeometry(82, 1.8, 7);
  const roadMarks = new THREE.InstancedMesh(markGeo, yellow, 12);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Matrix4().makeTranslation(-850 + i * 155, 5.3, -968);
    roadMarks.setMatrixAt(i, m);
  }
  roadMarks.instanceMatrix.needsUpdate = true; root.add(roadMarks);
  const curbMarks = new THREE.InstancedMesh(new THREE.BoxGeometry(90, 2, 11), red, 15);
  for (let i = 0; i < 15; i++) curbMarks.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-875 + i * 125, 17.2, -718));
  curbMarks.instanceMatrix.needsUpdate = true; root.add(curbMarks);
  // Storm drain grates set flush into sidewalk, with bars in one mesh.
  for (const x of [-790, 790]) {
    box(92, 1.5, 62, mat('#454844'), x, 12.8, -740);
    const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 1, 54), capStone, 13);
    for (let i = 0; i < 13; i++) bars.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x - 42 + i * 7, 13.8, -740));
    bars.instanceMatrix.needsUpdate = true; root.add(bars);
  }

  // Solid, shallow curved apron joins flush at the entry. Diamond porcelain pavers sit
  // just above this continuous grout-colored base so gaps cannot expose the lawn.
  const plazaShape = new THREE.Shape();
  plazaShape.moveTo(-500, 690); plazaShape.quadraticCurveTo(-495, 485, -420, 365);
  plazaShape.bezierCurveTo(-335, 300, -160, 300, -42, 360);
  plazaShape.quadraticCurveTo(-24, 500, -42, 650);
  plazaShape.quadraticCurveTo(-260, 725, -500, 690);
  const plazaGeo = new THREE.ShapeGeometry(plazaShape, 24); plazaGeo.rotateX(-Math.PI / 2);
  add(plazaGeo, grout, 0, 1, 0);
  const tileGeo = new THREE.BoxGeometry(52, 3, 52);
  const tileCenters = [];
  for (let row = 0; row < 5; row++) for (let col = 0; col < 6; col++) {
    tileCenters.push([-440 + col * 72, -650 + row * 72, (row + col) % 5 === 0]);
  }
  const tiles = new THREE.InstancedMesh(tileGeo, ivory, tileCenters.length);
  const accents = new THREE.InstancedMesh(tileGeo, ivoryLight, tileCenters.length);
  let tileCount = 0, accentCount = 0;
  tileCenters.forEach(([x, z, accent]) => {
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, 3.2, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4), new THREE.Vector3(1, 1, 1));
    if (accent) accents.setMatrixAt(accentCount++, matrix); else tiles.setMatrixAt(tileCount++, matrix);
  });
  tiles.count = tileCount; accents.count = accentCount;
  tiles.instanceMatrix.needsUpdate = accents.instanceMatrix.needsUpdate = true;
  root.add(tiles, accents);
  const edge = plazaShape.getPoints(72).map(p => new THREE.Vector3(p.x, 2.5, -p.y));
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 120, 2, 5, true), capStone, 0, 0, 0);

  // A continuous garden walk reaches the back edge. Large slabs meet over a solid bed,
  // with close joints and a gentle bend so the route reads as one connected path.
  const walkShape = new THREE.Shape();
  const centers = [];
  for (let i = 0; i <= 10; i++) centers.push([-8 + Math.sin(i * .24) * 55, -270 + i * 110]);
  const left = [], right = [];
  centers.forEach(([x, z], i) => {
    const before = centers[Math.max(0, i - 1)], after = centers[Math.min(centers.length - 1, i + 1)];
    const dx = after[0] - before[0], dz = after[1] - before[1], length = Math.hypot(dx, dz), nx = -dz / length, nz = dx / length;
    left.push([x + nx * 66, z + nz * 66]); right.push([x - nx * 66, z - nz * 66]);
  });
  walkShape.moveTo(left[0][0], -left[0][1]);
  left.slice(1).forEach(([x, z]) => walkShape.lineTo(x, -z));
  right.reverse().forEach(([x, z]) => walkShape.lineTo(x, -z)); walkShape.closePath();
  const walkBaseGeo = new THREE.ShapeGeometry(walkShape, 16); walkBaseGeo.rotateX(-Math.PI / 2);
  add(walkBaseGeo, stone, 0, 1.5, 0);
  const paverGeo = new THREE.BoxGeometry(110, 4, 110);
  const pavers = new THREE.InstancedMesh(paverGeo, capStone, centers.length);
  centers.forEach(([x, z], i) => {
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, 4.5, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.cos(i * .24) * -.07), new THREE.Vector3(1, 1, 1));
    pavers.setMatrixAt(i, matrix);
  });
  pavers.instanceMatrix.needsUpdate = true; root.add(pavers);

  // Entry apron remains completely free of planting from x=-510 to -30.
  // Low, clipped hedge ribbons frame the court without intruding into that clear corridor.
  const hedgeGeo = new THREE.DodecahedronGeometry(1, 0);
  const hedgeMatrices = [];
  const addHedgeRun = (x0, z0, x1, z1, count, scale = 1) => {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      hedgeMatrices.push([x, 76 + (i % 3) * 3, z, scale * (0.9 + (i % 4) * .06)]);
    }
  };
  addHedgeRun(-850, -585, -555, -585, 12, 35);
  addHedgeRun(390, -585, 875, -585, 11, 36);
  addHedgeRun(-865, -550, -865, 205, 15, 36);
  addHedgeRun(880, -550, 880, 540, 18, 36);
  const hedge = new THREE.InstancedMesh(hedgeGeo, green[1], hedgeMatrices.length);
  const dummy = new THREE.Object3D();
  hedgeMatrices.forEach(([x, y, z, s], i) => { dummy.position.set(x, y, z); dummy.scale.set(s * 1.25, s * 1.05, s * .92); dummy.rotation.y = i * 2.399; dummy.updateMatrix(); hedge.setMatrixAt(i, dummy.matrix); });
  hedge.instanceMatrix.needsUpdate = true; root.add(hedge);

  // Four separate planting islands use a single thin, low curved stone edging each.
  // The cap is a flat annulus seated directly over its wall, with no raised concrete ring.
  const beds = [[690, -500, 160, 116], [335, 35, 142, 120], [720, 285, 148, 116], [-665, -180, 170, 122]];
  const shrubGeo = new THREE.DodecahedronGeometry(1, 0);
  const shrubCount = beds.length * 34;
  const shrubs = new THREE.InstancedMesh(shrubGeo, green[2], shrubCount);
  const reds = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6), redLeaf[1], beds.length * 14);
  let si = 0, redCount = 0;
  beds.forEach(([cx, cz, rx, rz], b) => {
    const rim = new THREE.Shape();
    rim.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
    const inner = new THREE.Path(); inner.absellipse(0, 0, rx - 12, rz - 12, 0, Math.PI * 2, true, 0); rim.holes.push(inner);
    const wallGeo = new THREE.ExtrudeGeometry(rim, {depth:15, bevelEnabled:false, curveSegments:24}); wallGeo.rotateX(-Math.PI / 2);
    add(wallGeo, stone, cx, 0, cz);
    const capGeo = new THREE.ShapeGeometry(rim, 24); capGeo.rotateX(-Math.PI / 2);
    add(capGeo, capStone, cx, 15, cz);
    const soilDisk = add(new THREE.CylinderGeometry(1, 1, 2, 32), soil, cx, 2, cz);
    soilDisk.scale.set(rx - 14, 1, rz - 14);
    for (let n = 0; n < 34; n++) {
      const a = n * 2.399 + b * .45, r = .48 + (n % 5) * .075;
      const x = cx + Math.cos(a) * rx * r, z = cz + Math.sin(a) * rz * r;
      dummy.position.set(x, 71 + (n % 4) * 4, z);
      dummy.scale.set(29 + (n % 4) * 4, 62 + (n % 5) * 4, 27 + (n % 3) * 5);
      dummy.rotation.set(.12, a, -.1); dummy.updateMatrix(); shrubs.setMatrixAt(si++, dummy.matrix);
      if (n % 5 === 1 || n % 5 === 3) {
        dummy.position.set(x + Math.cos(a) * 14, 94 + (n % 3) * 4, z + Math.sin(a) * 14);
        dummy.scale.set(15, 64, 15); dummy.rotation.set(.12, a, .16); dummy.updateMatrix(); reds.setMatrixAt(redCount++, dummy.matrix);
      }
    }
  });
  shrubs.instanceMatrix.needsUpdate = reds.instanceMatrix.needsUpdate = true;
  reds.count = redCount; root.add(shrubs, reds);

  // Back-court clipped hedges and low foliage close the view while leaving the walk open.
  const backHedge = new THREE.InstancedMesh(shrubGeo, green[1], 28);
  for (let i = 0; i < 28; i++) {
    const x = -830 + i * 61;
    dummy.position.set(x, 59 + (i % 3) * 4, 870 + Math.sin(i * .25) * 25);
    dummy.scale.set(43, 61, 38); dummy.rotation.y = i * 1.7; dummy.updateMatrix(); backHedge.setMatrixAt(i, dummy.matrix);
  }
  backHedge.instanceMatrix.needsUpdate = true; root.add(backHedge);
  const rearFoliage = new THREE.InstancedMesh(shrubGeo, green[0], 24);
  for (let i = 0; i < 24; i++) {
    const side = i % 2 ? -1 : 1, z = 300 + Math.floor(i / 2) * 48;
    dummy.position.set(side * (820 - (i % 4) * 18), 37 + (i % 3) * 4, z);
    dummy.scale.set(40, 38, 34); dummy.rotation.y = i * 2.1; dummy.updateMatrix(); rearFoliage.setMatrixAt(i, dummy.matrix);
  }
  rearFoliage.instanceMatrix.needsUpdate = true; root.add(rearFoliage);

  // Fern drifts soften the sidewalk-facing stone edge and courtyard corners.
  const fernGeo = new THREE.ConeGeometry(1, 1, 5);
  const ferns = new THREE.InstancedMesh(fernGeo, fern[1], 54);
  for (let i = 0; i < 54; i++) {
    const side = i % 2 ? -1 : 1, x = side * (900 - (i % 4) * 14), z = -630 + i * 20;
    dummy.position.set(x, 48 + (i % 3) * 4, z); dummy.scale.set(24 + (i % 4) * 3, 88 + (i % 5) * 6, 28); dummy.rotation.set(.05, i * 2.4, (i % 2 ? 1 : -1) * .12); dummy.updateMatrix(); ferns.setMatrixAt(i, dummy.matrix);
  }
  ferns.instanceMatrix.needsUpdate = true; root.add(ferns);

  // Small inset stone accents along the outer planted edge, kept away from the entry walk.
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rocks = new THREE.InstancedMesh(rockGeo, capStone, 18);
  for (let i = 0; i < 18; i++) {
    const x = i % 2 ? -500 - (i % 5) * 42 : 470 + (i % 5) * 46, z = -635 + Math.floor(i / 2) * 126;
    dummy.position.set(x, 13, z); dummy.scale.set(32 + (i % 3) * 8, 15 + (i % 2) * 5, 23 + (i % 4) * 4); dummy.rotation.set(.08, i * .91, .03); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.instanceMatrix.needsUpdate = true; root.add(rocks);
}
