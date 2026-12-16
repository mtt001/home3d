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

test('round 2: furniture targets are 44 px, the toolbar wraps below 1100 px, the onboarding title is Chinese', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('./ui_polish.css', import.meta.url), 'utf8');
  const qs = readFileSync(new URL('./quick_start.js', import.meta.url), 'utf8');
  assert.match(css, /\.furn li button\[data-a="lock"\], \.furn li button\[data-a="del"\][^{]*\{ min-width:44px; min-height:44px;/);
  assert.match(css, /\.furn li > input\[type=checkbox\] \{ flex:none; width:44px; height:44px;/);
  assert.match(css, /\.catalog-search button, \.catalog-results button \{ min-height:44px;/);
  assert.match(css, /@media \(max-width:1099px\) \{\s*html\.home3d-wide \.home3d-wide-controls \{ flex-wrap:wrap;/);
  assert.doesNotMatch(css, /home3d-wide-controls \{ flex-wrap:nowrap; overflow-x:auto/);
  assert.match(qs, /3D 住家 入門/);
  assert.doesNotMatch(qs, /HOME3D 入門/);
});
