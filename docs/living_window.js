// Detailed living-room window furniture. Coordinates are local to the furniture origin;
// the rack and curtain remain ordinary editable furniture objects in the caller.
export function makeWindowFurniture(THREE, g, f, w, d, h) {
  const box = (sx, sy, sz, color, x, y, z, mat = null) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(sx, sy, sz),
      mat || new THREE.MeshLambertMaterial({ color })
    );
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };
  const cylinder = (radiusTop, radiusBottom, height, color, x, y, z, radial = 12) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radial),
      new THREE.MeshLambertMaterial({ color })
    );
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };

  if (f.id === '客廳掃描-10') {
    const width = 61.9, depth = 48.3, height = 159.6;
    const black = new THREE.MeshLambertMaterial({ color: '#17191b' });
    // Four slender uprights and open wire shelves; front is +z.
    for (const x of [-width / 2 + 1.2, width / 2 - 1.2]) {
      for (const z of [-depth / 2 + 1.2, depth / 2 - 1.2]) {
        cylinder(0.85, 0.85, height, '#17191b', x, height / 2, z, 8);
      }
    }
    for (const y of [3, 48, 93, 138, 157]) {
      box(width - 3, 1.5, 1.5, '#17191b', 0, y, -depth / 2 + 1.2, black);
      box(width - 3, 1.5, 1.5, '#17191b', 0, y, depth / 2 - 1.2, black);
      for (let x = -width / 2 + 5; x < width / 2 - 3; x += 5) {
        box(1, 1.1, depth - 3, '#17191b', x, y, 0, black);
      }
      for (let z = -depth / 2 + 5; z < depth / 2 - 3; z += 5) {
        box(width - 3, 1.1, 1, '#17191b', 0, y, z, black);
      }
    }
    // Folded cream fabric sits fully on the upper shelf.
    box(38, 5, 27, '#e8dfce', -4, 142, -5);
    box(33, 4, 25, '#f1eadc', -5, 146.5, -4);
    box(28, 3, 22, '#e5dac7', -3, 150, -4);
    // Two woven storage baskets on a middle shelf, modeled as solid, low-detail bins.
    for (const x of [-16, 14]) {
      box(20, 17, 20, '#b58b62', x, 58, -7);
      box(20, 2, 20, '#c49a70', x, 67.5, -7);
      for (let y = 52; y <= 64; y += 4) box(19, 0.8, 0.8, '#8f6b4c', x, y, 3.2);
    }
    // Burgundy soft bag rests on the top shelf; grey tote hangs from the right side.
    const bag = new THREE.Mesh(new THREE.SphereGeometry(11, 12, 8), new THREE.MeshLambertMaterial({ color: '#54272f' }));
    bag.scale.set(1.35, 0.55, 0.8); bag.position.set(12, 148, -4); g.add(bag);
    box(17, 29, 2, '#777c7c', width / 2 + 0.5, 111, 5);
    box(17, 2, 12, '#777c7c', width / 2 + 0.5, 96.5, 0);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(6, 0.8, 6, 16, Math.PI), black);
    handle.position.set(width / 2 + 0.5, 129, 5); g.add(handle);
    return true;
  }

  if (f.id === '客廳-6') {
    const width = 112, depth = 7, height = 219;
    const n = 24;
    const cream = new THREE.MeshLambertMaterial({ color: '#e7deca' });
    // Narrow continuous pleat strips create vertical folds with a shallow wave.
    for (let i = 0; i < n; i++) {
      const x = -width / 2 + width * (i + 0.5) / n;
      const panel = box(width / n + 0.7, height, depth * 0.55,
        i % 2 ? '#e9e1d0' : '#dcd2bd', x, height / 2, (i % 2) ? 1.1 : -1.1);
      panel.material = i % 2 ? cream : new THREE.MeshLambertMaterial({ color: '#dcd2bd' });
    }
    // Sparse teal and olive sprigs, kept small and on the visible face.
    const teal = new THREE.MeshLambertMaterial({ color: '#477b78' });
    const olive = new THREE.MeshLambertMaterial({ color: '#78834e' });
    for (let y = 24; y < height - 12; y += 34) {
      for (let x = -width / 2 + 12; x < width / 2 - 6; x += 22) {
        const z = depth * 0.55 / 2 + 0.15;
        const stem = box(0.8, 11, 0.7, '#78834e', x, y, z, olive);
        stem.rotation.z = -0.22;
        for (const side of [-1, 1]) {
          const leaf = box(4.5, 1.7, 0.8, '#477b78', x + side * 2, y + side * 3, z, teal);
          leaf.rotation.z = side * 0.35;
        }
      }
    }
    box(width + 4, 2, depth, '#c6b99f', 0, height + 1, 0);
    return true;
  }
  return false;
}
