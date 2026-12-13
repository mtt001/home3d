// Simplified 4C building directly below the apartment, in the shared cm-scale plan.
export function buildLowerFloors(THREE, scene, cx, cy) {
  const root = new THREE.Group();
  root.name = '4C lower floors';
  scene.add(root); // Independent of openRoot and the wall-height controls.

  const concrete = new THREE.MeshLambertMaterial({ color: '#d9dcde', transparent: true, opacity: 0.4, depthWrite: false });
  const slabMat = new THREE.MeshLambertMaterial({ color: '#c7cbce', transparent: true, opacity: 0.4, depthWrite: false });
  const glass = new THREE.MeshLambertMaterial({ color: '#a9c3cc', transparent: true, opacity: 0.4, depthWrite: false });
  const frame = new THREE.MeshLambertMaterial({ color: '#858d91', transparent: true, opacity: 0.4, depthWrite: false });
  const width = 945, depth = 683, floorY = -990, floorHeight = 330, slab = 14;
  const x0 = -cx, z0 = -cy;
  const facadeFrames = [];
  const boxBatches = new Map();
  const addBox = (w, h, d, material, x, y, z, target = root) => {
    const batch = boxBatches.get(material) || [];
    batch.push([w, h, d, x, y, z]); boxBatches.set(material, batch);
    return null;
  };
  // Each level is a shallow shell with evenly spaced low-detail windows. Shared
  // materials and InstancedMesh keep the repeated frame members inexpensive.
  for (let level = 0; level < 3; level++) {
    const levelBase = floorY + level * floorHeight;
    const levelTop = levelBase + floorHeight - (level === 2 ? 0.1 : 0);
    const bottom = levelBase;
    const top = levelTop - slab;
    const windowW = 112, windowH = 190, sill = bottom + 58;
    const head = sill + windowH;
    const columns = 7, sideColumns = 5;
    const xs = Array.from({ length: columns }, (_, i) => x0 + 72 + i * ((width - 144) / (columns - 1)));
    const zs = Array.from({ length: sideColumns }, (_, i) => z0 + 70 + i * ((depth - 140) / (sideColumns - 1)));
    const face = (centers, length, z, alongX) => {
      // Solid spandrels above and below the glazing, plus narrow piers between bays.
      addBox(alongX ? length : 16, sill - bottom, alongX ? 16 : length, concrete,
        alongX ? x0 + width / 2 : x0, (bottom + sill) / 2, z);
      addBox(alongX ? length : 16, top - head, alongX ? 16 : length, concrete,
        alongX ? x0 + width / 2 : x0, (head + top) / 2, z);
      const positions = [];
      let previous = alongX ? x0 : z0;
      for (const c of centers) {
        const start = c - windowW / 2;
        if (start > previous) positions.push([previous, start]);
        previous = c + windowW / 2;
      }
      if (previous < (alongX ? x0 + width : z0 + depth)) positions.push([previous, alongX ? x0 + width : z0 + depth]);
      for (const [a, b] of positions) addBox(alongX ? b - a : 16, head - sill, alongX ? 16 : b - a,
        concrete, alongX ? (a + b) / 2 : x0, (sill + head) / 2, z);
      for (const c of centers) {
        addBox(alongX ? windowW - 2 : 2, windowH - 4, alongX ? 2 : windowW - 2,
          glass, alongX ? c : x0, sill + windowH / 2, alongX ? z : c);
        facadeFrames.push({ c, z, alongX, sill, head });
      }
    };
    face(xs, width, z0, true);
    face(xs, width, z0 + depth, true);
    // Side walls use the same window rhythm rotated into the plan depth axis.
    for (const sideX of [x0, x0 + width]) {
      addBox(16, sill - bottom, depth, concrete, sideX, (bottom + sill) / 2, z0 + depth / 2);
      addBox(16, top - head, depth, concrete, sideX, (head + top) / 2, z0 + depth / 2);
      let cursor = z0;
      for (const c of zs) {
        const a = c - windowW / 2;
        if (a > cursor) addBox(16, head - sill, a - cursor, concrete, sideX, (sill + head) / 2, (cursor + a) / 2);
        addBox(2, windowH - 4, windowW - 2, glass, sideX, sill + windowH / 2, c);
        facadeFrames.push({ c, z: sideX, alongX: false, sill, head });
        cursor = c + windowW / 2;
      }
      if (cursor < z0 + depth) addBox(16, head - sill, z0 + depth - cursor, concrete, sideX, (sill + head) / 2, (cursor + z0 + depth) / 2);
    }
    // Per-floor slab lines (including the roof underside at y=0).
    addBox(width + 18, slab, depth + 18, slabMat, x0 + width / 2, levelTop - slab / 2, z0 + depth / 2);
  }

  // Window frames are instanced by orientation and shared across all storeys.
  for (const alongX of [true, false]) {
    const items = facadeFrames.filter(item => item.alongX === alongX);
    if (!items.length) continue;
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const instanced = new THREE.InstancedMesh(geometry, frame, items.length * 4);
    const dummy = new THREE.Object3D(); let i = 0;
    for (const item of items) {
      const { c, z, sill, head } = item;
      const placements = alongX
        ? [[c, sill, z, 116, 3, 3], [c, head, z, 116, 3, 3], [c - 54, (sill + head) / 2, z, 3, head - sill, 3], [c + 54, (sill + head) / 2, z, 3, head - sill, 3]]
        : [[z, sill, c, 3, 3, 116], [z, head, c, 3, 3, 116], [z, (sill + head) / 2, c - 54, 3, head - sill, 3], [z, (sill + head) / 2, c + 54, 3, head - sill, 3]];
      for (const [x, y, zz, w, h, d] of placements) {
        dummy.position.set(x, y, zz); dummy.scale.set(w, h, d); dummy.updateMatrix(); instanced.setMatrixAt(i++, dummy.matrix);
      }
    }
    instanced.instanceMatrix.needsUpdate = true; instanced.renderOrder = 2; root.add(instanced);
  }

  // Fill the observed 70.3 cm seam at the garden-side ground edge (plan y=0).
  // The shallow plinth sits at the garden datum and reaches the facade at plan y=0.
  addBox(width, 16, 70.3, new THREE.MeshLambertMaterial({ color: '#d0d3d4' }),
    x0 + width / 2, floorY - 8, z0 - 35.15);

  for (const [material, boxes] of boxBatches) {
    const instanced = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, boxes.length);
    const dummy = new THREE.Object3D();
    boxes.forEach(([w, h, d, x, y, z], i) => {
      dummy.position.set(x, y, z); dummy.scale.set(w, h, d); dummy.updateMatrix(); instanced.setMatrixAt(i, dummy.matrix);
    });
    instanced.instanceMatrix.needsUpdate = true; instanced.renderOrder = material === concrete || material === slabMat || material === glass ? 1 : 0;
    root.add(instanced);
  }

  root.userData.setTransparent = enabled => {
    for (const material of [concrete, slabMat, glass, frame]) {
      material.transparent = enabled;
      material.opacity = enabled ? 0.4 : 1;
      material.depthWrite = !enabled;
      material.needsUpdate = true;
    }
  };
  return root;
}
