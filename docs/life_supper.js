import { riceBite } from './life_rice_bite.js';
import { riceScoops } from './life_rice.js';
import { wokSlices } from './life_vegetables.js';
import { smooth } from './life_story.js';

const enabled = new URLSearchParams(globalThis.location?.search).get('lifeSupper') !== 'off';

// A spoonful settles on the far side of the chopsticks. Lay the peppers
// across pairs of rounds, leaving a clear path from the centre to the lip.
// Shape, x/y/z in rice-local cm, yaw, pitch, roll, scale. Fixed offsets
// keep time jumps and repeat visits stable without a per-frame simulation.
const pile = [
  [0, -4.43, 0.61, -0.85,  0.45,  0.04,  0.01, 0.75],
  [0, -2.96, 0.62,  2.78, -0.27, -0.03,  0.04, 0.79],
  [1,  1.02, 0.60,  3.45,  1.73,  0.01, -0.06, 0.76],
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
  // Take the exposed courgette first, then remove both bridging strips
  // before their supports. Derive the whole plate from time, including seeks.
  const order = [serving, ...[2, 5, 4, 1, 6, 3, 0].map(i => garnish[i])];
  const shift = new T.Vector3(), target = new T.Vector3();
  const grips = order.map(m => {
    // A pepper's origin is in the opening of the crescent.
    const strip = shapes.indexOf(m.geometry) >= 2;
    return new T.Vector3(strip ? 1.35 * m.scale.x : 0, 0, 0).applyQuaternion(m.quaternion);
  });
  const grain = riceBite(T, rice.material?.map);
  const vegetables = food.material;
  const plain = (rice.material ?? vegetables).clone();
  const centre = serving.position;
  const scoops = riceScoops(T, rice, centre);
  function reach(cycle, time, hand, settle) {
    const index = cycle + Number(time > 2.55);
    shift.set(0, 0, 0);
    if (!order[index]) {
      if (!scoops) return;
      scoops.aim(index - order.length, shift);
      const follow = time > 2.55 ? smooth((time - 2.85) / 1.17) : 1 - smooth((time - 0.61) / 0.49);
      shift.multiplyScalar(follow * settle);
    } else {
      // Begin aiming on the return stroke. Draw the selected piece inward
      // while closing the sticks, then rejoin the original lift to the lip.
      const amount = time > 2.55 ? smooth((time - 2.85) / 1.17) : 1 - smooth((time - 0.32) / 0.27);
      shift.subVectors(order[index].position, centre).add(grips[index]).multiplyScalar(amount * settle);
    }
    hand[0] += shift.x;
    hand[1] -= shift.z;
    hand[2] += shift.y;
  }
  let selected = serving;
  function place(cycle, time, up, lift, size, weight) {
    const transfer = smooth((time - 0.32) / 0.27);
    const source = order[cycle];
    scoops?.dig(cycle - order.length + smooth((time - 0.52) / 0.36));
    // Keep the existing pickup marker on the current vegetable.
    if (selected !== source) {
      if (selected) selected.name = '';
      selected = source;
      if (selected) selected.name = 'life-supper-centre';
    }
    for (let i = 0; i < order.length; i++) {
      const m = order[i];
      m.visible = i > cycle || (i === cycle && time <= 0.32);
      m.material.opacity = rice.material.opacity;
    }
    if (!food.visible) return;
    food.material = source ? vegetables : plain;
    food.geometry = source ? source.geometry : grain;
    food.material.opacity = weight;
    food.rotation.set(-0.26 * transfer - 0.62 * up, 0, 0);
    const fade = smooth((lift - 0.8) / 0.2);
    if (!source) {
      food.scale.setScalar(size * fade);
      return;
    }
    food.quaternion.slerp(source.quaternion, 1 - transfer);
    food.scale.setScalar(source.scale.x * (time < 0.59 ? 1 : size) * fade);
    if (transfer < 1) {
      target.copy(source.position).add(grips[cycle]).lerp(centre, transfer);
      right.worldToLocal(rice.localToWorld(target));
      food.position.lerp(target, 1 - transfer);
    }
    // Keep the solid part of a pepper between the tips, including at the lip.
    target.set(grips[cycle].length(), 0, 0).applyQuaternion(food.quaternion);
    food.position.addScaledVector(target, -food.scale.x / source.scale.x);
  }
  function squeeze(cycle, up) {
    if (!order[cycle]) return 0.14;
    const width = grips[cycle].lengthSq() ? 0.13 : -(order[cycle].scale.x - 0.66) * (0.5 + 0.7 * up);
    return width + 0.61 * up + 0.32 * up * (1 - up);
  }
  return { food, place, reach, shift, squeeze };
}
