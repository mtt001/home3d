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
  material('Shirt')?.color.set(0xd9e0df);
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
  const sleeveMaterial = new THREE.MeshStandardMaterial({ color: 0xd9e0df, roughness: 0.92 });
  const cuffMaterial = new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: 0.9 });
  const capMaterial = new THREE.MeshStandardMaterial({ color: 0xe5e5e1, roughness: 0.88 });
  const billMaterial = new THREE.MeshStandardMaterial({ color: 0x858a8d, roughness: 0.9 });
  const pocketMaterial = new THREE.MeshStandardMaterial({ color: 0xe6e9e7, roughness: 0.94 });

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
      const sleeve = add(upper, new THREE.CylinderGeometry(0.132, 0.15, 1, 16), sleeveMaterial, `upper-sleeve-${side}`);
      if (sleeve) alignBetween(sleeve, new THREE.Vector3(0, 0, 0), end);
    }
    if (lower && palm) {
      lower.updateMatrixWorld(true);
      const end = lower.worldToLocal(palm.getWorldPosition(new THREE.Vector3()));
      const direction = end.clone().normalize();
      const cuffCenter = end.clone().addScaledVector(direction, -0.105);
      const sleeveEnd = end.clone().addScaledVector(direction, -0.14);
      const sleeve = add(lower, new THREE.CylinderGeometry(0.109, 0.127, 1, 16), sleeveMaterial, `forearm-sleeve-${side}`);
      if (sleeve) alignBetween(sleeve, new THREE.Vector3(0, 0, 0), sleeveEnd);
      const cuff = add(lower, new THREE.CylinderGeometry(0.112, 0.112, 0.055, 16), cuffMaterial, `cuff-${side}`);
      if (cuff) {
        cuff.position.copy(cuffCenter);
        cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      }
    }
  }

  // A small, flat work-shirt pocket sits on the upper torso. Its muted flap
  // keeps the person recognizable without adding realistic facial detail.
  const chest = bone(/^(?:spine|spine1|abdomen)$/i);
  if (chest) {
    const pocket = add(chest, new THREE.BoxGeometry(0.105, 0.12, 0.012), sleeveMaterial, 'shirt-pocket');
    if (pocket) pocket.position.set(-0.08, 0.045, 0.065);
    const flap = add(chest, new THREE.BoxGeometry(0.105, 0.027, 0.014), pocketMaterial, 'shirt-pocket-flap');
    if (flap) flap.position.set(-0.08, 0.098, 0.067);
  }

  // Recolor the real GLB skin surface from its skinning weights, so trousers
  // and shoes follow the animated legs without covering the feet with tubes.
  const trouserColor = new THREE.Color(0x74797c);
  const shoeColor = new THREE.Color(0x303438);
  const white = new THREE.Color(0xffffff);
  const skinColor = material('Skin')?.color.clone() ?? white;
  const recoloredGeometry = new Set();
  normalized.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const surfaces = Array.isArray(node.material) ? node.material : [node.material];
    if (!surfaces.some((surface) => surface?.name === 'Skin')) return;

    const geometry = node.geometry;
    const skinIndex = geometry.getAttribute('skinIndex');
    const skinWeight = geometry.getAttribute('skinWeight');
    if (!skinIndex || !skinWeight || recoloredGeometry.has(geometry)) return;
    recoloredGeometry.add(geometry);

    const legBones = new Set();
    const footBones = new Set();
    node.skeleton.bones.forEach((joint, index) => {
      if (/^(?:upperleg|lowerleg)[._]?[lr]$/i.test(joint.name)) legBones.add(index);
      else if (/^foot[._]?[lr]$/i.test(joint.name)) footBones.add(index);
    });

    const colors = geometry.getAttribute('color');
    const colorArray = new Float32Array(geometry.getAttribute('position').count * 3).fill(1);
    if (colors) {
      for (let vertex = 0; vertex < colors.count; vertex += 1) {
        colorArray[vertex * 3] = colors.getX(vertex);
        colorArray[vertex * 3 + 1] = colors.getY(vertex);
        colorArray[vertex * 3 + 2] = colors.getZ(vertex);
      }
    }
    let recoloredVertices = 0;
    for (let vertex = 0; vertex < skinIndex.count; vertex += 1) {
      let legWeight = 0;
      let footWeight = 0;
      for (let slot = 0; slot < skinIndex.itemSize; slot += 1) {
        const component = [skinIndex.getX, skinIndex.getY, skinIndex.getZ, skinIndex.getW][slot];
        const joint = component.call(skinIndex, vertex);
        const weight = component.call(skinWeight, vertex);
        if (legBones.has(joint)) legWeight += weight;
        else if (footBones.has(joint)) footWeight += weight;
      }
      if (legWeight <= 0 && footWeight <= 0) {
        colorArray[vertex * 3] *= skinColor.r;
        colorArray[vertex * 3 + 1] *= skinColor.g;
        colorArray[vertex * 3 + 2] *= skinColor.b;
        continue;
      }
      const color = footWeight > 0 ? shoeColor : trouserColor;
      colorArray[vertex * 3] = color.r;
      colorArray[vertex * 3 + 1] = color.g;
      colorArray[vertex * 3 + 2] = color.b;
      recoloredVertices += 1;
    }
    if (!recoloredVertices) return;

    geometry.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));
    for (const surface of surfaces) {
      if (surface?.name !== 'Skin') continue;
      surface.color.copy(white);
      surface.vertexColors = true;
      surface.needsUpdate = true;
    }
  });

  // The GLB head top is about +0.6 from the head bone. Place a shallow,
  // broad hemisphere above it; the brim projects toward the +Z face.
  const head = bone(/^head$/i);
  if (head) {
    const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x302823, roughness: 0.84 });
    for (const side of [-1, 1]) {
      const eye = add(head, new THREE.SphereGeometry(0.018, 10, 8), eyeMaterial, `simple-eye-${side}`);
      if (eye) eye.position.set(side * 0.045, 0.015, 0.12);
    }
    const crown = add(head, new THREE.SphereGeometry(0.27, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), capMaterial, 'cap-crown');
    if (crown) {
      crown.scale.set(1.15, 0.782, 1.15);
      crown.position.set(0, 0.53, 0);
    }
    const brim = add(head, new THREE.SphereGeometry(1, 24, 12), billMaterial, 'cap-bill');
    if (brim) {
      brim.position.set(0, 0.585, 0.17);
      brim.scale.set(0.31, 0.018, 0.23);
    }
  }
}
