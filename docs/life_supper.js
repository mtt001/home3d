import { wokSlices } from './life_vegetables.js';
import { smooth } from './life_story.js';

const enabled = new URLSearchParams(globalThis.location?.search).get('lifeSupper') !== 'off';

// A spoonful settles on the far side of the chopsticks. Lay the peppers
// across pairs of rounds, leaving a clear path from the centre to the lip.
// Shape, x/y/z in rice-local cm, yaw, pitch, roll, scale. Fixed offsets
// keep time jumps and repeat visits stable without a per-frame simulation.
const pile = [
  [0, -4.43, 0.61, -0.85,  0.45,  0.04,  0.01, 0.75],
  [1, -2.96, 0.62,  2.78, -0.27, -0.03,  0.04, 0.79],
  [0,  1.02, 0.60,  3.45,  1.73,  0.01, -0.06, 0.76],
  [1, -1.40, 0.63, -3.72, -0.83,  0.04,  0.03, 0.82],
  [3, -2.31, 1.67, -3.52, -0.43,  0.06, -0.05, 0.80],
  [2, -3.96, 1.65,  1.23,  0.42, -0.03,  0.06, 0.77],
  [4,  3.47, 0.62, -0.64,  0.56,  0.06,  0.03, 0.74],
];

// The rice owns the garnish so it follows the bowl to the table and fades
// with the last of the rice on the way to the sink.
export function supper(T, rice, right, mesh) {
  const shapes = enabled && rice && wokSlices(T);
  if (!shapes) return null;
  function piece(parent, index, x, y, z) {
    const m = mesh(parent, shapes[index], 0xffffff, x, y, z);
    m.material.vertexColors = m.material.transparent = true;
    m.scale.setScalar(0.66);
    return m;
  }
  const garnish = pile.map(([shape, x, y, z, yaw, pitch, roll, scale]) => {
    const m = piece(rice, shape, x, y, z);
    m.rotation.set(pitch, yaw, roll, 'YXZ');
    m.scale.setScalar(scale);
    return m;
  });
  const serving = piece(rice, 0, -0.88, 0.58, 0);
  serving.name = 'life-supper-centre';
  const food = piece(right, 0, 0, 0, 0);
  const target = new T.Vector3();
  function place(elapsed, up, lift, size, weight) {
    const cycle = Math.floor(elapsed / 4.6);
    const time = elapsed % 4.6;
    const next = time > 2.36;
    const transfer = smooth((time - 0.32) / 0.27);
    serving.geometry = shapes[(cycle + Number(next)) % 2];
    // The next round comes into view only as the empty sticks return.
    serving.position.y = next ? -0.32 + 0.9 * smooth((time - 3.5) / 0.9) : 0.58;
    serving.visible = !food.visible && (time <= 0.32 || next);
    serving.material.opacity = rice.material.opacity;
    for (const m of garnish) m.material.opacity = rice.material.opacity;
    if (!food.visible) return;
    food.geometry = shapes[cycle % 2];
    // Transfer at full size. Before closure the slice still rests on rice.
    if (transfer < 1) {
      right.worldToLocal(rice.localToWorld(target.copy(serving.position)));
      food.position.lerp(target, 1 - transfer);
    }
    food.rotation.x = -0.26 * transfer - 0.62 * up;
    food.scale.setScalar(0.66 * (time < 0.59 ? 1 : size) * smooth((lift - 0.8) / 0.2));
    food.material.opacity = weight;
  }
  return { food, place };
}
