// Landscape and pedestrian approach only; site.js supplies roads and site base.
// Coordinates are shared local centimetres; the semicircular garden is north of z=-2240.
export function buildGarden(THREE, root) {
  const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  // A tiny deterministic grain field gives the granite a fine, non-repeating stone finish.
  const grainData = new Uint8Array(64 * 64 * 4);
  let seed = 176;
  for (let i = 0; i < 64 * 64; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const n = 112 + (seed >>> 24) % 96, p = i * 4;
    grainData[p] = n; grainData[p + 1] = n; grainData[p + 2] = n; grainData[p + 3] = 255;
  }
  const grain = new THREE.DataTexture(grainData, 64, 64, THREE.RGBAFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(5, 3); grain.needsUpdate = true;
  const granite = mat(0x888982, { map: grain }), capstone = mat(0xb0b0aa, { map: grain });
  const seam = mat(0x4f514e), soil = mat(0x403b31), iron = mat(0xf0eee7), metal = mat(0x292c2a);
  const greenMats = [0x315b36, 0x477744, 0x658b4d, 0x274c30].map(c => mat(c));
  const fernMats = [0x357044, 0x4b8750, 0x28613b].map(c => mat(c));
  const cordyMats = [0x751d3b, 0x9b2947, 0xb63a4b, 0x57253e].map(c => mat(c, { side: THREE.DoubleSide }));
  const add = (geo, material, x, y, z) => {
    const mesh = new THREE.Mesh(geo, material); mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); return mesh;
  };
  const box = (w, h, d, x, y, z, material) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z);
  const cx = 440, cz = -2240, start = Math.PI, end = Math.PI * 2;

  // Continuous semicircular ring walls. The cross-section is swept along the correct PI..2PI arc.
  function ringWall(radius, thickness, height, y0, material) {
    const steps = 96, inner = radius - thickness / 2, outer = radius + thickness / 2;
    const positions = [], uvs = [], indices = [];
    const surfaces = [[outer, y0, outer, y0 + height], [inner, y0 + height, inner, y0],
      [outer, y0 + height, inner, y0 + height]];
    for (const [r1, y1, r2, y2] of surfaces) {
      const base = positions.length / 3;
      for (let i = 0; i <= steps; i++) {
        const a = start + (end - start) * i / steps;
        positions.push(cx + r1 * Math.cos(a), y1, cz + r1 * Math.sin(a));
        positions.push(cx + r2 * Math.cos(a), y2, cz + r2 * Math.sin(a));
        uvs.push(i / steps, (y1 - y0) / height, i / steps, (y2 - y0) / height);
      }
      for (let i = 0; i < steps; i++) { const n = base + i * 2; indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices); geo.computeVertexNormals(); return add(geo, material, 0, 0, 0);
  }
  ringWall(420, 24, 64, 0, granite); ringWall(300, 24, 132, 0, granite);
  ringWall(420, 36, 6, 64, capstone); ringWall(300, 36, 6, 132, capstone);
  // Close the open back of the semicircular soil bed with a low granite wall.
  box(840, 64, 24, cx, 32, cz, granite);
  // Visible narrow joints are placed on the north-facing exterior curve.
  const dummy = new THREE.Object3D(), jointGeo = new THREE.BoxGeometry(1.3, 64, 1.8);
  const joints = new THREE.InstancedMesh(jointGeo, seam, 41);
  for (let i = 0; i <= 40; i++) {
    const a = start + Math.PI * i / 40, r = 420 + 12;
    dummy.position.set(cx + r * Math.cos(a), 32, cz + r * Math.sin(a));
    dummy.rotation.set(0, Math.PI / 2 - a, 0); dummy.updateMatrix(); joints.setMatrixAt(i, dummy.matrix);
  }
  joints.instanceMatrix.needsUpdate = true; root.add(joints);

  // Soil fills the annular planter to its coping and the inner bed to the taller wall.
  function soilDisk(r0, r1, y, h) {
    const shape = new THREE.Shape(); shape.moveTo(cx + r1, -cz); shape.absarc(cx, -cz, r1, 0, Math.PI, false);
    shape.lineTo(cx - r0, -cz); shape.absarc(cx, -cz, r0, Math.PI, 0, true); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 96 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, y, 0); add(geo, soil, 0, 0, 0);
  }
  soilDisk(300, 408, 0, 62);
  const innerBed = new THREE.Shape(); innerBed.moveTo(cx - 286, -cz); innerBed.absarc(cx, -cz, 286, Math.PI, 0, true); innerBed.lineTo(cx - 286, -cz); innerBed.closePath();
  const innerGeo = new THREE.ExtrudeGeometry(innerBed, { depth: 105, bevelEnabled: false, curveSegments: 80 });
  innerGeo.rotateX(-Math.PI / 2); add(innerGeo, soil, 0, 0, 0);

  // Dense overlapping hedge and fern clusters, each species batched by material.
  const shrubGeo = new THREE.DodecahedronGeometry(1, 1), fernGeo = new THREE.IcosahedronGeometry(1, 1);
  const addInstances = (geo, material, specs) => {
    const mesh = new THREE.InstancedMesh(geo, material, specs.length);
    specs.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z); dummy.scale.set(s.sx, s.sy, s.sz); dummy.rotation.set(s.rx || 0, s.ry || 0, s.rz || 0);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; root.add(mesh);
  };
  const hedgeSpecs = greenMats.map(() => []), fernSpecs = fernMats.map(() => []);
  for (let i = 0; i < 180; i++) {
    const a = Math.PI + Math.PI * ((i % 90) + .5) / 90, r = i % 2 === 0 ? 338 : 379;
    const bucket = i % hedgeSpecs.length;
    hedgeSpecs[bucket].push({ x: cx + r * Math.cos(a), y: 74 + i % 6, z: cz + r * Math.sin(a), sx: 22 + i % 6, sy: 16 + i % 4, sz: 20 + i % 7, ry: i * .63 });
  }
  for (let i = 0; i < 54; i++) {
    const a = Math.PI + Math.PI * ((i * 17) % 54) / 53, r = 322 + (i % 5) * 17, bucket = i % fernSpecs.length;
    fernSpecs[bucket].push({ x: cx + r * Math.cos(a), y: 72, z: cz + r * Math.sin(a), sx: 13, sy: 11, sz: 27, ry: a + i * .8 });
  }
  hedgeSpecs.forEach((specs, i) => addInstances(shrubGeo, greenMats[i], specs));
  fernSpecs.forEach((specs, i) => addInstances(fernGeo, fernMats[i], specs));

  // Cordyline crowns begin at soil level, with outward-swept, multicoloured leaves and green bases.
  const leafVertices = [], leafIndices = [], leafSteps = 10;
  for (let j = 0; j <= leafSteps; j++) {
    const t = j / leafSteps, width = Math.sin(Math.PI * t) * 4.2 + .35;
    leafVertices.push(-width, t * 82, t * t * 42, width, t * 82, t * t * 42);
    if (j < leafSteps) { const n = j * 2; leafIndices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  }
  const leafGeo = new THREE.BufferGeometry(); leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(leafVertices, 3)); leafGeo.setIndex(leafIndices); leafGeo.computeVertexNormals();
  const leafSpecs = cordyMats.map(() => []), baseSpecs = greenMats.map(() => []);
  for (let k = 0; k < 22; k++) {
    const a = Math.PI + Math.PI * (k + .5) / 22, r = 38 + (k % 5) * 43;
    const x = cx + r * Math.cos(a), z = cz + r * Math.sin(a), crown = k % leafSpecs.length;
    baseSpecs[k % baseSpecs.length].push({ x, y: 110, z, sx: 22, sy: 12, sz: 22, ry: a });
    for (let j = 0; j < 11; j++) leafSpecs[(k + j) % leafSpecs.length].push({ x, y: 105, z, sx: 1.5, sy: .69 + ((j * 7 + k * 3) % 10) * .048, sz: .55 + (j % 5) * .22, ry: a + j * Math.PI * 2 / 11, rz: -.2 + (j % 4) * .12 });
  }
  baseSpecs.forEach((specs, i) => addInstances(shrubGeo, greenMats[i], specs));
  leafSpecs.forEach((specs, i) => addInstances(leafGeo, cordyMats[i], specs));

  // Southern garden bed and its two grounded rows of shrubs.
  box(880, 2, 610, 440, 1, -1935, soil);
  const southRowOne = greenMats.map(() => []), southRowTwo = greenMats.map(() => []);
  for (let i = 0; i < 8; i++) southRowOne[i % southRowOne.length].push({ x: 72 + i * 86, y: 34, z: -1668, sx: 34, sy: 34, sz: 34, ry: i * .71 });
  for (let i = 0; i < 7; i++) southRowTwo[i % southRowTwo.length].push({ x: 90 + i * 108, y: 28, z: -1730, sx: 28, sy: 28, sz: 28, ry: i * .83 });
  southRowOne.forEach((specs, i) => addInstances(shrubGeo, greenMats[i], specs));
  southRowTwo.forEach((specs, i) => addInstances(shrubGeo, greenMats[i], specs));

  // Separate outward-facing black wayfinding plaques, each with one arrow.
  function arrowGeometry(points) { const s = new THREE.Shape(); s.moveTo(...points[0]); for (const p of points.slice(1)) s.lineTo(...p); s.closePath(); return new THREE.ShapeGeometry(s); }
  const arrow = arrowGeometry([[10,-4],[-1,-4],[-1,-9],[-12,0],[-1,9],[-1,4],[10,4]]);
  for (const side of [-1, 1]) {
    const a = Math.PI * 1.5 + side * .23, r = 314, x = cx + r * Math.cos(a), z = cz + r * Math.sin(a), yaw = Math.PI / 2 - a;
    const plaque = box(62, 32, 4, x, 115, z, metal); plaque.rotation.y = yaw;
    const arrowMat = mat(0xffffff, { side: THREE.DoubleSide });
    const arrowMesh = add(arrow, arrowMat, x + Math.cos(a) * 2.7, 115, z + Math.sin(a) * 2.7); arrowMesh.rotation.y = yaw;
    // Local +X maps toward world -X on the west plaque and +X on the east plaque.
    if (side < 0) arrowMesh.scale.x = -1;
  }
  // Warm globe sconces stand above the hedge on their own inner-wall plinths.
  for (const a of [Math.PI * 1.5 - .59, Math.PI * 1.5 + .59]) {
    const x = cx + 314 * Math.cos(a), z = cz + 314 * Math.sin(a), yaw = Math.PI / 2 - a;
    const base = box(22, 8, 12, x, 105, z, capstone); base.rotation.y = yaw;
    const pedestal = box(10, 15, 10, x, 116.5, z, metal); pedestal.rotation.y = yaw;
    const sphere = add(new THREE.SphereGeometry(10, 20, 14), mat(0xffe8ae, { emissive: 0x8b642c, side: THREE.DoubleSide }), x, 132, z);
    sphere.scale.set(1, 1, .75);
  }

  // Irregular natural boulder within the site court, clear of the road.
  const stoneMat = mat(0x777970);
  const boulderGeo = new THREE.DodecahedronGeometry(1, 2);
  const boulderPositions = boulderGeo.attributes.position;
  for (let i = 0; i < boulderPositions.count; i++) {
    const x = boulderPositions.getX(i), y = boulderPositions.getY(i), z = boulderPositions.getZ(i);
  const jitter = 1 + 0.085 * Math.sin(x * 4.1 + y * 2.3 + z * 3.2) + 0.045 * Math.cos(y * 6 - z * 3);
    boulderPositions.setXYZ(i, x * jitter, y * jitter, z * jitter);
  }
  boulderPositions.needsUpdate = true; boulderGeo.computeVertexNormals();
  const boulder = add(boulderGeo, stoneMat, 52, 52.5, -2505);
  boulder.scale.set(40, 52.5, 27.5); boulder.rotation.y = .37;

  // White arched boundary fence follows the west outside wall and returns to the office.
  const rail = iron, radius = 420, posts = 11;
  const pathPoint = a => [cx + radius * Math.cos(a), cz + radius * Math.sin(a)];
  for (let i = 0; i <= posts; i++) {
    const a = Math.PI + .78 * i / posts, [x, z] = pathPoint(a);
    const p = box(5, 52, 5, x, 90, z, rail); p.rotation.y = a - Math.PI / 2;
    if (i === posts) continue;
    const mid = a + .78 / posts / 2, [mx, mz] = pathPoint(mid), span = radius * .78 / posts;
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-span/2, 0, 0), new THREE.Vector3(0, 23, 0), new THREE.Vector3(span/2, 0, 0));
    const arch = add(new THREE.TubeGeometry(curve, 12, 2.2, 6, false), rail, mx, 111, mz);
    arch.rotation.y = Math.PI / 2 - mid;
  }
  // Short straight return, tied into the administration-room end pier.
  const returnYaw = Math.atan2(-20, 53);
  const returnBase = box(24, 70, 57, 10, 35, -2213.5, granite); returnBase.rotation.y = returnYaw;
  box(4, 52, 4, 20, 90, -2240, rail); box(4, 52, 4, 0, 90, -2187, rail);
  const returnRail1 = box(3, 3, 58, 10, 86, -2213.5, rail); returnRail1.rotation.y = returnYaw;
  const returnRail2 = box(3, 3, 58, 10, 72, -2213.5, rail); returnRail2.rotation.y = returnYaw;
  box(32, 116, 32, 0, 58, -2194, granite); box(40, 8, 40, 0, 120, -2194, capstone);

  // Preserve the existing approach paving and its tile layout.
  const paving = mat(0x777a73), ivory = mat(0xeee9dc);
  box(1090, 4, 680, 545, 2, -790, paving);
  const paver = new THREE.BoxGeometry(98, 2, 98);
  for (let x = 8; x < 1080; x += 108) for (let z = -1110; z <= -490; z += 108) {
    const tile = add(paver, ivory, x, 5, z);
    tile.rotation.y = ((Math.floor(x / 108) + Math.floor(Math.abs(z) / 108)) % 2 ? .025 : -.025);
  }
  return root;
}
