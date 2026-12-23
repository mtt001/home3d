// Small seated movements (life_seated.js): the pure schedule, then the same on the real avatar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SEATED, seatedPose, onset, glance } from './life_seated.js';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE to a Three.js module path';
const blank = () => ({ footF: [0, 0], footS: [0, 0], footLift: [0, 0], handAt: [0, 0, 0] });
const beatOf = (id, t) => ((t - SEATED[id].from) % SEATED[id].period + SEATED[id].period) % SEATED[id].period;

test('changes come irregularly, 15 to 45 s apart, at the start of a quiet stretch', () => {
  for (const id of Object.keys(SEATED)) for (const channel of [1, 2, 3]) {
    const gaps = new Set();
    for (let n = 0; n < 40; n++) {
      const beat = beatOf(id, onset(id, channel, n));
      assert.ok(Math.min(beat, SEATED[id].period - beat) < 1e-9);
      const gap = onset(id, channel, n + 1) - onset(id, channel, n);
      assert.ok(gap >= 15 && gap <= 45, `${id}/${channel} gap ${gap}`);
      gaps.add(gap);
    }
    assert.ok(gaps.size > 1, `${id}/${channel} is a metronome`);
  }
});

test('a foot travels only while off the floor, and everything is smooth and repeatable', () => {
  const a = blank(), b = blank();
  for (const id of Object.keys(SEATED)) {
    seatedPose(id, 0, a);
    for (let t = .02; t < 300; t += .02) {
      seatedPose(id, t, b);
      for (let i = 0; i < 2; i++) {
        const moved = Math.hypot(b.footF[i] - a.footF[i], b.footS[i] - a.footS[i]);
        if (moved > 1e-6) assert.ok(b.footLift[i] > .5, `${id} foot ${i} slides at ${t}`);
      }
      assert.ok(Math.abs(b.hip - a.hip) / .02 < 5, `${id} pelvis speed at ${t}`);
      assert.ok(Math.abs(b.leanX - a.leanX) / .02 < .1 && Math.abs(b.leanZ - a.leanZ) / .02 < .1);
      assert.ok(Math.abs(b.handK - a.handK) / .02 < 1.2);
      for (let i = 0; i < 3; i++) if (a.handK > 0 && b.handK > 0) assert.ok(Math.abs(b.handAt[i] - a.handAt[i]) / .02 < 70);
      Object.assign(a, structuredClone(b));
    }
    assert.deepEqual(seatedPose(id, 137.5, blank()), seatedPose(id, 137.5, blank()));
  }
});

test('the head turns only in the quiet stretch and is back before the next scripted motion', () => {
  for (const id of Object.keys(SEATED)) {
    const out = {};
    let turns = 0, was = 0;
    for (let t = 0; t < 600; t += .05) {
      const k = glance(id, t, 0, out).k;
      if (k > 0) assert.ok(beatOf(id, t) <= SEATED[id].quiet + 1e-6, `${id} outside quiet at ${t}`);
      if (k > 0 && !was) turns++;
      was = k;
    }
    assert.ok(turns > 5, `${id} only ${turns} glances`);
  }
});

