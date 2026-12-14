import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('./responsive_layout.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('./responsive_layout.css', import.meta.url), 'utf8');

test('responsive layout is wired once after the existing voice controls initialize', () => {
  assert.equal((html.match(/responsive_layout\.css/g) || []).length, 1);
  assert.equal((html.match(/from '\.\/responsive_layout\.js'/g) || []).length, 1);
  assert.ok(html.indexOf('createVoiceTour(') < html.indexOf('installResponsiveLayout();'));
});

test('reflow moves existing controls and keeps primary layout targets present exactly once', () => {
  for (const id of ['view3d','stage','bfpv','bfs','bvr','wh','furnAll','openAll','shadowToggle','exteriorToggle','btoon','daylightToggle','weatherSeason','weatherRain','fUndo','fReset','fExport','fImport']) {
    assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, `${id} remains a single original control`);
    assert.ok(js.includes(`#${id}`) || js.includes(`'${id}'`) || ['view3d','stage'].includes(id), `${id} is handled by layout module`);
  }
  assert.match(js, /append\(node\)/, 'moves the original node and retains its handlers');
  assert.match(js, /MutationObserver/, 'tracks generated controls and furnishings');
});

test('responsive layout retains compact furniture access and mobile, tablet, and FPV rules', () => {
  assert.match(js, /aria-expanded/);
  assert.match(js, /furn-count/);
  assert.match(css, /100svh/);
  assert.match(css, /max-width:699px/);
  assert.match(css, /body\.fpv-active/);
  assert.match(html, /:fullscreen/);
});
