// Home3D · The meals of the day in the dinner bowl, and how the right hand holds what he eats with.
import { smooth } from './life_story.js';

// Fitted to the posed hand, in the palm's own axes (cm): a point of the grip and the way to the tip.
// Every line passes between thumb and fingers without entering either (life_meal.test.mjs).
export const GRIP = {
  chopsticks: { at: [[-4.134, 8.542, -1.103], [-4.286, 8.077, -0.362]], tip: [-2.291, 19.402, -9.744], across: [0, -0.72, 0.69] },
  spoon: { at: [-4.948, 8.035, -1.635], dir: [0.23, 0.473, -0.851], length: 13 },
  hand: { at: [-4.738, 7.278, -4.796], dir: [0.291, 0.451, -0.843], length: 7 },
};
const RICE = { congee: 0xf7f4ea, noodles: 0xe6c27a, beef: 0x8a3b12, fried: 0xf1ca55, curry: 0xf6f1e4, dumplings: 0xf6f1e4 };
const HOT = ['noodles', 'beef', 'congee', 'curry', 'fried', 'dumplings', 'danbing'];
const BITE = { danbing: 0xf0c96a, toast: 0xf0c773, fruit: 0xf4d35e, dumplings: 0xf3e4bd, fried: 0xf1ca55, curry: 0xb9782a, noodles: 0xf2dc9a, beef: 0x6b3218, congee: 0xf7f4ea };

