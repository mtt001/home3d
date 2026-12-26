import { applyKitchenPhoto } from './kitchen_photo.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { pulse, FRIDGE_STAND } from './life_story.js';
import { createNav } from './fpv_nav.js';
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('4C milk: separate cap, tip to lower lip, reseal and return before door closes', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav = createNav(model, () => model.furniture);
  const a = station('fridge', model.furniture, nav, nav.spawn());
  const { avatar, THREE: T, bone } = await load();
  const { root } = avatar;
  const pose = { ...a, choreography: true, weight: 1 };
  const opts = { visible: true, x: a.end.x, z: a.end.y, yaw: a.yaw, dt: 1 / 60 };
  const find = (name) => root.getObjectByName('life-milk' + name);
  const outfit = root.getObjectByName('outfit-baked');
  const pads = outfit.userData.parts.filter((p) =>
    /^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-[lr]/.test(p.name),
  );
  const v = new T.Vector3();
  const distance = (obj, side, r, h) => {
    let d = Infinity;
    for (const p of pads) {
      if (!p.name.includes('-' + side)) continue;
      for (let j = 0; j < p.vertexCount; j++) {
        outfit.localToWorld(outfit.getVertexPosition(p.vertexStart + j, v));
        obj.worldToLocal(v);
        d = Math.min(d, Math.max(Math.hypot(v.x, v.z) - r, Math.abs(v.y) - h));
      }
    }
    return d;
  };
  const digits = ['thumb-r', ...[0, 1, 2, 3].map((i) => 'finger-r-' + i + '-c')].map((name) =>
    pads.find((p) => p.name === 'outfit-' + name),
  );
  const gaps = digits.map(() => 0);
  const wrist = new T.Vector3(),
    web = bone('thumb1r').position.clone();
  let slip = 0,
    held = 0;
  let last,
    step = 0,
    gap = 0,
    lipFrames = 0,
    grip = 0,
    capBend = 0;
  const leftWrist = bone('palml'),
    forearm = new T.Vector3(),
    turned = new T.Quaternion();
  for (let i = 0; i <= 840; i++) {
    const t = (pose.t = i / 60);
    avatar.update({ ...opts, life: pose });
    const bottle = find('-body'),
      cap = find('-cap'),
      rim = find('-rim');
    const now = [bottle, cap, bone('palml'), bone('palmr'), bone('fseg-l-1-c'), bone('fseg-r-1-c')].map((o) =>
      o.getWorldPosition(new T.Vector3()),
    );
    if (last && i > 100) step = Math.max(step, ...now.map((p, j) => p.distanceTo(last[j])));
    last = now;
    if (t >= 3.9 && t <= 9) {
      leftWrist.getWorldPosition(forearm).sub(leftWrist.parent.getWorldPosition(v));
      v.set(0, 1, 0).applyQuaternion(leftWrist.getWorldQuaternion(turned));
      capBend = Math.max(capBend, (forearm.angleTo(v) * 180) / Math.PI);
    }
    const seated = bottle.localToWorld(new T.Vector3(0, 11.25, 0)).distanceTo(now[1]);
    if (t < 4.25 || t > 8.55) {
      assert.ok(seated < 0.01);
      assert.ok(Math.abs(cap.rotation.y - 0.94) < 0.001);
    }
    // Unscrewed and still in front of him; in between it rides the lowered hand.
    if ((t >= 4.7 && t <= 4.95) || (t >= 7.95 && t <= 8.1)) assert.ok(Math.abs(cap.rotation.y - 0.18) < 0.001);
    if (t > 5.32 && t < 7.48) assert.ok(seated > 14);
    if (t >= 6.05 && t <= 6.9) {
      // While he drinks, the other hand hangs by his side and still has the cap.
      const hand = leftWrist.getWorldPosition(new T.Vector3());
      assert.ok(cap.getWorldPosition(v).distanceTo(hand) < 9.5);
      assert.ok(root.worldToLocal(hand).y + root.position.y < 95);
    }
    if (t >= 6.15 && t <= 6.7) {
      const lip = bone('head').localToWorld(new T.Vector3(0, -0.0257, 0.254));
      gap = Math.max(gap, lip.distanceTo(rim.getWorldPosition(v)));
      lipFrames++;
    }
    if (t >= 4.7 && t <= 8.1 && i % 6 === 0) {
      grip = Math.max(
        grip,
        Math.abs(distance(bottle, 'r', 3.6, 7)),
        Math.abs(distance(cap, 'l', 2.13, 1.075)),
      );
    }
    // Check each pad independently in bottle space. A single touching
    // pinky cannot stand in for a cylindrical grasp.
    if (i >= 177 && i <= 576) {
      // The hand comes round the bottle by 0.95 rad once it is off the shelf.
      const round = -0.95 * pulse(t, 3.08, 9.54, 1.16), up = new T.Vector3(0, 1, 0);
      bottle.worldToLocal(v.copy(now[3])).applyAxisAngle(up, round);
      if (!held++) wrist.copy(v);
      slip = Math.max(slip, wrist.distanceTo(v));
      for (const [index, part] of digits.entries()) {
        let gap = Infinity,
          z;
        for (let j = 0; j < part.vertexCount; j++) {
          bottle.worldToLocal(outfit.localToWorld(outfit.getVertexPosition(part.vertexStart + j, v)));
          const radius = v.y >= -3.5 && v.y <= 1.78 ? 3.6 : 3.55;
          const d = Math.hypot(v.x, v.z) - radius;
          if (d < gap) {
            gap = d;
            z = v.applyAxisAngle(up, round).z;
          }
        }
        gaps[index] = Math.max(gaps[index], Math.abs(gap));
        assert.ok(index ? z < -2.5 : z > 2.5, 'thumb must oppose all four fingers');
      }
    }
    if (t >= 9.8) {
      const center = root.worldToLocal(now[0].clone());
      assert.ok(center.distanceTo(v.set(19 + FRIDGE_STAND.x, 107.5 - root.position.y, -37.2 + FRIDGE_STAND.z)) < 0.01);
    }
  }
  console.log({ step, gap, lipFrames, grip, gaps, held, slip, capBend });
  assert.ok(capBend < 65, `cap wrist folded ${capBend.toFixed(0)} degrees`);
  assert.ok(held === 400 && gaps.every((g) => g < 0.1) && slip < 0.01);
  assert.ok(step < 2 && lipFrames >= 33 && gap < 0.01 && grip < 0.15);
  avatar.update({ ...opts, life: { ...pose, t: 4.5 } });
  assert.ok(bone('thumb1r').position.distanceTo(web) > 0.01);
  avatar.update(opts);
  assert.ok(bone('thumb1r').position.distanceTo(web) < 1e-6);
  assert.equal(find('').parent.parent.visible, false);
});
test('lifeMilk=off retains the previous routine', async () => {
  const location = globalThis.location;
  try {
    globalThis.location = { search: '?lifeMilk=off' };
    const classic = await import('./life_milk.js?classic');
    assert.equal(classic.milkSip, false);
  } finally {
    if (location === undefined) delete globalThis.location;
    else globalThis.location = location;
  }
});

