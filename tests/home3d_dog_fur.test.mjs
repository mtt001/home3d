// 瑪吉's hair cards: curved strips baked into the moving part they grow from, clear of the harness, inside the budget.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { harnessZone, makeDogRig } from '../docs/dog_rig.js';

const T = process.env.HOME3D_THREE_MODULE ? await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href) : null;
const t3 = (name, fn) => test(name, { skip: !T && 'Set HOME3D_THREE_MODULE to a Three.js module path' }, fn);
const MAJI = { id: '狗-1', name: '瑪吉', w: 24, d: 58, h: 42 }, SARA = { id: '狗-2', name: '莎拉', w: 23, d: 55, h: 40 };

function cardParts(root) {
  const found = [];
  root.traverse(o => { for (const part of o.userData?.parts || []) if (/^wire-coat-|-fluff$/.test(part.name)) found.push({ mesh: o, part }); });
  return found;
}

test('harness zone covers the loops and the dorsal panel but not the rump or the haunch', () => {
  assert.equal(harnessZone(.047, 1), true); assert.equal(harnessZone(.13, 0), true); assert.equal(harnessZone(.27, Math.PI), true);
  assert.equal(harnessZone(-.2, 0), false); assert.equal(harnessZone(-.3, 1), false);
});

t3('hair cards: several hundred 4-triangle strips, in the body, head, four legs and tail', () => {
  const { root } = makeDogRig(T, MAJI), found = cardParts(root), byName = Object.fromEntries(found.map(f => [f.part.name, f]));
  let total = 0;
  for (const f of found) {
    assert.equal(f.part.vertexCount % 6, 0, `${f.part.name}: 6 vertices per card`);
    assert.equal(f.part.indexCount / (f.part.vertexCount / 6), 12, `${f.part.name}: 4 triangles per card`);
    total += f.part.vertexCount / 6;
  }
  assert.ok(byName['wire-coat-body'].part.vertexCount / 6 >= 400, 'body cards');
  assert.ok(byName['wire-coat-face'].part.vertexCount / 6 >= 100, 'face and beard cards');
  assert.ok(byName['plume-fluff'].part.vertexCount / 6 >= 80, 'plume cards');
  for (const n of ['front-near', 'front-far', 'rear-near', 'rear-far']) assert.ok(byName[`${n}-hip-fluff`].part.vertexCount / 6 >= 30, `${n} leg cards`);
  assert.ok(total >= 800, `${total} cards`);
});

t3('every card set is baked into the moving part it grows from', () => {
  const { root } = makeDogRig(T, MAJI), want = { 'wire-coat-body': 'body', 'wire-coat-face': 'head', 'plume-fluff': 'tail' };
  for (const f of cardParts(root)) {
    const expected = want[f.part.name] || f.part.name.replace(/-fluff$/, '');
    assert.equal(f.mesh.parent.name, expected, `${f.part.name} lives in ${f.mesh.parent.name}`);
  }
  // and they really move with it: the tail plume follows a wagging tail, the leg cards follow a swinging leg
  const { root: r2, update } = makeDogRig(T, MAJI);
  const world = name => { const f = cardParts(r2).find(c => c.part.name === name); r2.updateMatrixWorld(true);
    const p = f.mesh.geometry.attributes.position, i = f.part.vertexStart + 3; return new T.Vector3(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(f.mesh.matrixWorld); };
  for (let i = 0; i < 40; i++) update(1 / 30, { x: 0, y: 0, heading: 0, state: 'walk', speed: 75 });
  const a = [world('plume-fluff'), world('front-near-hip-fluff'), world('wire-coat-face')];
  for (let i = 0; i < 9; i++) update(1 / 30, { x: 0, y: 0, heading: 0, state: 'walk', speed: 75 });
  const b = [world('plume-fluff'), world('front-near-hip-fluff'), world('wire-coat-face')];
  b.forEach((p, i) => assert.ok(p.distanceTo(a[i]) > .05, `card set ${i} moved with its bone`));
});

t3('no card is rooted under the harness', () => {
  const { root } = makeDogRig(T, MAJI), f = cardParts(root).find(c => c.part.name === 'wire-coat-body'), p = f.mesh.geometry.attributes.position, L = MAJI.d * 1.02;
  for (let c = 0; c < f.part.vertexCount / 6; c++) {
    const i = f.part.vertexStart + c * 6, x = (p.getX(i) + p.getX(i + 1)) / 2 / L, y = (p.getY(i) + p.getY(i + 1)) / 2;
    assert.ok(Math.abs(x - .047) >= .03, `card ${c} on the rear loop (x ${x.toFixed(3)})`);
    assert.ok(!(x > .06 && x < .22 && y > MAJI.h * .62), `card ${c} on the dorsal panel`);
  }
});

t3('card budget: triangles, materials, meshes and draw calls; 莎拉 keeps her own coat', () => {
  const stat = item => { const { root } = makeDogRig(T, item); let tris = 0, meshes = 0; const mats = new Set();
    root.traverse(o => { if (o.isMesh) { meshes++; mats.add(o.material); tris += o.geometry.index.count / 3; } }); return { tris, meshes, mats, root }; };
  const m = stat(MAJI), s = stat(SARA);
  assert.ok(m.tris <= 14000, `${m.tris} triangles`); assert.ok(m.mats.size <= 4); assert.equal(m.meshes, s.meshes, 'no extra draw call per dog');
  const mat = [...m.mats][0]; assert.equal(mat.alphaTest, .3); assert.equal(mat.side, T.DoubleSide);
  assert.equal(cardParts(s.root).length, 1, '莎拉 only has her tail plume lobes'); // the sphere lobes of the previous round, unchanged
  assert.equal(s.tris, 8188, '莎拉 geometry is unchanged');
});
