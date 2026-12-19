// 瑪吉 / 莎拉 fine model: per-dog proportions, coat and gait / tail / sit parameters measured from the owner's videos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { DOG_FINE, makeDogRig } from '../docs/dog_rig.js';

const T = process.env.HOME3D_THREE_MODULE ? await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href) : null;
const t3 = (name, fn) => test(name, { skip: !T && 'Set HOME3D_THREE_MODULE to a Three.js module path' }, fn);
const ITEMS = { maji: { id: '狗-1', name: '瑪吉', w: 24, d: 58, h: 42 }, sara: { id: '狗-2', name: '莎拉', w: 23, d: 55, h: 40 } };
const crossings = values => { let n = 0; for (let i = 1; i < values.length; i++) if ((values[i - 1] < 0) !== (values[i] < 0)) n++; return n; };

test('measured proportions are recorded per dog and differ in the measured direction', () => {
  const { maji, sara } = DOG_FINE;
  for (const [key, d] of Object.entries(DOG_FINE)) {
    const m = d.measured;
    assert.ok(m.bodyLenOverWithers > 1.0 && m.bodyLenOverWithers < 1.25, `${key} body length / withers`);
    assert.ok(m.legOverWithers > .28 && m.legOverWithers < .5, `${key} leg / withers`);
    assert.ok(m.tailLenOverBody > .35 && m.tailLenOverBody < .7, `${key} tail length / body`);
    assert.ok(m.strideHz > 1.6 && m.strideHz < 2.8, `${key} stride Hz`);
    assert.ok(m.wagHz > 2 && m.wagHz < 4.5, `${key} wag Hz`);
  }
  assert.ok(sara.measured.legOverWithers > maji.measured.legOverWithers, '莎拉 is leggier than the fluffy 瑪吉');
  assert.ok(sara.bellyLift > maji.bellyLift, 'model leg length follows the measurement');
  assert.ok(maji.coatWidth > sara.coatWidth && maji.legFluff > sara.legFluff && maji.coatBump > sara.coatBump, '瑪吉 coat is fuller');
  assert.ok(maji.measured.tailLenOverBody > sara.measured.tailLenOverBody && maji.tailK > sara.tailK, '瑪吉 plume tail is longer');
  assert.ok(maji.tailStand > sara.tailStand && maji.tailWalk > sara.tailWalk, '瑪吉 carries her tail higher');
  assert.ok(maji.headStand > sara.headStand, '瑪吉 stands with her head higher');
});

test('gait parameters give the measured walking cadence at the 75 cm/s guided pace', () => {
  for (const d of Object.values(DOG_FINE)) {
    const hz = 75 / d.strideCm;
    assert.ok(Math.abs(hz - d.measured.strideHz) / d.measured.strideHz < .08, `${hz} Hz vs measured ${d.measured.strideHz}`);
    assert.ok(Math.abs(d.wagBase + d.wagGain * .5 - d.measured.wagHz) < .3, 'walking wag rate');
  }
});

