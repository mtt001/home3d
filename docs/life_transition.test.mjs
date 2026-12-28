import { applyKitchenPhoto } from './kitchen_photo.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { seatPose } from './fpv_seats.js';
import { approach, grasp, travelSpeed, seatApproach } from './life_transition.js';
import { createLife, station, storyAt, storyDay } from './owner_life.js';
import { consumeRoute } from './fpv_route.js';
import { createNav } from './fpv_nav.js';
const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
applyKitchenPhoto(M.furniture);   // same photo-checked kitchen as index.html
const nav = createNav(M, () => M.furniture);
const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const dt = 1 / 60;
test('rounded corner keeps both endpoints, refuses shortcuts through a blocked inner corner', () => {
  const start = { x: 0, y: 0 },
    path = [];
  for (let i = 1; i <= 20; i++) path.push({ x: 4 * i, y: 0 });
  for (let i = 1; i <= 20; i++) path.push({ x: 80, y: 4 * i });
  const open = approach({ free: () => true }, start, path, Math.PI, false);
  assert.deepEqual(open.at(-1), path.at(-1));
  assert.ok(open.some((p) => p.x < 79 && p.y > 1));
  const narrow = { free: (x, y) => x >= 79.99 || y <= 0.01 };
  const safe = approach(narrow, start, path, Math.PI, false);
  assert.ok(safe.every((p) => narrow.free(p.x, p.y)));
});
test('4C all routes decelerate through the last metre and preserve walkable points', () => {
  let point = nav.spawn();
  for (const [, id] of storyDay) {
    const a = station(id, M.furniture, nav, point);
    let speed = 0,
      frames = 0;
    while (a.path.length) {
      speed = travelSpeed(speed, point, a.path, dt);
      const q = consumeRoute(point, a.path, speed * dt);
      assert.ok(++frames < 1800, id);
      assert.ok(distance(point, q) < 2.36, id);
      assert.ok(nav.free(q.x, q.y), id + JSON.stringify(q));
      point = q;
    }
    assert.ok(speed <= 8, id + speed);
    assert.ok(distance(point, a.end) < 0.01);
  }
});
test('counter grip precedes lift and both release and acquisition have zero velocity endpoints', () => {
  const sample = (t) => grasp({ choreography: true, id: 'coffee', t }, 1, [11, 29, 110]);
  assert.deepEqual(sample(0.01).aim, [12, 41, 95]);
  assert.equal(sample(0.62).hold, 0);
  assert.ok(sample(0.62).grip > 0);
  assert.ok(sample(0.83).hold > 0.999);
  assert.deepEqual(sample(2).aim, [11, 29, 110]);
  for (const t of [0.62, 0.83]) assert.ok(Math.abs(sample(t + 0.001).hold - sample(t - 0.001).hold) < 0.0001);
  assert.equal(grasp({ id: 'coffee', t: 1 }, 1, []), null);
});
function runtime(begin) {
  const win = globalThis.window,
    doc = globalThis.document;
  try {
    globalThis.window = { addEventListener() {} };
    globalThis.document = { createElement: () => ({ style: {} }) };
    return createLife({ host: { append() {}, dataset: {} }, begin, stop() {}, select: storyAt });
  } finally {
    globalThis.window = win;
    globalThis.document = doc;
  }
}
const localTime = (h) => (h - 8) * 3600000;
test('wake on the same daybed skips stand and walk, then releases before leaving', () => {
  const life = runtime((id) => ({ id, seat: id === 'coffee' ? null : { x: 847, y: 176 }, path: [] }));
  life.replay(localTime(23));
  for (let i = 0; i < 480; i++) life.tick(dt, true, false);
  assert.equal(life.pose.id, 'sleep');
  life.replay(localTime(6));
  life.tick(dt, true, false);
  assert.equal(life.sitting.id, 'wake');
  assert.equal(life.pose.weight, 1);
  assert.ok(!life.holding);
  life.replay(localTime(6.5));
  life.tick(dt, true, false);
  assert.equal(life.sitting.id, 'wake');
  assert.ok(life.holding);
  for (let i = 0; i < 45; i++) life.tick(dt, true, false);
  assert.ok(!life.sitting && life.holding);
  for (let i = 0; i < 90; i++) life.tick(dt, true, false);
  assert.equal(life.pose.id, 'coffee');
  life.reset();
  assert.ok(!life.active && !life.holding && !life.pose);
});
test('real GLB sits, releases both hands and gets up before travel without hip jumps', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const hip = bone('hips') || bone('body');
  assert.ok(hip);
  const v = new T.Vector3(),
    previous = v.clone();
  for (const [hour, next] of [
    [8, 10],
    [19, 19.5],
    [23, 6.5],
    [10, 12],
  ]) {
    const a = station(storyAt(localTime(hour))[1], M.furniture, nav, nav.spawn());
    const life = runtime((id) => (id === a.id ? { ...a, path: [] } : { id, path: [{ x: 0, y: 0 }] }));
    let peak = 0,
      rootPeak = 0,
      last = null;
    for (let i = -60; i < 545; i++) {
      if (i === 0) life.replay(localTime(hour));
      if (i === 410) life.replay(localTime(next));
      life.tick(dt, true, i >= 410);
      const seat = life.sitting?.seat,
        q = seat || a.end;
      avatar.update({
        x: q.x,
        z: q.y,
        visible: true,
        dt,
        yaw: a.yaw,
        seated: !!seat,
        seatOffset: seat?.seatOffset,
        life: life.pose,
      });
      hip.getWorldPosition(v);
      if (i >= 0) {
        peak = Math.max(peak, v.distanceTo(previous));
        rootPeak = Math.max(rootPeak, avatar.root.position.distanceTo(last));
      }
      previous.copy(v);
      last = avatar.root.position.clone();
    }
    console.log(a.id, { peak, rootPeak });
    assert.ok(peak < 6, a.id + ' hip delta ' + peak);
    assert.ok(rootPeak < 3.6, a.id + ' root delta ' + rootPeak);
    assert.ok(!life.holding && !life.sitting);
  }
});

