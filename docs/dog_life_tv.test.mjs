import test from 'node:test';
import assert from 'node:assert/strict';
import { household } from './dog_life.js';

const dog = (id, extra) => ({ index: id === '狗-1' ? 0 : 1, item: { id, x: 0, y: 0, angle: 0 }, clock: 1, state: 'idle', path: [], ...extra });

test('watching TV survives a visit without a seat or item id', () => {
  const room = { life: true, hour: 19, needs: {}, owner: { x: 0, y: 0 }, ownerActivity: { id: 'tv', x: 10, y: 10 } };
  for (const visit of [{}, { itemId: 'sofa' }]) {
    const life = household({}, [dog('狗-1', { visit }), dog('狗-2')], p => p, () => false);
    assert.doesNotThrow(() => life.tick(room, false, 'day'));
  }
  const left = { until: 100 };
  const life = household({}, [dog('狗-1', { leaveSeat: left }), dog('狗-2')], p => p, () => false);
  assert.doesNotThrow(() => life.tick(room, false, 'day'));
});
