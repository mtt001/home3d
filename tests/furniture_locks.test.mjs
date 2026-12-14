import test from 'node:test';
import assert from 'node:assert/strict';
import {createFurnitureLocks, createFurnitureIdAllocator, FURNITURE_LOCKS_KEY} from '../docs/furniture_locks.js';

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {getItem:key => data.get(key) ?? null, setItem:(key, value) => data.set(key, value), data};
}

test('locks persist separately and reconciliation drops removed IDs', () => {
  const storage = memoryStorage();
  const locks = createFurnitureLocks(storage);
  assert.equal(locks.toggle('chair-1'), true);
  assert.equal(createFurnitureLocks(storage).isLocked('chair-1'), true);
  const reloaded = createFurnitureLocks(storage);
  reloaded.reconcile(['chair-2']);
  assert.deepEqual(JSON.parse(storage.getItem(FURNITURE_LOCKS_KEY)), []);
  assert.equal(reloaded.isLocked('chair-1'), false);
});

test('ID allocator never reuses a removed highest ID after reload', () => {
  const storage = memoryStorage();
  assert.equal(createFurnitureIdAllocator(storage, 9)(), 'new-9');
  assert.equal(createFurnitureIdAllocator(storage, 1)(), 'new-10');
});
