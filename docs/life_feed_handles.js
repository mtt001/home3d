import { smooth } from './life_story.js';
import { shaftGrip } from './life_tool_grip.js';
export const handled = new URLSearchParams(globalThis.location?.search).get('lifeFeedHandles') !== 'off';

const search = new URLSearchParams(globalThis.location?.search);
// The bars stay where they are on the jar. Each hand meets its bar from
// behind, fingers forward in line with the forearm, so the wrists sit outside
// the difference between the two grips. [x, z] per hand, centimetres.
const grip = (yaw, sign) => [
  -2.93 * sign * Math.cos(yaw) - 6.53 * Math.sin(yaw),
  2.93 * sign * Math.sin(yaw) - 6.53 * Math.cos(yaw),
];
const handYaw = -0.1;
export const feedShift = [-1, 1].map((sign) =>
  handled && search.get('lifeServe') !== 'off'
    ? grip(-1.28 * sign, sign).map((v, i) => v - grip(-handYaw * sign, sign)[i])
    : [0, 0],
);

export function feedHandles(T, root, right, jar, mesh) {
  // Hands meet the back of the side grips. The jar pivots further forward
  // between the two short brackets, leaving room for the thumbs.
  const depth = 9.5,
    drop = 4;
  const offset = new T.Vector3();
  for (const part of jar.children) {
    part.scale.x *= 1.26;
    part.position.x *= 1.26;
  }
  const pivot = new T.Group();
  const seat = jar.position.clone();
  const [sx, sz] = feedShift[1];
  pivot.position.set(seat.x - sx, seat.y, seat.z - sz);
  pivot.name = 'life-feed-jar';
  right.add(pivot);
  const grips = [-1, 1].map((sign, i) => {
    const wrap = shaftGrip(T, false, i, i ? 0.002 : -0.098);
    const yaw = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -1.28 * sign);
    wrap.hand.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -handYaw * sign));
    const at = new T.Vector3(-2.93 * sign, 0, -6.53).applyQuaternion(yaw);
    at.x += sign * 7;
    const bar = mesh(pivot, new T.CylinderGeometry(1.25, 1.25, 13.6, 20), 0x257680, at.x, 1.4, at.z);
    bar.name = 'life-feed-grip-' + i;
    const axle = mesh(
      pivot,
      new T.CylinderGeometry(1.45, 1.45, 0.65, 16),
      0xffba54,
      sign * 8.15,
      -drop,
      -depth,
    );
    axle.rotation.z = Math.PI / 2;
    for (const j of [-1, 1]) {
      const points = [
        at.clone().setY(j < 0 ? -5 : 7.6),
        new T.Vector3(sign * 11.3, j < 0 ? -5.8 : 8.4, -7.6),
        new T.Vector3(sign * 9.2, j < 0 ? -5 : 7, -9.2),
        new T.Vector3(sign * 8.4, j * 2 - 3, -depth),
        new T.Vector3(sign * 8.15, -drop, -depth),
      ];
      mesh(
        pivot,
        new T.TubeGeometry(new T.CatmullRomCurve3(points), 20, 0.83, 8, false),
        0x185765,
        0,
        0,
        0,
      ).name = 'life-feed-rail';
    }
    return wrap;
  });
  function handle(i, contact) {
    const g = grips[i].frame;
    if (i) {
      g.close = smooth((contact?.grip ?? 1) * 1.3) ** 1.5;
      // Come in from his right and settle back as the fingers close; the
      // approach runs a little longer than the curl so no tip cuts the bar.
      const free = 1 - smooth((contact?.grip ?? 1) * 1.191);
      if (g.close < 1 || free > 0) {
        contact.hold = 0;
        contact.aim[0] += 7.2 * free ** 1.735;
        contact.aim[1] -= (0.9 + 10 * free) * free;
      }
    }
    return g;
  }
  // Lead with open palms, then curl in from opposite sides of the two bars.
  function approach(point, sign, free, reach) {
    point[0] += sign * 7 * free * reach;
    point[1] -= (6 * free - 2) * free * reach;
  }
  // Solve the grip frame from the original target for the centre of the
  // vessel. The same offset places the pivot axle back at that centre.
  function locate(pour) {
    pivot.rotation.x = -0.68 * pour;
    // The jar holds its place while the right wrist, which tips with it,
    // stays at the same spot beside the axle.
    offset.set(sx, 0, sz).applyQuaternion(pivot.quaternion);
    pivot.position.copy(seat).sub(offset);
    offset.set(0, -drop, -depth).applyQuaternion(pivot.quaternion);
    jar.position.copy(pivot.position).add(offset);
    return offset;
  }
  const update = (frame, points) => {
    // The jar tips on the axle, so the wrists follow only part of its pitch.
    for (let i = 0; i < 2; i++) {
      const g = grips[i];
      g.frame.hands[i].copy(root.quaternion).multiply(pivot.quaternion).multiply(g.hand);
    }
    grips[1].frame.weight = 1;
    const left = grips[0].frame;
    left.weight = smooth(frame.brace / 0.73);
    left.close = smooth((frame.brace - 0.76) / 0.24);
    approach(points[0], -1, 1 - left.close, smooth(frame.brace / 0.5));
    frame.handle = handle;
  };
  return { locate, update };
}
