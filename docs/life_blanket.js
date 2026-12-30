// One light quilt for the night, in the room's lilac. It lies folded at the foot of the daybed, is drawn up to
// his chest once he has settled and is folded back as he wakes. It drapes over his real posed body: the
// height field is read from the outfit once, when he is lying still. Its front edge stops short of the dogs.
import { smooth } from './life_story.js';
import { bedMotion } from './life_rest.js';

export const COLS = 16, ROWS = 24;   // 768 triangles
const COLOUR = 0xcfc3e0, BED = 44, FOOT = -86, FOLDED = -74, CHEST = 38, BACK = 36, CELL = 3;
const X0 = -30, Z0 = -88, NX = 24, NZ = 44;   // height field, bed frame: across x, along the bed z (cm)
// Seated-frame position of a point on the bed: across (towards the wall) and along (towards the pillow).
const local = (across, along) => [13 - along, across + 49];
const frontEdge = (along) => -23 + 11 * smooth((along + 8) / 14);

export const drawn = (pose) => pose.id === 'sleep' ? smooth((pose.t - 5.25) / 1.8) : 1 - smooth(pose.t / 1);

export function makeBlanket(T, root) {
  const geometry = new T.PlaneGeometry(1, 1, COLS, ROWS);
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: COLOUR, roughness: 1, side: T.DoubleSide, transparent: true }));
  mesh.name = 'life-blanket';
  mesh.visible = mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  root.add(mesh);
  const field = new Float32Array(NX * NZ).fill(BED);
  let read = false, shown = -1, trousers;
  function readBody() {
    const outfit = root.getObjectByName('outfit-baked');
    if (!outfit) return;
    const v = new T.Vector3(), top = new Float32Array(NX * NZ).fill(-Infinity);
    root.updateWorldMatrix(true, true);
    trousers = root.getObjectByName('real-trousers');
    function sample(mesh, first, end) {
      for (let i = first; i < end; i++) {
        root.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(i, v)));
        const x = Math.round((v.z - 49 - X0) / CELL), z = Math.round((13 - v.x - Z0) / CELL);
        if (x >= 0 && x < NX && z >= 0 && z < NZ) top[z * NX + x] = Math.max(top[z * NX + x], v.y + root.position.y);
      }
    }
    if(trousers)sample(trousers,0,trousers.geometry.attributes.position.count);
    for (const part of outfit.userData.parts) {
      if(trousers&&!part.indexCount)continue;
      if (/sleeve|shoulder|palm|hand|finger|thumb|nail/.test(part.name)) continue;   // the arms lie on top
      sample(outfit,part.vertexStart,part.vertexStart+part.vertexCount);
    }
    for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
      let h = BED;
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
        const y = top[(z + dz) * NX + x + dx];
        if (x + dx < 0 || x + dx >= NX || !(y > h)) continue;
        h = Math.max(h, y - Math.max(0, CELL * Math.hypot(dx, dz) - 4.5) * 1.5);
      }
      field[z * NX + x] = h;
    }
    read = true;
    shown = -1;
  }
  function height(across, along) {
    const x = Math.min(NX - 1.001, Math.max(0, (across - X0) / CELL)), z = Math.min(NZ - 1.001, Math.max(0, (along - Z0) / CELL));
    const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, at = (p, q) => field[q * NX + p];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  }
  function lay(k) {
    const position = geometry.attributes.position, end = FOLDED + (CHEST - FOLDED) * k;
    for (let r = 0, i = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++, i++) {
      const along = FOOT + (end - FOOT) * r / ROWS, u = c / COLS;
      // Leave a full cell for the drop beside the outer calf. Keep
      // the chest edge clear of the sleeping dogs.
      const edge = frontEdge(along) - (trousers ? 4 * smooth((-along - 16) / 20) : 0);
      const across = edge + (BACK - edge) * u;
      // A turned-back hem along the top, soft creases, and the two side edges falling to the mattress.
      const hem = 2.2 * smooth((r / ROWS - 0.86) / 0.09);
      const crease = 0.5 * (1 + Math.sin(along * 0.31 + across * 0.17) * Math.sin(across * 0.23));
      let y = height(across, along) + 1.3 + hem + crease;
      if (c === 0 || c === COLS) y = BED;
      const [x, z] = local(across, along);
      position.setXYZ(i, x, y - root.position.y, z);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  return {
    mesh,
    update(pose) {
      const on = pose?.id === 'sleep' || pose?.id === 'wake';
      mesh.visible = !!on && pose.weight > 0;
      if (!mesh.visible) return;
      mesh.material.opacity = pose.id === 'sleep' ? pose.weight * smooth(pose.t / 0.8) : pose.weight;
      if (!read && bedMotion(pose).u >= 0.999) readBody();
      const k = read ? drawn(pose) : 0;
      if (k !== shown) lay((shown = k));
    },
  };
}
