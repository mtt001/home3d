import test from 'node:test';
import assert from 'node:assert/strict';
import {placeDining} from '../docs/dining_placement.js';

import {readFileSync} from 'node:fs';
const furniture=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url))).furniture;
const defaults=()=>['餐廳-2','餐廳-3','餐廳-4','餐廳-5','書桌-1','餐廳-6'].map(id=>({...furniture.find(f=>f.id===id)}));

test('places picture and clock flush on the y=683 -Z wall, without overlap', () => {
  const items = defaults();
  placeDining(items);
  const [picture, clock] = items;
  for (const item of [picture, clock]) {
    assert.equal(item.angle, 0);
    assert.equal(item.y + item.d / 2, 683);
  }
  assert.ok(Math.abs(picture.x - clock.x) >= (picture.w + clock.w) / 2);
});

test('parks the stroller by center in the bay between hutch and desk', () => {
  const items = defaults();
  placeDining(items);
  const stroller = items.find(item => item.id === '餐廳-5');
  const desk=items[4],hutch=items[5];
  assert.ok(stroller.x-stroller.w/2 > hutch.x+hutch.d/2);
  assert.ok(stroller.x+stroller.w/2 < desk.x-desk.w/2);
  assert.ok(stroller.y-stroller.d/2 > items[2].y+items[2].w/2);
  assert.ok(stroller.y + stroller.d / 2 < 683);
});

test('changes only positions and angle and is idempotent', () => {
  const items = defaults();
  const before = structuredClone(items);
  placeDining(items);
  const once = structuredClone(items);
  for (let i = 0; i < items.length; i++) {
    for (const key of Object.keys(before[i])) {
      if (!['x', 'y', 'angle'].includes(key)) assert.deepEqual(items[i][key], before[i][key]);
    }
  }
  placeDining(items);
  assert.deepEqual(items, once);
});

test('preserves edited or locked targets and never moves unrelated furniture', () => {
  const items = defaults();
  items[0].x += 3;
  items[3].y += 7;
  const locked = structuredClone(items[1]);
  const unrelated = structuredClone(items.slice(3));
  placeDining(items, id => id === '餐廳-3');
  assert.equal(items[0].x, 491);
  assert.deepEqual(items[1], locked);
  assert.deepEqual(items.slice(3), unrelated);
});

import * as navigation from '../docs/fpv_nav.js';
import * as routing from '../docs/fpv_map_path.js';

test('both dogs and the dining aisle retain the same unobstructed routes to the foyer',()=>{
  const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  const starts=[...model.furniture.filter(f=>f.category==='dog'),{x:713,y:410}];
  assert.equal(starts.length,3);
  function routes(){
    const nav=navigation.createNav?.(model,()=>model.furniture);
    const {x,y}=nav.spawn();
    return starts.map(start=>{
      const path=routing.findMapPath?.(nav,start,{x,y},model);
      assert.deepEqual(path.at(-1),{x,y});
      return path;
    });
  }
  const before=routes();
  placeDining(model.furniture);
  assert.deepEqual(routes(),before);
});
