// Read-only hand/prop probes for the real HOME3D rig. Distances are centimetres.
// The activity rig already animates the prop groups; this module only reads their
// transformed meshes and uses each life-L/life-R prop group's origin as its authored grip anchor.
const SIDES = ['L', 'R'];
const DAILY = {
  drink: [{ name: 'daily-glass', side: 'R', active: (t) => t >= 1.7 && t <= 13.6, offset: [7, 0, 0] },
    { name: 'daily-bottle', side: 'L', active: (t) => t >= 1.7 && t <= 6.8, offset: [-5.8, 0, 0] }],
  phone: [{ name: 'daily-phone', side: 'R', active: (t) => t >= 0.3 && t <= 23, offset: [0, -5, 1.7] }],
  towel: [{ name: 'daily-towel', side: 'R', active: (t) => t >= 0.3 && t <= 6.4, offset: [6, .5, .5] }],
};
// Life activity prop groups with purposeful hand contact. Their origins are moved
// from the corresponding palm after the IK solve (owner_life_pose.js).
const LIFE_HELD = {
  coffee: ['R'], water: ['R'], balcony: ['R'], brew: ['L', 'R'], bowls: ['L', 'R'],
  feed: ['R'], cook: ['L', 'R'], eat: ['L', 'R'], read: ['L'], pad: ['L'], tv: ['R'], brush: ['R'],
  fridge: ['R'], wash: ['L', 'R'],
};
const v = (T) => new T.Vector3();
const world = (o, out) => o.getWorldPosition(out);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function meshesUnder(group) {
  const out = [];
  group?.traverse((o) => { if (o.isMesh && o.visible) out.push(o); });
  return out;
}
function named(root, name) {
  // Daily activity root and its prop can share a name (phone/towel); prefer the
  // last, deeper object visited by Three's depth-first traversal.
  let found = null;
  root.traverse((o) => { if (o.name === name) found = o; });
  return found;
}
function worldCorners(T, mesh) {
  const g = mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox;
  const points = [];
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z])
    points.push(new T.Vector3(x, y, z).applyMatrix4(mesh.matrixWorld));
  return points;
}
function boxDepth(a, b) { return Math.min(a[1] - b[0], b[1] - a[0]); }

