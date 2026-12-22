// Motion in the seated frame, before the whole body rolls onto its left side.
import { smooth, extendedLife } from './life_story.js';

export const sideRest = extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeRest') !== 'off';

export function reclineAmount(p) {
  return p.weight * (p.id === 'sleep' ? smooth((p.t - 2.5) / 2.6) : 1 - smooth((p.t - 0.7) / 3.1));
}

// Separate torso support from the pelvis roll. On waking the knees cross
// the lip first, the feet plant, then the supporting arm pushes upright.
export function bedMotion(p) {
  const u = Math.min(1, Math.max(0, p.id === 'sleep' ? (p.t - 0.95) / 4.3 : (4.95 - p.t) / 3.9));
  const roll = smooth((u - 0.33) / 0.67) * p.weight;
  const lean = 0.58 * smooth(u / 0.5) * p.weight + 0.42 * roll;
  const slide = smooth((u - 0.63) / 0.37) * p.weight;
  return { u, roll, lean, slide };
}

export function sideSleeper(T, root, model, arms) {
  if (!sideRest || !model) return;
  for (const side of ['L', 'R']) {
    const s = arms?.sides?.[side];
    if (!s?.palm || !s.fore || !s.arm) return;
  }
  const legs = ['L', 'R'].map((side) => ({
    thigh: model.getObjectByName('UpperLeg' + side),
    shin: model.getObjectByName('LowerLeg' + side),
    foot: model.getObjectByName('Foot' + side),
    saved: new T.Vector3(),
    tip: new T.Vector3(),
  }));
  if (!legs.every(({ thigh, shin, foot }) => thigh && shin && foot)) return;
  const spine = model.getObjectByName('Abdomen');
  let applied = false;
  const swing = new T.Vector3(),
    axis = new T.Vector3(),
    turn = new T.Quaternion();
  function settle(pose, hands) {
    const { u: phase, roll, lean: k } = bedMotion(pose);
    if (!k) return;
    // Unfold the bottom leg first. Counter-rotate each shin so the feet
    // stay on the cushion, staggered rather than stacked ankle on ankle.
    axis.set(1, 0, 0).applyQuaternion(root.quaternion);
    swing.set(0, 0, 1).applyQuaternion(root.quaternion);
    if (spine) arms.turn(spine, turn.setFromAxisAngle(swing, (k - roll) * 1.53));
    const unfold = smooth((phase - 0.68) / 0.32) * pose.weight;
    const lift = smooth((phase - 0.33) / 0.34) * (1 - smooth((phase - 0.66) / 0.34)) * pose.weight;
    for (const [i, { thigh, shin, foot, saved, tip }] of legs.entries()) {
      // The GLB ankle is an independent IK target. Preserve its bind offset
      // from the shin, and restore its position before the next mixer step.
      saved.copy(foot.position);
      shin.worldToLocal(foot.getWorldPosition(tip));
      // Clear the cushion before bringing the ankles across its front edge.
      const hip = (i ? -0.38 : -0.76) * unfold + 0.21 * lift;
      const knee = (i ? 0.24 : 0.57) * unfold + 0.12 * lift;
      arms.turn(thigh, turn.setFromAxisAngle(axis, hip));
      arms.turn(shin, turn.setFromAxisAngle(axis, knee));
      const arc = (i ? 0.71 : 0.94) * lift;
      arms.turn(thigh, turn.setFromAxisAngle(swing, arc));
      foot.position.copy(foot.parent.worldToLocal(shin.localToWorld(tip)));
      arms.turn(foot, turn.setFromAxisAngle(axis, hip + knee));
      arms.turn(foot, turn.setFromAxisAngle(swing, arc));
    }
    applied = true;
    // Reach forward before folding the forearms back towards the pillow.
    for (let i = 0; i < 2; i++) {
      const u = smooth((k - i * 0.12) / 0.88);
      const target = i ? [-8, 31, 94] : [-15, 25, 110];
      for (let j = 0; j < 3; j++) hands[i][j] += (target[j] - hands[i][j]) * u;
      hands[i][1] += 32 * u * (1 - u);
    }
  }
  const wrist = new T.Vector3(),
    direction = new T.Vector3(),
    palmQ = new T.Quaternion();
  settle.relax = (pose, side) => {
    const { palm, fore } = arms.sides[side];
    if (!palm || !fore) return;
    const k = smooth(bedMotion(pose).lean);
    if (!k) return;
    palm.getWorldPosition(wrist);
    direction.subVectors(wrist, fore.getWorldPosition(axis)).normalize();
    axis.set(0, 1, 0).applyQuaternion(palm.getWorldQuaternion(palmQ));
    arms.turn(palm, turn.setFromUnitVectors(axis, direction), k * 0.86);
  };
  // These contacts are fixed to the mattress, so solve them after the roll.
  const target = new T.Vector3(),
    hand = new T.Quaternion();
  const flat = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, 0, -1), new T.Vector3(-1, 0, 0), new T.Vector3(0, 1, 0)),
  );
  // Swivel about the shoulder-to-wrist line without displacing the palm.
  function swivel(side, angle) {
    const { arm, palm } = arms.sides[side];
    axis.subVectors(palm.getWorldPosition(wrist), arm.getWorldPosition(direction)).normalize();
    arms.turn(arm, turn.setFromAxisAngle(axis, angle));
    arms.turn(palm, turn.invert());
  }
  // The supporting hand lies palm down with the fingers carrying on from the
  // forearm, never turned back under the wrist. Seated, with the forearm
  // steep, the fingers dip with it so the wrist stays within 55 degrees.
  const along = new T.Vector3(), flatDir = new T.Vector3(), up = new T.Vector3(), across = new T.Vector3(),
    basis = new T.Matrix4(), WRIST = (55 * Math.PI) / 180;
  function layHand(weight) {
    const { fore, palm } = arms.sides.L;
    along.subVectors(palm.getWorldPosition(wrist), fore.getWorldPosition(direction)).normalize();
    up.set(0, 1, 0);
    // A little bias forward keeps the fingers steady under a vertical forearm.
    flatDir.set(0, 0, -0.35).applyQuaternion(root.quaternion).add(along).setY(0).normalize();
    const over = flatDir.angleTo(along) - WRIST;
    if (over > 0) flatDir.applyAxisAngle(across.crossVectors(flatDir, along).normalize(), over);
    up.addScaledVector(flatDir, -up.dot(flatDir)).normalize();
    basis.makeBasis(across.crossVectors(flatDir, up), flatDir, up);
    palm.getWorldQuaternion(palmQ);
    palmQ.slerp(hand.setFromRotationMatrix(basis), weight);
    palm.quaternion.copy(palm.parent.getWorldQuaternion(hand).invert().multiply(palmQ));
    palm.updateMatrixWorld(true);
  }
  const elbow = new T.Vector3(),
    original = new T.Vector3(),
    cross = new T.Vector3();
  settle.support = (pose) => {
    const { u } = bedMotion(pose);
    const brace = smooth((u - 0.04) / 0.28) * (1 - smooth((u - 0.74) / 0.24)) * pose.weight;
    if (brace > 0) {
      target.set(
        -44 + 12 * smooth((0.32 - u) / 0.22),
        46.4 + 6.8 * smooth((0.34 - u) / 0.1) - root.position.y,
        10,
      );
      root.localToWorld(target);
      hand.copy(root.quaternion).multiply(flat);
      // The hand only takes its flat finger spread here; it is turned below.
      arms.reachTo(target, 'L', { weight: brace, hand, palmWeight: 0, brace: 1 });
      swivel('L', 1.06 * brace * smooth((u - 0.43) / 0.25));
      layHand(brace);
    }
    if (pose.id !== 'wake') return;
    const time = pose.t;
    const reach = smooth(time / 0.67) * (1 - smooth((time - 1.05) / 0.93)) * pose.weight;
    if (reach > 0) {
      const sweep = smooth((time - 0.62) / 0.43);
      target.set(-53 - 13 * sweep, 76 - root.position.y, 44 + 4 * sweep);
      root.localToWorld(target);
      const { arm, fore, palm } = arms.sides.R;
      fore.getWorldPosition(original);
      palm.getWorldPosition(wrist);
      arms.sides.R.palm.getWorldQuaternion(hand);
      hand.slerp(palmQ.copy(root.quaternion).multiply(flat), reach);
      arms.reachTo(wrist.lerp(target, reach), 'R', { hand });
      // Preserve the existing elbow pole as the hand leaves or returns to rest.
      arm.getWorldPosition(target);
      axis.subVectors(palm.getWorldPosition(wrist), target).normalize();
      original.sub(target).projectOnPlane(axis).normalize();
      fore.getWorldPosition(elbow).sub(target).projectOnPlane(axis).normalize();
      const undo = Math.atan2(cross.crossVectors(elbow, original).dot(axis), elbow.dot(original));
      swivel('R', undo * (1 - smooth(reach / 0.55)) - 1.96 * reach);
    }
  };
  settle.restore = () => {
    if (!applied) return;
    for (const { foot, saved } of legs) foot.position.copy(saved);
    applied = false;
  };
  return settle;
}