test(
  'GLB reaches both supported objects before lifting, including real 4C seat heights',
  { skip },
  async () => {
    const { avatar, bone, THREE: T } = await load();
    const { hands } = await import('./owner_life_pose.js');
    const v = new T.Vector3(),
      q = new T.Vector3();
    for (const id of ['coffee', 'read', 'brush', 'eat', 'cook', 'feed', 'balcony', 'tv']) {
      const a = station(id, M.furniture, nav, nav.spawn());
      for (let i = 0; i < 75; i++) avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt });
      const pose = { ...a, weight: 1, choreography: true };
      for (let i = 0; i <= 96; i++) {
        pose.t = i / 60;
        avatar.update({
          x: 0,
          z: 0,
          yaw: 0,
          visible: true,
          seated: !!a.seat,
          seatOffset: a.seat?.seatOffset,
          dt,
          life: pose,
        });
        const group = avatar.root.children.find((o) => o.visible && o.getObjectByName('life-R'));
        for (const side of [0, 1]) {
          const g = grasp(pose, side, hands(id, pose.t)[side]);
          if (!g) continue;
          const object = group.getObjectByName(side ? 'life-R' : 'life-L').getWorldPosition(q);
          if (g.hold === 0) {
            const [x, z, y] = g.start;
            assert.ok(object.distanceTo(v.set(x, y, -z)) < 0.01, id);
          }
          if (g.reach === 1 && g.hold < 1) {
            if (id === 'read' && group.getObjectByName('life-leaf')) {
              // The open book has an independent frame. Its wrists meet the
              // outside edges, with the fingers curling around the back.
              const frame = group.getObjectByName('life-leaf').parent.parent;
              if (!frame.visible || frame.scale.x < .99) continue;
              const edge = frame.localToWorld(new T.Vector3(side ? 18 : -18, -8, -3));
              const palm = bone(side ? 'palmr' : 'palml').getWorldPosition(v);
              assert.ok(palm.distanceTo(edge) < 2, id + ' ' + side + ' edge ' + palm.distanceTo(edge));
              continue;
            }
            // life-L is the dish anchor. The wrist now closes around its side.
            if (id === 'eat' && side === 0) {
              checkBowlGrip(avatar, bone, T, group.getObjectByName('life-dinner-bowl'), i);
              continue;
            }
            const palm = bone(side ? 'palmr' : 'palml').getWorldPosition(v);
            assert.ok(palm.distanceTo(object) < 2, id + ' ' + side + ' gap ' + palm.distanceTo(object));
          }
        }
      }
    }
  },
);

