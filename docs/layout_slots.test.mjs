import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FCOL} from './furniture_categories.js';
import {createLayoutSlotStore, LAYOUT_SLOTS_KEY, LAYOUT_SLOT_COUNT, validateFurniture} from './layout_slots.js';

const sample = (id = 'new-4') => ({id, category:'doordeco', name:'春聯', x:1, y:2, w:20, d:1, h:50, elev:60, angle:0, visible:true, style:'couplet', text:'春', mirrorW:12});
const categories = new Set(['doordeco','chair']);
function memoryStorage(initial = null) {
  const data = new Map(initial === null ? [] : [[LAYOUT_SLOTS_KEY, initial]]);
  return {getItem:key => data.get(key) ?? null, setItem:(key, value) => data.set(key, value), data};
}

test('stores and reads three named local slots while preserving special furniture attributes', () => {
  const storage = memoryStorage(), store = createLayoutSlotStore(storage, LAYOUT_SLOTS_KEY, categories);
  assert.deepEqual(store.read(), [null, null, null]);
  const saved = store.save(1, '門口春聯', [sample()], '2026-12-14T03:00:00.000Z');
  assert.equal(saved.length, LAYOUT_SLOT_COUNT);
  assert.deepEqual(store.read()[1].furniture, [sample()]);
  assert.equal(store.read()[1].name, '門口春聯');
  assert.equal(store.read()[1].savedAt, '2026-12-14T03:00:00.000Z');
});

test('keeps an empty furniture configuration as a real saved plan', () => {
  const store = createLayoutSlotStore(memoryStorage(), LAYOUT_SLOTS_KEY, categories);
  store.save(0, '空屋', [], '2026-12-14T03:00:00.000Z');
  assert.deepEqual(store.read()[0].furniture, []);
});

test('rejects unsafe names, duplicate ids, invalid categories, and prototype keys', () => {
  const store = createLayoutSlotStore(memoryStorage(), LAYOUT_SLOTS_KEY, categories);
  assert.throws(() => store.save(0, '<img src=x>', []), /有效名稱/);
  assert.throws(() => store.save(0, '重複', [sample(), sample()]), /ID 無效或重複/);
  assert.throws(() => store.save(0, '種類', [{...sample(), category:'script'}]), /種類不受支援/);
  const polluted = JSON.parse('{"id":"ok","category":"chair","name":"椅子","x":0,"y":0,"w":1,"d":1,"h":1,"constructor":{"prototype":{"polluted":true}}}');
  assert.throws(() => validateFurniture([polluted]), /屬性名稱無效/);
});

test('reports corrupt storage and storage write failures to the caller', () => {
  const corrupt = {getItem:() => '{broken', setItem:() => {}};
  assert.throws(() => createLayoutSlotStore(corrupt).read(), SyntaxError);
  const blocked = {getItem:() => null, setItem:() => {throw new Error('quota');}};
  assert.throws(() => createLayoutSlotStore(blocked, LAYOUT_SLOTS_KEY, categories).save(0, '方案', []), /quota/);
});

test('validates persisted slots instead of trusting local data', () => {
  const storage = memoryStorage(JSON.stringify([{name:'<bad>', savedAt:'2026-12-14', furniture:[]}, null, null]));
  assert.throws(() => createLayoutSlotStore(storage).read(), /儲存方案欄位無效/);
});

test('round-trips all 82 model defaults through the real FCOL category allowlist', () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url), 'utf8'));
  assert.equal(model.furniture.length, 82);
  assert.equal(model.furniture.filter(item => item.category === 'shelfcustom').length, 3);
  assert.equal(FCOL.shelfcustom, '#9e9e9e');
  const store = createLayoutSlotStore(memoryStorage(), LAYOUT_SLOTS_KEY, new Set(Object.keys(FCOL)));
  store.save(0, '預設 82 件', model.furniture, '2026-12-14T03:00:00.000Z');
  assert.deepEqual(store.read()[0].furniture, model.furniture);
});

test('removes valid legacy UI colors from a copy and rejects invalid color values', () => {
  const legacy = {...sample(), color:'#e8c4cc'};
  const normalized = validateFurniture([legacy], categories);
  assert.equal(Object.hasOwn(normalized[0], 'color'), false);
  assert.equal(legacy.color, '#e8c4cc');

  for (const color of ['red', '#abc', '#12345678', 'url(javascript:alert(1))']) {
    const invalidColor = {...sample(), color};
    assert.throws(() => validateFurniture([invalidColor], categories), /色彩欄位無效/);
    assert.equal(invalidColor.color, color);
  }
});
