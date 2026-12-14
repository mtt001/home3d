import test from 'node:test';
import assert from 'node:assert/strict';
import {compareFurniture} from './layout_compare.js';

const chair = overrides => ({id:'a', category:'chair', name:'椅子', x:10, y:20, w:45, d:50, h:90, angle:0, visible:true, ...overrides});

test('identifies additions and removals by ID', () => {
  const diff = compareFurniture([chair({id:'gone'})], [chair({id:'new'})]);
  assert.deepEqual(diff.map(item => item.kind), ['removed', 'added']);
  assert.equal(diff.length, 2);
});

test('summarizes movement in centimeters, shortest rotation, and visibility once per item', () => {
  const diff = compareFurniture([chair({angle:Math.PI*2-0.1})], [chair({x:13, y:24, angle:0.1, visible:false})]);
  assert.equal(diff.length, 1);
  assert.deepEqual(diff[0].details, ['移動 5 cm', '旋轉 11.5°', '改為隱藏']);
});

test('treats full turns and UI color as equivalent', () => {
  assert.deepEqual(compareFurniture([chair({color:'#000000'})], [chair({angle:Math.PI*2, color:'#ffffff'})]), []);
});

test('reports same-ID replacement and all other changed attributes as one item', () => {
  const diff = compareFurniture([chair({style:'wood'})], [chair({category:'sofa', name:'沙發', w:200, style:'cloth', coat:'brown'})]);
  assert.equal(diff.length, 1);
  assert.deepEqual(diff[0].details, ['替換：椅子 → 沙發', '毛色：新增 brown', '樣式：wood → cloth', '寬度：45 → 200']);
});

test('includes dimensions, position height, custom fields, and removed properties', () => {
  const diff = compareFurniture([chair({elev:0, trim:'oak', customFlag:true})], [chair({h:100, elev:4, customFlag:false})]);
  assert.deepEqual(diff[0].details, ['customFlag：true → false', '離地高度：0 → 4', '高度：90 → 100', '飾條：移除 oak']);
});

test('returns no difference for identical configurations', () => {
  assert.deepEqual(compareFurniture([chair({})], [chair({})]), []);
});
