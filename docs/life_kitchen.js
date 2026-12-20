// Original temporary fixtures. Everything lives in the Life prop cache,
// independent of the scanned boxes, static batches and plan serialization.
import { action, pulse } from './life_story.js';
export function kitchen(T, id, { base, left, right, box, cup, mesh }) {
  const enamel = 0xe7edef,
    steel = 0x83969c,
    wood = 0xb47b48,
    blue = 0x397a99;
  const group = (parent) => {
    const g = new T.Group();
    parent.add(g);
    return g;
  };
  const drops = (parent, color, count = 6) =>
    Array.from({ length: count }, () => cup(parent, color, 0, 0, 0, 0.75, 2));
  if (id === 'fridge') {
    const door = group(base);
    door.name = 'life-fridge-door';
    door.position.set(38, 0, -42);
    box(base, 0x284254, 24, 127, -43, 29, 84, 1);
    for (const y of [99, 136, 162]) box(base, enamel, 24, y, -40, 29, 1, 6);
    box(door, steel, -14, 127, 0, 28, 84, 2);
    box(door, enamel, -24, 119, 2, 1.6, 19, 2);
    const milk = group(base);
    milk.name = 'life-milk';
    cup(milk, enamel, 0, 0, 0, 3.5, 16);
    cup(milk, enamel, 0, 9, 0, 2, 3, 3.5);
    cup(milk, blue, 0, 11, 0, 2.1, 2);
    cup(milk, blue, 0, 1, 0, 3.6, 5);
    return (t, w) => {
      const a = action(id, t);
      door.rotation.y = 1.34 * a.door;
      const grip = pulse(a.t, 2.8, 9.9, 0.25);
      milk.position.set(19, 108, -38).lerp(right.position, grip);
      milk.rotation.x = -0.28 * a.bottle;
    };
  }
  if (id === 'wash') {
    const door = group(base);
    door.name = 'life-sink-door';
    door.position.set(-32, 0, -21);
    box(door, wood, 15, 44, 0, 30, 65, 2);
    box(door, steel, 25, 74, 1, 9, 2, 2);
    const plate = group(left);
    cup(plate, enamel, 7, 0, 0, 11, 2, 9);
    cup(plate, blue, 7, 1, 0, 8, 0.4);
    box(right, 0xe4bb54, 0, -2, 0, 8, 4, 5);
    const tap = cup(base, 0x7cbedd, 0, 97, -50, 0.7, 24);
    return (time) => {
      const { t, rinse } = action(id, time);
      door.rotation.y = -0.46 * pulse(t, 1, 4, 0.85);
      tap.scale.y = rinse;
      plate.scale.setScalar(pulse(t, 2.4, 13.6, 0.9));
      plate.rotation.z = 0.28 * Math.sin(time * 2);
    };
  }
  if (id === 'cook') {
    const drawer = group(base);
    drawer.name = 'life-utensils';
    box(drawer, wood, 10, 71, -21, 23, 12, 2);
    box(drawer, steel, 10, 74, -19, 11, 1, 2);
    box(drawer, wood, 10, 66, -27, 22, 1, 12);
    for (const x of [0, 20]) box(drawer, wood, x, 71, -27, 1, 10, 12);
    const steam = drops(left, 0xffedcf, 3);
    return (time) => {
      const a = action(id, time);
      drawer.position.z = 9 * a.drawer;
      right.scale.multiplyScalar(1 - pulse(a.t, 0, 5.6, 0.7));
      left.rotation.z = 0.055 * Math.sin(time * 2);
      steam.forEach((m, i) => {
        const k = (time * 0.63 + i / 3) % 1;
        m.position.set(16 + 4 * Math.sin(time + i), -4 + 15 * k, -16 + i);
        m.scale.setScalar(Math.sin(Math.PI * k));
      });
    };
  }
  if (id === 'balcony') {
    box(base, wood, 0, 50, -39, 48, 4, 20);
    for (const x of [-19, 19]) box(base, wood, x, 25, -39, 3, 50, 15);
    for (const x of [-12, 11]) {
      cup(base, 0xba5935, x, 58, -39, 9, 13, 6);
      cup(base, 0x493425, x, 65, -39, 8, 0.7);
      for (let i = 0; i < 6; i++) {
        const leaf = mesh(
          base,
          new T.SphereGeometry(1, 7, 4),
          i % 2 ? 0x477c44 : 0x8cb960,
          x + 4 * Math.cos(i * 2.4),
          70 + i,
          -39 + 4 * Math.sin(i * 2.4),
        );
        leaf.scale.set(3, 10, 2);
        leaf.rotation.z = Math.cos(i * 2.4);
      }
    }
    const water = drops(base, 0x6fbeda);
    return (time) => {
      right.rotation.x = -0.45 - 0.3 * Math.sin(time * 2);
      water.forEach((m, i) => {
        const k = (time * 1.7 + i / 6) % 1;
        m.position.set(Math.sin(time * 3) * 4, 96 - 26 * k, -40 + (i % 3));
        m.scale.setScalar(Math.sin(k * Math.PI));
      });
    };
  }
  if (id === 'feed') {
    const bag = group(right);
    box(bag, blue, 0, 2, 0, 11, 19, 7);
    box(bag, enamel, 0, 2, -3.6, 8, 7, 0.4);
    const grain = drops(base, 0xb07539, 9);
    const meals = [-13, 14].map((x) => box(base, 0x995c31, x, 15.5, -38, 18, 3, 11));
    return (time) => {
      const { t, pour, side } = action(id, time);
      bag.rotation.x = 1.9 * pour;
      grain.forEach((m, i) => {
        const k = (time * 1.6 + i / 9) % 1;
        m.position.set(-13 + 27 * side + 2 * Math.sin(i * 5), 91 - 75 * k, -37 - (i % 3));
        m.scale.setScalar(pour);
      });
      meals.forEach((m, i) => (m.scale.y = pulse(t, 3 + i * 5, 14, 1)));
    };
  }
}
