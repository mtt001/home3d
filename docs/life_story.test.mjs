import { isDaily } from './life_daily.js';
import { applyKitchenPhoto } from './kitchen_photo.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { storyDay, storyAt, station, createLife, direct } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { makeDogBrain } from './dog_brain.js';
import { load } from '../tools/motion_fixture.mjs';
import { action, stir } from './life_story.js';
const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
applyKitchenPhoto(M.furniture);   // same photo-checked kitchen as index.html
const nav = createNav(M, () => M.furniture);
const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);
test('extended Taipei schedule and film replay visit reachable 4C stations', () => {
  const seen = [];
  globalThis.document = { createElement: () => ({ style: {} }) };
  globalThis.window = { addEventListener() {} };
  try {
    let start = nav.spawn();
    const life = createLife({
      host: { append() {}, dataset: {} },
      select: storyAt,
      begin(id) {
        const a = station(id, M.furniture, nav, start);
        assert.ok(a, id);
        assert.ok(a.path.every((p) => nav.free(p.x, p.y)));
        if (id === 'fridge') assert.ok(Math.hypot(a.focus.x - a.end.x, a.focus.y - a.end.y) >= 42, 'room for the door sweep');
        if (id === 'balcony') assert.ok(a.end.x < 52);
        const camera = direct({ dx: 100, dz: 50, y: 150, targetY: 80 }, a.end, M.walls, {
          ...a,
          t: 25,
          weight: 1,
        });
        assert.ok(Object.values(camera).every(Number.isFinite));
        start = a.end;
        seen.push(id);
        return { ...a, path: [] };
      },
      stop() {},
    });
    for (let i = 0; i < 1440; i++) {
      life.replay((i + 360 - 480) * 60000);
      life.tick(0.05, true, false);
    }
    const morning = storyDay.findIndex((r) => r[0] === 6);   // the loop starts at 06:00
    assert.deepEqual(
      seen,
      [...storyDay.slice(morning), ...storyDay.slice(0, morning)].map((r) => r[1]),
    );
    life.replay(null);
    assert.ok(!life.active);
  } finally {
    delete globalThis.document;
    delete globalThis.window;
  }
});
test('doors precede pickup and a drawer closes after the hand clears', () => {
  for (let i = 0; i < 840; i++) {
    const a = action('fridge', i / 60);
    if (a.bottle > 0) assert.ok(a.door > 0.99);
    assert.ok(Math.abs(a.drawer - action('cook', (i + 1) / 60).drawer) < 0.03);
  }
});
test('real dog grid, lap jump, sit before eating and cancellation', () => {
  const brain = makeDogBrain(M, structuredClone(M.furniture));
  const room = { life: true };
  brain.setLivingRoom(room);
  for (const id of ['read', 'feed']) {
    const a = station(id, M.furniture, nav, nav.spawn());
    const o = (room.ownerActivity = { id, ...(a.seat || a.end), yaw: a.yaw });
    const states = [[], []];
    let high = 0;
    for (let i = 0; i < 280; i++) {
      o.t = i / 20;
      brain.update(0.05);
      brain.poses.forEach((p, j) => {
        states[j].push(p.state);
        high = Math.max(high, p.elevation || 0);
      });
    }
    if (id === 'read') assert.equal(high, 56);
    else
      for (const s of states)
        assert.ok(
          s.includes('stand') && s.indexOf('sit') > s.indexOf('stand') && s.indexOf('eat') > s.indexOf('sit'),
        );
  }
  room.ownerActivity = null;
  brain.update(0.05);
  for (const p of brain.poses) assert.ok(!brain.isPlaying(p.id));
});
test('real GLB wrists carry props and release on cancel', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  // The household chores carry their own things (life_chores.test.mjs), not life-L/R props.
  for (const id of new Set(storyDay.map((r) => r[1]).filter((id) => !isDaily(id)))) {
    const a = station(id, M.furniture, nav, nav.spawn());
    const pose = { ...a, weight: 1 };
    if (id === 'tea') {
      const {coffeeCorner}=await import('./kitchen_coffee.js');
      const {kitchenSink}=await import('./kitchen_static.js');
      const parkedCup=coffeeCorner(T).getObjectByName('parked-brew-mug');
      const parkedPot=kitchenSink(T,72,60,82).getObjectByName('kitchen-parked-kettle');
      const frame=t=>avatar.update({visible:true,dt:1/60,x:a.end.x,z:a.end.y,
        yaw:a.yaw,life:{...pose,choreography:true,t}});
      frame(0);
      await import('./life_tea.js');
      await new Promise(resolve=>setImmediate(resolve));
      frame(10);
      const kettle=avatar.root.parent.getObjectByName('tea-kettle');
      const cup=avatar.root.parent.getObjectByName('tea-cup');
      assert.ok(kettle&&cup);
      assert.equal(parkedCup.visible,false);
      assert.equal(parkedPot.visible,false);
      assert.ok(avatar.root.parent.getObjectByName('tea-stream').visible);
      frame(28);
      const raised=cup.position.clone();
      frame(36);
      assert.ok(cup.position.distanceTo(raised)>5);
      avatar.update({visible:true,dt:1/60,x:a.end.x,z:a.end.y,yaw:a.yaw,life:null});
      assert.equal(avatar.root.parent.getObjectByName('life-tea').visible,false);
      assert.ok(parkedCup.visible&&parkedPot.visible);
      continue;
    }
    if (id === 'facewash') {
      // The water and towel stay with the basin, outside the generic prop groups.
      const frame = t => avatar.update({ visible: true, dt: 1/60, x: a.end.x, z: a.end.y,
        yaw: a.yaw, life: { ...pose, choreography: true, t } });
      frame(0);
      await import('./life_facewash.js');
      await new Promise(resolve => setImmediate(resolve));
      frame(3);
      const stream = avatar.root.parent.getObjectByName('facewash-stream');
      assert.ok(stream?.visible);
      frame(17);
      assert.equal(stream.visible, false);
      const towel = avatar.root.parent.getObjectByName('facewash-towel');
      const lifted = towel.position.clone();
      frame(23);
      assert.ok(towel.position.distanceTo(lifted) > 30);
      continue;
    }
    for (let i = 0; i < 144; i++) {
      pose.t = i / 10;
      avatar.update({
        visible: true,
        dt: 0.1,
        x: 0,
        z: 0,
        yaw: 0,
        seated: !!a.seat,
        seatOffset: a.seat?.seatOffset,
        life: pose,
      });
      const group = avatar.root.children.find((o) => o.visible && o.getObjectByName('life-R'));
      for (const side of ['L', 'R']) {
        const grip = group.getObjectByName('life-' + side).getWorldPosition(new T.Vector3());
        assert.ok(
          grip.distanceTo(bone('palm' + side.toLowerCase()).getWorldPosition(new T.Vector3())) < 0.1,
          id,
        );
      }
      if (id === 'fridge' && i === 60)
        assert.ok(
          group
            .getObjectByName('life-milk')
            .getWorldPosition(new T.Vector3())
            .distanceTo(bone('palmr').getWorldPosition(new T.Vector3())) < 0.1,
        );
    }
  }
  avatar.update({ visible: true, dt: 0.05, x: 0, z: 0, yaw: 0 });
  assert.ok(!avatar.root.children.some((o) => o.visible && o.getObjectByName('life-R')));
});