test('explicit sit routes distant taps to all 4C chairs, futon and daybed', () => {
  const items = M.furniture.filter((f) => seatPose(f));
  assert.ok(items.some((i) => i.category === 'futon'));
  assert.ok(items.some((i) => i.category === 'daybed'));
  for (const item of items) {
    const path = seatApproach(nav, nav.spawn(), item, M);
    if (path === null) {
      assert.ok(distance(nav.spawn(), seatPose(item, 0, 0, nav.spawn())) <= 72);
      continue;
    }
    assert.ok(path.length, item.id);
    assert.ok(path.every((p) => nav.free(p.x, p.y)));
    assert.ok(distance(path.at(-1), seatPose(item, 0, 0, path.at(-1))) <= 115);
  }
});
test('reversing a sit immediately cannot replay the previous slide offset', { skip }, async () => {
  const { avatar } = await load();
  const frame = (x, seated) => avatar.update({ x, z: 0, visible: true, dt, yaw: 0, seated });
  for (let i = 0; i < 60; i++) frame(0, false);
  frame(65, true);
  assert.ok(Math.abs(avatar.root.position.x) < 1);
  frame(0, false);
  assert.ok(Math.abs(avatar.root.position.x) < 1);
});

test('4C dinner faces away from the backrest with hips over the seat and knees under the tray', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const a = station('eat', M.furniture, nav, nav.spawn());
  const chair = M.furniture.find((f) => f.id === a.itemId);
  assert.equal(chair.id, '客廳掃描-5');
  const up = new T.Vector3(0, 1, 0);
  const center = new T.Vector3(chair.x, 0, chair.y);
  const local = (name) => bone(name).getWorldPosition(new T.Vector3()).sub(center).applyAxisAngle(up, chair.angle);
  const top = Math.min(46, chair.h / 2) + 3;
  const back = -chair.d / 2 + 5;
  const { yaw, seatOffset } = a.seat;
  for (let i = -60; i <= 180; i++) {
    const p = i < 0 ? a.end : a.seat;
    avatar.update({
      visible: true, x: p.x, z: p.y, yaw, dt, seated: i >= 0, seatOffset,
      life: i < 0 ? null : { ...a, weight: Math.min(1, i / 38), choreography: true, t: i * dt },
    });
    if (i < 0 || i % 6) continue;
    for (const name of ['body', 'lowerarml', 'lowerarmr', 'upperlegl', 'upperlegr']) {
      assert.ok(local(name).z > back + 7, name + ' crosses the backrest');
    }
    if (i < 45) continue;
    const hips = local('upperlegl').lerp(local('upperlegr'), 0.5);
    assert.ok(Math.hypot(hips.x, hips.z) < 5 && Math.abs(hips.y - top - 8.4) < 1);
    const group = avatar.root.children.find((o) => o.visible && o.getObjectByName('life-R'));
    const tray = group.getObjectByName('life-dinner-top');
    const { width, depth, height } = tray.geometry.parameters;
    for (const side of ['l', 'r']) {
      const knee = tray.worldToLocal(bone('lowerleg' + side).getWorldPosition(new T.Vector3()));
      assert.ok(Math.abs(knee.x) < width / 2 - 5 && Math.abs(knee.z) < depth / 2);
      assert.ok(knee.y < -height / 2 - 7);
    }
  }
});

test('dinner to washing: set both props down at full size, let go, then stand', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const meal = station('eat', M.furniture, nav, nav.spawn());
  const life = runtime((id) => id === 'eat' ? { ...meal, path: [] } : { id, path: [{ x: 0, y: 0 }] });
  const v = new T.Vector3();
  for (const duration of [3, 5.25]) {
    life.reset();
    life.replay(localTime(19));
    let placed = 0, released = 0;
    for (let i = -Math.round(duration / dt); i < 137; i++) {
      if (!i) life.replay(localTime(19.5));
      life.tick(dt, true, i >= 0);
      const seat = life.sitting?.seat, p = seat || meal.end;
      avatar.update({ visible: true, dt, x: p.x, z: p.y, yaw: meal.yaw,
        seated: !!seat, seatOffset: seat?.seatOffset, life: life.pose });
      if (i < 0 || i >= 61) continue;
      assert.ok(seat && life.holding, 'stood up before releasing dinner');
      const tray = avatar.root.getObjectByName('life-dinner-top');
      for (const side of ['L','R']) {
        const prop = tray.parent.parent.getObjectByName('life-' + side);
        assert.equal(prop.scale.x, 1, 'shrinking in hand');
        if (i < 36) continue;
        const hand = bone('palm' + side.toLowerCase()).getWorldPosition(v);
        const gap = hand.distanceTo(prop.getWorldPosition(new T.Vector3()));
        const part = prop.children[0];
        const center = tray.worldToLocal(part.getWorldPosition(v));
        const bottom = center.y - (side === 'L' ? 4.5 : .325);
        assert.ok(Math.abs(bottom - (side === 'L' ? 1.5 : 2.5)) < .15, side + ' support ' + bottom);
        assert.ok(Math.abs(center.x) < 20 && Math.abs(center.z) < 12);
        if (gap < 2) placed++;
        if (gap > 6) released++;
      }
    }
    assert.ok(placed >= 2 && released >= 2);
    assert.ok(!life.holding && !life.sitting);
  }
});

