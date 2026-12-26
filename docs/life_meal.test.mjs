// The meals of the day, measured on the posed figure: what he holds touches his hand and never enters it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { handMeter, surface } from '../tools/hand_contact.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { MEALS, DISHES, dishOf } from './life_house.js';

// Props of every meal stay built: take the one that is on show.
const shown = (root, name) => {
  let found;
  root.traverse((o) => {
    let p = o;
    while (p && p.visible) p = p.parent;
    if (!found && !p && o.name === name) found = o;
  });
  return found;
};
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);

// The hand is posed by what he holds, not by the dish: one meal for each tool.
// Besides one for each tool: every dish he can be asked for by name.
const dishes = Object.values(DISHES).flatMap((d) => d.menu);
for (const [name, tool, food] of new Map([...Object.values(MEALS).flat().map((m) => [m[1], m]), ...dishes.map((m) => [m[0], m])]
  .map(([, m]) => [m[0], m])).values()) {
  const menu = { name, tool, food };
  test(`${menu.name}: the right hand holds it, the left holds the bowl, the tip reaches his lips`, { skip }, async () => {
    const { avatar, THREE: T, bone } = await load();
    const life = { ...station('eat', model.furniture, nav, nav.spawn()), weight: 1, choreography: true, menu };
    const seat = life.seat;
    const opts = { visible: true, dt: 1 / 30, x: seat.x, z: seat.y, yaw: life.yaw, seated: true, seatOffset: seat.seatOffset, life };
    const right = handMeter(T, avatar.root, 'r'), left = handMeter(T, avatar.root, 'l');
    const worst = { gap: 0, depth: 0, left: 0, leftDepth: 0, mouth: Infinity };
    // Two whole mouthfuls after he has picked up, then late ones.
    for (let frame = 0; frame < 1100; frame++) {
      life.t = frame / 30;
      avatar.update(opts);
      const cycle = (life.t - 2.3) % 4.6;
      if (life.t < 3 || (life.t > 11.5 && life.t < 30) || frame % 8) continue;
      right.pose();
      const root = avatar.root;
      const parts = menu.tool === 'chopsticks' || menu.tool === 'classic'
        ? shown(root, 'life-L').parent.children.find((o) => o.name === 'life-R').children.slice(0, 2)
        : [shown(root, menu.tool === 'spoon' ? 'life-spoon-eating' : 'life-finger-food')];
      assert.equal(parts.length, menu.tool === 'chopsticks' || menu.tool === 'classic' ? 2 : 1);
      for (const part of parts) {
        assert.ok(part.visible, 'held at ' + life.t);
        const m = right.measure(surface(T, part.isMesh ? part : part.children[0], 0.5));
        worst.gap = Math.max(worst.gap, m.gap);
        worst.depth = Math.max(worst.depth, m.depth);
      }
      if (cycle > 2.1 && cycle < 2.5) {
        const lip = bone('head').localToWorld(new T.Vector3(0, -0.0257, 0.254));
        const end = parts[0].isMesh ? parts[0].localToWorld(new T.Vector3(0, 0, -12))
          : parts[0].localToWorld(new T.Vector3(0, menu.tool === 'spoon' ? 12.8 : 7, 0));
        worst.mouth = Math.min(worst.mouth, end.distanceTo(lip));
      }
      if (frame % 80 === 0) {
        left.pose();
        const bowl = shown(root, 'life-dinner-bowl');
        const m = left.measure(surface(T, bowl.isMesh ? bowl : bowl.children[0], 1.2));
        worst.left = Math.max(worst.left, m.gap);
        worst.leftDepth = Math.max(worst.leftDepth, m.depth);
      }
    }
    avatar.update({ ...opts, life: null });
    console.log(menu.name, menu.tool, Object.entries(worst).map(([k, v]) => k + '=' + v.toFixed(2)).join(' '));
    assert.ok(worst.gap <= 1, `right hand ${worst.gap} cm from what it holds`);
    assert.ok(worst.depth <= 0.1, `${worst.depth} cm of it inside the right hand`);
    assert.ok(worst.left <= 1 && worst.leftDepth <= 0.1, `bowl: gap ${worst.left}, inside ${worst.leftDepth}`);
    assert.ok(worst.mouth < 4, `${worst.mouth} cm short of his lips`);
  });
}

