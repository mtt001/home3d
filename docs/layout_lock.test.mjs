import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLayoutLock, lockLabel, LAYOUT_LOCK_KEY } from './layout_lock.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('furniture is locked by default and the choice is remembered', () => {
  const store = memory();
  const lock = createLayoutLock(store);
  assert.equal(lock.locked, true);
  const seen = [];
  lock.onChange((v) => seen.push(v));
  assert.equal(lock.toggle(), false);
  assert.equal(store.getItem(LAYOUT_LOCK_KEY), 'edit');
  assert.equal(createLayoutLock(store).locked, false);
  lock.set(true);
  assert.equal(createLayoutLock(store).locked, true);
  assert.deepEqual(seen, [false, true]);
  assert.equal(createLayoutLock({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }).locked, true);
});

test('labels name the professional mode in both states', () => {
  assert.match(lockLabel(true).text, /配置鎖定/);
  assert.match(lockLabel(true).title, /Layout Lock/);
  assert.match(lockLabel(false).text, /編輯配置/);
});

test('index wires the lock before any furniture drag and keeps reset always on screen', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /id="layoutGuard"[\s\S]*id="layoutLock"[\s\S]*id="layoutUndo"[\s\S]*id="layoutReset"/);
  const down = html.indexOf("const id = hitFurniture(e);");
  assert.ok(down > 0);
  assert.match(html.slice(down, down + 400), /if \(!id \|\| layoutLock\.locked\) return;/);
});