/** Change what lies in the rice bowl (radius 8, rim at y 4.5) and return the pieces that are eaten. */
export function dressBowl(T, bowl, rice, food, mesh) {
  const group = new T.Group();
  group.name = 'life-meal-food';
  bowl.add(group);
  const ball = (color, x, y, z, r, sx = 1, sy = 1, sz = 1) => {
    const m = mesh(group, new T.SphereGeometry(r, 10, 8), color, x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  };
  const around = (n, r, fn) => {
    for (let i = 0; i < n; i++) {
      const d = r * Math.sqrt((i + 0.5) / n);
      fn(d * Math.cos(i * 2.4), d * Math.sin(i * 2.4), i);
    }
  };
  const pieces = food === 'toast' || food === 'fruit' || food === 'dumplings' || food === 'danbing';
  // The caller shows and hides the rice every frame, so pieces shrink it away instead.
  if (pieces) rice.scale.setScalar(1e-4);
  else rice.material.color?.setHex(RICE[food]);
  if (food === 'toast') {
    mesh(group, new T.BoxGeometry(6.5, 1.4, 5.5), 0xa8661f, -1.6, 1.2, -1).rotation.y = 0.3;
    mesh(group, new T.BoxGeometry(6.5, 1.4, 5.5), 0xf0c773, -1.2, 2.6, -0.6).rotation.y = 0.1;
    ball(0xfffdf4, 2.6, 2.8, 2, 3, 1, 0.2, 1);
    ball(0xf7a81b, 2.6, 3.5, 2, 1.2, 1, 0.6, 1);
  } else if (food === 'danbing') {
    // Rolled and cut across: the yellow wrapper, egg and scallion showing at the ends.
    for (let i = 0; i < 6; i++) {
      const x = (i % 3 - 1) * 4.3, z = (i < 3 ? -1.9 : 1.9);
      const roll = mesh(group, new T.CylinderGeometry(1.5, 1.5, 3.6, 14), 0xf0c96a, x, 1.7, z);
      roll.rotation.z = Math.PI / 2;
      for (const end of [-1, 1]) {
        const cut = mesh(roll, new T.CylinderGeometry(1.05, 1.05, 0.12, 12), 0xf7b32b, 0, end * 1.81, 0);
        mesh(cut, new T.SphereGeometry(0.3, 6, 4), 0x4f8f3a, 0.4, end * 0.06, -0.3);
        mesh(cut, new T.SphereGeometry(0.25, 6, 4), 0x4f8f3a, -0.45, end * 0.06, 0.35);
      }
    }
  } else if (food === 'fruit') {
    // Apple wedges, orange crescents, banana rounds and grapes.
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.3;
      const wedge = mesh(group, new T.SphereGeometry(2.6, 12, 8, 0, 1.1), 0xfff1c4, 3.6 * Math.cos(a), 2.4, 3.6 * Math.sin(a));
      wedge.rotation.set(Math.PI / 2, 0, -a);
      wedge.material.side = T.DoubleSide;
      mesh(wedge, new T.TorusGeometry(2.6, 0.22, 5, 14, Math.PI), 0xc9302c, 0, 0, 0).rotation.set(0, -0.2, -Math.PI / 2);
    }
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + 1.1;
      const slice = mesh(group, new T.TorusGeometry(2, 0.85, 8, 12, 2.4), 0xf59a23, 2.4 * Math.cos(a), 3.6, 2.4 * Math.sin(a));
      slice.rotation.set(Math.PI / 2, 0, a);
    }
    around(4, 3, (x, z) => {
      const round = mesh(group, new T.CylinderGeometry(1.4, 1.4, 0.7, 12), 0xf6e58d, x, 4.6, z);
      mesh(round, new T.CylinderGeometry(0.55, 0.55, 0.05, 8), 0xd9b84a, 0, 0.37, 0);
    });
    around(7, 5.4, (x, z, i) => ball(i % 2 ? 0x6b3f86 : 0x86b33c, x, 3.2, z, 1.15, 1, 1.2, 1));
  } else if (food === 'dumplings') {
    around(6, 5, (x, z, i) => ball(0xf3e4bd, x, 2.4, z, 2.3, 1.1, 0.55, 0.65).rotation.set(0, i, 0));
  } else if (food === 'noodles' || food === 'beef') {
    around(8, 4, (x, z, i) => {
      const strand = mesh(group, new T.TorusGeometry(2 + (i % 3) * 0.4, 0.25, 5, 18, 4.6), 0xf2dc9a, x, 4.6, z);
      strand.rotation.set(Math.PI / 2, 0, i * 1.7);
    });
    if (food === 'beef') around(4, 3.5, (x, z) => mesh(group, new T.BoxGeometry(2.2, 1.4, 1.8), 0x5a2a14, x, 5.2, z));
    around(6, 4.5, (x, z) => ball(0x4f8f3a, x, 5, z, 0.55, 1.4, 0.6, 1));
  } else if (food === 'congee') {
    around(8, 4.5, (x, z, i) => ball(i % 3 ? 0x5e7a2c : 0xb8442c, x, 4.5, z, 0.6));
  } else if (food === 'curry') {
    ball(0x9a5b12, 2.6, 3.8, 0, 4, 1, 0.3, 1.2);
    around(5, 2.6, (x, z, i) => mesh(group, new T.BoxGeometry(1.4, 1.4, 1.4), i % 2 ? 0xe0781f : 0xd9b46a, x + 2.6, 4.9, z));
  } else {
    around(16, 4.5, (x, z, i) => ball([0x4f8f3a, 0xe0661f, 0xfff0a6][i % 3], x, 4.4, z, 0.55));
  }
  // Steam from what is hot: soft puffs that rise, spread and thin out above the bowl.
  const steam = HOT.includes(food) ? [0, 1, 2, 3, 4].map((i) => {
    const puff = mesh(bowl, new T.SphereGeometry(1.1, 8, 6), 0xffffff, 0, 8, 0);
    puff.name = 'life-steam';
    puff.material.transparent = true;
    puff.material.depthWrite = false;
    puff.userData.excludeFromAR = true;
    puff.visible = false;
    return puff;
  }) : [];
  // Pieces go one by one; a heap of rice or noodles sinks.
  return function eaten(share, time = 0) {
    for (const [i, puff] of steam.entries()) {
      const u = (time * 0.33 + i / steam.length) % 1;
      puff.visible = share < 0.9;
      puff.position.set((i - 2) * 1.7 + Math.sin(time * 1.3 + i * 2) * u * 1.6, 6 + u * 13, Math.cos(i * 2.4) * 2.5);
      puff.scale.set(0.6 + u, 1 + u * 1.2, 0.6 + u);
      puff.material.opacity = 0.3 * Math.sin(Math.PI * u) * (1 - share);
    }
    if (pieces) group.children.forEach((m, i) => { m.visible = i >= Math.floor(share * group.children.length); });
    else {
      group.position.y = 0.4 - 2 * share;
      group.scale.setScalar(1 - 0.3 * share);
      group.visible = share < 0.99;
    }
    group.children.forEach((m) => { m.material.transparent = true; });
  };
}

/** The spoon, or the piece held in the fingers, lying along the grip line in the hand. */
export function utensil(T, right, tool, food, mesh) {
  const group = new T.Group();
  group.name = 'life-' + (tool === 'spoon' ? 'spoon-eating' : 'finger-food');
  right.add(group);
  const bar = (r, from, to, color) => mesh(group, new T.CylinderGeometry(r, r, to - from, 14), color, 0, (from + to) / 2, 0);
  if (tool === 'spoon') {
    bar(0.45, -3, 11.6, 0xc9ced3);
    mesh(group, new T.SphereGeometry(1.7, 12, 8), 0xc9ced3, 0, 12.8, 0).scale.set(1, 1.3, 0.4);
  } else bar(1.25, -2, 7, BITE[food]);
  const morsel = mesh(group, new T.SphereGeometry(1.2, 10, 8), BITE[food], 0, tool === 'spoon' ? 13 : 7, tool === 'spoon' ? 0.7 : 0);
  morsel.name = 'life-morsel';
  return { group, morsel };
}

export const carrying = (time) => smooth((time - 0.32) / 0.27) - smooth((time - 2.11) / 0.25);
