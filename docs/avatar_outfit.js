/** Recolor the GLB outfit and attach limb-following clothing and a stylized face. */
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
  material('Shirt')?.color.set(0xd9d1bf);
  const skin = material('Skin');
  if (skin) { skin.color.set(0xe3b496); skin.roughness = 0.98; }
  material('Pants')?.color.set(0x74797c);

  const add = (parent, geometry, surface, name) => {
    if (!parent) return null;
    const mesh = new THREE.Mesh(geometry, surface);
    mesh.name = `outfit-${name}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  // A closed tube sampled along t (0..1) with `sides` points per ring; point(t, angle) gives the surface.
  const loft = (rings, sides, point) => {
    const positions = [], indices = [];
    for (let i = 0; i <= rings; i++) for (let j = 0; j < sides; j++) positions.push(...point(i / rings, 2 * Math.PI * j / sides));
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    return geometry;
  };
  // Rounded-box cross-section (superellipse) used by the shoes and hands.
  const squircle = (angle, power = 3) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [Math.sign(c) * Math.abs(c) ** (2 / power), Math.sign(s) * Math.abs(s) ** (2 / power)];
  };
  const rounded = (t, front, back) => Math.sqrt(Math.max(0, Math.min(1, t / front, (1 - t) / back)));
  const sleeveMaterial = new THREE.MeshStandardMaterial({ color: 0xd9d1bf, roughness: 0.88 });
  const trouserMaterial = new THREE.MeshStandardMaterial({ color: 0x74797c, roughness: 0.92 });
  const shoeMaterial = new THREE.MeshStandardMaterial({ color: 0x333638, roughness: 0.76 });
  const soleMaterial = new THREE.MeshStandardMaterial({ color: 0xd4d2c9, roughness: 0.9 });
  const hairMaterial = new THREE.MeshStandardMaterial({ color: 0x342921, roughness: 0.82, vertexColors: true });
  const faceMaterial = new THREE.MeshStandardMaterial({ color: 0xe3b496, roughness: 0.9 });
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x241a15, roughness: 0.3 });
  const glintMaterial = new THREE.MeshBasicMaterial({ color: 0xfff8ee });
  const browMaterial = new THREE.MeshStandardMaterial({ color: 0x33261f, roughness: 0.9 });
  const smileMaterial = new THREE.MeshStandardMaterial({ color: 0x8a4f47, roughness: 0.9 });
  const originalHair = material('Hair');
  if (originalHair) originalHair.visible = false;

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
      const radius = (0.177 - 0.025 * smooth(0.48, 1, t)) *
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
    // A soft shoulder cap on the torso hides the crease where the sleeve root meets the shirt.
    const cap = add(torso, new THREE.SphereGeometry(1, 20, 14), sleeveMaterial, `shoulder-cap-${side}`);
    if (cap) { cap.position.copy(shoulder).addScaledVector(inward, 0.05); cap.position.y -= 0.03; cap.scale.set(.2, .17, .19); }
  }

  // Hide the angular base shirt under one continuously tapered lathe shell.
  if (torso) {
    const originalShirt = material('Shirt');
    if (originalShirt) originalShirt.visible = false;
    const shirtProfile = [
      [0,-0.68],[0.43,-0.68],[0.49,-0.65],[0.50,-0.60],[0.46,-0.35],
      [0.435,-0.12],[0.45,0.16],[0.49,0.48],[0.48,0.60],[0.42,0.70],
      [0.30,0.80],[0,0.88]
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
    // Folded collar points and a small breast pocket sit just above the shirt.
    // Collars are seen from both sides. Pockets and flaps are one-sided and face forward: a
    // back copy lying on the shirt would cast striped self-shadow (acne) onto the pocket.
    const patch = (points, name, color) => {
      const g = new THREE.BufferGeometry();
      const pocket = name !== 'collar';
      const [a, b, c] = points.map(p => new THREE.Vector3(...p));
      const facing = b.clone().sub(a).cross(c.clone().sub(a)).z;
      g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
      g.setIndex(pocket && facing < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
      const mat = sleeveMaterial.clone(); mat.side = pocket ? THREE.FrontSide : THREE.DoubleSide;
      if (color !== undefined) mat.color.set(color);
      return add(torso, g, mat, name);
    };
    for (const sign of [-1, 1]) {
      patch([[sign*.025,.79,.22],[sign*.22,.76,.25],
        [sign*.16,.53,.365],[sign*.045,.65,.34]], 'collar');
    }
    // Two flapped chest pockets, like the owner's hiking shirt.
    patch([[.18,.40,.365],[.36,.40,.285],[.34,.19,.29],[.19,.18,.35]], 'breast-pocket');
    patch([[-.18,.40,.365],[-.19,.18,.35],[-.34,.19,.29],[-.36,.40,.285]], 'breast-pocket-left');
    for (const sign of [-1, 1]) patch([[sign*.17,.43,.376],[sign*.37,.43,.294],[sign*.365,.37,.296],[sign*.175,.37,.374]],
      'pocket-flap', 0xc4bba8);

  }

  // One tapered trouser surface per leg, skinned across the knee.
  for (const side of ['l', 'r']) {
    const joint = (name) => bone(new RegExp(`^${name}[._]?${side}$`, 'i'));
    const upper = joint('upperleg'), lower = joint('lowerleg'), foot = joint('foot');
    if (torso && upper && lower && foot) {
      torso.updateWorldMatrix(true, true);
      const local = (node) => torso.worldToLocal(node.getWorldPosition(new THREE.Vector3()));
      const hip = local(upper), knee = local(lower), ankle = local(foot);
      const upperDirection = knee.clone().sub(hip).normalize();
      const lowerDirection = ankle.clone().sub(knee).normalize();
      const curve = new THREE.CatmullRomCurve3([
        hip.clone().addScaledVector(upperDirection,-.28), hip, knee, ankle,
        ankle.clone().addScaledVector(lowerDirection,.18)
      ]);
      const positions = [], indices = [], si = [], sw = [];
      const sides = 24, rings = 41;
      for (let i = 0; i < rings; i++) {
        const t = i / (rings - 1), center = curve.getPoint(t);
        const endRound = Math.sqrt(Math.max(0, Math.min(1, t/.16, (1-t)/.12)));
        const radius = (.205 * (1 - t) + .135 * t + .012 * Math.sin(Math.PI * t)) * endRound;
        const tangent = curve.getTangent(t).normalize();
        const right = new THREE.Vector3(1, 0, 0).projectOnPlane(tangent).normalize();
        const front = new THREE.Vector3().crossVectors(tangent, right).normalize();
        const u = Math.max(0, Math.min(1, (t - .37) / .26));
        const blend = u*u*(3-2*u);
        for (let j = 0; j < sides; j++) {
          const angle = 2*Math.PI*j/sides;
          const p = center.clone().addScaledVector(right, radius*Math.cos(angle))
            .addScaledVector(front, radius*1.07*Math.sin(angle));
          positions.push(p.x,p.y,p.z); si.push(0,1,0,0); sw.push(1-blend,blend,0,0);
          if (i < rings-1) {
            const a = i*sides+j, b = i*sides+(j+1)%sides;
            indices.push(a,b,a+sides,b,b+sides,a+sides);
          }
        }
      }
      const g = new THREE.BufferGeometry(); g.setIndex(indices);
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si,4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw,4)); g.computeVertexNormals();
      const leg = new THREE.SkinnedMesh(g, trouserMaterial);
      leg.name = `outfit-continuous-trouser-${side}`; torso.add(leg);
      leg.castShadow = leg.receiveShadow = true; leg.updateWorldMatrix(true,false);
      leg.bind(new THREE.Skeleton([upper,lower]), leg.matrixWorld); leg.frustumCulled = false;
    }
    if (foot) {
      // Foot-bone space: +y runs heel to toe, -z is down. A flat outsole with a little toe spring, and a
      // boxy upper that is high at the heel collar (under the trouser hem) and low over a rounded toe.
      const heel = -.10, toe = .60, span = toe - heel;
      const footWidth = t => .118 + .062 * Math.sin(Math.PI * Math.min(1, t / .72)) ** .7 - .02 * Math.max(0, (t - .8) / .2);
      const spring = t => .032 * Math.max(0, (t - .78) / .22) ** 2;
      const sneaker = add(foot, loft(30, 22, (t, a) => {
        const [u, v] = squircle(a, 3.2), e = rounded(t, .06, .14);
        const bottom = -.075 + spring(t), top = .145 - .105 * Math.min(1, Math.max(0, (t - .3) / .7)) ** .85;
        const mid = (top + bottom) / 2, half = (top - bottom) / 2;
        return [-.015 + footWidth(t) * .93 * e * u, heel + .005 + (span - .01) * t, mid + half * (v < 0 ? v : v * e)];
      }), shoeMaterial, `round-sneaker-${side}`);
      const sole = add(foot, loft(30, 22, (t, a) => {
        const [u, v] = squircle(a, 4), e = rounded(t, .05, .1);
        return [-.015 + footWidth(t) * e * u, heel + span * t, -.092 + spring(t) * 1.15 + .024 * v * Math.max(e, .4)];
      }), soleMaterial, `sneaker-sole-${side}`);
    }
    const palm = joint('palm');
    if (palm) {
      // Mitten: narrow wrist, broad flat palm, rounded finger block; thumb on the side.
      const mitten = (t, a) => {
        const [u, v] = squircle(a, 2.6), e = rounded(t, .1, .22);
        const width = (.075 + .045 * Math.sin(Math.PI * Math.min(1, t / .62))) * e;
        const thick = (.058 + .014 * Math.sin(Math.PI * t)) * e;
        return [width * u, -.04 + .45 * t, thick * v - .012 * t * t];
      };
      // With a MiddleHand joint the finger block hangs from it, so a grip (owner_play.js)
      // can curl the fingers round a ball; a knuckle roll covers the seam when it bends.
      const middle = palm.children.find((b) => b.isBone && /^middlehand/i.test(b.name));
      const split = middle ? Math.min(.8, Math.max(.3, (middle.position.y + .04) / .45)) : 1;
      add(palm, loft(Math.round(22 * split), 18, (t, a) => mitten(t * split, a)), faceMaterial, `smooth-hand-${side}`);
      const thumb = add(palm, new THREE.SphereGeometry(1, 16, 12), faceMaterial, `thumb-${side}`);
      if (thumb) { const sign = side === 'l' ? 1 : -1;
        thumb.scale.set(.04,.115,.042); thumb.position.set(sign*.1,.14,.012); thumb.rotation.z = -sign*.42; }
      if (middle) {
        const fingers = add(palm, loft(Math.round(22 * (1 - split)) + 2, 18, (t, a) => mitten(split + t * (1 - split), a)), faceMaterial, `hand-fingers-${side}`);
        const knuckle = add(palm, new THREE.SphereGeometry(1, 16, 10), faceMaterial, `hand-knuckle-${side}`);
        const [, y] = mitten(split, 0);
        knuckle.scale.set(.112, .04, .064); knuckle.position.set(0, y, -.012 * split * split);
        palm.updateWorldMatrix(true, true);
        middle.attach(fingers);
        const thumbBone = [...palm.children, ...middle.children].find((b) => b.isBone && /^thumb1/i.test(b.name));
        if (thumbBone) thumbBone.attach(thumb);
      }
    }
  }

  // Recolor the real GLB skin surface from its skinning weights, so trousers
  // and shoes follow the animated legs without covering the feet with tubes.
  const trouserColor = new THREE.Color(0x74797c);
  const shirtColor = new THREE.Color(0xd9d1bf);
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
        if (/^(?:upperarm|lowerarm|palm|middlehand|fingers|thumb[12]|upperleg|lowerleg)[._]?[lr]$/i.test(joint.name)) covered.add(i);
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

  // Sculpt a gently tapered face and a swept, asymmetric scalp surface.
  const head = bone(/^head$/i);
  if (head) {
    const originalEyes = material('Eyes'); if (originalEyes) originalEyes.visible = false;
    const taper = (y) => 1 - .13 * Math.max(0, -y);   // broad cheeks and jaw, as in the photos
    const faceGeometry = new THREE.SphereGeometry(1, 48, 36);
    const fp = faceGeometry.getAttribute('position');
    for (let i=0;i<fp.count;i++) fp.setX(i, fp.getX(i)*taper(fp.getY(i)));
    faceGeometry.computeVertexNormals();
    const face = add(head, faceGeometry, faceMaterial, 'oval-face');
    face.scale.set(.443,.568,.413); face.position.set(0,.10,.045);
    const surface = (x,y) => {
      const v=(y-.10)/.568;
      return .045+.413*Math.sqrt(Math.max(0,1-v*v-(x/(.443*taper(v)))**2));
    };
    const stroke = (points, radius, mat, name) => {
      const curve = new THREE.CatmullRomCurve3(points.map(([x,y]) =>
        new THREE.Vector3(x,y,surface(x,y)+.006)));
      add(head,new THREE.TubeGeometry(curve,24,radius,10,false),mat,name);
    };
    for (const sign of [-1,1]) {
      const x=sign*.145, y=.16;
      const eye=add(head,new THREE.SphereGeometry(1,28,18),eyeMaterial,'almond-eye');
      // Readable at follow distance: a little taller, with a clear catch-light.
      eye.scale.set(.064,.036,.02); eye.position.set(x,y,surface(x,y)+.006);
      eye.rotation.y=sign*.25;
      const glint=add(head,new THREE.SphereGeometry(.0105,12,8),glintMaterial,'eye-glint');
      glint.position.set(x-.016,y+.01,surface(x,y)+.022);
      stroke([[sign*.07,.228],[sign*.14,.252],[sign*.21,.243]],.0125,browMaterial,'brow');
    }
    const nose=add(head,new THREE.SphereGeometry(1,28,20),faceMaterial,'nose');
    nose.scale.set(.048,.083,.055); nose.position.set(0,.073,surface(0,.073));
    stroke([[-.082,-.054],[-.042,-.072],[0,-.077],[.042,-.072],[.082,-.054]],.0105,smileMaterial,'smile');
    const positions=[], colors=[], indices=[], rows=36, cols=96;
    for(let r=0;r<=rows;r++) for(let c=0;c<cols;c++) {
      const az=2*Math.PI*c/cols, front=Math.cos(az);
      const wrapped = Math.atan2(Math.sin(az),Math.cos(az));
      const partNotch = Math.exp(-Math.pow((wrapped-.38)/.16,2));
      const boundary=1.52-.45*front+.075*Math.sin(az)*Math.max(0,front)-.19*partNotch;
      const theta=boundary*r/rows;
      let x=.462*Math.sin(theta)*Math.sin(az);
      let y=.10+.605*Math.cos(theta);
      let z=.045+.444*Math.sin(theta)*Math.cos(az);
      const part=Math.exp(-Math.pow((x-(.14+.12*z))/.022,2))*Math.max(0,(y-.34)/.37);
      y-=.018*part;
      const sheen=.91+.07*Math.cos(az*16+theta*7)-.15*part;
      // Short back and sides: the hair thins toward its edge, showing grey at the temples and nape.
      const fade=Math.max(0,Math.min(1,(r/rows-.7)/.3))**1.5*(1-.6*Math.max(0,front));
      positions.push(x,y,z); colors.push(sheen*(1+.85*fade),sheen*(1+.95*fade),sheen*(1+1.1*fade));
      if(r<rows) {
        const a=r*cols+c,b=r*cols+(c+1)%cols;
        indices.push(a,a+cols,b,b,a+cols,b+cols);
      }
    }
    const g=new THREE.BufferGeometry(); g.setIndex(indices);
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3)); g.computeVertexNormals();
    add(head,g,hairMaterial,'swept-side-part');
    // Tapered curved locks follow the scalp from the off-centre part.
    const lockMats=[0x403127,0x392b23,0x49372b].map(color =>
      new THREE.MeshStandardMaterial({color,roughness:.86,side:THREE.DoubleSide}));
    for (let k=0;k<8;k++) {
      const sign=k<5?-1:1, n=k<5?k:k-5;
      const verts=[], tri=[];
      for(let i=0;i<=20;i++) {
        const t=i/20, az=(.38+n*.19)*(1-t)+sign*(1.12+n*.22)*t;
        const th=(.48+n*.09)*(1-t)+(1.38+n*.075)*t-.16*Math.sin(Math.PI*t);
        for(let j=0;j<3;j++) {
          const a=az+(j-1)*.12*Math.sin(Math.PI*t);
          const h=th+(j-1)*.045*Math.sin(Math.PI*t);
          const lift=.007+(j===1?.009:0)*Math.sin(Math.PI*t);
          verts.push((.462+lift)*Math.sin(h)*Math.sin(a),
            .10+(.605+lift)*Math.cos(h), .045+(.444+lift)*Math.sin(h)*Math.cos(a));
          if(i<20 && j<2) {const q=i*3+j; tri.push(q,q+3,q+1,q+1,q+3,q+4);}
        }
      }
      const lock=new THREE.BufferGeometry(); lock.setIndex(tri);
      lock.setAttribute('position',new THREE.Float32BufferAttribute(verts,3)); lock.computeVertexNormals();
      add(head,lock,lockMats[k%3],'swept-lock-'+k);
    }
    for(const sign of [-1,1]) {
      const ear=add(head,new THREE.SphereGeometry(1,24,18),faceMaterial,'ear');
      ear.scale.set(.065,.10,.064); ear.position.set(sign*.418,.07,.025);
      const burn=add(head,new THREE.SphereGeometry(1,20,16),browMaterial,'sideburn');
      burn.scale.set(.027,.092,.055); burn.position.set(sign*.418,.20,.15);
    }
  }

  // Bake every outfit piece (rigid ones on torso, head, hands and feet, and the skinned
  // sleeves and trousers) into ONE skinned, vertex-coloured mesh. Rigid pieces get weight 1
  // on the bone they used to hang from, so they move exactly as before. Colour and roughness
  // of each source material are baked into vertex attributes (aRough, aGlow for the unlit
  // eye glints); two-sided pieces become front and back copies. userData.parts keeps the
  // name, bone, source colour and ranges of every piece.
  if (torso) {
    const pieces = [];
    normalized.traverse((node) => { if (node.isMesh && node.name.startsWith('outfit-') && node.parent) pieces.push(node); });
    torso.updateWorldMatrix(true, true);
    const toTorso = new THREE.Matrix4().copy(torso.matrixWorld).invert();
    const boneList = [torso], boneSlot = (joint) => {
      let at = boneList.indexOf(joint); if (at < 0) { at = boneList.length; boneList.push(joint); } return at;
    };
    const positions = [], normals = [], colors = [], rough = [], glow = [], skinIndices = [], skinWeights = [], indices = [], parts = [];
    const tint = new THREE.Color();
    const push = (geometry, mesh, lookup, flip) => {
      const source = mesh.material, base = positions.length / 3;
      const p = geometry.attributes.position, n = geometry.attributes.normal, c = geometry.attributes.color;
      const si = geometry.attributes.skinIndex, sw = geometry.attributes.skinWeight;
      for (let i = 0; i < p.count; i++) {
        positions.push(p.getX(i), p.getY(i), p.getZ(i));
        normals.push(flip ? -n.getX(i) : n.getX(i), flip ? -n.getY(i) : n.getY(i), flip ? -n.getZ(i) : n.getZ(i));
        if (source.vertexColors && c) tint.setRGB(c.getX(i), c.getY(i), c.getZ(i)).multiply(source.color); else tint.copy(source.color);
        colors.push(tint.r, tint.g, tint.b);
        rough.push(source.isMeshBasicMaterial ? 1 : source.roughness);
        glow.push(source.isMeshBasicMaterial ? 1 : 0);
        if (si) {
          const ix = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], wx = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)];
          for (let k = 0; k < 4; k++) { skinIndices.push(wx[k] > 0 ? boneSlot(lookup[ix[k]]) : 0); skinWeights.push(wx[k]); }
        } else {
          skinIndices.push(boneSlot(lookup), 0, 0, 0); skinWeights.push(1, 0, 0, 0);
        }
      }
      const index = geometry.index;
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i) + base, b = index.getX(i + 1) + base, d = index.getX(i + 2) + base;
        if (flip) indices.push(a, d, b); else indices.push(a, b, d);
      }
      return p.count;
    };
    for (const mesh of pieces) {
      const parent = mesh.parent, skinned = mesh.isSkinnedMesh;
      const geometry = mesh.geometry.clone();
      if (!skinned) {
        mesh.updateMatrix(); parent.updateWorldMatrix(true, false);
        geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toTorso, parent.matrixWorld).multiply(mesh.matrix));
      }
      const lookup = skinned ? mesh.skeleton.bones : parent;
      const vertexStart = positions.length / 3, indexStart = indices.length;
      const count = push(geometry, mesh, lookup, false);
      const doubleSided = mesh.material.side === THREE.DoubleSide;
      if (doubleSided) push(geometry, mesh, lookup, true);
      parts.push({
        name: mesh.name, bone: skinned ? 'skinned' : parent.name, skinned, vertexStart, vertexCount: count,
        indexStart, indexCount: indices.length - indexStart, doubleSided,
        color: mesh.material.color.getHex(), roughness: mesh.material.isMeshBasicMaterial ? 1 : mesh.material.roughness,
        unlit: !!mesh.material.isMeshBasicMaterial,
        position: skinned ? null : mesh.position.toArray(), geometryType: mesh.geometry.type
      });
      geometry.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    merged.setAttribute('aRough', new THREE.Float32BufferAttribute(rough, 1));
    merged.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1));
    merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    merged.setIndex(indices);
    const material = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aRough;\nattribute float aGlow;\nvarying float vRough;\nvarying float vGlow;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = aRough; vGlow = aGlow;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vRough;\nvarying float vGlow;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(vRough, 0.04, 1.0);')
        .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb, vGlow);\n#include <opaque_fragment>');
    };
    material.customProgramCacheKey = () => 'home3d-avatar-outfit-baked-v1';
    const outfit = new THREE.SkinnedMesh(merged, material);
    outfit.name = 'outfit-baked';
    outfit.userData.parts = parts;
    outfit.castShadow = outfit.receiveShadow = true;
    for (const mesh of pieces) { mesh.parent.remove(mesh); mesh.geometry.dispose(); }
    torso.add(outfit);
    outfit.updateWorldMatrix(true, false);
    outfit.bind(new THREE.Skeleton(boneList), outfit.matrixWorld);
    // Cull by a generous pose-independent sphere (the bind pose can undersell a swinging arm or leg) so the 39k
    // triangle outfit is skipped when the walker is outside the view; the old unconditional draw never was.
    merged.computeBoundingSphere();
    merged.boundingSphere.radius = merged.boundingSphere.radius * 1.9 + 0.35;
    outfit.frustumCulled = true;
  }
}
