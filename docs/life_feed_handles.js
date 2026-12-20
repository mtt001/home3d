import { smooth } from './life_story.js';
import { shaftGrip } from './life_tool_grip.js';
export const handled = new URLSearchParams(globalThis.location?.search).get('lifeFeedHandles') !== 'off';

export function feedHandles(T, root, right, jar, mesh) {
  // Keep the original palm sockets and outlet. Narrow the shell between the two hubs.
  for (const part of jar.children) {
    part.scale.x *= 0.69;
    part.position.x *= 0.69;
  }
  const pivot = new T.Group();
  pivot.position.copy(jar.position);
  right.add(pivot);
  const grips = [-1, 1].map((sign, i) => {
    const wrap = shaftGrip(T, false, i);
    const yaw = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -1.28 * sign);
    wrap.hand.premultiply(yaw);
    const at = new T.Vector3(-2.93 * sign, 0, -6.53).applyQuaternion(yaw);
    at.x += sign * 7;
    const bar = mesh(pivot, new T.CylinderGeometry(1.25, 1.25, 17, 20), 0xffba54, at.x, 0, at.z);
    bar.name = 'life-feed-grip-' + i;
    const axle = mesh(pivot, new T.CylinderGeometry(1.45, 1.45, 0.65, 16), 0xffba54, sign * 4.4, 0, 0);
    axle.rotation.z = Math.PI / 2;
    for (const j of [-1, 1]) {
      const points = [
        at.clone().setY(j * 8.4),
        new T.Vector3(sign * 11, j * 9.8, -4.6),
        new T.Vector3(sign * 6, j * 8.7, -3.9),
        new T.Vector3(sign * 4.7, j * 4, -2),
        new T.Vector3(sign * 4.4, 0, 0),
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
      g.close = smooth((contact?.grip ?? 1) * 1.3);
      if (g.close < 1) {
        contact.hold = 0;
        approach(contact.aim, -1, 1 - g.close, 1);
      }
    }
    return g;
  }
  // Lead with open palms, then curl in from opposite sides of the two bars.
  function approach(point, sign, free, reach) {
    point[0] += sign * 3.5 * free * reach;
    point[1] -= (3 + 7 * free) * free * reach;
  }
  return (frame, points, pour) => {
    // The jar tips on the axle, so the wrists follow only part of its pitch.
    pivot.rotation.x = -0.68 * pour;
    for (let i = 0; i < 2; i++) {
      const g = grips[i];
      g.frame.hands[i].copy(root.quaternion).multiply(pivot.quaternion).multiply(g.hand);
    }
    grips[1].frame.weight = 1;
    const left = grips[0].frame;
    left.weight = smooth(frame.brace / 0.73);
    left.close = smooth((frame.brace - 0.76) / 0.24);
    approach(points[0], 1, 1 - left.close, smooth(frame.brace / 0.5));
    frame.handle = handle;
  };
}
