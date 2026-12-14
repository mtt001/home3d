/** Outfit pieces sized in the avatar GLB's metre-like bind-pose coordinates. */
export function attachAvatarOutfit({ THREE, normalized, bones }) {
  const shirt = new THREE.MeshStandardMaterial({ color: 0xe6e1d2, roughness: 0.92 });
  const shirtBlue = new THREE.MeshStandardMaterial({ color: 0xb8d2df, roughness: 0.92 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xd4d0c5, roughness: 0.9 });
  const capLight = new THREE.MeshStandardMaterial({ color: 0xe5e4df, roughness: 0.88 });
  const capGrey = new THREE.MeshStandardMaterial({ color: 0x858a8d, roughness: 0.9 });
  const trousers = new THREE.MeshStandardMaterial({ color: 0x66696b, roughness: 0.95 });
  const shoes = new THREE.MeshStandardMaterial({ color: 0x292d30, roughness: 0.95 });
  const add = (parent, geometry, material, name, position = [0, 0, 0]) => {
    if (!parent) return null;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `outfit-${name}`;
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const bone = (pattern) => Object.entries(bones).find(([name]) => pattern.test(name))?.[1];
  const cylinder = (top, bottom, length, radial = 12) => new THREE.CylinderGeometry(top, bottom, length, radial, 1);
  const torso = bone(/torso/i) ?? bone(/abdomen|spine/i);
  const waist = bone(/hips|pelvis/i);
  const head = bone(/^head$/i);

  // Shirt follows the torso bone; two pockets and a split collar sit on its +Z front.
  add(torso, cylinder(0.255, 0.285, 0.82, 14), shirt, 'shirt-body', [0, 0.34, 0]);
  for (const x of [-0.13, 0.13]) {
    add(torso, new THREE.BoxGeometry(0.105, 0.12, 0.018), shirtBlue, 'shirt-pocket', [x, 0.34, 0.269]);
    add(torso, new THREE.BoxGeometry(0.11, 0.015, 0.02), trim, 'pocket-flap', [x, 0.40, 0.28]);
  }
  add(torso, new THREE.BoxGeometry(0.07, 0.18, 0.025), trim, 'shirt-placket', [0, 0.36, 0.276]);
  for (const x of [-0.07, 0.07]) {
    const collar = add(torso, new THREE.BoxGeometry(0.105, 0.12, 0.04), shirtBlue, 'collar', [x, 0.72, 0.03]);
    if (collar) collar.rotation.z = x < 0 ? -0.25 : 0.25;
  }

  // Each sleeve follows its own limb. The rolled cuff ends before the palm, leaving skin visible.
  for (const side of ['l', 'r']) {
    const upper = bone(new RegExp(`upperarm\\.${side}`, 'i'));
    const lower = bone(new RegExp(`lowerarm\\.${side}`, 'i'));
    if (upper) add(upper, cylinder(0.105, 0.12, 0.72), shirtBlue, `upper-sleeve-${side}`, [0, 0.36, 0]);
    if (lower) {
      add(lower, cylinder(0.09, 0.105, 0.66), shirtBlue, `rolled-sleeve-${side}`, [0, 0.33, 0]);
      add(lower, cylinder(0.101, 0.101, 0.045), trim, `rolled-cuff-${side}`, [0, 0.66, 0]);
    }
  }

  // Pants follow the actual thigh and shin joints; shoes follow each foot bone.
  for (const side of ['l', 'r']) {
    const thigh = bone(new RegExp(`upperleg\\.${side}`, 'i'));
    const shin = bone(new RegExp(`lowerleg\\.${side}`, 'i'));
    const foot = bone(new RegExp(`foot\\.${side}`, 'i'));
    if (thigh) add(thigh, cylinder(0.15, 0.17, 0.78), trousers, `trouser-thigh-${side}`, [0, 0.39, 0]);
    if (shin) add(shin, cylinder(0.105, 0.13, 0.72), trousers, `trouser-shin-${side}`, [0, 0.36, 0]);
    if (foot) add(foot, new THREE.BoxGeometry(0.19, 0.12, 0.32), shoes, `shoe-${side}`, [0, -0.03, 0.055]);
  }
  if (waist) add(waist, cylinder(0.29, 0.29, 0.13, 14), trousers, 'waistband', [0, 0.01, 0]);

  // Cap is parented to Head so dog-gaze and head animation carry it naturally.
  if (head) {
    add(head, cylinder(0.105, 0.13, 0.14, 16), capLight, 'cap-crown', [0, 0.08, 0]);
    const band = add(head, new THREE.TorusGeometry(0.126, 0.006, 5, 16), capGrey, 'cap-seam-band', [0, 0.018, 0]);
    if (band) band.rotation.x = Math.PI / 2;
    const billShape = new THREE.Shape();
    billShape.moveTo(-0.12, -0.015);
    billShape.quadraticCurveTo(-0.155, 0.09, 0, 0.17);
    billShape.quadraticCurveTo(0.155, 0.09, 0.12, -0.015);
    billShape.quadraticCurveTo(0, -0.045, -0.12, -0.015);
    const bill = add(head, new THREE.ExtrudeGeometry(billShape, { depth: 0.012, bevelEnabled: false }), capGrey, 'cap-bill', [0, 0.01, 0.105]);
    if (bill) bill.rotation.x = Math.PI / 2;
    for (const angle of [-Math.PI / 2, -Math.PI / 6, Math.PI / 6, Math.PI / 2]) {
      const a = new THREE.Vector3(Math.cos(angle) * 0.012, 0.145, Math.sin(angle) * 0.012);
      const b = new THREE.Vector3(Math.cos(angle) * 0.104, 0.045, Math.sin(angle) * 0.104);
      const seam = new THREE.BufferGeometry().setFromPoints([a, b]);
      const line = new THREE.Line(seam, new THREE.LineBasicMaterial({ color: 0xb6b8b7 }));
      line.name = 'outfit-cap-panel-seam';
      head.add(line);
    }
  }
}