export function createHandProbe({ THREE: T, avatar, bone, model, id, place }) {
  const palms = Object.fromEntries(SIDES.map((s) => [s, bone(`palm${s.toLowerCase()}`)]));
  const elbows = Object.fromEntries(SIDES.map((s) => [s, bone(`lowerarm${s.toLowerCase()}`)]));
  const axis = v(T), right = v(T), fore = v(T), temp = v(T);
  const prevElbowSide = { L: null, R: null };
  const twistZero = { L: null, R: null };
  const root = avatar.root;
  const sample = (pose = {}) => {
    root.updateMatrixWorld(true);
    const t = Number(pose.t) || 0, weight = Number(pose.weight ?? 1);
    const candidates = [];
    for (const spec of DAILY[id] || []) {
      const prop = named(root, spec.name);
      if (spec.active(t) && weight > .45 && prop?.visible) candidates.push({ prop, side: spec.side, offset: spec.offset, name: spec.name });
    }
    const heldSides = LIFE_HELD[id];
    const lifeT = id === 'coffee' ? t % 10 : t;
    // owner_life_pose.grasp closes at .45 s and reaches its hold phase at .83 s.
    // Coffee uses its dedicated 10 s coffeeGrip clock from life_saucer.js.
    if (heldSides && weight > .45 && lifeT >= .83 && lifeT <= (id === 'coffee' ? 8.5 : 180)) {
      // There are no held groups for owner_life_pose activities; only inspect the
      // activity group selected by the pose, avoiding unrelated cached props.
      for (const side of heldSides) {
        const prop = named(root, `life-${side}`);
        if (prop?.visible && meshesUnder(prop).length) candidates.push({ prop, side, offset: [0, 0, 0], name: prop.name });
      }
    }
    if (!candidates.length) {
      prevElbowSide.L = prevElbowSide.R = null;
      return { contactCm: null, propPenetrationCm: null, elbowFlip: null, wristTwistDeg: null, propName: null };
    }

    const contact = [];
    const activeMeshes = [];
    for (const c of candidates) {
      const p = world(c.prop, v(T));
      const palm = palms[c.side];
      if (!palm) continue;
      const target = v(T).fromArray(c.offset).applyQuaternion(c.prop.getWorldQuaternion(new T.Quaternion())).add(p);
      contact.push(world(palm, v(T)).distanceTo(target));
      activeMeshes.push(...meshesUnder(c.prop));
    }

    // Contact against rotated furniture uses furniture-local X/Z axes and its
    // actual elev..elev+h interval. Mesh bounds are transformed from real geometry.
    let penetration = 0;
    for (const mesh of activeMeshes) {
      const corners = worldCorners(T, mesh);
      const py = [Math.min(...corners.map((p) => p.y)), Math.max(...corners.map((p) => p.y))];
      for (const f of model?.furniture || []) {
        if (f.hidden || f.visible === false) continue;
        const a = f.angle || 0, c = Math.cos(a), s = Math.sin(a);
        const local = corners.map((p) => [(p.x - f.x) * c + (p.z - f.y) * s, -(p.x - f.x) * s + (p.z - f.y) * c]);
        const fx = [Math.min(...local.map((p) => p[0])), Math.max(...local.map((p) => p[0]))];
        const fz = [Math.min(...local.map((p) => p[1])), Math.max(...local.map((p) => p[1]))];
        const dx = boxDepth(fx, [-f.w / 2, f.w / 2]);
        const dz = boxDepth(fz, [-f.d / 2, f.d / 2]);
        const dy = boxDepth(py, [Number(f.elev) || 0, (Number(f.elev) || 0) + (Number(f.h) || 0)]);
        if (dx > 0 && dz > 0 && dy > 0) penetration = Math.max(penetration, Math.min(dx, dz, dy));
      }
    }
    // Core collision uses the actual torso/abdomen mesh world bounds. This is an
    // intentionally conservative AABB check; it can overstate overlap on turns.
    const coreMeshes = [];
    root.traverse((o) => { if (o.isMesh && /torso|abdomen|shirt|body/i.test(o.name) && o.visible) coreMeshes.push(o); });
    for (const propMesh of activeMeshes) for (const core of coreMeshes) {
      const a = new T.Box3().setFromObject(propMesh), b = new T.Box3().setFromObject(core);
      if (!a.intersectsBox(b)) continue;
      const d = [boxDepth([a.min.x, a.max.x], [b.min.x, b.max.x]), boxDepth([a.min.y, a.max.y], [b.min.y, b.max.y]), boxDepth([a.min.z, a.max.z], [b.min.z, b.max.z])];
      penetration = Math.max(penetration, Math.min(...d));
    }

    let elbowFlip = false, twist = 0;
    const sampledSides = new Set(candidates.map((c) => c.side));
    for (const side of SIDES) if (!sampledSides.has(side)) prevElbowSide[side] = null;
    for (const c of candidates) {
      const side = c.side, palm = palms[side], elbow = elbows[side];
      if (!palm || !elbow) continue;
      const shoulderName = `upperarm${side.toLowerCase()}`;
      const shoulder = bone(shoulderName);
      if (shoulder) {
        const sh = world(shoulder, v(T)), el = world(elbow, v(T)), ha = world(palm, v(T));
        axis.copy(ha).sub(sh).normalize();
        right.set(1, 0, 0).applyQuaternion(root.getWorldQuaternion(new T.Quaternion()));
        const signed = axis.dot(v(T).crossVectors(v(T).subVectors(el, sh), right));
        const old = prevElbowSide[side];
        if (old != null && Math.abs(signed) > 1 && old * signed < 0) elbowFlip = true;
        if (Math.abs(signed) > 1) prevElbowSide[side] = signed;
        fore.copy(ha).sub(el).normalize();
        const q = palm.getWorldQuaternion(new T.Quaternion());
        const localFore = fore.clone().applyQuaternion(q.clone().invert());
        // Wrist twist is the forearm direction's roll relative to the palm frame,
        // zeroed on the first held sample for this side to remove rig bind bias.
        temp.set(0, 1, 0).cross(localFore).normalize();
        const raw = Math.atan2(temp.dot(new T.Vector3(1, 0, 0)), temp.dot(new T.Vector3(0, 0, 1))) * 180 / Math.PI;
        twistZero[side] ??= raw;
        twist = Math.max(twist, Math.abs((((raw - twistZero[side] + 540) % 360) - 180)));
      }
    }
    return {
      contactCm: contact.length ? Math.max(...contact) : null,
      propPenetrationCm: penetration > 0 ? penetration : 0,
      elbowFlip: candidates.length ? elbowFlip : null,
      wristTwistDeg: candidates.length ? clamp(twist, 0, 180) : null,
      propName: candidates.map((c) => c.name).join('+') || null,
    };
  };
  return sample;
}
