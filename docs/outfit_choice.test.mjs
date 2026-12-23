import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { autoOutfit, createOutfitChoice, createDresser } from './outfit_choice.js';
import { parse } from './nl_grammar.js';

const taipei = (h, m = 0) => Date.UTC(2026, 11, 24, h - 8, m);

test('pyjamas from 21:45 to the 05:32 wash, sport for exercise, everyday clothes otherwise', () => {
  assert.equal(autoOutfit({ ms: taipei(21, 44) }), 'day');
  assert.equal(autoOutfit({ ms: taipei(21, 45) }), 'sleep');
  assert.equal(autoOutfit({ ms: taipei(3) }), 'sleep');
  assert.equal(autoOutfit({ ms: taipei(5, 31) }), 'sleep');
  assert.equal(autoOutfit({ ms: taipei(5, 32) }), 'day');
  assert.equal(autoOutfit({ ms: taipei(14), scene: 'sleep' }), 'sleep');
  assert.equal(autoOutfit({ ms: taipei(16), scene: 'stretch' }), 'sport');
  assert.equal(autoOutfit({ ms: taipei(23), exercising: true }), 'sport');
});

test('his own choice wins over the clock and is remembered on the device', () => {
  const kept = new Map(), storage = () => ({ getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) });
  const choice = createOutfitChoice(storage);
  assert.equal(choice.id, 'auto');
  assert.ok(choice.pick('sleep'));
  assert.equal(choice.pick('tuxedo'), false);
  assert.equal(createOutfitChoice(storage).wanted({ ms: taipei(12) }), 'sleep');
  assert.equal(createOutfitChoice(() => { throw new Error('blocked'); }).id, 'auto');
});

test('he changes at once unseen, behind one soft cut while on screen', () => {
  const log = [], wardrobe = { worn: 'day', wear(k) { this.worn = k; log.push(k); } };
  const cuts = [], dress = createDresser(wardrobe, swap => cuts.push(swap));
  dress('sleep', false);
  assert.deepEqual(log, ['sleep']);
  dress('sport', true); dress('day', true);
  assert.equal(cuts.length, 1);
  assert.equal(wardrobe.worn, 'sleep', 'nothing changes before the picture is dark');
  cuts[0]();
  assert.equal(wardrobe.worn, 'day', 'the latest wish is what he puts on');
});

test('voice: the three phrases name an outfit', () => {
  for (const [said, value] of [['換睡衣', 'sleep'], ['換運動服', 'sport'], ['換回平常的衣服', 'day'], ['主人穿睡衣', 'sleep'], ['自動換衣服', 'auto']]) {
    const [step] = parse(said).steps ?? [];
    assert.equal(step?.kind, 'outfit', said);
    assert.equal(step.value, value, said);
  }
});

const three = process.env.HOME3D_THREE_MODULE;
test('wardrobe: same mesh and triangles, clothes really change, day comes back exactly', { skip: !three }, async () => {
  const { attachAvatarOutfit } = await import('./avatar_outfit.js');
  const { makeWardrobe } = await import('./outfit_variants.js');
  const moduleUrl = pathToFileURL(three), THREE = await import(moduleUrl.href);
  const { GLTFLoader } = await import(new URL('../examples/jsm/loaders/GLTFLoader.js', moduleUrl).href);
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile(new URL('./assets/avatar.glb', import.meta.url));
  const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '', resolve, reject));
  const normalized = new THREE.Group(), bones = {};
  normalized.add(gltf.scene);
  gltf.scene.traverse(node => { if (node.isBone) bones[node.name.toLowerCase()] = node; });
  const perform = attachAvatarOutfit({ THREE, normalized, bones, home: true });
  const mesh = normalized.getObjectByName('outfit-baked'), { attributes, index } = mesh.geometry;
  const snapshot = () => ['position', 'normal', 'color'].map(n => attributes[n].array.slice());
  const day = snapshot(), count = index.count, meshes = () => { let n = 0; normalized.traverse(o => { if (o.isMesh) n++; }); return n; };
  const before = meshes(), wardrobe = makeWardrobe(normalized);
  const part = name => mesh.userData.parts.find(p => p.name === 'outfit-' + name);
  const colourAt = (name, ring) => [...attributes.color.array.slice(3 * (part(name).vertexStart + ring * 18), 3 * (part(name).vertexStart + ring * 18) + 3)];
  const bare = colourAt('continuous-sleeve-l', 23), wrist = colourAt('continuous-sleeve-l', 28);

  assert.ok(wardrobe.wear('sport'));
  assert.deepEqual(colourAt('continuous-sleeve-l', 16), bare, 'upper arm is skin under a short sleeve');
  assert.notDeepEqual(colourAt('continuous-sleeve-l', 5), [...day[1].slice(0, 3)]);
  assert.ok(wardrobe.wear('sleep'));
  assert.notDeepEqual(colourAt('continuous-sleeve-l', 22), bare, 'long sleeve covers the forearm');
  assert.deepEqual(colourAt('continuous-sleeve-l', 28), wrist, 'the wrist still meets the hand');
  for (const a of ['position', 'normal', 'color']) assert.ok(attributes[a].array.every(Number.isFinite), a);
  assert.equal(index.count, count);
  assert.equal(meshes(), before);

  assert.ok(wardrobe.wear('day'));
  snapshot().forEach((array, i) => assert.ok(array.every((v, j) => v === day[i][j]), 'restored'));

  // The face uploads its own range every frame and must leave the changed clothes queued too.
  attributes.position.clearUpdateRanges();
  wardrobe.wear('day'); wardrobe.wear('sport');
  const queued = attributes.position.updateRanges.length;
  perform(.016); perform(.016);
  const button = part('shirt-button-0');
  assert.equal(attributes.position.updateRanges.length, queued + 1, 'our range stays, the face has exactly one');
  assert.ok(attributes.position.updateRanges.some(r => r.start === 3 * button.vertexStart), 'the hidden button still uploads');
});

test('coming in from a walk late at night he is still in day clothes; his own choice wins',()=>{
  const choice=createOutfitChoice(()=>({getItem:()=>null,setItem(){}}));
  const late={ms:Date.UTC(2026,11,23,15,0)};   // 23:00 Taipei
  assert.equal(choice.wanted(late),'sleep');
  choice.cameIn(true);assert.equal(choice.wanted(late),'day');
  choice.pick('sport');assert.equal(choice.wanted(late),'sport');
  choice.pick('auto');choice.cameIn(false);assert.equal(choice.wanted(late),'sleep');
});
