import { smooth, pulse, extendedLife } from './life_story.js';

const options = new URLSearchParams(globalThis.location?.search);
export const watchBowls =
  extendedLife && options.get('lifeServe') !== 'off' && options.get('lifeFeedGaze') !== 'off';

export const watchBook = extendedLife && options.get('lifeRead') !== 'off' && options.get('lifeReader') !== 'off';
export function readerSide(time) {
  const t = time % 10;
  return smooth((t - 1.82) / 1.05) - smooth((t - 5) / 1.6);
}
export const watchStove = extendedLife && options.get('lifeStove') !== 'off';
export function stoveSide(t) {
  return 0.5 + 0.22 * pulse(t % 14, 0, 5.9, 1.35);
}
export const watchPlants = extendedLife && options.get('lifePour') !== 'off' && options.get('lifeBloom') !== 'off';
export function plantSide(time) {
  const t = time % 14;
  return 0.5 * (1 - smooth((t - 1) / 1.2)) + smooth((t - 5.65) / 1.7) - 0.5 * smooth((t - 12.45) / 1.35);
}
export function plantLook(t) {
  return pulse(t % 14, 1.08, 13.98, 1.05);
}

// Shift attention before moving the jar. Stay between both dishes while
// the dogs eat, then return to the first dish before the next serving.
export function watchSide(time) {
  const t = time % 14;
  return smooth((t - 5.65) / 1.72) - 0.5 * smooth((t - 10.85) / 1.03) - 0.5 * smooth((t - 12.75) / 1.25);
}
export function taskLook(life) {
  if (watchBook && (life?.id === 'read' || life?.id === 'pad') && Number.isFinite(life.t))
    return smooth((life.t - 0.72) / 1.1) * (life.weight ?? 1);
  if (watchStove && life?.id === 'cook' && Number.isFinite(life.t)) return life.weight ?? 1;
  if (watchPlants && life?.id === 'balcony' && Number.isFinite(life.t))
    return plantLook(life.t) * (life.weight ?? 1);
  return watchBowls && life?.id === 'feed' && Number.isFinite(life.t)
    ? smooth((life.t - 1.45) / 0.92) * (life.weight ?? 1)
    : 0;
}

export function bowlGaze(T, root, head) {
  const track = downwardGaze(T, root, head);
  return (t, arms, weight) => {
    const bend = 0.14 + 0.065 * (pulse(t % 14, 3, 6) + pulse(t % 14, 8, 11));
    const side = watchSide(t);
    track(arms, weight, side, bend, -13 + 27 * side, 14, -38);
  };
}

export function downwardGaze(T, root, head) {
  const neck = head.parent?.name === 'Neck' && head.parent;
  const torso = neck && neck.parent?.name === 'Torso' && neck.parent;
  const q = new T.Quaternion(),
    axis = new T.Vector3(),
    yaw = new T.Quaternion(),
    eye = new T.Vector3(),
    face = new T.Vector3(),
    target = new T.Vector3();
  return (arms, weight, side, bend, x, y, z, close = false) => {
    if (!weight) return;
    axis.set(1, 0, 0).applyQuaternion(root.quaternion);
    if (torso && bend) arms.turn(torso, q.setFromAxisAngle(axis, -bend * weight));
    if (neck) {
      q.setFromAxisAngle(axis, -0.41 * weight);
      yaw.setFromAxisAngle(eye.set(0, 1, 0).applyQuaternion(root.quaternion), (0.24 - 0.48 * side) * weight);
      arms.turn(neck, q.premultiply(yaw));
    }
    // Midpoint of the fitted eye whites, in Head bind units. The iris
    // takes the final downward angle while the neck follows the next target.
    // At reading distance the first turn moves the eye origin by several
    // centimetres. Reproject once from the adjusted head for near targets.
    for (let i = 0; i < (close === 3 ? 3 : close ? 2 : 1); i++) {
      head.localToWorld(eye.set(0, 0.175, 0.256));
      root.localToWorld(target.set(x, y - root.position.y, z));
      target.sub(eye).normalize();
      face.set(0, -Math.sin(0.37), Math.cos(0.37)).transformDirection(head.matrixWorld);
      arms.turn(head, q.setFromUnitVectors(face, target), weight);
    }
  };
}