test('dinner release survives a second time jump and never locks manual cancellation', () => {
  const life = runtime((id) => id === 'eat'
    ? { id, extra: 'dinner', seat: { x: 3, y: 4 }, path: [] }
    : { id, path: [] });
  for (const step of [1 / 60, .1]) {
    life.reset();
    life.replay(localTime(19));
    for (let i = 0; i < Math.round(4 / step); i++) life.tick(step, true, false);
    life.replay(localTime(19.5));
    life.tick(step, true, false);
    assert.equal(life.pose.weight, 1);
    life.replay(localTime(20));
    life.tick(step, true, false);
    assert.equal(life.pose.setDown, 2 * step);
    for (let i = 0; i < Math.round(3 / step); i++) life.tick(step, true, false);
    assert.equal(life.pose.id, 'tv');
    life.replay(localTime(19));
    for (let i = 0; i < Math.round(4 / step); i++) life.tick(step, true, false);
    life.replay(localTime(19.5));
    life.tick(step, true, false);
    life.replay(null);
    assert.ok(!life.active && !life.holding && !life.sitting);
    for (let i = 0; i < Math.round(1 / step); i++) life.tick(step, true, false);
    assert.equal(life.pose, null);
  }
});

// The palm bone sits at the wrist. Check the skinned surface against the
// turned outer wall, treating the open interior as off limits as well.
function checkBowlGrip(avatar, bone, T, bowl, frame, closed = true, tray = null) {
  avatar.root.updateMatrixWorld(true);
  const skin = avatar.root.getObjectByName('outfit-baked');
  const local = new T.Matrix4().copy(bowl.matrixWorld).invert().multiply(skin.matrixWorld);
  const v = new T.Vector3();
  const wrist = bowl.worldToLocal(bone('palml').getWorldPosition(v)).length();
  assert.ok(wrist > 8.5 && (!closed || wrist < 12.5), `wrist at ${frame}: ${wrist}`);
  const wall = bowl.geometry.parameters.points.slice(4, 14);
  const gaps = [Infinity, Infinity, Infinity];
  const toTray = tray && tray.matrixWorld.clone().invert().multiply(bowl.matrixWorld);
  if (tray && !tray.geometry.boundingBox) tray.geometry.computeBoundingBox();
  let trayGap = Infinity;
  for (const part of skin.userData.parts) {
    if (!/^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-l/.test(part.name)) continue;
    const group = part.name.includes('thumb') ? 1 : part.name.includes('smooth') ? 0 : 2;
    for (let j = 0; j < part.vertexCount; j++) {
      skin.getVertexPosition(part.vertexStart + j, v).applyMatrix4(local);
      const y = Math.max(-4.5, Math.min(4.5, v.y));
      let k = 1;
      while (y > wall[k].y) k++;
      const a = wall[k - 1], b = wall[k];
      const radius = a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y);
      const gap = Math.max(Math.abs(v.y) - 4.5, Math.hypot(v.x, v.z) - radius);
      gaps[group] = Math.min(gaps[group], gap);
      if (tray) trayGap = Math.min(trayGap, tray.geometry.boundingBox.distanceToPoint(v.applyMatrix4(toTray)));
    }
  }
  assert.ok(trayGap > 0, `hand inside tray at ${frame}`);
  const [palm, thumb, fingers] = gaps;
  const message = `palm/thumb/fingers at ${frame} (cm): ${gaps}`;
  assert.ok(palm > 0 && thumb >= -.1 && fingers >= -.1, message);
  // Include the last seated frame and the entire underhand-to-side change.
  // Keep the thumb close to the foot ring until it starts to withdraw.
  if (frame >= -1 && frame < 7) {
    assert.ok(thumb > 0 && thumb < (frame < 6 ? .35 : .9), message);
  }
  if (closed) assert.ok(palm < 1 && thumb < .35 && fingers < .35, message);
}

