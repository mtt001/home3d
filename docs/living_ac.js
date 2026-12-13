// Procedural living room split AC and its insulated line set.
// Origin: center of the unit's rear bottom edge; +Y up and +Z into the room.
export function makeLivingAC(THREE) {
  const group = new THREE.Group();
  group.name = 'living-room-air-conditioner';

  const mat = (color, roughness = 0.72, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const shellMat = mat(0xf1f0eb, 0.52);
  const coverMat = mat(0xf8f7f2, 0.44);
  const seamMat = mat(0xd0cfca, 0.78);
  const grilleMat = mat(0x666a69, 0.82);
  const grilleEdgeMat = mat(0x969995, 0.74);
  const ventMat = mat(0x34393a, 0.76);
  const vaneMat = mat(0x858987, 0.6);
  const pipeMat = mat(0xe8e6df, 0.86);
  const bandMat = mat(0xd2d0c9, 0.9);
  const displayMat = new THREE.MeshBasicMaterial({ color: 0x8fdcff });

  function roundedPanel(width, height, depth, radius, material, x, y, z, bevel = 0.6) {
    // ExtrudeGeometry expands the outline by bevelSize on each side. Subtract
    // that offset here so the requested dimensions remain the visible bounds.
    const w = width - 2 * bevel, h = height - 2 * bevel;
    const r = Math.max(0.1, Math.min(radius - bevel, w / 2, h / 2));
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, 0);
    shape.lineTo(w / 2 - r, 0); shape.quadraticCurveTo(w / 2, 0, w / 2, r);
    shape.lineTo(w / 2, h - r); shape.quadraticCurveTo(w / 2, h, w / 2 - r, h);
    shape.lineTo(-w / 2 + r, h); shape.quadraticCurveTo(-w / 2, h, -w / 2, h - r);
    shape.lineTo(-w / 2, r); shape.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.1, depth - 2 * bevel), bevelEnabled: true,
      bevelSegments: 3, steps: 1, bevelSize: bevel, bevelThickness: bevel,
      curveSegments: 6,
    });
    geometry.translate(x, y + bevel, z + bevel);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  function box(x, y, z, sx, sy, sz, material, shadow = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // Rounded 98 × 33 × 24 cm case. Its origin and dimensions stay local; the
  // scene places this group against the beam/window datum.
  roundedPanel(98, 33, 24, 4.8, shellMat, 0, 0, 0, 0.9);

  // The upper front cover stops above the outlet, exposing a distinct lower
  // opening instead of hiding it behind a single white face.
  roundedPanel(94.2, 21.5, 0.85, 3.8, coverMat, 0, 10.7, 23.3, 0.24);
  box(0, 10.45, 24.06, 91, 0.34, 0.16, seamMat, false);
  // Dark, legible outlet mouth with a light lower lip and several angled vanes.
  roundedPanel(89.5, 4.4, 0.3, 1.4, ventMat, 0, 4.15, 23.9, 0.1);
  box(0, 3.85, 24.08, 88, 0.38, 0.28, grilleEdgeMat, false);
  for (let i = 0; i < 3; i++) {
    const vane = box(0, 4.55 + i * 0.82, 24.16, 84 - i * 1.5, 0.22, 0.3, vaneMat, false);
    vane.rotation.x = -0.16;
  }
  // The broad swing flap sits along the outlet's front/bottom edge.
  const flap = box(0, 3.15, 24.12, 86, 0.52, 0.34, coverMat, false);
  flap.rotation.x = -0.11;
  // Short end caps clarify that the dark band is a recessed opening.
  for (const x of [-45, 45]) box(x, 5.95, 24.08, 0.55, 4.2, 0.32, shellMat, false);

  // Top intake: a restrained charcoal field, light rim and closely spaced
  // slats remain visible from the overhead view without a texture map.
  box(0, 33.025, 12.3, 82, 0.08, 15.2, grilleEdgeMat, false);
  box(0, 33.085, 12.3, 79.2, 0.06, 12.8, grilleMat, false);
  for (let i = 0; i < 9; i++) {
    const z = 6.9 + i * 1.35;
    box(0, 33.15, z, 76.2, 0.08, 0.42, i % 2 ? grilleEdgeMat : ventMat, false);
  }
  // Fine molded joint at the rear edge of the intake grille.
  box(0, 33.04, 3.7, 84, 0.06, 0.28, seamMat, false);

  // Small blue status light, mounted toward the right end of the face.
  box(40.3, 7.5, 24.14, 2.25, 0.72, 0.11, displayMat, false);
  box(40.3, 7.5, 24.08, 3.5, 1.45, 0.08, seamMat, false);
  // Tiny maker mark at the opposite end.
  box(-40, 26.8, 24.04, 3.4, 0.18, 0.08, seamMat, false);

  function tube(points, radius, material, tubularSegments = 24, radialSegments = 7) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // Insulated lines emerge from the right end, hang visibly beside the case,
  // then turn back through the wall below the beam's underside.
  tube([[46.3, 8.3, 18.8], [49.5, 7.6, 18.2], [52.5, 5.5, 17.2], [55, 2.5, 16.6]], 1.5, pipeMat, 18, 7);
  tube([[55, 2.5, 16.6], [55.4, -3, 16.3], [55.2, -10, 15.8], [54.8, -17, 14.5], [54.2, -23.2, 11], [53.7, -24.2, 5], [53.2, -24.2, -5], [52.8, -24.2, -20]], 1.45, pipeMat, 36, 7);
  // Narrow companion cable follows the same route with modest separation.
  tube([[47.8, 7.1, 18.4], [51.2, 5.1, 17.7], [54.3, 1.8, 16.8], [56.1, -3.5, 16.1], [56.2, -11, 15.4], [55.4, -19.5, 12.5], [55, -25, 8], [54.8, -25.3, -6], [54.4, -25.3, -20]], 0.43, coverMat, 32, 5);
  for (const [y, z] of [[-11.2, 15.4], [-15.1, 14.9], [-19.1, 12.9]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.47, 0.1, 4, 9), bandMat);
    ring.position.set(54.8, y, z);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
  }

  return group;
}
