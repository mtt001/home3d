// Motion in the seated frame, before the whole body rolls onto its left side.
import { smooth, extendedLife } from './life_story.js';

export const sideRest = extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeRest') !== 'off';

export function reclineAmount(p) {
  return p.weight * (p.id === 'sleep' ? smooth((p.t - 2.5) / 2.6) : 1 - smooth((p.t - 0.7) / 3.1));
}

export function sideSleeper(T, root, model, arms) {
  if (!sideRest || !model) return;
  const legs = ['L', 'R'].map((side) => ({
    thigh: model.getObjectByName('UpperLeg' + side),
    shin: model.getObjectByName('LowerLeg' + side),
    foot: model.getObjectByName('Foot' + side),
    saved: new T.Vector3(),
    tip: new T.Vector3(),
  }));
  if (!legs.every(({ thigh, shin, foot }) => thigh && shin && foot)) return;
  let applied = false;
  const swing = new T.Vector3(),
    axis = new T.Vector3(),
    turn = new T.Quaternion();
  function settle(pose, hands) {
    const k = reclineAmount(pose);
    if (!k) return;
    // Unfold the bottom leg first. Counter-rotate each shin so the feet
    // stay on the cushion, staggered rather than stacked ankle on ankle.
    axis.set(1, 0, 0).applyQuaternion(root.quaternion);
    swing.set(0, 0, 1).applyQuaternion(root.quaternion);
    const bottom = smooth((k - 0.22) / 0.75),
      top = smooth((k - 0.39) / 0.61);
    for (const [i, { thigh, shin, foot, saved, tip }] of legs.entries()) {
      // The GLB ankle is an independent IK target. Preserve its bind offset
      // from the shin, and restore its position before the next mixer step.
      saved.copy(foot.position);
      shin.worldToLocal(foot.getWorldPosition(tip));
      // Clear the cushion before bringing the ankles across its front edge.
      const lift = smooth(k / 0.44) * (1 - smooth((k - 0.39) / 0.61));
      const hip = (i ? -0.38 * top : -0.76 * bottom) + 0.32 * lift;
      const knee = (i ? 0.24 * top : 0.57 * bottom) + 0.89 * lift;
      arms.turn(thigh, turn.setFromAxisAngle(axis, hip));
      arms.turn(shin, turn.setFromAxisAngle(axis, knee));
      const arc = (i ? 0.42 : 0.54) * smooth((k - 0.22) / 0.41) * (1 - smooth((k - 0.66) / 0.34));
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
    const k = smooth(reclineAmount(pose));
    if (!k) return;
    palm.getWorldPosition(wrist);
    direction.subVectors(wrist, fore.getWorldPosition(axis)).normalize();
    axis.set(0, 1, 0).applyQuaternion(palm.getWorldQuaternion(palmQ));
    arms.turn(palm, turn.setFromUnitVectors(axis, direction), k * 0.86);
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
    pillow.morphTargetInfluences[0] = smooth((reclineAmount(pose) - 0.83) / 0.17);
  };
}
