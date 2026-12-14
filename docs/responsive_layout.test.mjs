import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('./responsive_layout.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('./responsive_layout.css', import.meta.url), 'utf8');

test('wide layout has a 900px gate and restores every reparented node on breakpoint changes', () => {
  assert.match(js, /\(min-width: 900px\)/);
  assert.match(js, /media\.addEventListener\('change', update\)/);
  assert.match(js, /media\.matches \? applyWide\(\) : restore\(\)/);
  assert.match(js, /insertBefore\(marker, node\)/);
  assert.match(js, /marker\.parentNode\.insertBefore\(node, marker\)/);
  assert.match(js, /move\(nav, header\)/);
  assert.match(js, /furnBox > \.frow \.dim/);
});

test('stage tools stay in place; the single toolbar follows stage and furniture content stays scrollable', () => {
  assert.doesNotMatch(js, /\$\('\.tools'|\$\('#bfpv'|\$\('#bfs'/);
  assert.match(js, /stage\.after\(home\)/);
  assert.match(js, /home\.after\(furnitureHeading\)/);
  assert.match(js, /furn\.scrollIntoView/);
  assert.match(css, /#furnBox\s*\{[^}]*display:block!important/s);
  assert.match(css, /height:calc\(100dvh - 144px\)/);
  assert.match(css, /home3d-wide-controls \{[^}]*width:100%/s);
  assert.match(css, /home3d-more \{ margin-left:auto/);
  assert.match(html, /\.home3d-wide-controls button, \.home3d-wide-controls input/);
});

test('more menu includes voice, weather and view actions, and is clamped into the viewport', () => {
  for (const id of ['weatherSeason','weatherRain','top','iso','bgarden','bplanter','bsite','bvr']) assert.ok(js.includes(id));
  assert.match(js, /move\(voice, popup\)/);
  assert.match(js, /placeAbove \? 'auto'/);
  assert.match(js, /placeAbove \? `\$\{Math\.max\(margin, viewportHeight - rect\.top \+ 4\)\}px`/);
  assert.match(css, /position:fixed/);
});

test('more closes on outside click, escape, page scroll, and view selection', () => {
  assert.match(js, /!more\.contains\(event\.target\)/);
  assert.match(js, /event\.key === 'Escape'/);
  assert.match(js, /doc\.addEventListener\('scroll'/);
  assert.match(js, /#top,#iso,#bgarden,#bplanter,#bsite,#bvr/);
  assert.match(js, /voiceDetails\?\.addEventListener\('toggle', positionPopup\)/);
});

test('mobile keeps the original controls and the responsive stylesheet loads after base styles', () => {
  assert.ok(html.indexOf('</style>') < html.indexOf('href="responsive_layout.css"'));
  assert.match(js, /if \(!header \|\| !nav \|\| !section/);
  assert.match(css, /below 900px the page keeps its original DOM/);
  assert.match(js, /home3d-controls-source/);
});
