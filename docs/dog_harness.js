// The harness is worn only on the leash (owner 12/22). Both dog models carry it as whole pieces lying
// over an unbroken coat, so it can be left out without a hole in the fur.

/** Triangle corners of the harness inside a sculpted body: every closed piece that is neither the body itself nor a loose tuft of hair. */
export function splitHarness(geometry) {
  const p = geometry.attributes.position, index = geometry.index;
  if (!index) return null;
  // The compressed model reorders its triangles, so find the pieces by shared corners, not by position in the file.
  const ids = new Map(), corner = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
    if (!ids.has(key)) ids.set(key, ids.size);
    corner[i] = ids.get(key);
  }
  const parent = Array.from({ length: ids.size }, (_, i) => i);
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = 0; i < index.count; i += 3) {
    const a = find(corner[index.getX(i)]);
    parent[find(corner[index.getX(i + 1)])] = a;
    parent[find(corner[index.getX(i + 2)])] = a;
  }
  const size = new Map();
  for (let i = 0; i < index.count; i += 3) { const a = find(corner[index.getX(i)]); size.set(a, (size.get(a) || 0) + 1); }
  const body = Math.max(...size.values()), coat = [], harness = [];
  for (let i = 0; i < index.count; i += 3) {
    const n = size.get(find(corner[index.getX(i)]));
    (n < body && n >= 20 ? harness : coat).push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  return harness.length ? { coat, harness } : null;
}

/** Take the harness off a sculpted body mesh and return it as its own hidden mesh (same corners and material). */
export function harnessMesh(THREE, mesh) {
  const split = splitHarness(mesh.geometry);
  if (!split) return null;
  const part = corners => {
    const g = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) g.setAttribute(name, attribute);
    g.setIndex(corners);
    g.boundingBox = mesh.geometry.boundingBox?.clone() ?? null;
    g.boundingSphere = mesh.geometry.boundingSphere?.clone() ?? null;
    return g;
  };
  mesh.geometry = part(split.coat);
  const harness = new THREE.Mesh(part(split.harness), mesh.material);
  harness.name = 'sculpt-harness';
  harness.castShadow = harness.receiveShadow = true;
  harness.userData.isDog = true;
  harness.visible = false;
  return harness;
}

/** root.userData.setHarness(on) for a rig: `coded` is the baked body mesh, whose harness corners come last. */
export function wearable(root, coded) {
  const parts = coded?.userData.parts || [], first = parts.find(p => p.group === 'harness');
  let on = false;
  const show = () => {
    if (first) coded.geometry.setDrawRange(0, on ? Infinity : first.indexStart);
    if (root.userData.harness) root.userData.harness.visible = on;
  };
  root.userData.setHarness = value => { if (!!value !== on) { on = !!value; show(); } };
  root.userData.refreshHarness = show;
  show();
}
