import { vesselGrip } from './life_grip.js';
import { pulse, stir } from './life_story.js';
export const toolGrip = new URLSearchParams(globalThis.location?.search).get('lifeToolGrip') !== 'off';

export function spatulaGrip(T, root, spatula) {
  // Keep the heel of the wooden shaft in the steel blade. Rotate the
  // shaft about this joint so its axis passes through the cupped hand
  // without changing the tested cutting edge or wrist trajectory.
  const shaft = spatula.children[0];
  const offset = new T.Vector3(-2.93, 0, -6.53);
  const anchor = new T.Vector3(0, -18.5, 0);
  const swivel = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -0.53);   // spin about the blade's axis that keeps the wrist straightest
  const joint = offset.clone();
  joint.y = -Math.sqrt(anchor.lengthSq() - offset.lengthSq());
  shaft.quaternion.setFromUnitVectors(joint.normalize(), anchor.clone().normalize()).premultiply(swivel);
  shaft.position.copy(anchor).add(new T.Vector3(0, 12.5, 0).applyQuaternion(shaft.quaternion));
  const { frame, hand } = shaftGrip(T);
  return (time) => {
    frame.hands[1]
      .copy(root.quaternion)
      .multiply(spatula.quaternion)
      .multiply(shaft.quaternion)
      .multiply(hand);
    frame.weight = 1 - pulse(time % 14, 0, 6.04, 0.99);
    return frame;
  };
}

// Shared wrap for vertical or tilted 25 mm shafts.
export function shaftGrip(T, braced = false, index = 1, opposeOffset = 0) {
  const sign = index ? 1 : -1;
  const hand = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, -sign, 0), new T.Vector3(0, 0, -1), new T.Vector3(sign, 0, 0)),
  );
  const frame = { hands: [new T.Quaternion(), new T.Quaternion()] };
  const curl = braced ? [0.33, 0.236, 0.22, -0.135] : [0.29, 0.18, 0.15, -0.21];
  vesselGrip(
    T,
    frame,
    curl,
    0.94,
    (braced ? 0.784 : index ? 0.793 : 0.723) + opposeOffset,
    0,
    index,
  );
  const close = frame.grasp,
    axis = new T.Vector3(),
    q = new T.Quaternion();
  const bends = [0.267, 0.262, 0.044, 0];
  frame.pads = curl;
  frame.mids = bends;
  frame.grasp = (arms, k) => {
    if (!k) return;
    const { fingers } = arms.sides[index ? 'R' : 'L'];
    if (fingers.length !== 4) return;
    close(arms, k);
    axis.set(1, 0, 0).applyQuaternion(frame.hands[index]);
    for (let i = 0; i < 4; i++) {
      const joint = fingers[i]?.[1];
      if (joint && bends[i]) arms.turn(joint, q.setFromAxisAngle(axis, -bends[i] * k));
    }
  };
  return { frame, hand };
}

export function panGrip(T, root, handle, link) {
  // The palm rests on the top face. Shorten the wood and span the
  // remaining gap to the bowl with the existing metal ferrule.
  // Turned with the hand on it (12/23), so the forearm runs on into the handle.
  handle.rotation.set(0, -1.64, 0.43, 'YXZ');
  handle.scale.z = 0.68;
  const along = handle.quaternion;
  handle.position.set(-6.6, -3.85, 1.25).applyQuaternion(along);
  const end = new T.Vector3(0, 0, -6.3).applyQuaternion(along).add(handle.position);
  const socket = new T.Vector3(5.9, -4.6, -9.25);
  link.position.lerpVectors(end, socket, 0.5);
  link.scale.z = (socket.distanceTo(end) + 1) / 11;
  link.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), socket.sub(end).normalize());
  const hand = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, 0, -1), new T.Vector3(-1, 0, 0), new T.Vector3(0, 1, 0)),
  );
  const frame = { hands: [new T.Quaternion()] };
  vesselGrip(T, frame, [-0.034, -0.214, -0.362, -0.5], 0.94, 1.39, 0, 0);
  const euler = new T.Euler(),
    eulerQ = new T.Quaternion();
  return (time, contact) => {
    frame.hands[0]
      .copy(root.quaternion)
      .multiply(eulerQ.setFromEuler(euler.set(stir(time).tip, 0, 0.035 * Math.sin(time * 2))))
      .multiply(along)
      .multiply(hand);
    frame.weight = contact?.grip ?? 1;
    return frame;
  };
}