async function load() {
  const base = pathToFileURL(modulePath.replace(/build\/three\.module\.js$/, '')).href;
  const hooks = `export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(base + 'build/three.module.js')},shortCircuit:true};` +
    `if(s.startsWith('three/addons/'))return{url:${JSON.stringify(base + 'examples/jsm/')}+s.slice(13),shortCircuit:true};return n(s,c);}`;
  register('data:text/javascript,' + encodeURIComponent(hooks));
  globalThis.ProgressEvent ??= class ProgressEvent extends Event { constructor(type, init) { super(type); Object.assign(this, init); } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (request, ...rest) => {
    const url = typeof request === 'string' ? request : request.url;
    return url.startsWith('file:') ? new Response(readFileSync(fileURLToPath(url)), { status: 200 }) : realFetch(request, ...rest);
  };
  const THREE = await import('three');
  const { createAvatar } = await import('./avatar_rig.js');
  const { station } = await import('./owner_life.js');
  const { createNav } = await import('./fpv_nav.js');
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  return { THREE, createAvatar, scene: (id) => station(id, model.furniture, nav, nav.spawn()) };
}

const DT = 1 / 30;
async function run({ THREE, createAvatar }, id, a, seconds, still, weightAt = () => 1) {
  const avatar = createAvatar({ THREE, scene: new THREE.Scene() });
  await avatar.load();
  const bones = {};
  avatar.root.traverse((n) => { if (n.isBone) bones[n.name.toLowerCase().replace(/[^a-z]/g, '')] ??= n; });
  const names = ['head', 'torso', 'palml', 'palmr', 'footl', 'footr', 'upperlegl', 'lowerlegl', 'upperlegr', 'lowerlegr', 'abdomen'];
  // A dog a step away, ahead and to his right.
  const yaw = a.yaw, dog = { x: Math.sin(yaw) * 90 + Math.cos(yaw) * 70, y: -Math.cos(yaw) * 90 + Math.sin(yaw) * 70, speed: 0 };
  const frames = [];
  for (let i = 0; i <= seconds / DT; i++) {
    const t = i * DT;
    avatar.update({ x: 0, z: 0, yaw, visible: true, dt: DT, seated: true, seatOffset: a.seat.seatOffset || 0, still, dogs: [dog],
      life: { ...a, id, t, weight: weightAt(t), choreography: true } });
    avatar.root.updateMatrixWorld(true);
    const at = {}, turned = {};
    for (const n of names) at[n] = bones[n].getWorldPosition(new THREE.Vector3());
    for (const n of ['head', 'torso']) turned[n] = bones[n].getWorldQuaternion(new THREE.Quaternion());
    frames.push({ t, at, turned });
  }
  return frames;
}
const toSegment = (THREE, p, a, b) => new THREE.Line3(a, b).closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p);

test('on the real avatar: he moves, gently; feet do not slide; the free hand stays out of his body', { skip }, async () => {
  const world = await load();
  for (const id of Object.keys(SEATED)) {
    const a = world.scene(id);
    const lively = await run(world, id, a, 130, false), calm = await run(world, id, a, 130, true);
    let head = 0, torso = 0, hip = 0;
    for (const [i, f] of lively.entries()) {
      if (i < 30) continue;
      const c = calm[i], was = lively[i - 1], wasCalm = calm[i - 1];
      head = Math.max(head, f.turned.head.angleTo(c.turned.head));
      torso = Math.max(torso, f.turned.torso.angleTo(c.turned.torso));
      hip = Math.max(hip, f.at.upperlegl.distanceTo(c.at.upperlegl));
      for (const n of ['head', 'torso']) {
        const own = Math.abs(f.turned[n].angleTo(was.turned[n]) - c.turned[n].angleTo(wasCalm.turned[n]));
        assert.ok(own / DT < 2.6, `${id} ${n} turns ${(own / DT).toFixed(2)} rad/s at ${f.t}`);
      }
      if (id === 'tv') {
        const step = f.at.palml.distanceTo(was.at.palml);
        assert.ok(step / DT < 70, `${id} hand ${(step / DT).toFixed(0)} cm/s at ${f.t}`);
        for (const side of ['l', 'r']) assert.ok(toSegment(world.THREE, f.at.palml, f.at['upperleg' + side], f.at['lowerleg' + side]) > 6, `hand in thigh ${side} at ${f.t}`);
        assert.ok(toSegment(world.THREE, f.at.palml, f.at.abdomen, f.at.torso) > 10, `hand in torso at ${f.t}`);
      }
      // Sideways travel of a foot, beyond what the plain pose does, only with the foot raised.
      for (const n of ['footl', 'footr']) {
        if (f.at[n].y < 5 && was.at[n].y < 5)
          assert.ok(Math.hypot(f.at[n].x - was.at[n].x, f.at[n].z - was.at[n].z) < .002, id + ' planted shoe at ' + f.t);
        const own = Math.hypot(f.at[n].x - was.at[n].x - (c.at[n].x - wasCalm.at[n].x), f.at[n].z - was.at[n].z - (c.at[n].z - wasCalm.at[n].z));
        if (own > .05) assert.ok(f.at[n].y - c.at[n].y > .4, `${id} ${n} slides ${own.toFixed(2)} cm at ${f.t}`);
      }
    }
    assert.ok(head > .25, `${id} head never turned (${head.toFixed(2)})`);
    assert.ok(torso > .02 && hip > 1.2, `${id} weight never shifted (${torso.toFixed(3)}, ${hip.toFixed(1)} cm)`);
  }
});