test('the same empty bowl follows the left palm across 4C and passes under the tap', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const { steerRoute } = await import('./fpv_route.js');
  const meal = station('eat', M.furniture, nav, nav.spawn());
  let point = meal.end, route = [], yaw = meal.yaw, speed = 0;
  const life = runtime((id) => {
    const a = id === 'eat' ? { ...meal, path: [] } : station(id, M.furniture, nav, point);
    route = a.path;
    return a;
  });
  const v = new T.Vector3(), prev = v.clone(), hand = v.clone();
  life.replay(localTime(19));
  let bowl, steps = 0, rinsed = 0, peak = 0;
  for (let i = -210; i < 1800; i++) {
    if (i === 0) life.replay(localTime(19.5));
    life.tick(dt, true, !!route.length);
    const before = point;
    if (route.length && !life.holding) {
      const plan = steerRoute(point, route, { yaw, facing: -avatar.root.rotation.y, speed,
        maxSpeed: travelSpeed(speed, point, route, dt), dt });
      speed = plan.speed;
      point = consumeRoute(point, route, plan.distance);
      yaw = plan.bodyYaw;
    } else if (life.facing != null) {
      const delta = life.facing - yaw;
      yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-6 * dt));
    }
    const seat = life.sitting?.seat, p = seat || point;
    avatar.update({ visible: true, x: p.x, z: p.y, yaw, dt, seated: !!seat,
      seatOffset: seat?.seatOffset, walking: before !== point, life: life.pose });
    if (i === -150) bowl = avatar.root.getObjectByName('life-dinner-bowl');
    if (i >= -150 && i < -1) {
      const tray = avatar.root.getObjectByName('life-dinner-top');
      const t = life.pose.t;
      checkBowlGrip(avatar, bone, T, bowl, i, t >= 1.34 && t <= 1.77, tray);
      if (t <= 1.55) assert.ok(Math.abs(bowl.getWorldPosition(v).y - 82) < .01);
    }
    if (i >= -1 && i < 70) checkBowlGrip(avatar, bone, T, bowl, i, false);
    if (i < 70) continue;
    if (life.pose?.id === 'wash' && life.pose.t >= 13.6) break;
    assert.ok(bowl && bowl.parent.parent.visible && !bowl.children[0].visible);
    if (i % 6 === 0) checkBowlGrip(avatar, bone, T, bowl, i);
    assert.equal(bowl.parent.scale.x, 1);
    bowl.parent.getWorldPosition(v);
    assert.ok(v.distanceTo(bone('palml').getWorldPosition(hand)) < .1);
    if (i > 70) peak = Math.max(peak, v.distanceTo(prev));
    prev.copy(v);
    if (before !== point) {
      assert.ok(v.y > 100 && v.y < 123);
      steps++;
    }
    if (life.pose?.id === 'wash' && life.pose.t > 5 && life.pose.t < 11) {
      const stream = avatar.root.getObjectByName('life-rinse-stream');
      const top = stream.localToWorld(new T.Vector3(0,12,0));
      const outlet = M.furniture.find(f => f.id === '廚房-8');
      assert.ok(top.distanceTo(new T.Vector3(outlet.x, outlet.h + 19.5, outlet.y + 9)) < .2);
      const water = bowl.worldToLocal(stream.localToWorld(new T.Vector3(0,-12,0)));
      assert.ok(Math.hypot(water.x, water.z) < 5 && Math.abs(water.y)<3, water.toArray().join());
      rinsed++;
    }
  }
  console.log('dinner carry', { steps, rinsed, peak });
  assert.ok(steps > 200 && rinsed > 350 && peak < 6);
  // The first dish now leaves the palm for the rack instead of disappearing.
  assert.equal(bowl.parent.name, 'life-drain');
  assert.ok(bowl.parent.parent.visible && bowl.material.opacity === 1);
  life.reset();
  avatar.update({ visible: true, dt, x: point.x, z: point.y, yaw, life: life.pose });
  assert.ok(!avatar.root.children.some(o => o.visible && o.getObjectByName('life-R')));
});

