/** Recolor the GLB outfit and attach limb-following sleeves and a cap. */
export function attachAvatarOutfit({ THREE, normalized, bones }) {
  const bone = (pattern) => Object.entries(bones).find(([name]) => pattern.test(name))?.[1];
  const material = (name) => {
    let found;
    normalized.traverse((node) => {
      if (!node.isMesh) return;
      for (const item of (Array.isArray(node.material) ? node.material : [node.material])) {
        if (item.name === name) found = item;
      }
    });
    return found;
  };

  // Keep the GLB's modeled clothing; only adjust its existing materials.
  material('Shirt')?.color.set(0xb8d2df);
  material('Pants')?.color.set(0x74797c);
  material('Socks')?.color.set(0x303438);

  const add = (parent, geometry, surface, name) => {
    if (!parent) return null;
    const mesh = new THREE.Mesh(geometry, surface);
    mesh.name = `outfit-${name}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const alignBetween = (mesh, start, end) => {
    const delta = end.clone().sub(start);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize());
    mesh.scale.y = delta.length();
  };
  const sleeveMaterial = new THREE.MeshStandardMaterial({ color: 0xb8d2df, roughness: 0.92 });
  const cuffMaterial = new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: 0.9 });
  const capMaterial = new THREE.MeshStandardMaterial({ color: 0xe5e5e1, roughness: 0.88 });
  const billMaterial = new THREE.MeshStandardMaterial({ color: 0x858a8d, roughness: 0.9 });

  // Fit each sleeve to the real joint-to-joint bind-pose vector. The mesh is
  // parented to that limb, so animation carries the sleeve and cuff with it.
  for (const side of ['l', 'r']) {
    const upper = bone(new RegExp(`^upperarm${side}$`, 'i'));
    const lower = bone(new RegExp(`^lowerarm${side}$`, 'i'));
    const palm = bone(new RegExp(`^palm${side}$`, 'i'));
    if (upper && lower) {
      upper.updateMatrixWorld(true);
      lower.updateMatrixWorld(true);
      const end = upper.worldToLocal(lower.getWorldPosition(new THREE.Vector3()));
      const sleeve = add(upper, new THREE.CylinderGeometry(0.115, 0.13, 1, 16), sleeveMaterial, `upper-sleeve-${side}`);
      if (sleeve) alignBetween(sleeve, new THREE.Vector3(0, 0, 0), end);
    }
    if (lower && palm) {
      lower.updateMatrixWorld(true);
      const end = lower.worldToLocal(palm.getWorldPosition(new THREE.Vector3()));
      const direction = end.clone().normalize();
      const cuffCenter = end.clone().addScaledVector(direction, -0.105);
      const sleeveEnd = end.clone().addScaledVector(direction, -0.14);
      const sleeve = add(lower, new THREE.CylinderGeometry(0.095, 0.11, 1, 16), sleeveMaterial, `forearm-sleeve-${side}`);
      if (sleeve) alignBetween(sleeve, new THREE.Vector3(0, 0, 0), sleeveEnd);
      const cuff = add(lower, new THREE.CylinderGeometry(0.112, 0.112, 0.055, 16), cuffMaterial, `cuff-${side}`);
      if (cuff) {
        cuff.position.copy(cuffCenter);
        cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      }
    }
  }

  // The GLB head top is about +0.6 from the head bone. Place a shallow,
  // broad hemisphere above it; the brim projects toward the +Z face.
  const head = bone(/^head$/i);
  if (head) {
    const crown = add(head, new THREE.SphereGeometry(0.27, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), capMaterial, 'cap-crown');
    if (crown) {
      crown.position.set(0, 0.59, 0);
      crown.scale.y = 0.56;
    }
    const brim = add(head, new THREE.SphereGeometry(1, 24, 12), billMaterial, 'cap-bill');
    if (brim) {
      brim.position.set(0, 0.585, 0.17);
      brim.scale.set(0.31, 0.018, 0.23);
    }
  }
}