test('on the real avatar: all of it is gone before he stands up, and reduced motion adds none of it', { skip }, async () => {
  const world = await load();
  const a = world.scene('tv');
  // The scene fades out from 60 s to 60.6 s, frozen as when he is called away.
  const fade = (t) => Math.max(0, Math.min(1, 1 - (t - 60) / .6));
  const lively = await run(world, 'tv', a, 61, false, fade), calm = await run(world, 'tv', a, 61, true, fade);
  const end = lively.at(-1), plain = calm.at(-1);
  for (const n of ['head', 'torso', 'palml', 'footl', 'footr', 'upperlegl']) {
    assert.ok(end.at[n].distanceTo(plain.at[n]) < .3, `${n} still off by ${end.at[n].distanceTo(plain.at[n]).toFixed(2)}`);
  }
});

test('called away with the remote in hand, he puts it down first and is held until then', async () => {
  const saved = { window: globalThis.window, document: globalThis.document };
  const element = () => ({ style: {}, dataset: {}, append() {} });
  globalThis.window = { addEventListener() {} };
  globalThis.document = { createElement: element };
  try {
    const { createLife, storyAt } = await import('./owner_life.js');
    const seat = { x: 0, y: 0, yaw: 0 };
    let wanted = null;
    let on = true;
    const wander = { get row() { return on && !wanted ? [0, 'tv', 'tv'] : null; }, get item() { return wanted; }, begin() { on = true; }, stop() { on = false; }, refused() {} };
    const life = createLife({ host: element(), stop() {}, wander, select: storyAt, begin: (id) => ({ id, path: [], seat, end: seat, yaw: 0 }) });
    const tick = (seconds) => { for (let i = 0; i < seconds * 20; i++) life.tick(.05, true, false); };
    for (const call of [() => life.cancel(true), () => { wanted = { kind: 'workout' }; }]) {
      wanted = null;
      life.toggle();
      tick(8);
      call();
      tick(wanted ? 1.2 : .05);   // its own idea is noticed within a second
      assert.ok(life.holding && life.sitting, 'still on the seat');
      assert.ok(life.pose.weight > .99 && life.pose.remoteReturn != null);
      if(!wanted) life.cancel(true); // another frame of a held arrow key
      tick(1.75);
      assert.ok(life.pose.remoteReturn >= 1.69, 'the remote is back');
      tick(2);
      assert.ok(!life.holding && !life.sitting && !life.pose);
    }
  } finally { Object.assign(globalThis, saved); }
});

test('quiet movements yield every limb to the script, including the eye lead', () => {
  for (const [id,s] of Object.entries(SEATED)) {
    const out = blank();
    for (let t = 0; t < 180; t += .03) {
      if (beatOf(id,t) < s.quiet) continue;
      seatedPose(id,t,out);
      for (const v of [out.hip,out.twist,out.leanX,out.leanZ,out.handK,...out.footF,...out.footS,...out.footLift,glance(id,t,.22,{}).k])
        assert.ok(Math.abs(v)<1e-9, id+' at '+t);
    }
  }
});