test('skipping the walk drops the carry state and a direct wash keeps its original dish', () => {
  const life = runtime((id) => id === 'eat'
    ? { id, extra: 'dinner', seat: { x: 3, y: 4 }, path: [] }
    : { id, path: [{ x: 5, y: 5 }] });
  life.replay(localTime(19));
  for (let i = 0; i < 210; i++) life.tick(dt, true, false);
  life.replay(localTime(19.5));
  for (let i = 0; i < 150; i++) life.tick(dt, true, true);
  assert.ok(life.pose.carryTime > 2 && !life.holding && !life.sitting);
  life.replay(null);
  assert.ok(!life.pose && !life.active);
  const directWash = runtime((id) => ({ id, path: [] }));
  directWash.replay(localTime(19.5));
  for (let i = 0; i < 180; i++) directWash.tick(dt, true, false);
  assert.equal(directWash.pose.id, 'wash');
  assert.ok(!directWash.pose.washBowl);
});

test('the inverted rim rests on the draining mat while the hands resume washing plates', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const meal = station('eat', M.furniture, nav, nav.spawn());
  const wash = station('wash', M.furniture, nav, meal.end);
  const step = (a,t,extra={}) => avatar.update({
    visible:true, dt, x:wash.end.x, z:wash.end.y, yaw:wash.yaw,
    life:{...a, t, weight:1, ...extra},
  });
  step(meal,3);
  const bowl = avatar.root.getObjectByName('life-dinner-bowl');
  const v = new T.Vector3(), previous = v.clone(), anchor = v.clone(), hand = v.clone();
  let peak=0, wristPeak=0, plateSeen=false;
  for(let i=0; i<=1200; i++){
    const t=i/60;
    step(wash,t,{washBowl:true});
    const rack = avatar.root.getObjectByName('life-drain');
    assert.ok(rack.visible && rack.parent.visible);
    bowl.getWorldPosition(v);
    const palm = bone('palml').getWorldPosition(new T.Vector3());
    if(t>12.3){
      peak=Math.max(peak,v.distanceTo(previous));
      wristPeak=Math.max(wristPeak,palm.distanceTo(hand));
    }
    previous.copy(v);
    hand.copy(palm);
    if(i<816)continue;
    if(i===816){
      checkBowlGrip(avatar, bone, T, bowl, i);
      anchor.copy(v);
      // Check both feet of the mat against the v13 counter lips, not the basin.
      const sink = wash.focus;
      const slats = rack.children[0], matrix = new T.Matrix4();
      assert.ok(slats.isInstancedMesh && slats.count === 11);
      for (const support of [0, 1]) {
        slats.getMatrixAt(support, matrix);
        for (const x of [-.5,.5]) for (const z of [-.5,.5]) {
          const foot=slats.localToWorld(new T.Vector3(x,-.5,z).applyMatrix4(matrix));
          assert.ok(Math.abs(foot.y-sink.h)<.01);
          assert.ok(Math.abs(foot.x-sink.x)<sink.w/2 && Math.abs(foot.z-sink.y)<sink.d/2);
          assert.ok(Math.abs(foot.z-sink.y+2)>sink.d*.3 || Math.abs(foot.x-sink.x)>sink.w*.325);
        }
      }
    }
    assert.equal(bowl.parent,rack);
    assert.ok(v.distanceTo(anchor)<.01 && bowl.material.opacity===1);
    const rim = bowl.localToWorld(new T.Vector3(0,4.5,7.6));
    assert.ok(Math.abs(rack.worldToLocal(rim).y)<.01);
    assert.ok(Math.abs(bowl.rotation.z-Math.PI)<1e-5);
    if(t>15){
      assert.ok(hand.distanceTo(v)>14);
      const plate=rack.parent.getObjectByName('life-L').children[0];
      if(plate.visible && plate.scale.x>.99)plateSeen=true;
    }
  }
  console.log('draining mat', {peak,wristPeak,plateSeen});
  assert.ok(peak<1.5 && wristPeak<4 && plateSeen);
  step(wash,6);
  assert.ok(!avatar.root.getObjectByName('life-drain').visible);
  step(meal,4);
  assert.equal(bowl.parent.name,'life-L');
  assert.equal(bowl.rotation.z,0);
  assert.ok(bowl.children[0].visible);
});