t3('built geometry reflects the per-dog proportions and stays inside the budget', () => {
  const built = {};
  for (const [key, item] of Object.entries(ITEMS)) {
    const { root } = makeDogRig(T, item);
    root.updateMatrixWorld(true);
    let tris = 0; const mats = new Set();
    root.traverse(o => { if (o.isMesh) { mats.add(o.material); tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
    assert.ok(tris <= 14000, `${key}: ${tris} triangles`); assert.ok(mats.size <= 4);
    const tail = new T.Box3().setFromObject(root.getObjectByName('tail')), whole = new T.Box3().setFromObject(root);
    built[key] = { tailRise: tail.max.y - tail.min.y, tailOverBody: (tail.max.y - tail.min.y) / (item.d), height: whole.max.y };
  }
  assert.ok(built.maji.tailRise > built.sara.tailRise, '瑪吉 plume is taller than 莎拉 tail');
  assert.ok(built.maji.tailOverBody > .3);
});

t3('walking: cadence, head carry and wag match the video measurements', () => {
  for (const [key, item] of Object.entries(ITEMS)) {
    const d = DOG_FINE[key], { root, update } = makeDogRig(T, item);
    const hip = root.getObjectByName('front-near-hip'), tail = root.getObjectByName('tail'), head = root.getObjectByName('head');
    const pose = { x: 0, y: 0, heading: 0, state: 'walk', speed: 75 };
    for (let i = 0; i < 90; i++) update(1 / 30, pose);
    const legs = [], wags = [], heads = [];
    for (let i = 0; i < 240; i++) { update(1 / 30, pose); legs.push(hip.rotation.z - 0); wags.push(tail.rotation.y); heads.push(head.position.y); }
    const mean = legs.reduce((a, b) => a + b) / legs.length;
    const hz = crossings(legs.map(v => v - mean)) / 2 / 8;
    assert.ok(Math.abs(hz - d.measured.strideHz) < .35, `${key}: gait ${hz} Hz vs ${d.measured.strideHz}`);
    const avgHead = heads.reduce((a, b) => a + b) / heads.length;
    assert.ok(Math.abs(avgHead / item.h - d.headWalk) < .03, `${key}: head carry ${avgHead / item.h}`);
    const wm = wags.reduce((a, b) => a + b) / wags.length;
    const wagHz = crossings(wags.map(v => v - wm)) / 2 / 8;
    assert.ok(wagHz > 1.8 && wagHz < 4.5, `${key}: wag ${wagHz} Hz`);
  }
});

t3('sitting: upright torso, rump on the floor, straight vertical forelegs, level head, tail flat', () => {
  for (const [key, item] of Object.entries(ITEMS)) {
    const d = DOG_FINE[key], { root, update } = makeDogRig(T, item);
    const body = root.getObjectByName('body'), tail = root.getObjectByName('tail'), head = root.getObjectByName('head');
    for (let i = 0; i < 240; i++) update(1 / 30, { x: 0, y: 0, heading: 0, state: 'sit' });
    root.updateMatrixWorld(true);
    assert.ok(body.rotation.z >= .75, `${key}: torso pitch ${body.rotation.z}`);
    assert.ok(Math.abs(body.rotation.z - d.sitPitch) < .06);
    assert.ok(Math.abs(tail.rotation.z - d.tailSit) < .12, `${key}: tail lies back ${tail.rotation.z}`);
    assert.ok(body.rotation.z + head.rotation.z < .3, `${key}: head stays near level`);
    assert.ok(Math.abs(Math.PI / 2 - body.rotation.z - tail.rotation.z) < .2, `${key}: tail flat on floor`);
    // the rump vertex (lowest point of the coat) is within 1 cm of the floor
    const loft = body.children.find(c => c.userData.mergedRanges?.['sculpted-ribcage-waist-haunch-neck']);
    const [a, b] = loft.userData.mergedRanges['sculpted-ribcage-waist-haunch-neck'], pos = loft.geometry.attributes.position, p = new T.Vector3();
    let low = Infinity;
    for (let i = a; i < b; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(loft.matrixWorld); low = Math.min(low, p.y); }
    assert.ok(Math.abs(low) <= 1, `${key}: rump ${low} cm from the floor`);
    // forelegs: shoulder to paw within 10 degrees of vertical, and no paw below the floor
    for (const name of ['front-near-hip', 'front-far-hip']) {
      const hip = root.getObjectByName(name), top = new T.Vector3().setFromMatrixPosition(hip.matrixWorld);
      const paw = new T.Vector3(item.w * .045, -item.h * .401 * hip.scale.y, 0).applyMatrix4(hip.matrixWorld);
      const lean = Math.atan2(Math.hypot(paw.x - top.x, paw.z - top.z), top.y - paw.y);
      assert.ok(lean < 10 * Math.PI / 180, `${key} ${name}: ${(lean * 180 / Math.PI).toFixed(1)} deg from vertical`);
    }
    root.traverse(o => { if (o.isMesh && /hip/.test(o.parent?.name || '')) {
      const g = o.geometry.attributes.position; for (let i = 0; i < g.count; i++) { p.fromBufferAttribute(g, i).applyMatrix4(o.matrixWorld); assert.ok(p.y > -.6, `${key}: paw through floor ${p.y}`); } } });
  }
});

t3('莎拉 curls her tail forward over her back when alert; 瑪吉 keeps hers high', () => {
  const stand = (item, excitement) => {
    const { root, update } = makeDogRig(T, item), tail = root.getObjectByName('tail');
    for (let i = 0; i < 90; i++) update(1 / 30, { x: 0, y: 0, heading: 0, state: 'walk', speed: 40, excitement });
    let min = 9; for (let i = 0; i < 90; i++) { update(1 / 30, { x: 0, y: 0, heading: 0, state: 'walk', speed: 40, excitement }); min = Math.min(min, tail.rotation.z); }
    return min;
  };
  assert.ok(stand(ITEMS.sara, 1) < stand(ITEMS.sara, .1) - .5, 'alert 莎拉 tail leans far forward');
  assert.ok(stand(ITEMS.maji, 1) > -.3, '瑪吉 tail stays upright');
});

t3('animation CPU stays within 1.5 ms per frame for both dogs', () => {
  const rigs = Object.values(ITEMS).map(item => makeDogRig(T, item));
  const pose = { x: 0, y: 0, heading: 0, state: 'walk', speed: 75 };
  for (let i = 0; i < 200; i++) rigs.forEach(r => r.update(1 / 60, pose));
  const t0 = performance.now(); const n = 600;
  for (let i = 0; i < n; i++) rigs.forEach(r => r.update(1 / 60, pose));
  assert.ok((performance.now() - t0) / n / 2 < 1.5);
});
