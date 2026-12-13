// Office, entrance gates and perimeter fence for the Home3D yard.
// Local coordinates are centimeters: ground y=0; street is toward -Z.
// The front facade faces -Z. No ground plane or garden planting is included.
function buildOriginalOffice(THREE, group) {
  const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const tile = mat(0x9b8064), tileLight = mat(0xb49a7b), tileDark = mat(0x786653);
  const granite = mat(0x777875), graniteTop = mat(0x92938f), iron = mat(0xf0eee7);
  const ironShade = mat(0xc9c8c2), glass = mat(0x536970, { transparent: true, opacity: 0.62, side: THREE.DoubleSide });
  const inside = mat(0x4b4540), doorMat = mat(0xe8e5dc), canopyMat = mat(0x55534d);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const addBox = (w, h, d, x, y, z, material, target = group) => {
    const m = new THREE.Mesh(boxGeo, material);
    m.position.set(x, y, z); m.scale.set(w, h, d); m.castShadow = true; m.receiveShadow = true; target.add(m); return m;
  };
  const addCylinder = (r1, r2, h, x, y, z, material, sides = 8) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, sides), material);
    m.position.set(x, y, z); m.castShadow = true; group.add(m); return m;
  };
  const instanced = (geometry, material, items) => {
    if (!items.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const dummy = new THREE.Object3D();
    items.forEach((p, i) => { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); dummy.scale.set(p.sx || 1, p.sy || 1, p.sz || 1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
    mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
  };

  // Office shell: compact tiled volume, with the front wall details laid over it.
  const cx = 135, cz = -537.5, width = 330, depth = 385, eave = 282, ridge = 365;
  addBox(width, eave, depth, cx, eave / 2, cz, tile);
  // Gabled front and rear end caps, triangular profile extruded across the depth.
  const gable = new THREE.Shape();
  gable.moveTo(-width / 2, eave); gable.lineTo(width / 2, eave); gable.lineTo(0, ridge); gable.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gable, { depth, bevelEnabled: false });
  const gableMesh = new THREE.Mesh(gableGeo, tile); gableMesh.position.set(cx, 0, -730); gableMesh.castShadow = true; gableMesh.receiveShadow = true; group.add(gableMesh);
  // Fine horizontal and vertical tile joints on the visible front and side returns.
  const frontJoints = [];
  for (let y = 16; y < eave; y += 16) frontJoints.push({ x: cx, y, z: -731, sx: width, sy: 0.8, sz: 1 });
  for (let x = -25; x <= 295; x += 22) frontJoints.push({ x, y: eave / 2, z: -731, sx: 0.7, sy: eave, sz: 1 });
  instanced(boxGeo, tileDark, frontJoints);
  for (let y = 16; y < eave; y += 16) addBox(1, 0.8, depth, -31, y, cz, tileDark);
  for (let z = -718; z <= -360; z += 22) addBox(1, eave, 0.7, -31, eave / 2, z, tileDark);
  // Gray coping follows the gable exactly. Each sloped run is set from its
  // endpoints, so the cap sits on the tile edge instead of sticking up.
  const capRun = (x1, y1, x2, y2, z, depthCap = 18, thick = 12) => {
    const dx = x2 - x1, dy = y2 - y1;
    const bar = addBox(Math.hypot(dx, dy), thick, depthCap, (x1 + x2) / 2, (y1 + y2) / 2, z, granite);
    bar.rotation.z = Math.atan2(dy, dx);
    return bar;
  };
  for (const z of [-730, -345]) {
    capRun(-30, eave, cx, ridge, z);
    capRun(cx, ridge, 300, eave, z);
  }
  // Close the roof edge around its perimeter: eaves and the ridge run the
  // full depth between the two gable end caps.
  addBox(16, 12, depth, -30, eave, cz, granite);
  addBox(16, 12, depth, 300, eave, cz, granite);
  addBox(16, 12, depth, cx, ridge, cz, granite);
  // Square opening high in the gable, with a dark recessed reveal.
  addBox(92, 70, 5, cx, 235, -732, inside);
  addBox(68, 48, 3, cx, 237, -735, glass);

  // Front window and white security grille, placed on the street-facing facade.
  addBox(214, 116, 5, 115, 118, -732, inside);
  addBox(198, 101, 3, 115, 119, -735, glass);
  for (const x of [12, 218]) addBox(7, 126, 8, x, 118, -738, tileLight);
  for (const y of [56, 180]) addBox(218, 7, 8, 115, y, -738, tileLight);
  const grille = [];
  for (let x = 20; x <= 210; x += 18) grille.push({ x, y: 119, z: -742, sx: 3, sy: 116, sz: 3 });
  for (let y = 64; y <= 174; y += 26) grille.push({ x: 115, y, z: -743, sx: 208, sy: 3, sz: 3 });
  instanced(boxGeo, iron, grille);
  // Subtle bowed grille uprights create the characteristic outward sweep.
  for (const x of [38, 74, 110, 146, 182]) {
    const bar = addBox(2.8, 102, 3, x, 119, -746, iron);
    bar.rotation.z = (x - 110) * 0.0009;
  }
  // Front sign and intercom/mailbox plaque.
  addBox(55, 42, 4, 260, 105, -737, doorMat);
  addBox(27, 33, 4, 260, 39, -738, granite);
  addBox(19, 23, 3, 260, 39, -741, mat(0xb28d50));

  // Side and rear openings are recessed dark panels with framed glass/door leaves.
  // West side faces the planted court; its window is inset into the tiled wall.
  addBox(4, 104, 138, -32, 148, -560, inside);
  addBox(3, 90, 120, -35, 149, -560, glass);
  for (let z = -615; z <= -505; z += 24) addBox(3, 94, 2.5, -38, 149, z, iron);
  // Rear entrance at +Z.
  addBox(92, 214, 5, 224, 107, -342, inside);
  addBox(76, 196, 3, 224, 102, -345, mat(0x594838));
  addBox(58, 112, 4, 78, 174, -342, glass);
  addBox(64, 7, 7, 78, 230, -345, tileLight);
  for (const x of [52, 104]) addBox(5, 120, 7, x, 174, -345, tileLight);

  // Broad, arched canopy over the entrance approach, with a solid 7 cm shell.
  // It spans x=-290..-30 and z=-760..-480 as requested.
  const canopyVerts = [], canopyIndices = [];
  const nx = 10, nz = 12, canopyBottom = 7;
  const canopyY = (u, v) => 250 + 25 * Math.sin(Math.PI * v) + 4 * Math.sin(Math.PI * u);
  for (let layer = 0; layer < 2; layer++) {
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / nz;
      canopyVerts.push(-290 + 260 * u, canopyY(u, v) - layer * canopyBottom, -760 + 280 * v);
    }
  }
  const row = (nx + 1) * (nz + 1), gridIndex = (layer, i, j) => layer * row + j * (nx + 1) + i;
  for (let layer = 0; layer < 2; layer++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = gridIndex(layer, i, j), b = gridIndex(layer, i + 1, j), c = gridIndex(layer, i, j + 1), d = gridIndex(layer, i + 1, j + 1);
    if (layer === 0) canopyIndices.push(a, c, b, b, c, d); else canopyIndices.push(a, b, c, b, d, c);
  }
  const rimQuad = (a, b) => { canopyIndices.push(a, a + row, b, b, a + row, b + row); };
  for (let i = 0; i < nx; i++) { rimQuad(gridIndex(0, i, 0), gridIndex(0, i + 1, 0)); rimQuad(gridIndex(0, i, nz), gridIndex(0, i + 1, nz)); }
  for (let j = 0; j < nz; j++) { rimQuad(gridIndex(0, 0, j), gridIndex(0, 0, j + 1)); rimQuad(gridIndex(0, nx, j), gridIndex(0, nx, j + 1)); }
  const canopyGeo = new THREE.BufferGeometry();
  canopyGeo.setAttribute('position', new THREE.Float32BufferAttribute(canopyVerts, 3));
  canopyGeo.setIndex(canopyIndices); canopyGeo.computeVertexNormals();
  const canopy = new THREE.Mesh(canopyGeo, mat(0x77736a, { side: THREE.DoubleSide }));
  canopy.castShadow = true; canopy.receiveShadow = true; group.add(canopy);
  // Curved steel ribs follow the arched section; two columns carry the outer edge.
  for (let i = 0; i <= 6; i++) {
    const u = i / 6, x = -290 + 260 * u;
    const pts = [];
    for (let j = 0; j <= 12; j++) { const v = j / 12; pts.push(new THREE.Vector3(x, canopyY(u, v) - 3, -760 + 280 * v)); }
    const ribCurve = new THREE.CatmullRomCurve3(pts);
    const rib = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 18, 2.4, 6, false), canopyMat);
    rib.castShadow = true; group.add(rib);
  }
  for (const x of [-270, -50]) addCylinder(4.5, 5.5, 262, x, 131, -620, iron, 8);

  // Stone boundary wall and coping on the z=-730 property line, split around gates/office.
  const wallY = 54, wallH = 108;
  const wallSeg = (a, b) => {
    if (b <= a) return;
    addBox(b - a, wallH, 46, (a + b) / 2, wallY, -730, granite);
    addBox(b - a + 4, 8, 54, (a + b) / 2, wallH + 4, -730, graniteTop);
    // narrow granite joints laid across the street-facing stonework
    const seams = [];
    for (let x = a + 54; x < b; x += 54) seams.push({ x, y: wallY, z: -754, sx: 1, sy: wallH - 4, sz: 1 });
    instanced(boxGeo, tileDark, seams);
  };
  wallSeg(-950, -510); wallSeg(300, 950);
  // Main gate piers and intermediate granite posts, with broad capstones.
  const pier = (x, h = 205) => {
    addBox(48, h, 54, x, h / 2, -730, granite);
    addBox(58, 11, 64, x, h + 5.5, -730, graniteTop);
    addBox(38, h - 30, 2, x, h / 2, -758, tileDark);
  };
  for (const x of [-510, -160, -30, 300]) pier(x, x === -30 ? 260 : 205);
  for (const x of [-740, -620, 460, 620, 790, 950, -950]) pier(x, 145);

  // Small ornate pedestrian leaf, white solid center and decorative side grille.
  addBox(118, 174, 10, -95, 92, -730, doorMat);
  for (let y = 18; y <= 166; y += 24) addBox(112, 2, 12, -95, y, -738, ironShade);
  const scrollGeo = new THREE.TorusGeometry(17, 2.3, 5, 12, Math.PI * 1.5);
  for (const x of [-144, -46]) {
    const scroll = new THREE.Mesh(scrollGeo, iron); scroll.position.set(x, 181, -738); scroll.rotation.z = Math.PI; group.add(scroll);
  }
  for (const x of [-149, -41]) addBox(3, 132, 3, x, 90, -739, iron);
  addBox(6, 72, 8, -63, 94, -740, mat(0xb17932));

  // Double vehicle gate with repeated slim bars and a continuous arched crest.
  addBox(334, 8, 11, -335, 18, -730, ironShade);
  addBox(334, 8, 11, -335, 158, -730, ironShade);
  const gateBars = [];
  for (let x = -500; x <= -170; x += 15) gateBars.push({ x, y: 83, z: -737, sx: 3, sy: 132, sz: 3 });
  instanced(boxGeo, iron, gateBars);
  // Diamond lattice in each gate leaf, with a raised carved arch and center crest.
  const lattice = [];
  for (const center of [-418, -252]) for (const rz of [-Math.PI / 4, Math.PI / 4]) {
    for (const offset of [-42, 0, 42]) lattice.push({ x: center + offset, y: 86, z: -742, sx: 2.1, sy: 82, sz: 2, rz });
  }
  instanced(boxGeo, iron, lattice);
  const gateArchPts = [];
  for (let i = 0; i <= 32; i++) {
    const u = i / 32;
    gateArchPts.push(new THREE.Vector3(-500 + 330 * u, 164 + 48 * Math.sin(Math.PI * u), -744));
  }
  const gateArchCurve = new THREE.CatmullRomCurve3(gateArchPts);
  const gateArch = new THREE.Mesh(new THREE.TubeGeometry(gateArchCurve, 48, 3.2, 7, false), iron);
  gateArch.castShadow = true; group.add(gateArch);
  for (const side of [-1, 1]) {
    const curl = new THREE.Mesh(new THREE.TorusGeometry(18, 2.2, 6, 20, Math.PI * 1.5), iron);
    curl.position.set(-335 + side * 31, 194, -744); curl.rotation.z = side > 0 ? Math.PI : 0; group.add(curl);
  }
  const crown = new THREE.Mesh(new THREE.TorusGeometry(13, 2.4, 6, 20, Math.PI), iron);
  crown.position.set(-335, 208, -744); group.add(crown);
  // Center leaves, handles and low ornamental loops.
  addBox(3, 145, 12, -335, 85, -738, ironShade);
  for (const x of [-344, -326]) addBox(2.5, 26, 5, x, 78, -742, granite);
  for (const x of [-490, -460, -430, -400, -370, -340, -310, -280, -250, -220, -190]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(10, 1.8, 5, 12, Math.PI), iron);
    loop.position.set(x, 24, -740); group.add(loop);
  }
  // Wrought-iron arch rails: one shallow rise per bay, sampled into a single tube mesh.
  const archPts = [];
  for (let x = -500; x < -170; x += 30) {
    for (let j = 0; j <= 8; j++) {
      const u = j / 8;
      archPts.push(new THREE.Vector3(x + 30 * u, 166 + 30 * Math.sin(Math.PI * u), -738));
    }
  }
  const archGeo = new THREE.BufferGeometry().setFromPoints(archPts);
  const archLines = new THREE.Line(archGeo, iron); group.add(archLines);
  // Continuous white arched fence extending to both property boundaries.
  const fenceSections = [[-950, -510], [300, 950]];
  const fenceBars = [];
  for (const [a, b] of fenceSections) {
    const start = Math.ceil(a / 25) * 25;
    for (let x = start; x <= b; x += 25) fenceBars.push({ x, y: 145, z: -730, sx: 3, sy: 83, sz: 3 });
    addBox(b - a, 5, 5, (a + b) / 2, 105, -730, iron);
    addBox(b - a, 5, 5, (a + b) / 2, 188, -730, iron);
  }
  instanced(boxGeo, iron, fenceBars);
  const arches = [];
  for (const [a, b] of fenceSections) for (let x = a; x < b; x += 25) {
    for (let j = 0; j <= 6; j++) {
      const u = j / 6;
      arches.push(new THREE.Vector3(x + 25 * u, 188 + 18 * Math.sin(Math.PI * u), -730));
    }
  }
  const fenceArchGeo = new THREE.BufferGeometry().setFromPoints(arches);
  group.add(new THREE.Line(fenceArchGeo, iron));

  // Return the caller-owned group for convenient scene composition.
  return group;
}


// Preserve the original management office and its details as one transformed unit.
export function buildOffice(THREE, group) {
  const office = new THREE.Group();
  buildOriginalOffice(THREE, office);
  office.rotation.y = Math.PI / 2;
  office.scale.set(288 / 330, 1, 425 / 385);
  office.position.set(730 * 425 / 385, 0, -1332 - 30 * 288 / 330);
  group.add(office);
  return group;
}