test('two rinsed plates enter separate slots without clipping the inverted bowl', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const meal = station('eat', M.furniture, nav, nav.spawn());
  const wash = station('wash', M.furniture, nav, meal.end);
  const frame = (a, t, washBowl = false) => avatar.update({
    visible: true, dt, x: wash.end.x, z: wash.end.y, yaw: wash.yaw,
    life: { ...a, t, weight: 1, washBowl },
  });
  frame(meal, 3);
  frame(wash, 14, true);
  const get = name => avatar.root.getObjectByName(name);
  const rack = get('life-drain'), moving = get('life-wash-plate');
  const slots = [get('life-dry-plate-0'),get('life-dry-plate-1')];
  const center = obj => rack.worldToLocal(obj.getWorldPosition(new T.Vector3()));
  const hand=bone('palml');
  const skin = get('outfit-baked');
  const pads = skin.userData.parts.filter(p=>/^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-l/.test(p.name));
  const v = new T.Vector3(), frameToPlate = new T.Matrix4();
  let last, peak=0, handoff=0, clearance=Infinity, contacts=0, handGap=Infinity;
  for(let i=841; i<=2700; i++){
    const t=i*dt;
    frame(wash,t,true);
    const palm=center(hand);
    if(last && t>16){
      peak=Math.max(peak,palm.distanceTo(last));
      handGap=Math.min(handGap,palm.distanceTo(center(get('life-dinner-bowl'))));
    }
    last=palm;
    for(const [j,dish] of slots.entries()){
      const age=t-(27.45+14*j);
      assert.equal(dish.visible,age>=0);
      if(!dish.visible)continue;
      const pos=center(dish.children[0]);
      assert.ok(pos.distanceTo(new T.Vector3(0,11,-20+8*j))<.01);
      if(age<dt){
        const gap=pos.distanceTo(center(moving.children[0]));
        handoff=Math.max(handoff,gap);
        assert.ok(!moving.visible && gap<.1);
      }
    }
    if(!moving.visible || moving.scale.x<.99)continue;
    if(t<42.55 && i%12===0 && moving.scale.x===1){
      avatar.root.updateMatrixWorld(true);
      frameToPlate.copy(moving.children[0].matrixWorld).invert().multiply(skin.matrixWorld);
      let gap=Infinity;
      for(const p of pads) for(let j=0; j<p.vertexCount; j++){
        skin.getVertexPosition(p.vertexStart+j,v).applyMatrix4(frameToPlate);
        gap=Math.min(gap,Math.max(Math.abs(v.y)-1,Math.hypot(v.x,v.z)-11));
      }
      assert.ok(gap>=0 && gap<.35,'supporting finger gap '+gap+' at '+t);
      contacts++;
    }
    // The dish fits inside an 11 cm radius, 2.4 cm deep cylinder. Check
    // projections against a conservative box enclosing the inverted bowl.
    const c=center(moving.children[0]);
    const axis=new T.Vector3(0,1,0).applyQuaternion(moving.quaternion);
    const span=n=>11*Math.sqrt(Math.max(0,1-n*n))+1.2*Math.abs(n);
    if(t<42.55){
      const spout=Math.max(Math.abs(c.x-24)-2.5-span(axis.x),Math.abs(c.z+22)-8.2-span(axis.z),
        Math.abs(c.y-15)-1.5-span(axis.y));
      assert.ok(spout>0,'spout clearance '+spout+' at '+t);
    }
    const gap=Math.max(Math.abs(c.x)-8-span(axis.x),Math.abs(c.z)-8-span(axis.z),c.y-9-span(axis.y));
    clearance=Math.min(clearance,gap);
    assert.ok(gap>0, 'bowl clearance '+gap+' at '+t);
    if(slots[0].visible){
      const sep=Math.max(Math.abs(c.x)-11-span(axis.x), Math.abs(c.z+20)-1.2-span(axis.z),c.y-22-span(axis.y));
      assert.ok(sep>0,'first plate clearance '+sep+' at '+t);
    }
  }
  console.log('plate slots', { peak, handoff, clearance, contacts, handGap });
  assert.ok(handGap>14);
  assert.ok(contacts>=100);
  assert.ok(peak<4 && slots.every(o=>o.visible));
  frame(wash,6);
  assert.ok(!rack.visible && moving.visible);
  frame(wash,5,true);
  assert.ok(slots.every(o=>!o.visible));
});

