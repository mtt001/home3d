import { extendedLife, pulse, smooth } from './life_story.js';
export const remoteEnabled =
  extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeRemote') !== 'off';
export function makeRemote(T, { right, root, head, box, cup }) {
  const body = new T.Group();
  right.add(body);
  body.name = 'life-remote';
  body.position.set(-4.45, 0.1, -6);
  const shell = 0x203646;
  box(body, shell, 0, 0, 0, 4.6, 1.8, 14);
  for (const s of [-1, 1]) cup(body, shell, 0, 0, s * 7, 2.3, 1.8);
  cup(body, 0x90aabb, 0.78, 1, -1.5, 1.37, 0.28);
  const key = cup(body, 0xff8648, 0.85, 1.34, -1.5, 1.04, 0.58);
  key.name = 'life-remote-key';
  const led = box(body, 0x607586, 0, 0.94, -8, 1.3, 0.28, 0.51);
  led.name = 'life-remote-led';
  for (const z of [-4.1, -6.1, 2.55, 4.7])
    for (const x of [-0.97, 0.97]) box(body, z < 0 ? 0xe2eadf : 0x627988, x, 1, z, 1.36, 0.38, 1.05);
  const axis = new T.Vector3(1, 0, 0),
    q = new T.Quaternion(),
    dir = new T.Vector3(),
    screen = new T.Vector3(),
    eye = new T.Vector3(),
    face = new T.Vector3(),
    wrist = new T.Vector3();
  // Palm +Y follows the fingers. -Z faces the side of the case.
  const hand = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, -1, 0), new T.Vector3(0, 0, -1), axis),
  );
  const frame = { hands: [null, new T.Quaternion()], brace: 0 };
  const front = new T.Vector3(0, 0, -1);
  const around = new T.Vector3();
  frame.thumb = (arms) => {
    const thumb = arms.sides.R.thumb;
    if (!thumb) return;
    around.set(0, 1, 0).applyQuaternion(right.quaternion).applyQuaternion(root.quaternion);
    arms.turn(thumb, q.setFromAxisAngle(around, 0.58 * frame.pick));
    around.copy(axis).applyQuaternion(right.quaternion).applyQuaternion(root.quaternion);
    arms.turn(thumb, q.setFromAxisAngle(around, (0.4 - 0.24 * frame.press) * frame.pick));
    around.set(0, 0, 1).applyQuaternion(right.quaternion).applyQuaternion(root.quaternion);
    arms.turn(thumb, q.setFromAxisAngle(around, (-0.28 + 0.38 * frame.press) * frame.pick));
  };
  return (pose, points, arms) => {
    const { t, weight } = pose,
      beat = t % 10;
    const aim = pulse(beat, 3.2, 7.14, 1.17),
      check = pulse(beat, 1.23, 4.72, 1.04);
    const press = pulse(beat, 4.85, 5.62, 0.24);
    const raise = smooth((t - 0.95) / 1.23);
    body.position.x = -4.45 + 0.55 * press;
    // The wall mesh can be rebuilt. Read its live centre without changing
    // the saved power state or the current programme.
    const tv = globalThis.__tvScreenMesh;
    if (tv?.getWorldPosition) root.worldToLocal(tv.getWorldPosition(screen));
    else screen.set(0, 90 - root.position.y, -225);
    // Bring the wrist across the lap so the forearm follows the case
    // toward the offset 4C screen. Keep the neutral reach without a TV.
    const target = (points[1] = [
      15 - (tv?.getWorldPosition ? 14 : 3) * aim,
      19 + (tv?.getWorldPosition ? 17 : 19) * aim + 4 * check,
      76 + 20 * aim + 7 * check,
    ]);
    wrist.set(target[0], target[2] - root.position.y, -target[1]);
    // First aim from the wrist, then correct for the off-centre grip.
    dir.copy(screen).sub(wrist).normalize();
    right.quaternion.setFromUnitVectors(front, dir);
    dir.copy(screen).sub(wrist).sub(around.copy(body.position).applyQuaternion(right.quaternion)).normalize();
    right.quaternion
      .setFromUnitVectors(front, dir)
      .slerp(q.setFromAxisAngle(axis, 0.37 * check - 0.12 * (1 - check)), 1 - aim);
    frame.hands[1]
      .copy(root.quaternion)
      .multiply(right.quaternion)
      .multiply(q.setFromAxisAngle(axis, -0.47))
      .multiply(hand);
    frame.pick = raise * weight;
    frame.press = press;
    key.position.y = 1.34 - 0.27 * press;
    led.material.emissive.setHex(0x31ffb4).multiplyScalar(press * 2);
    if (head) {
      head.localToWorld(dir.set(0, 0.211, 0.256));
      root.localToWorld(eye.copy(screen)).sub(dir).normalize();
      around.copy(body.position).add(key.position).applyQuaternion(right.quaternion).add(wrist);
      root.localToWorld(around).sub(dir).normalize();
      eye.lerp(around, check).normalize();
      face.set(0, -0.31 * check, 1).transformDirection(head.matrixWorld);
      arms.turn(head, q.setFromUnitVectors(face, eye), weight * raise);
    }
    return frame;
  };
}
