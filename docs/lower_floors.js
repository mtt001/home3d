// Low-detail context model for the building below apartment 4C.
// Plan coordinates are centimetres from the building's northwest corner.
export function buildLowerFloors(THREE, scene, cx, cy) {
  const root = new THREE.Group();
  root.name = '4C lower floors';
  scene.add(root);

  const concrete = new THREE.MeshLambertMaterial({ color: '#d5d8d8', transparent: true, opacity: 0.4, depthWrite: false });
  const slabMat = new THREE.MeshLambertMaterial({ color: '#bfc4c5', transparent: true, opacity: 0.4, depthWrite: false });
  const glass = new THREE.MeshLambertMaterial({ color: '#9dbdc6', transparent: true, opacity: 0.4, depthWrite: false });
  const trim = new THREE.MeshLambertMaterial({ color: '#727c80', transparent: true, opacity: 0.4, depthWrite: false });
  const stairMat = new THREE.MeshLambertMaterial({ color: '#a8adae', transparent: true, opacity: 0.4, depthWrite: false });
  const boxes = new Map();
  const add = (w, h, d, mat, x, y, z) => {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const list = boxes.get(mat) || [];
    list.push([w, h, d, x - cx, y, z - cy]); boxes.set(mat, list);
  };
  const wallX = (x1, x2, z, y, h, t = 16, mat = concrete) => add(x2 - x1, h, t, mat, (x1 + x2) / 2, y + h / 2, z);
  const wallZ = (x, z1, z2, y, h, t = 16, mat = concrete) => add(t, h, z2 - z1, mat, x, y + h / 2, (z1 + z2) / 2);
  const slab = (x1, x2, z1, z2, y, thickness = 14) => add(x2 - x1, thickness, z2 - z1, slabMat, (x1 + x2) / 2, y - thickness / 2, (z1 + z2) / 2);

  const floorY = [-990, -660, -330];
  // 1F footprint: full retail bar with its recessed north lobby and stair core.
  // Upper plans step back around the north lobby; their exact offsets are approximate.
  const footprints = [
    [[0, 2536, 0, 1714], [945, 1339, -340, 0]],
    [[0, 2536, 95, 1714], [945, 1339, -210, 95]],
    [[35, 2500, 155, 1714], [945, 1339, -100, 155]],
  ];
  for (let level = 0; level < 3; level++) {
    const y = floorY[level], h = 330, top = y + h;
    const [body, northWing] = footprints[level];
    const [x1, x2, z1, z2] = body;
    // Perimeter walls. South retail frontage is articulated as glazed bays and piers.
    wallX(x1, x2, z1, y, h);
    wallZ(x1, z1, z2, y, h); wallZ(x2, z1, z2, y, h);
    if (level === 0) {
      // D/C/B/A storefront modules (668 / 1291 / 1971 cm) with broad openings.
      const divisions = [0, 668, 1291, 1971, 2536];
      for (let i = 0; i < 4; i++) {
        const a = divisions[i], b = divisions[i + 1], mid = (a + b) / 2;
        const doorW = i === 1 || i === 2 ? 150 : 130;
        const doorA = mid - doorW / 2, doorB = mid + doorW / 2;
        wallX(a, doorA, z2, y, h, 18);
        wallX(doorB, b, z2, y, h, 18);
        add(doorW - 8, 220, 5, glass, mid, y + 110, z2);
        add(doorW + 20, 8, 22, trim, mid, y + 224, z2);
        // Display glazing and a slim central mullion on either side of each entry.
        const displayW = Math.min(190, (b - a - doorW - 38) / 2);
        for (const side of [-1, 1]) {
          const c = mid + side * (doorW / 2 + displayW / 2 + 12);
          add(displayW, 175, 5, glass, c, y + 125, z2 - 2);
          add(5, 182, 10, trim, c, y + 125, z2 - 1);
        }
        // Shallow canopy, fascia and storefront columns.
        add(b - a - 20, 10, 138, slabMat, mid, y + 290, z2 + 62);
        for (const px of [a + 12, b - 12]) add(18, 290, 18, trim, px, y + 145, z2 + 6);
      }
      // North entrance lobby is stepped out from the main body.
      wallX(945, 1060, -340, y, h); wallX(1224, 1339, -340, y, h);
      wallZ(945, -340, 0, y, h); wallZ(1339, -340, 0, y, h);
      add(164, 220, 5, glass, 1142, y + 110, -340);
      add(172, 8, 20, trim, 1142, y + 224, -340);
      // Recessed central core and visible stair flights, landings and lift block.
      wallX(1090, 1450, 350, y, h, 14);
      wallZ(1090, 350, 930, y, h, 14); wallZ(1450, 350, 930, y, h, 14);
      add(155, 245, 150, stairMat, 1270, y + 122, 610);
      for (let n = 0; n < 10; n++) {
        add(118, 8, 16, trim, 1195 + n * 5, y + 12 + n * 15, 445 + n * 22);
        add(118, 8, 16, trim, 1340 - n * 5, y + 162 - n * 15, 715 - n * 22);
      }
      add(300, 12, 120, slabMat, 1270, y + 160, 580);
      // Side windows and entry on the west facade.
      for (const zz of [430, 770, 1120, 1460]) {
        add(5, 145, 185, glass, 0, y + 135, zz);
        add(10, 5, 196, trim, 0, y + 60, zz); add(10, 5, 196, trim, 0, y + 210, zz);
      }
    } else {
      // Upper floors: simplified apartment glazing and a quieter ground-level edge.
      wallX(x1, x2, z2, y, h);
      for (let x = x1 + 120; x < x2 - 80; x += 250) {
        add(142, 145, 5, glass, x, y + 158, z2);
        add(4, 152, 9, trim, x - 73, y + 158, z2);
        add(4, 152, 9, trim, x + 73, y + 158, z2);
      }
      // A few window bays on both long side elevations.
      for (const x of [x1, x2]) for (const z of [430, 790, 1160, 1510]) {
        add(5, 145, 175, glass, x, y + 158, z);
      }
      // Open terrace edge at the south, projecting no more than the measured 138 cm.
      add(x2 - x1, 10, 138, slabMat, (x1 + x2) / 2, y + 6, z2 + 69);
      for (let x = x1 + 24; x < x2; x += 190) add(5, 85, 5, trim, x, y + 52, z2 + 132);
    }
    // North wing walls on each level form the lobby/stair mass.
    if (level > 0) {
      const [nx1, nx2, nz1, nz2] = northWing;
      wallX(nx1, nx2, nz1, y, h); wallZ(nx1, nz1, nz2, y, h); wallZ(nx2, nz1, nz2, y, h);
    }
    // Balcony bands follow the south frontage on all three modeled levels.
    slab(x1, x2, z2, z2 + 138, top, 10);
    // Floor plate and underside of the next level.
    slab(x1, x2, z1, z2, top, 14);
  }

  // Instance simple box parts by material to keep this context geometry light.
  for (const [material, parts] of boxes) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, parts.length);
    const dummy = new THREE.Object3D();
    parts.forEach(([w, h, d, x, y, z], i) => {
      dummy.position.set(x, y, z); dummy.scale.set(w, h, d); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.renderOrder = material === glass ? 2 : 1; root.add(mesh);
  }
  root.userData.setTransparent = enabled => {
    for (const material of [concrete, slabMat, glass, trim, stairMat]) {
      material.transparent = enabled; material.opacity = enabled ? 0.4 : 1;
      material.depthWrite = !enabled; material.needsUpdate = true;
    }
  };
  return root;
}
