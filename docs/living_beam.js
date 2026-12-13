// Living room window header and raised left blind, in centimeters.
// Origin: window centerline at the top edge. +Y is up, +X is photo-right,
// and +Z points into the room. The right-hand curtain area is left clear.
export function makeLivingBeam(THREE, width) {
  const group = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xf2f0e9 });
  const edgeWhite = new THREE.MeshLambertMaterial({ color: 0xe4e2db });
  const underside = new THREE.MeshLambertMaterial({ color: 0xd2d0c9 });
  const shadow = new THREE.MeshLambertMaterial({ color: 0xaaa9a4 });
  const aluminum = new THREE.MeshLambertMaterial({ color: 0xb9bec0 });
  const aluminumLight = new THREE.MeshLambertMaterial({ color: 0xd8dcdd });
  const cordMat = new THREE.MeshLambertMaterial({ color: 0x777a79 });

  const box = (w, h, d, x, y, z, material, castsShadow = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castsShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const span = width + 32; // 16 cm reveal beyond either side of the window
  const centerZ = 22; // rear starts at Z=8; front face is at Z=36

  // Main soffit/fascia, with shallow returns and fine lower shadow lines to
  // make the broad white header read as a projecting architectural beam.
  box(span, 36, 28, 0, 18, centerZ, white);
  box(span - 1.2, 1.0, 28.2, 0, 0.15, centerZ, underside);
  box(span - 1.5, 0.45, 1.2, 0, 0.8, 35.5, shadow);
  box(span - 2.4, 0.55, 0.7, 0, 1.45, 35.35, edgeWhite);
  for (const x of [-span / 2 + 0.35, span / 2 - 0.35]) {
    box(0.7, 35, 26, x, 18, 21, edgeWhite);
    box(0.35, 32, 0.5, x, 18, 35.3, white);
  }
  // Slim front-face reveal and underside lip catch light without adding bulk.
  box(span - 2.0, 0.35, 0.35, 0, 34.1, 36.0, edgeWhite);
  box(span - 1.8, 0.5, 1.5, 0, 0.1, 34.9, underside);

  // Raised silver blind occupies only the left half of the opening. Its compact
  // stacked slats sit immediately below the header and preserve the view below.
  const blindWidth = Math.min(120, width * 0.49);
  const blindX = -width * 0.25;
  const blindZ = 32.4;
  box(blindWidth + 2.4, 2.3, 5.2, blindX, -1.45, blindZ, aluminum);
  box(blindWidth + 1.2, 0.45, 5.45, blindX, -2.75, blindZ, aluminumLight);
  for (let i = 0; i < 9; i++) {
    const y = -3.5 - i * 0.72;
    const slat = box(blindWidth, 0.42, 4.4, blindX, y, blindZ + (i % 2) * 0.12, i % 2 ? aluminum : aluminumLight);
    slat.rotation.x = -0.035;
    box(blindWidth, 0.12, 4.5, blindX, y - 0.22, blindZ, aluminum);
  }
  // Lift cords and a narrow bottom rail hang from the gathered stack.
  for (const x of [blindX - blindWidth * 0.34, blindX + blindWidth * 0.34]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 7.4, 5), cordMat);
    cord.position.set(x, -8.4, blindZ + 1.25);
    cord.castShadow = true;
    group.add(cord);
    box(0.42, 0.42, 0.42, x, -12.2, blindZ + 1.25, aluminum);
  }
  box(blindWidth + 1.4, 0.9, 5.0, blindX, -12.2, blindZ, aluminum);

  return group;
}
