import test from 'node:test';
import assert from 'node:assert/strict';
import {createFurnitureHistory, furnitureHistoryShortcut} from './furniture_history.js';

test('keeps the latest 50 undo snapshots and supports redo', () => {
  const history = createFurnitureHistory();
  history.observe('0');
  for (let value = 1; value <= 51; value++) history.observe(String(value));
  assert.equal(history.canUndo, true);
  for (let value = 0; value < 50; value++) assert.equal(history.undo(), String(50 - value));
  assert.equal(history.undo(), null);
  assert.equal(history.redo(), '2');
});

test('unchanged snapshots keep redo; a later edit clears it', () => {
  const history = createFurnitureHistory();
  history.observe('before');
  history.observe('after');
  assert.equal(history.undo(), 'before');
  assert.equal(history.observe('before'), false);
  assert.equal(history.canRedo, true);
  assert.equal(history.observe('new edit'), true);
  assert.equal(history.canRedo, false);
});

test('undo and redo round trip the current snapshot', () => {
  const history = createFurnitureHistory();
  history.observe('one');
  history.observe('two');
  assert.equal(history.undo(), 'one');
  assert.equal(history.redo(), 'two');
  assert.equal(history.canRedo, false);
});

test('history shortcuts support undo and redo without consuming typing or FPV keys', () => {
  const key = (values = {}) => ({key:'z', metaKey:false, ctrlKey:false, shiftKey:false, altKey:false, ...values});
  assert.equal(furnitureHistoryShortcut(key({metaKey:true}), false), 'undo');
  assert.equal(furnitureHistoryShortcut(key({ctrlKey:true, shiftKey:true}), false), 'redo');
  assert.equal(furnitureHistoryShortcut(key({key:'y', ctrlKey:true}), false), 'redo');
  assert.equal(furnitureHistoryShortcut(key({key:'y', metaKey:true}), false), null);
  assert.equal(furnitureHistoryShortcut(key({ctrlKey:true, target:{tagName:'INPUT'}}), false), null);
  assert.equal(furnitureHistoryShortcut(key({ctrlKey:true, target:{isContentEditable:true}}), false), null);
  assert.equal(furnitureHistoryShortcut(key({ctrlKey:true}), true), null);
});
