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

  // Main courtyard turf and a generous diamond-set ivory porcelain forecourt behind the entry.
  const plazaShape = new THREE.Shape();
  plazaShape.moveTo(-500, 685); plazaShape.quadraticCurveTo(-485, 490, -410, 365);
  plazaShape.bezierCurveTo(-340, 300, -165, 300, -42, 355);
  plazaShape.quadraticCurveTo(-18, 500, -42, 650);
  plazaShape.quadraticCurveTo(-260, 720, -500, 685);
  const plazaGeo = new THREE.ShapeGeometry(plazaShape, 18); plazaGeo.rotateX(-Math.PI / 2);
  add(plazaGeo, grout, 0, 0, 0);
  // A thin inset porcelain band follows the broad curved apron edge.
  const outline = plazaShape.getPoints(60).map(p => new THREE.Vector3(p.x, 3, -p.y));
  const outlinePath = new THREE.CatmullRomCurve3(outline, true);
  add(new THREE.TubeGeometry(outlinePath, 100, 3, 5, true), capStone, 0, 0, 0);
  const tileGeo = new THREE.BoxGeometry(64, 4, 64);
  const tileCount = 7 * 6;
  const tiles = new THREE.InstancedMesh(tileGeo, ivory, tileCount);
  const tileAccent = new THREE.InstancedMesh(tileGeo, ivoryLight, tileCount);
  let ti = 0, ai = 0;
  for (let row = 0; row < 6; row++) for (let col = 0; col < 7; col++) {
    const x = -470 + col * 65, z = -660 + row * 65;
    if (x < -500 || x > -35 || z < -690 || z > -300) continue;
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, 6, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4), new THREE.Vector3(1, 1, 1));
    ((row + col) % 4 === 0 ? tileAccent : tiles).setMatrixAt((row + col) % 4 === 0 ? ai++ : ti++, matrix);
  }
  tiles.count = ti; tileAccent.count = ai;
  tiles.instanceMatrix.needsUpdate = tileAccent.instanceMatrix.needsUpdate = true;
  root.add(tiles, tileAccent);

  // A gently bending, broad stone walk joins the plaza to the rear garden path.
  const walk = new THREE.Group(); root.add(walk);
  const paverGeo = new THREE.BoxGeometry(105, 7, 58);
  for (let i = 0; i < 11; i++) {
    const z = -330 + i * 88, x = 85 + Math.sin(i * .34) * 65;
    const p = add(paverGeo, i % 3 ? capStone : ivory, x, 5.5, z, walk);
    p.rotation.y = -.13 + Math.sin(i * .34) * .08;
  }

  // Entry apron remains completely free of planting from x=-510 to -30.
  // Low, clipped hedge ribbons frame the court without intruding into that clear corridor.
  const hedgeGeo = new THREE.DodecahedronGeometry(1, 0);
  const hedgeMatrices = [];
  const addHedgeRun = (x0, z0, x1, z1, count, scale = 1) => {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1), x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      hedgeMatrices.push([x, 24 + (i % 3) * 2, z, scale * (0.9 + (i % 4) * .06)]);
    }
  };
  addHedgeRun(-850, -585, -555, -585, 12, 35);
  addHedgeRun(390, -585, 875, -585, 11, 36);
  addHedgeRun(-865, -550, -865, 205, 15, 36);
  addHedgeRun(880, -550, 880, 540, 18, 36);
  const hedge = new THREE.InstancedMesh(hedgeGeo, green[1], hedgeMatrices.length);
  const dummy = new THREE.Object3D();
  hedgeMatrices.forEach(([x, y, z, s], i) => { dummy.position.set(x, y, z); dummy.scale.set(s * 1.35, s * .72, s); dummy.rotation.y = i * 2.399; dummy.updateMatrix(); hedge.setMatrixAt(i, dummy.matrix); });
  hedge.instanceMatrix.needsUpdate = true; root.add(hedge);

  // Four sinuous double-course stone tree beds; each curved run is instanced in one draw call.
  const beds = [[690, -500, 245, 190], [335, 35, 225, 205], [720, 285, 230, 195], [-665, -180, 250, 210]];
  const blockGeo = new THREE.BoxGeometry(92, 42, 76);
  const blocks = new THREE.InstancedMesh(blockGeo, stone, 4 * 24 * 2);
  const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(98, 11, 82), capStone, 4 * 24);
  let bi = 0, ci = 0;
  beds.forEach(([cx, cz, rx, rz], bed) => {
    // Soil island is inset far enough to keep the block ring seated without z-fighting.
    const island = add(new THREE.CylinderGeometry(1, 1, 9, 24), soil, cx, 4.5, cz);
    island.scale.set(rx * 1.02, 1, rz * 1.02);
    for (let layer = 0; layer < 2; layer++) for (let n = 0; n < 24; n++) {
      const a = Math.PI * 2 * n / 24, x = cx + Math.cos(a) * rx, z = cz + Math.sin(a) * rz;
      const yaw = -a, y = 25 + layer * 41;
      const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
      blocks.setMatrixAt(bi++, matrix);
      if (layer === 1) caps.setMatrixAt(ci++, new THREE.Matrix4().compose(new THREE.Vector3(x, 49, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1)));
    }
  });
  blocks.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true; root.add(blocks, caps);

  // Compact clipped-leaf masses and red-leaf accents around the beds; trunk centers stay open.
  const shrubPositions = [];
  beds.forEach(([cx, cz, rx, rz], b) => {
    for (let n = 0; n < 28; n++) {
      const a = n * 2.399 + b * .61, r = .56 + (n % 4) * .075;
      shrubPositions.push([cx + Math.cos(a) * rx * r, 24 + (n % 3) * 5, cz + Math.sin(a) * rz * r, n % 7 === 0]);
    }
  });
  const shrubGeo = new THREE.DodecahedronGeometry(1, 0);
  const shrubs = new THREE.InstancedMesh(shrubGeo, green[2], shrubPositions.length);
  const reds = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5), redLeaf[1], Math.ceil(shrubPositions.length / 4));
  let ri = 0;
  shrubPositions.forEach(([x, y, z, accent], i) => {
    dummy.position.set(x, y, z); dummy.scale.set(31 + (i % 3) * 4, 25 + (i % 4) * 3, 29 + (i % 2) * 6); dummy.rotation.set(.16, i * 1.7, -.12); dummy.updateMatrix(); shrubs.setMatrixAt(i, dummy.matrix);
    if (accent) { dummy.position.set(x, y + 22, z); dummy.scale.set(14, 42, 14); dummy.rotation.set(.1, i, .18); dummy.updateMatrix(); reds.setMatrixAt(ri++, dummy.matrix); }
  });
  reds.count = ri; shrubs.instanceMatrix.needsUpdate = reds.instanceMatrix.needsUpdate = true; root.add(shrubs, reds);

  // Fern drifts soften the sidewalk-facing stone edge and courtyard corners.
  const fernGeo = new THREE.ConeGeometry(1, 1, 5);
  const ferns = new THREE.InstancedMesh(fernGeo, fern[1], 54);
  for (let i = 0; i < 54; i++) {
    const side = i % 2 ? -1 : 1, x = side * (900 - (i % 4) * 14), z = -630 + i * 20;
    dummy.position.set(x, 23 + (i % 3) * 3, z); dummy.scale.set(19 + (i % 4) * 2, 52 + (i % 5) * 4, 22); dummy.rotation.set(.05, i * 2.4, (i % 2 ? 1 : -1) * .12); dummy.updateMatrix(); ferns.setMatrixAt(i, dummy.matrix);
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
