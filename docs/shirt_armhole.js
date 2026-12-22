// One shirt: the sleeve is cut into an armhole in the torso instead of being a tube under a cap.
// The first ring of each sleeve is the armhole edge itself (same place, same weights), and the
// cloth between it and the upper arm is handed over in steps to helper bones that carry a third,
// two thirds and all of the arm's swing, so a raised arm never folds the cloth through its middle.
// All points are in torso bind space; side +1 is the left sleeve.

export const ARMHOLE = { columns: [4, 8], rows: [9, 14] };   // lathe cells of the 24-sided shirt
export const SWING_RINGS = 9, TWIST_RINGS = 7, SHARES = [1 / 3, 2 / 3, 1];

const ramp = (x, stops) => {
  if (x <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (x <= stops[i][0]) {
    const [a, va] = stops[i - 1], [b, vb] = stops[i];
    return va + (vb - va) * (x - a) / (b - a);
  }
  return stops.at(-1)[1];
};

// How much the side of the shirt is drawn up under a raised arm (straight up, so the side seam
// stays straight instead of flaring out into a wing).
export const LIFT = .2;
export const armpitShare = (x, y) => ramp(Math.abs(x), [[.29, 0], [.45, 1]])
  * ramp(y, [[-.5, 0], [-.2, .28], [.16, .8], [.45, .9], [.66, .2], [.8, 0], [.87, 0]]);

// Vertex numbers (LatheGeometry order) around the hole on one side, and the cells to remove.
export function armholeLoop(side, points) {
  const shift = side > 0 ? 0 : 12, [a, b] = ARMHOLE.columns.map(c => c + shift), [low, high] = ARMHOLE.rows;
  const at = (i, j) => i * points + j, loop = [];
  for (let i = a; i < b; i++) loop.push(at(i, low));
  for (let j = low; j < high; j++) loop.push(at(b, j));
  for (let i = b; i > a; i--) loop.push(at(i, high));
  for (let j = high; j > low; j--) loop.push(at(a, j));
  return loop;
}

export function cutArmholes(geometry, points) {
  const index = geometry.index.array, kept = [];
  const inside = v => {
    const column = Math.floor(v / points), row = v % points;
    return [0, 12].findIndex(shift => column >= ARMHOLE.columns[0] + shift && column <= ARMHOLE.columns[1] + shift
      && row >= ARMHOLE.rows[0] && row <= ARMHOLE.rows[1]) >= 0;
  };
  for (let i = 0; i < index.length; i += 3) {
    const tri = [index[i], index[i + 1], index[i + 2]];
    if (!tri.every(inside)) kept.push(...tri);
  }
  geometry.setIndex(kept);
}

// Reshape the first rings of a sleeve so that it starts on the armhole. `shirt` is the torso mesh.
export function stitchSleeve(THREE, sleeve, shirt, side, sides) {
  const points = shirt.geometry.attributes.position.count / 25;
  shirt.updateMatrix();
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(shirt.matrix);
  const loop = armholeLoop(side, points).map(v => ({
    v, p: new THREE.Vector3().fromBufferAttribute(shirt.geometry.attributes.position, v).applyMatrix4(shirt.matrix),
    n: new THREE.Vector3().fromBufferAttribute(shirt.geometry.attributes.normal, v).applyMatrix3(normalMatrix).normalize(),
  }));
  if (loop.length !== sides) throw new Error('armhole and sleeve do not match');
  const { position, color } = sleeve.geometry.attributes;
  const ring = k => Array.from({ length: sides }, (_, j) => new THREE.Vector3().fromBufferAttribute(position, k * sides + j));
  const end = ring(SWING_RINGS), before = ring(SWING_RINGS - 1);
  const mean = list => list.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(list.length);
  const endCentre = mean(end.map(p => p.clone())), loopCentre = mean(loop.map(e => e.p.clone()));
  // Pair each sleeve vertex with a point on the armhole: the outside of the arm goes to the top of
  // the hole, front to front. Keep the order running one way so no strip crosses another.
  let best;
  for (const turn of [1, -1]) for (let offset = 0; offset < sides; offset++) {
    let cost = 0;
    for (let j = 0; j < sides; j++) {
      const a = end[j].clone().sub(endCentre), b = loop[((offset + turn * j) % sides + sides) % sides].p.clone().sub(loopCentre);
      const u = new THREE.Vector2(side * a.x, a.z).normalize(), w = new THREE.Vector2(b.y / 1.6, b.z).normalize();
      cost += u.distanceToSquared(w);
    }
    if (!best || cost < best.cost) best = { cost, turn, offset };
  }
  const pairs = Array.from({ length: sides }, (_, j) => loop[((best.offset + best.turn * j) % sides + sides) % sides]);
  for (let j = 0; j < sides; j++) {
    const from = pairs[j].p, to = end[j];
    const outward = Math.max(0, Math.min(1, side * (to.x - from.x) / .2 + .25));
    // Leave the armhole along the shirt's own surface, not out of it: a lead along the normal stood
    // the first rings proud of the yoke and left a little notch in the outline at the seam.
    const along = to.clone().sub(from).projectOnPlane(pairs[j].n).normalize();
    const lead = from.clone().addScaledVector(along, .085 * outward);
    const tail = to.clone().addScaledVector(to.clone().sub(before[j]).normalize(), -.1 * outward);
    const curve = new THREE.CubicBezierCurve3(from, lead, tail, to);
    for (let k = 0; k < SWING_RINGS; k++) {
      const p = curve.getPointAt(k / SWING_RINGS);
      position.setXYZ(k * sides + j, p.x, p.y, p.z);
    }
    for (let c = 0; c < 3; c++) {
      const a = shirt.geometry.attributes.color.array[pairs[j].v * 3 + c];
      for (let k = 0; k < SWING_RINGS; k++) {
        const u = k / SWING_RINGS;
        color.array[(k * sides + j) * 3 + c] = a * (1 - u) + color.array[(SWING_RINGS * sides + j) * 3 + c] * u;
      }
    }
  }
  sleeve.geometry.computeVertexNormals();
  pairs.forEach((e, j) => sleeve.geometry.attributes.normal.setXYZ(j, e.n.x, e.n.y, e.n.z));
  sleeve.userData.armhole = pairs.map(e => e.v);
}

// A bone at the shoulder joint that carries `share` of the upper arm's swing (never its twist).
// It reads the arm's local transforms, so it is right whenever the world matrices are updated.
export function swingBone(THREE, torso, upper, lower, share, name, lift = 0) {
  const bone = new THREE.Bone();
  bone.name = name;
  const chain = new THREE.Matrix4(), joint = new THREE.Vector3(), elbow = new THREE.Vector3();
  const rest = new THREE.Vector3(), now = new THREE.Vector3(), axis = new THREE.Vector3(), lateral = new THREE.Vector3();
  const read = () => {
    chain.identity();
    for (let node = upper; node && node !== torso; node = node.parent) { node.updateMatrix(); chain.premultiply(node.matrix); }
    joint.setFromMatrixPosition(chain);
    lower.updateMatrix();
    elbow.setFromMatrixPosition(lower.matrix).applyMatrix4(chain);
    return now.copy(elbow).sub(joint).normalize();
  };
  rest.copy(read());
  const home = joint.clone();
  lateral.set(Math.sign(joint.x) || 1, 0, 0);
  const outward = lateral.clone().cross(rest).negate();
  const update = () => {
    read();
    axis.crossVectors(rest, now);
    const sine = axis.length(), angle = Math.atan2(sine, rest.dot(now));
    // Straight up has no single way round: settle it by going out to the side, as a shoulder does.
    axis.addScaledVector(outward, .02).normalize();
    if (lateral.x * axis.z < 0 && angle > 3.1) axis.negate();
    // A shrug moves the joint: the cloth takes up the same share of that as of the swing.
    bone.position.copy(home).lerp(joint, share);
    if (lift) bone.position.y += lift * (1 - Math.cos(angle)) / 2;
    bone.quaternion.setFromAxisAngle(axis, angle * share);
  };
  update();
  torso.add(bone);
  const carry = bone.updateMatrixWorld;
  bone.updateMatrixWorld = function (force) { update(); carry.call(this, force); };
  bone.updateWorldMatrix(true, false);
  return bone;
}

// Skin weights for one sleeve vertex as [slot, weight] pairs (at most four). `under` is 0 on top of
// the shoulder and 1 in the armpit: the top goes round the joint in steps, while the underarm cloth
// simply stretches from the body to the arm (going round would take far more cloth than there is).
export function sleeveWeights(ring, edge, under, lever, swing, upper, lower, palm, weights) {
  const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  if (ring < SWING_RINGS) {
    const nodes = [[0, edge], [.34, [[swing[0], 1]]], [.68, [[swing[1], 1]]], [1, [[swing[2], 1]]]];
    const s = ring / SWING_RINGS, i = nodes.findIndex((n, k) => k && s <= n[0]);
    const u = (s - nodes[i - 1][0]) / (nodes[i][0] - nodes[i - 1][0]);
    // A point far below the joint is flung much further by the arm bone, so give it less of it.
    const hang = s * lever;
    const mix = new Map();
    for (const [list, share] of [[nodes[i - 1][1], (1 - u) * (1 - under)], [nodes[i][1], u * (1 - under)],
      [edge, (1 - hang) * under], [nodes[3][1], hang * under]])
      for (const [slot, w] of list) if (w * share > 0) mix.set(slot, (mix.get(slot) || 0) + w * share);
    const four = [...mix].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = four.reduce((a, [, w]) => a + w, 0);
    return four.map(([slot, w]) => [slot, w / sum]);
  }
  if (ring < SWING_RINGS + TWIST_RINGS) {
    // Take up the arm's twist gradually, down the sleeve.
    const u = smooth(0, TWIST_RINGS, ring - SWING_RINGS), arm = weights[0] + weights[1];
    return [[swing[2], arm * (1 - u)], [upper, arm * u], [lower, weights[2]], [palm, weights[3]]];
  }
  return null;
}
