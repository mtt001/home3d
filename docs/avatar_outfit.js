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
  const addCapsule = (parent, start, end, radius, surface, name, startOverlap = radius * 0.55, endOverlap = radius * 0.55) => {
    const direction = end.clone().sub(start).normalize();
    const extendedStart = start.clone().addScaledVector(direction, -startOverlap);
    const extendedEnd = end.clone().addScaledVector(direction, endOverlap);
    const delta = extendedEnd.clone().sub(extendedStart);
    const length = delta.length();
    if (length < 1e-4) return null;
    const mesh = add(parent, new THREE.CapsuleGeometry(radius, Math.max(0.01, length - 2 * radius), 6, 16), surface, name);
    if (!mesh) return null;
    mesh.position.copy(extendedStart).add(extendedEnd).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return mesh;
  };
  const sleeveMaterial = new THREE.MeshStandardMaterial({ color: 0xe0e4e2, roughness: 0.88 });
  const trouserMaterial = new THREE.MeshStandardMaterial({ color: 0x74797c, roughness: 0.92 });
  const shoeMaterial = new THREE.MeshStandardMaterial({ color: 0x333638, roughness: 0.76 });
  const soleMaterial = new THREE.MeshStandardMaterial({ color: 0xd4d2c9, roughness: 0.9 });
  const capMaterial = new THREE.MeshStandardMaterial({ color: 0xf4f3ed, roughness: 0.86 });
  const visorMaterial = new THREE.MeshStandardMaterial({ color: 0xe8e7e0, roughness: 0.86 });
  const hairMaterial = new THREE.MeshStandardMaterial({ color: 0x171513, roughness: 0.9 });
  const faceMaterial = new THREE.MeshStandardMaterial({ color: 0xf0c6a8, roughness: 0.88 });
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x211b1a, roughness: 0.42 });
  const glintMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekMaterial = new THREE.MeshStandardMaterial({ color: 0xf2777b, roughness: 0.95 });
  const smileMaterial = new THREE.MeshStandardMaterial({ color: 0x9e5552, roughness: 0.8 });

  // A single indexed surface per sleeve. Its bind pose is measured in torso
  // space, with a tapered root buried in the shirt and a smooth elbow bend.
  const torso = bone(/^torso$/i);
  for (const side of ['l', 'r']) {
    const joint = (name) => bone(new RegExp(`^${name}[._]?${side}$`, 'i'));
    const upper = joint('upperarm'), lower = joint('lowerarm'), palm = joint('palm');
    if (!torso || !upper || !lower || !palm) continue;
    torso.updateWorldMatrix(true, true);
    const inTorso = (node) => torso.worldToLocal(node.getWorldPosition(new THREE.Vector3()));
    const shoulder = inTorso(upper), elbow = inTorso(lower), wrist = inTorso(palm);
    const inward = shoulder.clone().negate();
    inward.y = 0;
    inward.z = 0;
    inward.normalize();
    const root = shoulder.clone().addScaledVector(inward, 0.27);
    const curve = new THREE.CatmullRomCurve3([root, shoulder, elbow, wrist]);
    const bodyRings = 37, cuffRings = 6, rings = bodyRings + cuffRings, sides = 28;
    const positions = [], indices = [], skinIndices = [], weights = [];
    const smooth = (a, b, x) => {
      const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return u * u * (3 - 2 * u);
    };
    let previousTangent, normal;
    for (let ring = 0; ring < rings; ring++) {
      const t = Math.min(1, ring / (bodyRings - 1));
      const cuffT = Math.max(0, (ring - bodyRings + 1) / cuffRings);
      const center = curve.getPoint(t);
      const tangent = curve.getTangent(t).normalize();
      // Continue into the palm with a rounded, closed end.
      center.addScaledVector(tangent, 0.13 * cuffT);
      if (!normal) {
        const axis = Math.abs(tangent.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
        normal = new THREE.Vector3().crossVectors(tangent, axis).normalize();
      } else {
        normal.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(previousTangent, tangent)).normalize();
      }
      const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();
      previousTangent = tangent.clone();
      const radius = (0.205 - 0.04 * smooth(0.48, 1, t)) *
        Math.sin(Math.PI / 2 * Math.min(1, t / 0.31)) *
        Math.sqrt(Math.max(0, 1 - cuffT * cuffT));
      const shoulderBlend = smooth(0.02, 0.39, t);
      const elbowBlend = smooth(0.53, 0.80, t);
      const wristBlend = smooth(0.88, 1, t);
      for (let sideIndex = 0; sideIndex < sides; sideIndex++) {
        const angle = 2 * Math.PI * sideIndex / sides;
        const point = center.clone().addScaledVector(normal, radius * Math.cos(angle))
          .addScaledVector(binormal, radius * Math.sin(angle));
        positions.push(point.x, point.y, point.z);
        skinIndices.push(0, 1, 2, 3);
        weights.push(1 - shoulderBlend, shoulderBlend * (1 - elbowBlend),
          shoulderBlend * elbowBlend * (1 - wristBlend), shoulderBlend * elbowBlend * wristBlend);
        if (ring < rings - 1) {
          const a = ring * sides + sideIndex, b = ring * sides + (sideIndex + 1) % sides;
          indices.push(a, b, a + sides, b, b + sides, a + sides);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    geometry.computeVertexNormals();
    const sleeve = new THREE.SkinnedMesh(geometry, sleeveMaterial);
    sleeve.name = `outfit-continuous-sleeve-${side}`;
    sleeve.castShadow = sleeve.receiveShadow = true;
    torso.add(sleeve);
    sleeve.updateWorldMatrix(true, false);
    sleeve.bind(new THREE.Skeleton([torso, upper, lower, palm]), sleeve.matrixWorld);
    sleeve.frustumCulled = false;
  }

  // Hide the angular base shirt under one continuously tapered lathe shell.
  if (torso) {
    const originalShirt = material('Shirt');
    if (originalShirt) originalShirt.visible = false;
    const shirtProfile = [
      [0,-0.68],[0.43,-0.68],[0.49,-0.65],[0.50,-0.60],[0.49,-0.35],
      [0.48,-0.12],[0.49,0.16],[0.52,0.48],[0.51,0.62],[0.46,0.73],
      [0.33,0.82],[0,0.88]
    ].map(([radius,y]) => new THREE.Vector2(radius,y));
    const shirt = add(torso, new THREE.LatheGeometry(shirtProfile, 24), sleeveMaterial, 'smooth-shirt-torso');
    if (shirt) { shirt.scale.z = 0.72; shirt.position.set(0, 0, 0.035); }
    const originalPants = material('Pants');
    if (originalPants) originalPants.visible = false;
    const pelvis = add(torso, new THREE.SphereGeometry(1, 24, 16), trouserMaterial, 'round-trouser-pelvis');
    if (pelvis) { pelvis.scale.set(0.51, 0.33, 0.36); pelvis.position.set(0, -0.74, 0.035); }
    const buttonMaterial = new THREE.MeshStandardMaterial({ color: 0x667276, roughness: 0.74 });
    const radiusAt = (y) => {
      for (let i = 1; i < shirtProfile.length; i += 1) {
        const a = shirtProfile[i - 1], b = shirtProfile[i];
        if (y >= a.y && y <= b.y) return a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y);
      }
      return 0;
    };
    [-0.48, -0.23, 0.02, 0.27, 0.52].forEach((y, index) => {
      const button = add(torso, new THREE.SphereGeometry(0.019, 10, 8), buttonMaterial, `shirt-button-${index}`);
      if (button) button.position.set(0, y, 0.035 + radiusAt(y) * 0.72 + 0.008);
    });
  }

  // Capsule trouser legs and soft knees conceal the angular base mesh.
  for (const side of ['l', 'r']) {
    const upper = bone(new RegExp(`^upperleg${side}$`, 'i'));
    const lower = bone(new RegExp(`^lowerleg${side}$`, 'i'));
    const foot = bone(new RegExp(`^foot${side}$`, 'i'));
    if (upper && lower) {
      upper.updateMatrixWorld(true); lower.updateMatrixWorld(true);
      const knee = upper.worldToLocal(lower.getWorldPosition(new THREE.Vector3()));
      addCapsule(upper, new THREE.Vector3(0, 0, 0), knee, 0.205, trouserMaterial, `upper-trouser-${side}`);
      const kneecap = add(lower, new THREE.SphereGeometry(0.202, 20, 16), trouserMaterial, `round-knee-${side}`);
      if (kneecap) kneecap.position.set(0, 0, 0);
      if (foot) {
        lower.updateMatrixWorld(true); foot.updateMatrixWorld(true);
        const ankle = lower.worldToLocal(foot.getWorldPosition(new THREE.Vector3()));
        addCapsule(lower, new THREE.Vector3(0, 0, 0), ankle, 0.17, trouserMaterial, `lower-trouser-${side}`, 0.17 * 0.55, 0);
      }
    }
    if (foot) {
      const sneaker = add(foot, new THREE.SphereGeometry(1, 36, 28), shoeMaterial, `round-sneaker-${side}`);
      if (sneaker) { sneaker.scale.set(0.17, 0.34, 0.13); sneaker.position.set(-0.015, 0.25, 0.015); }
      const sole = add(foot, new THREE.SphereGeometry(1, 32, 20), soleMaterial, `sneaker-sole-${side}`);
      if (sole) { sole.scale.set(0.176, 0.34, 0.045); sole.position.set(-0.015, 0.25, -0.07); }
    }
  }

  // Recolor the real GLB skin surface from its skinning weights, so trousers
  // and shoes follow the animated legs without covering the feet with tubes.
  const trouserColor = new THREE.Color(0x74797c);
  const shirtColor = new THREE.Color(0xe0e4e2);
  const shoeColor = new THREE.Color(0x262727);
  const white = new THREE.Color(0xffffff);
  const skinColor = material('Skin')?.color.clone() ?? white;
  const recoloredGeometry = new Set();
  normalized.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const surfaces = Array.isArray(node.material) ? node.material : [node.material];
    if (!surfaces.some((surface) => surface?.name === 'Skin')) return;

    // Remove the underlying upper/lower arm triangles so the animated skin
    // cannot cut through the replacement sleeves. Keep the hands and torso.
    const source = node.geometry;
    const sourceIndex = source.getIndex();
    if (sourceIndex && node.skeleton) {
      const covered = new Set();
      node.skeleton.bones.forEach((joint, i) => {
        if (/^(?:upperarm|lowerarm)[._]?[lr]$/i.test(joint.name)) covered.add(i);
      });
      const si = source.getAttribute('skinIndex'), sw = source.getAttribute('skinWeight');
      if (covered.size && si && sw) {
        const coverage = (v) => {
          let value = 0;
          for (let k = 0; k < si.itemSize; k++) {
            const get = [si.getX, si.getY, si.getZ, si.getW][k];
            if (covered.has(get.call(si, v))) value += [sw.getX, sw.getY, sw.getZ, sw.getW][k].call(sw, v);
          }
          return value;
        };
        const geometry = source.clone(), kept = [], groups = [];
        const ranges = source.groups.length ? source.groups : [{ start: 0, count: sourceIndex.count, materialIndex: 0 }];
        for (const group of ranges) {
          const start = kept.length;
          for (let i = group.start; i + 2 < group.start + group.count; i += 3) {
            const a = sourceIndex.getX(i), b = sourceIndex.getX(i + 1), c = sourceIndex.getX(i + 2);
            if ((coverage(a) + coverage(b) + coverage(c)) / 3 < 0.55) kept.push(a, b, c);
          }
          groups.push({ start, count: kept.length - start, materialIndex: group.materialIndex });
        }
        geometry.setIndex(kept);
        geometry.clearGroups();
        if (source.groups.length) groups.forEach(g => geometry.addGroup(g.start, g.count, g.materialIndex));
        node.geometry = geometry;
      }
    }
    const geometry = node.geometry;
    const skinIndex = geometry.getAttribute('skinIndex');
    const skinWeight = geometry.getAttribute('skinWeight');
    if (!skinIndex || !skinWeight || recoloredGeometry.has(geometry)) return;
    recoloredGeometry.add(geometry);

    const legBones = new Set();
    const footBones = new Set();
    const armBones = new Set();
    node.skeleton.bones.forEach((joint, index) => {
      if (/^(?:upperleg|lowerleg)[._]?[lr]$/i.test(joint.name)) legBones.add(index);
      else if (/^foot[._]?[lr]$/i.test(joint.name)) footBones.add(index);
      else if (/^(?:upperarm|lowerarm|shoulder)[._]?[lr]$/i.test(joint.name)) armBones.add(index);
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
      let armWeight = 0;
      for (let slot = 0; slot < skinIndex.itemSize; slot += 1) {
        const component = [skinIndex.getX, skinIndex.getY, skinIndex.getZ, skinIndex.getW][slot];
        const joint = component.call(skinIndex, vertex);
        const weight = component.call(skinWeight, vertex);
        if (legBones.has(joint)) legWeight += weight;
        else if (footBones.has(joint)) footWeight += weight;
        else if (armBones.has(joint)) armWeight += weight;
      }
      if (legWeight <= 0 && footWeight <= 0 && armWeight <= 0) {
        colorArray[vertex * 3] *= skinColor.r;
        colorArray[vertex * 3 + 1] *= skinColor.g;
        colorArray[vertex * 3 + 2] *= skinColor.b;
        continue;
      }
      const color = footWeight > 0 ? shoeColor : legWeight > 0 ? trouserColor : shirtColor;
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
  const soleColor = new THREE.Color(0xb8b6ad);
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

  // Cover the complete original face (including beard/stubble) with a soft,
  // oversized face shell. New features share the animated Head bone.
  const head = bone(/^head$/i);
  if (head) {
    const originalEyes = material('Eyes');
    if (originalEyes) originalEyes.visible = false;
    const face = add(head, new THREE.SphereGeometry(0.43, 40, 32), faceMaterial, 'cute-face');
    if (face) { face.scale.set(1.03, 1.32, 0.96); face.position.set(0, 0.10, 0.045); }
    const addEye = (x) => {
      const eye = add(head, new THREE.SphereGeometry(0.045, 20, 16), eyeMaterial, 'cute-eye');
      if (eye) { eye.scale.set(0.84, 1.28, 0.55); eye.position.set(x, 0.165, 0.425); }
      const glint = add(head, new THREE.SphereGeometry(0.013, 12, 10), glintMaterial, 'eye-glint');
      if (glint) glint.position.set(x - 0.012, 0.185, 0.447);
    };
    addEye(-0.145); addEye(0.145);
    for (const x of [-0.235, 0.235]) {
      const cheek = add(head, new THREE.SphereGeometry(0.075, 20, 14), cheekMaterial, 'rosy-cheek');
      if (cheek) { cheek.scale.set(1.25, 0.68, 0.28); cheek.position.set(x, 0.005, 0.392); }
    }
    const smileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.105, -0.015, 0.424), new THREE.Vector3(-0.055, -0.06, 0.438),
      new THREE.Vector3(0, -0.07, 0.44), new THREE.Vector3(0.055, -0.06, 0.438),
      new THREE.Vector3(0.105, -0.015, 0.424)
    ]);
    add(head, new THREE.TubeGeometry(smileCurve, 20, 0.012, 8, false), smileMaterial, 'curved-smile');
    const crown = add(head, new THREE.SphereGeometry(0.38, 32, 24, 0, Math.PI * 2, 0, Math.PI / 2), hairMaterial, 'dark-hair-cap');
    if (crown) { crown.scale.set(1.19, 1.1, 1.18); crown.position.set(0, 0.31, -0.005); }
    const fringe = add(head, new THREE.SphereGeometry(0.22, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), hairMaterial, 'hair-fringe');
    if (fringe) { fringe.scale.set(1.5, 0.48, 0.42); fringe.position.set(0, 0.27, 0.31); }
    const capCrown = add(head, new THREE.SphereGeometry(0.39, 40, 28, 0, Math.PI * 2, 0, Math.PI / 2), capMaterial, 'white-baseball-cap');
    if (capCrown) { capCrown.scale.set(1.12, 0.82, 1.16); capCrown.position.set(0, 0.43, -0.015); }
    const visor = add(head, new THREE.SphereGeometry(1, 32, 20), visorMaterial, 'white-cap-visor');
    if (visor) { visor.scale.set(0.36, 0.045, 0.29); visor.position.set(0, 0.40, 0.255); }
  }
}
