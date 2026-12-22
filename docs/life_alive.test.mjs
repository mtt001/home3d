import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE to a Three.js module path';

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
  const { ALIVE } = await import('./life_alive.js');
  const { station } = await import('./owner_life.js');
  const { createNav } = await import('./fpv_nav.js');
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const scene = (id) => station(id, model.furniture, nav, nav.spawn());
  return { THREE, createAvatar, ALIVE, scene };
}

const DT = 0.1;
async function play({ THREE, createAvatar }, id, a, seconds) {
  const avatar = createAvatar({ THREE, scene: new THREE.Scene() });
  await avatar.load();
  const bones = {};
  avatar.root.traverse((n) => { if (n.isBone) bones[n.name.toLowerCase().replace(/[^a-z]/g, '')] ??= n; });
  const trunk = ['head', 'torso', 'abdomen'].map((n) => bones[n]);
  const hands = ['palml', 'palmr', 'footl', 'footr'].map((n) => bones[n]);
  const frames = [];
  for (let i = 0; i <= seconds / DT; i++) {
    avatar.update({ x: 0, z: 0, yaw: a.yaw, visible: true, dt: DT, seated: !!a.seat, seatOffset: a.seat?.seatOffset || 0,
      life: { ...a, id, t: i * DT, weight: 1, choreography: true } });
    avatar.root.updateMatrixWorld(true);
    frames.push({
      t: i * DT,
      trunk: trunk.map((b) => b.getWorldQuaternion(new THREE.Quaternion())),
      hands: hands.map((b) => [b.getWorldPosition(new THREE.Vector3()), b.getWorldQuaternion(new THREE.Quaternion())]),
    });
  }
  return frames;
}
function longestStill(frames) {
  let start = 0, longest = 0;
  for (let i = 1; i < frames.length; i++) {
    while (start < i && frames[i].trunk.some((q, k) => q.angleTo(frames[start].trunk[k]) > Math.PI / 180)) start++;
    longest = Math.max(longest, frames[i].t - frames[start].t);
  }
  return longest;
}

test('he is never a statue, his hands and feet stay put, and a seed repeats', { skip }, async () => {
  const world = await load();
  for (const id of ['wake', 'tv', 'read', 'desk']) {
    const a = world.scene(id);
    const lively = await play(world, id, a, 45);
    const kept = world.ALIVE[id];
    delete world.ALIVE[id];
    const plain = await play(world, id, a, 45);
    world.ALIVE[id] = kept;
    const after = (frames) => frames.filter((f) => f.t >= 10);
    if (id === 'wake') assert.ok(longestStill(after(lively)) < 6, `${id} still ${longestStill(after(lively))}`);
    for (const [i, frame] of lively.entries()) {
      for (const [k, [p, q]] of frame.hands.entries()) {
        assert.ok(p.distanceTo(plain[i].hands[k][0]) < 0.05, `${id} contact ${k} moved at ${frame.t}`);
        assert.ok(q.angleTo(plain[i].hands[k][1]) < 0.01, `${id} contact ${k} turned at ${frame.t}`);
      }
      if (i) for (const [k, q] of frame.trunk.entries()) {
        const added = Math.abs(q.angleTo(plain[i].trunk[k]) - lively[i - 1].trunk[k].angleTo(plain[i - 1].trunk[k]));
        assert.ok(added / DT < (30 * Math.PI) / 180, `${id} jerk at ${frame.t}`);
      }
    }
    if (id === 'wake') {
      const again = await play(world, id, a, 45);
      // The rig itself varies by under 0.1° between loads.
      again.forEach((f, i) => f.trunk.forEach((q, k) => assert.ok(q.angleTo(lively[i].trunk[k]) < 0.002, `differs at ${f.t}`)));
    }
  }
});