test('the bowl goes to the sink in his hand, not beside it', { skip }, async () => {
  const { avatar } = await load();
  const T = (await load()).THREE;
  const eat = { ...station('eat', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  for (let i = 0; i < 90; i++) avatar.update({ visible: true, dt: 1 / 30, x: eat.seat.x, z: eat.seat.y, yaw: eat.yaw,
    seated: true, seatOffset: eat.seat.seatOffset, life: { ...eat, t: i / 30 } });
  const hand = handMeter(T, avatar.root, 'l');
  let gap = 0, depth = 0;
  for (let t = 1.2; t <= 3; t += 0.15) {
    // The meal's own pose carries the bowl as he gets up (owner_life.js).
    for (let i = 0; i < 2; i++) avatar.update({ visible: true, dt: 1 / 30, x: eat.end.x, z: eat.end.y, yaw: eat.yaw,
      life: { ...eat, t: 4, weight: 1, carryTime: t, setDown: 2 } });
    hand.pose();
    const bowl = shown(avatar.root, 'life-dinner-bowl');
    const m = hand.measure(surface(T, bowl.isMesh ? bowl : bowl.children[0], 1.2));
    console.log(t.toFixed(2), m.gap.toFixed(2), m.depth.toFixed(2));
    gap = Math.max(gap, m.gap);
    depth = Math.max(depth, m.depth);
  }
  avatar.update({ visible: true, dt: 1 / 30, x: eat.end.x, z: eat.end.y, yaw: eat.yaw, life: null });
  console.log('carried bowl gap', gap.toFixed(2), 'inside', depth.toFixed(2));
  assert.ok(gap <= 1 && depth <= 0.1, `gap ${gap}, inside ${depth}`);
});

test('asked for by name: the dish of the day, coffee only after toast or 蛋餅', () => {
  const day = (n) => Date.UTC(2026, 0, 1 + n, 12);
  assert.deepEqual([0, 1].map((n) => dishOf('breakfast', day(n)).food).sort(), ['danbing', 'toast']);
  assert.ok(dishOf('breakfast', day(0)).coffee);
  assert.equal(dishOf('noodles', day(0)).tool, 'chopsticks');
  assert.equal(dishOf('noodles', day(0)).coffee, false);
  assert.equal(dishOf('fruit', day(0)).slot, '水果');
});

test('the food gets less and only hot food steams', { skip }, async () => {
  const { THREE: T } = await load();
  const { dressBowl } = await import('./life_meal.js');
  const mesh = (parent, geometry, color, x, y, z) => {
    const m = new T.Mesh(geometry, new T.MeshStandardMaterial({ color }));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  for (const food of ['toast', 'danbing', 'noodles', 'fruit']) {
    const bowl = new T.Group(), rice = mesh(bowl, new T.SphereGeometry(5), 0xffffff, 0, 3, 0);
    const eaten = dressBowl(T, bowl, rice, food, mesh), dish = bowl.getObjectByName('life-meal-food');
    const left = () => food === 'noodles' ? dish.scale.x : dish.children.filter((m) => m.visible).length;
    eaten(0, 1);
    const full = left(), steam = () => bowl.children.filter((m) => m.name === 'life-steam' && m.visible).length;
    assert.equal(steam() > 0, food === 'noodles' || food === 'danbing', food);
    eaten(0.5, 2);
    assert.ok(left() < full, food + ' gets less');
    eaten(1, 3);
    assert.equal(steam(), 0);
  }
});
