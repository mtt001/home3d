// Low-detail context model for the building below apartment 4C.
// Plan coordinates are centimetres from the building's northwest corner.
export function buildLowerFloors(THREE, scene, cx, cy) {
  const root = new THREE.Group();
  root.name = '4C lower floors';
  scene.add(root);

  const makeMat = color => new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false });
  const brick = makeMat('#b38c72');
  const slabMat = makeMat('#c9aa8c');
  const glass = makeMat('#879eaa');
  const trim = makeMat('#392d2a');
  const stairMat = makeMat('#997c80');
  const latticeMat = makeMat('#70584d');
  const boxes = new Map();
  const add = (w, h, d, mat, x, y, z, rz = 0) => {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const list = boxes.get(mat) || [];
    list.push([w, h, d, x - cx, y, z - cy, rz]); boxes.set(mat, list);
  };
  const wallX = (x1, x2, z, y, h, t = 16, mat = brick) => add(x2 - x1, h, t, mat, (x1 + x2) / 2, y + h / 2, z);
  const wallZ = (x, z1, z2, y, h, t = 16, mat = brick) => add(t, h, z2 - z1, mat, x, y + h / 2, (z1 + z2) / 2);
  const slab = (x1, x2, z1, z2, y, thickness = 14, mat = slabMat) => add(x2 - x1, thickness, z2 - z1, mat, (x1 + x2) / 2, y - thickness / 2, (z1 + z2) / 2);
  const bandX = (x1, x2, z, y, depth = 26, height = 22) => add(x2 - x1, height, depth, slabMat, (x1 + x2) / 2, y, z);
  const bandZ = (x, z1, z2, y, depth = 26, height = 22) => add(depth, height, z2 - z1, slabMat, x, y, (z1 + z2) / 2);
  // Deep-set glazing, masonry surround, sill, head and frame all remain box instances.
  const windowSouth = (x, y, z, w, h, balcony = false) => {
    add(w, h, 7, glass, x, y, z + 9);
    add(10, h + 24, 24, trim, x - w / 2 - 5, y, z + 14);
    add(10, h + 24, 24, trim, x + w / 2 + 5, y, z + 14);
    add(w + 30, 12, 34, trim, x, y - h / 2 - 3, z + 16);
    add(w + 30, 15, 34, slabMat, x, y + h / 2 + 7, z + 13);
    add(8, h, 12, trim, x, y, z + 20);
    if (balcony) {
      add(w + 72, 12, 110, slabMat, x, y - h / 2 - 18, z + 68);
      // Substantial balcony cheeks and a low solid parapet replace the repeated open rail.
      add(14, 90, 102, slabMat, x - w / 2 - 26, y - h / 2 + 26, z + 68);
      add(14, 90, 102, slabMat, x + w / 2 + 26, y - h / 2 + 26, z + 68);
      add(w - 10, 72, 12, slabMat, x, y - h / 2 + 12, z + 116);
    }
  };
  const windowNorth = (x, y, z, w, h) => {
    add(w, h, 7, glass, x, y, z - 9);
    add(10, h + 24, 24, trim, x - w / 2 - 5, y, z - 14);
    add(10, h + 24, 24, trim, x + w / 2 + 5, y, z - 14);
    add(w + 30, 12, 34, trim, x, y - h / 2 - 3, z - 16);
    add(w + 30, 15, 34, slabMat, x, y + h / 2 + 7, z - 13);
    add(8, h, 12, trim, x, y, z - 20);
  };
  const windowSide = (x, y, z, w, h) => {
    add(7, h, w, glass, x + (x < 100 ? -9 : 9), y, z);
    add(24, h + 24, 10, trim, x + (x < 100 ? -14 : 14), y, z - w / 2 - 5);
    add(24, h + 24, 10, trim, x + (x < 100 ? -14 : 14), y, z + w / 2 + 5);
    add(34, 12, w + 30, trim, x + (x < 100 ? -16 : 16), y - h / 2 - 3, z);
    add(34, 15, w + 30, slabMat, x + (x < 100 ? -13 : 13), y + h / 2 + 7, z);
    add(12, h, 8, trim, x + (x < 100 ? -20 : 20), y, z);
  };

  // Survey elevations: 1F -1020, 2F -600, 3F -300; 4C datum is 0.
  const floorY = [-1020, -600, -300];
  const floorHeights = [420, 300, 299.8];
  const footprints = [
    [[0, 2536, 0, 1714], [945, 1339, -340, 0]],
    [[0, 2536, 0, 1714], [945, 1339, -210, 0]],
    [[0, 2500, 0, 1714], [945, 1339, -100, 0]],
  ];
  for (let level = 0; level < 3; level++) {
    const y = floorY[level], h = floorHeights[level], top = y + h;
    const [body] = footprints[level];
    const [x1, x2, z1, z2] = body;
    if (level === 0) {
      wallX(x1, 945, z1, y, h); wallX(1339, x2, z1, y, h);
    } else wallX(x1, x2, z1, y, h);
    wallZ(x1, z1, z2, y, h); wallZ(x2, z1, z2, y, h);

    if (level === 0) {
      // Four ground-floor shopfronts retain their surveyed x coordinates and bay widths.
      const divisions = [0, 668, 1291, 1971, 2536];
      for (let i = 0; i < 4; i++) {
        const a = divisions[i], b = divisions[i + 1], mid = (a + b) / 2;
        const doorW = i === 1 || i === 2 ? 150 : 130;
        const doorA = mid - doorW / 2, doorB = mid + doorW / 2;
        wallX(a, doorA, z2, y, h); wallX(doorB, b, z2, y, h);
        add(doorW - 8, 220, 5, glass, mid, y + 110, z2 + 12);
        add(doorW + 20, 8, 22, slabMat, mid, y + 224, z2 + 12);
        const displayW = Math.min(190, (b - a - doorW - 38) / 2);
        for (const side of [-1, 1]) {
          const c = mid + side * (doorW / 2 + displayW / 2 + 12);
          add(displayW, 175, 5, glass, c, y + 125, z2 + 12);
          add(5, 182, 18, trim, c, y + 125, z2 + 18);
        }
        add(b - a - 20, 16, 138, slabMat, mid, y + 290, z2 + 62);
        for (const px of [a + 12, b - 12]) add(22, 290, 24, slabMat, px, y + 145, z2 + 8);
      }
      // Recessed north lobby and central stair tower keep the original footprint/entry.
      wallX(945, 1030, -340, y, h); wallX(1170, 1339, -340, y, h);
      wallZ(945, -340, 0, y, h); wallZ(1339, -340, 0, y, h);
      add(132, 220, 5, glass, 1100, y + 110, -350);
      add(140, 8, 20, slabMat, 1100, y + 224, -350);
      add(155, 245, 150, stairMat, 1220, y + 122, 400);
      for (let n = 0; n < 10; n++) {
        add(118, 8, 16, latticeMat, 1160 + n * 5, y + 12 + n * 15, 70 + n * 8);
        add(118, 8, 16, latticeMat, 1280 - n * 5, y + 162 - n * 15, 150 - n * 8);
      }
      add(300, 12, 120, slabMat, 1220, y + 160, 300);
      for (const [a, b, z] of [[0,945,0],[1339,2536,0],[0,2536,1714]]) wallX(a,b,z,-1065,45,18,slabMat);
      wallZ(0,0,1714,-1065,45,18,slabMat); wallZ(2536,0,1714,-1065,45,18,slabMat);
      for (let n=0;n<3;n++) add(190,15,48,slabMat,1100,-1057.5+n*15,-330+n*48);
      for (const zz of [430, 770, 1120, 1460]) {
        windowSide(-8, y + 135, zz, 150, 145);
        // Sparse exterior service runs, clips and two security grilles.
        add(18, h - 40, 18, latticeMat, 35, y + h / 2, zz + 120);
        add(9, 145, 190, latticeMat, 5, y + 135, zz);
      }
      // Small, selective window air conditioners on street-facing shop piers.
      for (const x of [335, 1000, 1770, 2260]) {
        add(96, 48, 42, slabMat, x, y + 350, 1726);
        add(72, 7, 4, trim, x, y + 350, 1748);
      }
    } else {
      // North and south elevations: framed openings, deep sills and restrained balconies.
      wallX(x1, x2, z2, y, h);
      const southXs = level === 1 ? [210, 560, 900, 1280, 1660, 2050, 2350] : [210, 560, 900, 1280, 1660, 2050, 2320];
      for (const x of southXs) windowSouth(x, y + h * 0.53, z2, level === 1 ? 190 : 205, 164, [560,1280,2050].includes(x));
      wallX(x1, x2, z1, y, h);
      for (const x of [180, 500, 820, 1510, 1810, 2110, 2390]) windowNorth(x, y + h * 0.53, z1, 148, 154);
      // West/east elevations have smaller paired casements, with occasional metal grilles.
      for (const x of [x1, x2]) for (const zz of [300, 700, 1110, 1510]) {
        windowSide(x, y + h * 0.53, zz, 142, 154);
      }
      // A few compact AC units and external conduits keep the older street character.
      for (const x of [x1, x2]) {
        const face = x < 100 ? -20 : 20;
        add(68, 38, 54, slabMat, x + face, y + h * 0.78, 700 + level * 90);
        add(12, h - 70, 12, latticeMat, x + face * 1.5, y + h / 2, 240);
        for (const zz of [430, 1120]) add(8, 6, 28, latticeMat, x + face * 1.5, y + h * 0.3, zz);
      }
    }

    // The north lobby/stair stack, aligned to x=1142 centre and 394 cm width.
    const towerLeft = 945, towerRight = 1339;
    if (level > 0) {
      wallX(towerLeft, towerRight, -340, y, h, 20, stairMat);
      wallZ(towerLeft, -340, 0, y, h, 20, stairMat);
      wallZ(towerRight, -340, 0, y, h, 20, stairMat);
      // Vertical stair windows and heavy side piers.
      for (const yy of [y + 62, y + 168, y + 274]) {
        add(94, 68, 8, glass, 1142, yy, -354);
        add(10, 82, 18, trim, 1090, yy, -360); add(10, 82, 18, trim, 1194, yy, -360);
        add(104, 9, 20, slabMat, 1142, yy + 39, -358);
      }
      add(42, h + 26, 26, slabMat, 965, y + h/2, -354);
      add(42, h + 26, 26, slabMat, 1319, y + h/2, -354);
    }
    if (level === 0) {
      // Pitched entrance pediment centered on the ground-floor lobby door.
      add(230, 18, 24, slabMat, 1084, y + h - 14, -372, -0.34);
      add(230, 18, 24, slabMat, 1200, y + h - 14, -372, 0.34);
      add(18, 72, 24, stairMat, 1142, y + h - 40, -372);
    }
    // Continuous cream horizontal string courses across the lower facade.
    bandX(x1, x2, z2 + 5, top - 16, 34, 24);
    bandX(x1, x2, z1 - 5, top - 16, 34, 24);
    bandZ(x1 - 5, z1, z2, top - 16, 34, 24);
    bandZ(x2 + 5, z1, z2, top - 16, 34, 24);
    // Floor plates and restrained south balcony projections.
    if (level > 0) slab(x1, x2, z2, z2 + 138, top, 10, slabMat);
    slab(x1, x2, z1, z2, top, 14, slabMat);
  }

  // North-west courtyard street: planted green awning with folded valance and brackets.
  const awningGreen = makeMat('#536f58');
  add(330, 16, 190, awningGreen, 770, -994, -92);
  add(330, 38, 18, awningGreen, 770, -1020, -188);
  for (const x of [625, 915]) {
    add(12, 86, 12, latticeMat, x, -1048, -88);
    add(12, 8, 120, slabMat, x, -1088, -126);
  }
  // Courtyard lattice panels and narrow metal service pipes.
  for (const x of [40, 250, 2280, 2470]) {
    add(10, 180, 150, latticeMat, x, -910, -6);
    for (let yy = -990; yy < -825; yy += 28) add(12, 4, 158, latticeMat, x, yy, -6);
    add(10, 370, 10, latticeMat, x + 22, -820, -18);
  }

  // Batch all repeated box details by material to keep draw calls low.
  for (const [material, parts] of boxes) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, parts.length);
    const dummy = new THREE.Object3D();
    parts.forEach(([w, h, d, x, y, z, rz], i) => {
      dummy.position.set(x, y, z); dummy.rotation.set(0, 0, rz || 0); dummy.scale.set(w, h, d); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.renderOrder = material === glass ? 2 : 1;
    root.add(mesh);
  }
  const materials = [brick, slabMat, glass, trim, stairMat, latticeMat, awningGreen];
  let transparentState = true;
  let exteriorOverride = false;
  const applyMaterialState = () => {
    const transparent = transparentState && !exteriorOverride;
    for (const material of materials) {
      material.transparent = transparent;
      material.opacity = transparent ? 0.4 : 1;
      material.depthWrite = !transparent;
      material.needsUpdate = true;
    }
  };
  root.userData.setTransparent = enabled => { transparentState = !!enabled; applyMaterialState(); };
  root.userData.setExterior = on => { exteriorOverride = !!on; applyMaterialState(); };
  return root;
}