// A piped cotton pillow with a depressed centre under the temple. Its edge
// stays on the daybed while the loft compresses under the weight of the head.
export function makePillow(T, base, mesh) {
  const shape = new T.SphereGeometry(1, 40, 20);
  const pos = shape.attributes.position;
  const soft = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.58);
  const surface = (x, y, z) => new T.Vector3(21 * soft(x), 11.5 * soft(y), 24 * soft(z));
  const compressed = pos.clone();
  for (let i = 0; i < pos.count; i++) {
    const { x, y, z } = surface(pos.getX(i), pos.getY(i), pos.getZ(i));
    pos.setXYZ(i, x, y, z);
    compressed.setXYZ(i, x, y - 4.5 * Math.exp(-((x / 10) ** 2 + ((z - 5) / 12) ** 2)) * Math.max(0, y / 11.5), z);
  }
  shape.morphAttributes.position = [compressed];
  shape.computeVertexNormals();
  const pillow = mesh(base, shape, 0xffe6c6, -65, 51.5, 51);
  pillow.name = 'life-rest-pillow';
  const edge = Array.from({ length: 64 }, (_, i) => {
    const a = (i * Math.PI) / 32;
    return surface(Math.cos(a), 0, Math.sin(a));
  });
  mesh(pillow, new T.TubeGeometry(new T.CatmullRomCurve3(edge, true), 80, 0.52, 6, true), 0xca7253, 0, 0, 0);
  return (t, weight, motion, pose) => {
    pillow.morphTargetInfluences[0] = smooth((bedMotion(pose).lean - 0.96) / 0.04);
  };
}