test('full rack: squeeze and park the sponge before pressing the mixer, then stay off', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const meal = station('eat', M.furniture, nav, nav.spawn());
  const wash = station('wash', M.furniture, nav, meal.end);
  const frame = (a,t,washBowl=false) => avatar.update({
    visible:true, dt, x:wash.end.x, z:wash.end.y, yaw:wash.yaw,
    life:a ? {...a,t,weight:1,washBowl} : null,
  });
  frame(meal,3);
  const get = name => avatar.root.getObjectByName(name);
  const v=new T.Vector3(), palm=v.clone(), prev=v.clone(), anchor=v.clone();
  let peak=0, contact=0, gap=0, flow=Infinity, minScale=1;
  for(let i=2400;i<=3120;i++){
    const t=i/60;
    frame(wash,t,true);
    const sponge=get('life-sponge'), tap=get('life-rinse-stream');
    bone('palmr').getWorldPosition(palm);
    if(t>42.5)peak=Math.max(peak,palm.distanceTo(prev));
    prev.copy(palm);
    if(t<42.55)continue;
    assert.ok(!get('life-wash-plate').visible);
    assert.ok(get('life-dry-plate-0').visible && get('life-dry-plate-1').visible);
    if(t>=43.5 && t<=44.5){
      minScale=Math.min(minScale,sponge.scale.y);
      const end=tap.localToWorld(v.set(0,-12,0));
      sponge.worldToLocal(end);
      assert.ok(Math.abs(end.x)<4 && Math.abs(end.z)<2.5 && Math.abs(end.y)<2);
    }
    if(t<46.2)continue;
    sponge.getWorldPosition(v);
    if(i===2772)anchor.copy(v);
    assert.ok(v.distanceTo(anchor)<.01 && Math.abs(v.y-2-wash.focus.h)<.01);
    assert.ok(Math.abs(v.x-wash.focus.x)>wash.focus.w*.325+4);
    if(t>=47.55 && t<=48.1){
      const tip=get('life-mixer-lever').localToWorld(v.set(0,6,6));
      gap=Math.max(gap,tip.distanceTo(palm));
      assert.ok(tap.scale.y<=flow);
      flow=tap.scale.y;
      contact++;
    }
    if(t>=48.11)assert.equal(tap.scale.y,0);
  }
  console.log('sink finish',{peak,contact,gap,minScale});
  assert.ok(peak<3 && contact>=32 && gap<.25 && minScale<.6);
  for(const t of [60,106,1680]){
    frame(wash,t,true);
    assert.equal(get('life-rinse-stream').scale.y,0);
    assert.ok(!get('life-wash-plate').visible);
    assert.ok(get('life-sponge').getWorldPosition(v).distanceTo(anchor)<.01);
  }
  frame(null,0);
  assert.ok(!avatar.root.children.some(o=>o.visible && o.getObjectByName('life-sponge')));
  frame(wash,7);
  assert.ok(!get('life-mixer-lever').parent.visible && get('life-wash-plate').visible);
  assert.ok(get('life-sponge').getWorldPosition(v).distanceTo(bone('palmr').getWorldPosition(palm))<2.1);
});

test('TV to brushing: finish returning the handset before leaving, allow manual interruption', () => {
  const life = runtime(id => ({ id, seat: id === 'tv' ? { x: 867, y: 176 } : null, path: [] }));
  for (const step of [dt, 0.1]) {
    life.reset();
    life.replay(localTime(20));
    for (let i = 0; i < Math.round(6 / step); i++) life.tick(step, true, false);
    life.replay(localTime(21.75));
    for (let i = 0; i < Math.round(1.4 / step); i++) {
      life.tick(step, true, false);
      assert.equal(life.sitting.id, 'tv');
      assert.equal(life.pose.weight, 1);
      assert.ok(life.holding);
    }
    const grip = grasp(life.pose, 1, [1, 36, 96]);
    assert.equal(grip.lift, 0);
    assert.equal(grip.grip, 0);
    if (step === dt) {
      for (let i = 0; i < 180; i++) life.tick(step, true, false);
      assert.equal(life.pose.id, 'brush');
    } else {
      life.replay(null);
      assert.ok(!life.holding && !life.sitting);
    }
  }
});