test('wok transfer follows wrist lift and settles before the next toss', () => {
  let last = stir(0),
    flights = 0;
  for (let i = 1; i <= 840; i++) {
    const now = stir(i / 60);
    if (now.toss && !last.toss) flights++;
    if (now.toss > 0.5) assert.ok(now.lift > 0.55);
    assert.ok(Math.abs(now.tip - last.tip) < 0.04);
    last = now;
  }
  assert.ok(flights >= 2);
  assert.equal(last.tip, 0);
});

import { dim, rendezvous } from './life_night.js';
test('bedtime dimming and sunrise ease in opposite directions', () => {
  let dusk = 0,
    dawn = 1;
  for (let i = 0; i < 400; i++) {
    const t = i / 60;
    const dark = dim({ id: 'sleep', t, weight: Math.min(1, t) }),
      light = dim({ id: 'wake', t, weight: 1 });
    assert.ok(dark >= dusk && dark - dusk < 0.01);
    assert.ok(light <= dawn && (i === 0 || dawn - light < 0.01));
    dusk = dark;
    dawn = light;
  }
  assert.ok(dusk > 0.85);
  assert.equal(dawn, 0);
  assert.equal(dim(null), 0);
});
test('both dogs navigate to separate mats, curl and return to greet at sunrise', () => {
  const brain = makeDogBrain(M, structuredClone(M.furniture));
  const room = { life: true, needs: true };
  brain.setLivingRoom(room);
  for (const id of ['sleep', 'wake']) {
    const a = station(id, M.furniture, nav, nav.spawn());
    const owner = (room.ownerActivity = { ...a.seat, id });
    for (let i = 0; i < 340; i++) {
      owner.t = i / 20;
      brain.update(0.05);
    }
    brain.poses.forEach((p, j) => {
      const target = rendezvous(owner, j).point;
      assert.ok(Math.hypot(p.x - target.x, p.y - target.y) < 24, JSON.stringify({ id, p, target }));
      if (id === 'sleep') {
        assert.equal(p.sofa, 'sleep');
        assert.equal(p.elevation, 4);
        assert.equal(p.state, 'down');
      } else {
        assert.equal(p.state, 'sit');
        assert.ok(p.excitement >= 0.85);
        assert.equal(p.focus, owner);
      }
    });
  }
  room.ownerActivity = null;
  brain.update(0.05);
  for (const p of brain.poses) {
    assert.equal(p.elevation, 0);
    assert.ok(!brain.isPlaying(p.id));
  }
});
test('sleep rolls the GLB onto the daybed and cancel restores the standing rig', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const head = bone('head'),
    v = new T.Vector3();
  const frame = (life) =>
    avatar.update({ visible: true, dt: 1 / 30, x: 0, z: 0, yaw: 0, seated: !!life, seatOffset: 1, life });
  for (let i = 0; i < 180; i++) frame({ id: 'sleep', weight: 1, t: i / 30 });
  assert.equal(avatar.root.getObjectByName('life-sleep-mask')?.visible, true);
  head.getWorldPosition(v);
  assert.ok(v.y > 50 && v.y < 85 && v.x < -35 && v.z > 20, JSON.stringify(v));
  for (let i = 0; i < 80; i++) frame(null);
  head.getWorldPosition(v);
  assert.equal(avatar.root.getObjectByName('life-sleep-mask').visible, false);
  assert.ok(Math.abs(v.x) < 10 && v.y > 130, JSON.stringify(v));
});

test('feeding stays wide through both pours, with a bowl cut only after release',()=>{
 const a=station('feed',M.furniture,nav,nav.spawn());
 const view=t=>direct({dx:0,dz:100,y:150,targetY:80},a.end,M.walls,{...a,t,replaying:true,weight:1});
 for(const t of [4,5,8.6,10.7,18,23]){
  const shot=view(t);
  assert.ok(Math.hypot(shot.dx,shot.dz)>175);
  assert.ok(shot.targetY>=75&&shot.y>=140);
 }
 assert.ok(view(12).targetY<40);
});
