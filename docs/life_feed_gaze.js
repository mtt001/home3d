import { smooth, pulse, extendedLife } from './life_story.js';

const options = new URLSearchParams(globalThis.location?.search);
export const watchBowls =
  extendedLife && options.get('lifeServe') !== 'off' && options.get('lifeFeedGaze') !== 'off';

// Shift attention before moving the jar. Stay between both dishes while
// the dogs eat, then return to the first dish before the next serving.
export function watchSide(time) {
  const t = time % 14;
  return smooth((t - 5.65) / 1.72) - 0.5 * smooth((t - 10.85) / 1.03) - 0.5 * smooth((t - 12.75) / 1.25);
}
export function mealLook(life) {
  return watchBowls && life?.id === 'feed' && Number.isFinite(life.t)
    ? smooth((life.t - 1.45) / 0.92) * (life.weight ?? 1)
    : 0;
}

export function bowlGaze(T, root, head) {
  const neck = head.parent?.name === 'Neck' && head.parent;
  const torso = neck && neck.parent?.name === 'Torso' && neck.parent;
  const q = new T.Quaternion(),
    axis = new T.Vector3(),
    yaw = new T.Quaternion(),
    eye = new T.Vector3(),
    face = new T.Vector3(),
    target = new T.Vector3();
  return (t, arms, weight) => {
    if (!weight) return;
    const side = watchSide(t);
    const bend = 0.14 + 0.065 * (pulse(t % 14, 3, 6) + pulse(t % 14, 8, 11));
    axis.set(1, 0, 0).applyQuaternion(root.quaternion);
    if (torso) arms.turn(torso, q.setFromAxisAngle(axis, -bend * weight));
    if (neck) {
      q.setFromAxisAngle(axis, -0.41 * weight);
      yaw.setFromAxisAngle(eye.set(0, 1, 0).applyQuaternion(root.quaternion), (0.24 - 0.48 * side) * weight);
      arms.turn(neck, q.premultiply(yaw));
    }
    // Midpoint of the fitted eye whites, in Head bind units. The iris
    // takes the final downward angle while the neck follows the next cup.
    head.localToWorld(eye.set(0, 0.211, 0.256));
    root.localToWorld(target.set(-13 + 27 * side, 14 - root.position.y, -38));
    target.sub(eye).normalize();
    face.set(0, -Math.sin(0.37), Math.cos(0.37)).transformDirection(head.matrixWorld);
    arms.turn(head, q.setFromUnitVectors(face, target), weight);
  };
}
