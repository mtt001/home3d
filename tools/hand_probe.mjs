import {grasp} from '../docs/life_transition.js';
// Read-only hand/prop probes for the real HOME3D rig. Distances are centimetres.
// The activity rig already animates the prop groups; this module only reads their
// transformed meshes and uses each life-L/life-R prop group's origin as its authored grip anchor.
const SIDES = ['L', 'R'];
const DAILY = {
  drink: [{ name: 'daily-glass', side: 'R', active: (t) => t >= 1.7 && t <= 13.6, offset: [7, 0, 0] },
    { name: 'daily-bottle', side: 'L', active: (t) => t >= 1.7 && t <= 5.6, offset: [-5.8, 0, 0] }],
  phone: [{ name: 'daily-phone', side: 'R', active: (t) => t >= 1.6 && t <= 21.5, offset: [0, -5, 1.7] }],
  towel: [{ name: 'daily-towel', side: 'R', active: (t) => t >= 1.5 && t <= 5.2, offset: [6, .5, .5] }],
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
  // Props of other activities stay cached, hidden: one that is shown goes first.
  let found = null, shown = null;
  root.traverse((o) => { if (o.name === name) found = o; });
  root.traverseVisible((o) => { if (o.name === name) shown = o; });
  return shown ?? found;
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
  const shoulders=Object.fromEntries(SIDES.map(s=>[s,bone('upperarm'+s.toLowerCase())]));
  const torso=['abdomen','torso'].map(bone).filter(Boolean);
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
        const phase=grasp(pose,Number(side==='R'),[0,0,0]);
        if(phase&&phase.hold<.999)continue;
        const prop = named(root, `life-${side}`);
        if (prop?.visible && meshesUnder(prop).length) candidates.push({ prop, side, offset: [0, 0, 0], name: prop.name });
        // A tablet or a book has its own frame between the hands; the palm meets its left rim (life_reading_hold.js).
        const reader = side === 'L' && named(root, 'life-reader');
        if (reader?.visible && meshesUnder(reader).length)
          candidates.push({ prop: reader, side, offset: id === 'read' ? [-19, -5, -7.2] : [-18, -5, -8.7], name: reader.name });
      }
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
        if (f.category==='dog'||f.hidden || f.visible === false) continue;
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
    // The baked outfit is a single skinned mesh. Approximate the moving core
    // by two 10 cm spheres at the abdomen and torso, never the whole outfit box.
    for(const mesh of activeMeshes){
      const box=new T.Box3().setFromObject(mesh);
      for(const joint of torso)penetration=Math.max(penetration,10-box.distanceToPoint(world(joint,v(T))));
    }
    let elbowFlip=false,twist=0;
    for(const side of SIDES){
      const palm=palms[side],elbow=elbows[side],shoulder=shoulders[side];
      if(!palm||!elbow||!shoulder)continue;
      const el=world(elbow,v(T)),sh=world(shoulder,v(T)),wr=world(palm,v(T));
      const plane=el.sub(sh).normalize().cross(wr.sub(sh).normalize());
      // A reversal beyond 120 degrees in one sample, excluding straight arms.
      if(plane.length()>.12){
        plane.normalize();
        if(prevElbowSide[side]?.dot(plane)<-.5)elbowFlip=true;
        prevElbowSide[side]=plane;
      }else prevElbowSide[side]=null;
      // Swing/twist decomposition about the local forearm (+Y), relative to entry.
      const q=elbow.getWorldQuaternion(new T.Quaternion()).invert()
        .multiply(palm.getWorldQuaternion(new T.Quaternion()));
      twistZero[side]??=q.clone().invert();
      q.multiply(twistZero[side]);
      twist=Math.max(twist,2*Math.atan2(Math.abs(q.y),Math.abs(q.w))*180/Math.PI);
    }
    return {
      contactCm: contact.length ? Math.max(...contact) : null,
      propPenetrationCm: candidates.length ? penetration : null,
      elbowFlip,
      wristTwistDeg: clamp(twist, 0, 180),
      propName: candidates.map((c) => c.name).join('+') || null,
    };
  };
  return sample;
}
