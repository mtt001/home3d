// Pose the upper arms and measure the baked shirt: armhole gap, edge stretch and sleeve girth.
export const ANGLES = [0, 45, 90, 135, 175];

export function shirtProbe({ THREE, avatar, bone }) {
  const mesh = avatar.root.getObjectByName('outfit-baked'), torso = bone('torso');
  const { position } = mesh.geometry.attributes, index = mesh.geometry.index.array;
  const part = name => mesh.userData.parts.find(p => p.name === `outfit-${name}`);
  const shirt = part('smooth-shirt-torso'), sleeves = ['l', 'r'].map(s => part(`continuous-sleeve-${s}`));
  const inPart = (p, v) => v >= p.vertexStart && v < p.vertexStart + p.vertexCount;
  const edges = [];
  for (const p of [shirt, ...sleeves]) for (let i = p.indexStart; i < p.indexStart + p.indexCount; i += 3) {
    const tri = [index[i], index[i + 1], index[i + 2]];
    // Cloth only: down to just above the rolled cuff.
    if (p !== shirt && tri.some(v => v - p.vertexStart >= 17 * 18)) continue;
    for (let k = 0; k < 3; k++) edges.push([tri[k], tri[(k + 1) % 3]]);
  }
  const bind = v => new THREE.Vector3().fromBufferAttribute(position, v);
  const read = v => torso.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(v, new THREE.Vector3())));
  const arms = ['l', 'r'].map(s => {
    const upper = bone(`upperarm${s}`), lower = bone(`lowerarm${s}`);
    return { upper, lower, side: s === 'l' ? 1 : -1 };
  });
  // Swing each upper arm so that it points `angle` degrees up from hanging, to the front or the side.
  function raise(angle, way) {
    for (const { upper, lower, side } of arms) {
      torso.updateWorldMatrix(true, true);
      const a = torso.worldToLocal(upper.getWorldPosition(new THREE.Vector3()));
      const b = torso.worldToLocal(lower.getWorldPosition(new THREE.Vector3()));
      const from = b.sub(a).normalize(), r = angle * Math.PI / 180;
      // Hanging is the idle arm itself; the raise turns it about the front or side axis.
      const axis = way === 'front' ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, side);
      const turn = new THREE.Quaternion().setFromAxisAngle(axis, r);
      const down = new THREE.Vector3(side * .1, -1, 0).normalize();
      const to = down.clone().applyQuaternion(turn);
      const torsoQ = torso.getWorldQuaternion(new THREE.Quaternion());
      const fromW = from.applyQuaternion(torsoQ), toW = to.applyQuaternion(torsoQ);
      const world = new THREE.Quaternion().setFromUnitVectors(fromW, toW).multiply(upper.getWorldQuaternion(new THREE.Quaternion()));
      upper.quaternion.copy(upper.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
    }
  }
  function measure() {
    avatar.root.updateMatrixWorld(true);
    const cache = new Map(), at = v => cache.get(v) || cache.set(v, read(v)).get(v);
    let worst = 0, over = 0, where;
    for (const [a, b] of edges) {
      const rest = bind(a).distanceTo(bind(b));
      if (rest < .025) continue;   // slivers at rolled hems and seams
      const ratio = at(a).distanceTo(at(b)) / rest;
      if (ratio > 2.2) over++;
      if (ratio > worst) { worst = ratio; where = [a, b]; }
    }
    let gap = 0, girth = 9, cloth = 9;
    for (const sleeve of sleeves) {
      const ring = (k, f) => Array.from({ length: 18 }, (_, j) => f(sleeve.vertexStart + k * 18 + j));
      for (let j = 0; j < 18; j++) {
        const v = sleeve.vertexStart + j;
        let near = Infinity;
        for (let s = shirt.vertexStart; s < shirt.vertexStart + shirt.vertexCount; s++)
          if (bind(s).distanceToSquared(bind(v)) < 1e-8) near = Math.min(near, at(s).distanceTo(at(v)));
        gap = Math.max(gap, near);
      }
      const length = list => list.reduce((sum, p, j) => sum + p.distanceTo(list[(j + 1) % 18]), 0);
      // Rings 1-6 run from the armhole (wider than any sleeve, hugging the torso) into the sleeve.
      for (let k = 1; k <= 16; k++) {
        const ratio = length(ring(k, at)) / length(ring(k, bind));
        if (k > 6) girth = Math.min(girth, ratio); else cloth = Math.min(cloth, ratio);
      }
    }
    const name = v => {
      for (const [n, p] of [['shirt', shirt], ['L', sleeves[0]], ['R', sleeves[1]]]) if (inPart(p, v)) {
        const i = v - p.vertexStart;
        return n === 'shirt' ? `${n} ${Math.floor(i / (p.vertexCount / 25))},${i % (p.vertexCount / 25)}` : `${n} r${Math.floor(i / 18)}:${i % 18}`;
      }
    };
    return { worst, over, gap, girth, cloth, where: where?.map(name).join(' - ') };
  }
  return { raise, measure };
}
