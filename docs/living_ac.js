// Procedural living room split AC and its insulated line set.
// Origin: center of the unit's rear bottom edge; +Y up and +Z into the room.
export function makeLivingAC(THREE) {
  const group = new THREE.Group();
  group.name = 'living-room-air-conditioner';

  const mat = (color, roughness = 0.72, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const shellMat = mat(0xf3f2ee, 0.48);
  const coverMat = mat(0xfaf9f5, 0.4);
  const seamMat = mat(0xd0d0cb);
  const darkMat = mat(0x262a2b, 0.68);
  const vaneMat = mat(0x55595a, 0.54);
  const pipeMat = mat(0xe9e7e0, 0.85);
  const bandMat = mat(0xd1cfc8, 0.9);
  const displayMat = new THREE.MeshBasicMaterial({ color: 0x9edfff });

  function roundedPanel(width, height, depth, radius, material, x, y, z, bevel = 0.6) {
    const w = width, h = height, r = Math.min(radius, width / 2, height / 2);
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, 0);
    shape.lineTo(w / 2 - r, 0); shape.quadraticCurveTo(w / 2, 0, w / 2, r);
    shape.lineTo(w / 2, h - r); shape.quadraticCurveTo(w / 2, h, w / 2 - r, h);
    shape.lineTo(-w / 2 + r, h); shape.quadraticCurveTo(-w / 2, h, -w / 2, h - r);
    shape.lineTo(-w / 2, r); shape.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.1, depth - bevel), bevelEnabled: true,
      bevelSegments: 2, steps: 1, bevelSize: bevel, bevelThickness: bevel,
      curveSegments: 4,
    });
    geometry.translate(x, y, z + bevel);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // Main softly rounded 98 × 33 × 24 cm body, seated just inside the beam face.
  roundedPanel(98, 33, 24, 4.2, shellMat, 0, 0, 0, 0.9);
  // Shallow front cover; its lower edge is the characteristic long horizontal seam.
  roundedPanel(95.4, 30.3, 0.55, 3.5, coverMat, 0, 1.15, 23.65, 0.24);

  function bar(x, y, z, sx, sy, sz, material, radius = 0.12) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // Fine cover lip and a subtle panel joint.
  bar(0, 1.1, 24.18, 90, 0.18, 0.16, seamMat);
  // Dark outlet throat and the individually visible horizontal guide vanes.
  roundedPanel(88, 3.3, 0.45, 1.1, darkMat, 0, 0.7, 23.85, 0.16);
  for (let i = 0; i < 4; i++) {
    const vane = bar(0, 0.55 + i * 0.7, 24.28, 83 - i * 2, 0.23, 0.5, vaneMat);
    vane.rotation.x = -0.15;
  }
  // Short end cheeks make the outlet read as a recessed slot.
  bar(-43.8, 1.95, 24.24, 0.65, 2.35, 0.55, shellMat);
  bar(43.8, 1.95, 24.24, 0.65, 2.35, 0.55, shellMat);

  // Small cool-blue temperature window on the lower right of the face.
  const display = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.05, 0.13), displayMat);
  display.position.set(40.6, 5.1, 24.42);
  group.add(display);
  const displayShade = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.9, 0.08), mat(0xd9e3e4, 0.45));
  displayShade.position.set(40.6, 5.1, 24.33);
  group.add(displayShade);
  // Keep the luminous readout in front of its translucent-looking bezel.
  display.position.z = 24.48;

  // Tiny unobtrusive indicator at the left end, like the maker mark in the photo.
  bar(-39.8, 25.8, 24.35, 3.2, 0.22, 0.08, seamMat);

  function tube(points, radius, material, tubularSegments = 20, radialSegments = 6) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // Insulated line set leaves the lower right connection, passes right of the case,
  // drops below the beam before turning toward -Z, then disappears behind the curtain.
  tube([[45.5, 5.8, 19.5], [49, 5.4, 19], [53, 4.5, 18], [56, 2.8, 17]], 1.65, pipeMat, 16, 7);
  tube([[56, 2.8, 17], [56.2, -0.2, 16.7], [56, -3.8, 16], [55.7, -6.2, 13], [55, -7.8, 8], [54.4, -8.2, 3], [54, -8.2, -4], [53.8, -8.2, -13], [53.8, -8.2, -20]], 1.55, pipeMat, 32, 7);
  // Slim condensate/control companion line follows the bend into the curtain side.
  tube([[47, 5.1, 18], [51.2, 3.4, 17], [54.8, 0.8, 16.8], [55.3, -3.7, 15], [53.7, -7.2, 9], [53.3, -7.6, 2], [53.2, -7.6, -8], [53.2, -7.6, -20]], 0.42, coverMat, 28, 5);
  // A few shallow wrap bands add texture without a dense corrugation mesh.
  for (const [y, z] of [[-4.9, 15.1], [-6.2, 11.8], [-7.25, 8.4]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.12, 4, 8), bandMat);
    ring.position.set(55.7, y, z);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
  }

  // Mounting position relative to the window datum: center +73, sill/top +3, face +36.
  group.position.set(73, 3, 36);
  return group;
}