test(
  '4C refrigerator: wrap the pull on both swings and clear the door en route to the bottle',
  { skip },
  async () => {
    const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    applyKitchenPhoto(model.furniture);
    const nav = createNav(model, () => model.furniture);
    const life = { ...station('fridge', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
    const { avatar, THREE: T, bone } = await load();
    const opts = { visible: true, x: life.end.x, z: life.end.y, yaw: life.yaw, dt: 1 / 60 };
    avatar.update(opts);
    const skin = avatar.root.getObjectByName('outfit-baked'),
      wrist = bone('palmr'),
      thumb = bone('thumb1r');
    const start = thumb.position.clone(),
      prev = new T.Quaternion(),
      v = new T.Vector3(),
      matrix = new T.Matrix4();
    const tips = ['thumb-r', ...[0, 1, 2, 3].map((i) => 'finger-r-' + i + '-c')];
    const parts = skin.userData.parts
      .filter((p) => /^outfit-(smooth-hand|thumb|finger|hand-fingers|nail)-r/.test(p.name))
      .map((part) => ({ part, index: tips.indexOf(part.name.slice(7)) }));
    assert.equal(parts.filter((p) => p.index >= 0).length, 5);
    let step = 0,
      elbowDrop = Infinity,
      skinGap = Infinity,
      doorGap = Infinity,
      opening = 0,
      closing = 0,
      wristBend = 0;
    const forearm = new T.Vector3(),
      fingers = new T.Vector3(),
      turned = new T.Quaternion();
    const gaps = tips.map(() => 0);
    for (let i = 0; i <= 840; i++) {
      life.t = i / 60;
      avatar.update({ ...opts, life });
      if (i) step = Math.max(step, (prev.angleTo(wrist.quaternion) * 180) / Math.PI);
      prev.copy(wrist.quaternion);
      const bar = avatar.root.getObjectByName('life-fridge-pull'),
        door = bar.parent;
      const held = door.rotation.y > 0 && door.rotation.y < 1.62;
      if (held) {
        if (life.t < 6) opening++;
        else closing++;
        const elbow = wrist.parent;
        const shoulderHeight = elbow.parent.getWorldPosition(v).y;
        elbowDrop = Math.min(elbowDrop, shoulderHeight - elbow.getWorldPosition(v).y);
      }
      // On the handle the hand carries on from the forearm: no folded wrist.
      if (held || (life.t >= 0.6 && life.t <= 1.95) || (life.t >= 10.6 && life.t <= 12.05)) {
        wrist.getWorldPosition(forearm).sub(wrist.parent.getWorldPosition(v));
        fingers.set(0, 1, 0).applyQuaternion(wrist.getWorldQuaternion(turned));
        wristBend = Math.max(wristBend, (forearm.angleTo(fingers) * 180) / Math.PI);
      }
      matrix.copy(door.matrixWorld).invert().multiply(skin.matrixWorld);
      for (const { part, index } of parts) {
        let gap = Infinity;
        for (let j = 0; j < part.vertexCount; j++) {
          skin.getVertexPosition(part.vertexStart + j, v).applyMatrix4(matrix);
          doorGap = Math.min(
            doorGap,
            Math.max(Math.abs(v.x + 14) - 14, Math.abs(v.y - 127) - 42, Math.abs(v.z) - 1),
          );
          v.sub(bar.position);
          gap = Math.min(gap, Math.max(Math.hypot(v.x, v.z) - 1.25, Math.abs(v.y) - 11.5));
        }
        skinGap = Math.min(skinGap, gap);
        if (held && index >= 0) gaps[index] = Math.max(gaps[index], Math.abs(gap));
      }
    }
    console.log({ step, elbowDrop, skinGap, doorGap, gaps, opening, closing, wristBend });
    assert.ok(wristBend < 65, `wrist folded ${wristBend.toFixed(0)} degrees on the handle`);
    assert.ok(opening >= 59 && closing >= 59 && gaps.every((g) => g < 0.1));
    assert.ok(elbowDrop > 2, "keep the elbow below the shoulder during the swing");
    assert.ok(step < 9 && skinGap >= 0 && doorGap >= 0);
    avatar.update({ ...opts, life: { ...life, t: 1.3 } });
    assert.ok(thumb.position.distanceTo(start) > 0.01);
    avatar.update(opts);
    assert.ok(thumb.position.distanceTo(start) < 1e-6);
  },
);

test('lifePull=off keeps the original door and wrist routine', async () => {
  const location = globalThis.location;
  try {
    globalThis.location = { search: '?lifePull=off' };
    assert.equal((await import('./life_pull.js?classic')).pullEnabled, false);
  } finally {
    if (location === undefined) delete globalThis.location;
    else globalThis.location = location;
  }
});

// Owner, 12/22: 「開冰箱時的手部姿態很不自然」. Every frame of the scene, both arms.
test('4C refrigerator: elbows stay beside the body, wrists stay easy and feet stay put', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav = createNav(model, () => model.furniture);
  const life = { ...station('fridge', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T, bone } = await load();
  const opts = { visible: true, x: life.end.x, z: life.end.y, yaw: life.yaw, dt: 1 / 60 };
  // The chest's rest frame, facing forward at the origin.
  avatar.hide();
  avatar.update({ ...opts, x: 0, z: 0, yaw: 0 });
  avatar.root.updateMatrixWorld(true);
  const torso = bone('torso'),
    rest = torso.matrixWorld.clone(),
    chest = new T.Vector3().setFromMatrixPosition(rest),
    skin = avatar.root.getObjectByName('outfit-baked'),
    sleeves = skin.userData.parts.filter((p) => /sleeve|shirt-torso/.test(p.name)),
    at = (name) => bone(name).getWorldPosition(new T.Vector3()),
    v = new T.Vector3(),
    feet = {},
    last = {};
  // Arrive at the station afresh, so no walking or turning is left over.
  avatar.hide();
  avatar.update({ ...opts, life: { ...life, t: 0 } });
  const worst = { back: 0, across: 0, wrist: 0, speed: 0, slide: 0, door: Infinity };
  for (let i = 0; i <= 840; i++) {
    life.t = i / 60;
    avatar.update({ ...opts, life });
    avatar.root.updateMatrixWorld(true);
    const unlean = rest.clone().multiply(torso.matrixWorld.clone().invert());
    for (const [s, side] of [['l', -1], ['r', 1]]) {
      const elbow = at('lowerarm' + s),
        local = elbow.clone().applyMatrix4(unlean).sub(chest);
      // +z is behind him.
      worst.back = Math.max(worst.back, local.z);
      if (local.z > 0) worst.across = Math.max(worst.across, -side * local.x);
      const fingers = new T.Vector3(0, 1, 0).applyQuaternion(bone('palm' + s).getWorldQuaternion(new T.Quaternion()));
      worst.wrist = Math.max(worst.wrist, (at('palm' + s).sub(elbow).angleTo(fingers) * 180) / Math.PI);
      for (const name of ['upperarm', 'lowerarm', 'palm']) {
        const q = bone(name + s).quaternion;
        if (last[name + s] && i > 1) worst.speed = Math.max(worst.speed, (last[name + s].angleTo(q) * 180 * 60) / Math.PI);
        last[name + s] = q.clone();
      }
      const foot = at('foot' + s);
      feet[s] ??= foot.clone();
      worst.slide = Math.max(worst.slide, foot.distanceTo(feet[s]));
    }
    if (i % 3) continue;
    const bar = avatar.root.getObjectByName('life-fridge-pull'),
      door = bar.parent,
      toDoor = door.matrixWorld.clone().invert().multiply(skin.matrixWorld);
    for (const part of sleeves)
      for (let j = 0; j < part.vertexCount; j += 3) {
        skin.getVertexPosition(part.vertexStart + j, v).applyMatrix4(toDoor);
        worst.door = Math.min(worst.door, Math.max(Math.abs(v.x + 14) - 14, Math.abs(v.y - 127) - 42, Math.abs(v.z) - 1));
      }
  }
  console.log(worst);
  // The back of the shirt is 13 cm behind the chest; the elbow may trail it by a little
  // while the hand lets go (it was 21 cm before).
  assert.ok(worst.back < 19 && worst.across === 0, 'elbow behind his back');
  assert.ok(worst.wrist < 46 && worst.speed < 460 && worst.slide < 0.1 && worst.door > 0);
});
