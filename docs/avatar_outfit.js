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
  material('Shirt')?.color.set(0xe0e4e2);
  const skin = material('Skin');
  if (skin) { skin.color.set(0xd2a078); skin.roughness = 0.98; }
  material('Pants')?.color.set(0x74797c);
  material('Hair')?.color.set(0x151210);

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
  const sleeveMaterial = new THREE.MeshStandardMaterial({ color: 0xe0e4e2, roughness: 0.92 });
  const cuffMaterial = new THREE.MeshStandardMaterial({ color: 0xf0f0e9, roughness: 0.9 });
  const capMaterial = new THREE.MeshStandardMaterial({ color: 0xe5e5e1, roughness: 0.88 });
  const billMaterial = new THREE.MeshStandardMaterial({ color: 0x555b60, roughness: 0.9 });
  const pocketMaterial = new THREE.MeshStandardMaterial({ color: 0xf0f1ed, roughness: 0.94 });
  const stitchMaterial = new THREE.MeshStandardMaterial({ color: 0xb9c3c3, roughness: 0.9 });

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
      const cuffCenter = end.clone().addScaledVector(direction, -0.12);
      const sleeveEnd = end.clone().addScaledVector(direction, -0.14);
      const sleeve = add(lower, new THREE.CylinderGeometry(0.109, 0.127, 1, 16), sleeveMaterial, `forearm-sleeve-${side}`);
      if (sleeve) alignBetween(sleeve, new THREE.Vector3(0, 0, 0), sleeveEnd);
      const cuff = add(lower, new THREE.CylinderGeometry(0.145, 0.145, 0.075, 16), cuffMaterial, `rolled-cuff-${side}`);
      if (cuff) {
        cuff.position.copy(cuffCenter);
        cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      }
    }
  }

  // Torso bind origin is (0, 3.115, .018), rotated -0.16 rad about X.
  // The measured shirt face at (z=.30, y=3.55) maps to local (y=.384,z=.348).
  const torso = bone(/^torso$/i);
  if (torso) {
    const pocket = add(torso, new THREE.BoxGeometry(0.22, 0.24, 0.018), sleeveMaterial, 'shirt-pocket');
    if (pocket) pocket.position.set(-0.20, 0.384, 0.348);
    const flap = add(torso, new THREE.BoxGeometry(0.22, 0.055, 0.022), pocketMaterial, 'shirt-pocket-flap');
    if (flap) flap.position.set(-0.20, 0.49, 0.353);
    const placket = add(torso, new THREE.BoxGeometry(0.045, 0.86, 0.022), stitchMaterial, 'shirt-placket');
    if (placket) placket.position.set(0, 0.64, 0.348);
    const buttonMaterial = new THREE.MeshStandardMaterial({ color: 0x667276, roughness: 0.74 });
    [0.30, 0.48, 0.66, 0.84, 1.02].forEach((y, index) => {
      const button = add(torso, new THREE.SphereGeometry(0.022, 10, 8), buttonMaterial, `shirt-button-${index}`);
      if (button) button.position.set(0, y, 0.369);
    });
    const collarShape = (side) => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0); shape.lineTo(side * 0.17, -0.08); shape.lineTo(side * 0.06, -0.23); shape.closePath();
      return new THREE.ShapeGeometry(shape);
    };
    for (const side of [-1, 1]) {
      const collar = add(torso, collarShape(side), pocketMaterial, `folded-collar-${side}`);
      if (collar) { collar.position.set(side * 0.10, 0.68, 0.39); collar.material.side = THREE.DoubleSide; }
    }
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

  // Turn the GLB's sock material into simple sneakers with a light sole band.
  const shoeColor = new THREE.Color(0x262727), soleColor = new THREE.Color(0xb8b6ad);
  const recoloredShoes = new Set();
  normalized.traverse((node) => {
    if (!node.isSkinnedMesh || !node.skeleton) return;
    const surfaces = Array.isArray(node.material) ? node.material : [node.material];
    const socks = surfaces.filter(surface => surface?.name === 'Socks');
    if (!socks.length || recoloredShoes.has(node.geometry)) return;
    recoloredShoes.add(node.geometry);
    const index = node.geometry.getAttribute('skinIndex'), weight = node.geometry.getAttribute('skinWeight'), position = node.geometry.getAttribute('position');
    if (!index || !weight || !position) return;
    const footBones = new Set();
    node.skeleton.bones.forEach((joint, i) => { if (/^foot[._]?[lr]$/i.test(joint.name)) footBones.add(i); });
    let minY = Infinity, maxY = -Infinity;
    for (let v = 0; v < index.count; v++) {
      let footWeight = 0;
      for (let slot = 0; slot < index.itemSize; slot++) {
        const get = [index.getX,index.getY,index.getZ,index.getW][slot];
        if (footBones.has(get.call(index,v))) footWeight += [weight.getX,weight.getY,weight.getZ,weight.getW][slot].call(weight,v);
      }
      if (footWeight > 0.2) { minY = Math.min(minY, position.getY(v)); maxY = Math.max(maxY, position.getY(v)); }
    }
    if (!Number.isFinite(minY)) return;
    const span = Math.max(1e-6, maxY - minY), colors = new Float32Array(position.count * 3);
    for (let v = 0; v < index.count; v++) {
      let footWeight = 0;
      for (let slot = 0; slot < index.itemSize; slot++) {
        const get = [index.getX,index.getY,index.getZ,index.getW][slot];
        if (footBones.has(get.call(index,v))) footWeight += [weight.getX,weight.getY,weight.getZ,weight.getW][slot].call(weight,v);
      }
      const color = footWeight > 0.2 && position.getY(v) < minY + span * 0.22 ? soleColor : shoeColor;
      colors[v*3] = color.r; colors[v*3+1] = color.g; colors[v*3+2] = color.b;
    }
    node.geometry.setAttribute('color', new THREE.BufferAttribute(colors,3));
    socks.forEach(surface => { surface.color.set(0xffffff); surface.vertexColors = true; surface.needsUpdate = true; });
  });

  // The GLB head top is about +0.6 from the head bone. Place a shallow,
  // broad hemisphere above it; the brim projects toward the +Z face.
  const head = bone(/^head$/i);
  if (head) {
    material('Eyes')?.color.set(0x181514);
    const crown = add(head, new THREE.SphereGeometry(0.27, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), capMaterial, 'cap-crown');
    if (crown) {
      crown.scale.set(1.15, 0.782, 1.15);
      crown.position.set(0, 0.39, 0);
    }
    const brim = add(head, new THREE.SphereGeometry(1, 24, 12), billMaterial, 'cap-bill');
    if (brim) {
      brim.position.set(0, 0.445, 0.17);
      brim.scale.set(0.31, 0.018, 0.23);
    }
  }
}
