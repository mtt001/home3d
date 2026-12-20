import { wokSlices } from './life_vegetables.js';
import { smooth } from './life_story.js';

const enabled = new URLSearchParams(globalThis.location?.search).get('lifeSupper') !== 'off';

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
  const garnish = [2, 1, 3, 4, 0, 2, 1].map((shape, i) => {
    const a = (i + 0.5) * 2 * Math.PI / 7;
    const m = piece(rice, shape, 4.6 * Math.cos(a), 0.57, 4.6 * Math.sin(a));
    m.rotation.set(0.12 * Math.sin(a), -a + 0.4, 0.08);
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
