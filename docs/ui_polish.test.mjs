import test from 'node:test';
import assert from 'node:assert/strict';
import {neighborLabelStyle, TOOL_LABELS, ARIA_ONLY} from './ui_polish.js';

test('neighbour labels are grey and small up close, hidden when zoomed out', () => {
  assert.equal(neighborLabelStyle(800).opacity, .6);
  assert.equal(neighborLabelStyle(2300).opacity, 0);
  assert.equal(neighborLabelStyle(5000).opacity, 0);
  const mid = neighborLabelStyle(1900).opacity;
  assert.ok(mid > 0 && mid < .6);
  assert.ok(neighborLabelStyle(800).scale < 1);
});

test('every icon-only tool button gets a short visible label and an aria name', () => {
  for (const id of ['bz_in', 'bz_out', 'bauto', 'bwindow', 'btv', 'bfs']) {
    const [label, aria] = TOOL_LABELS[id];
    assert.ok(label.length <= 3 && aria.length > 0, id);
  }
  assert.ok(ARIA_ONLY.benv[0].includes('大環境'));
});
