import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../docs/fpv_map.js', import.meta.url), 'utf8');
assert.match(source, /createMiniMap\(\{ host, M, onNavigate = \(\) => \{\} \}\)/);
assert.match(source, /getScreenCTM\(\).*inverse\(\)/s, 'screen coordinates are transformed through the SVG CTM');
assert.match(source, /new DOMPoint\(event\.clientX, event\.clientY\)\.matrixTransform\(start\.inverse\)/);
assert.match(source, /rooms\.some\(room => contains\(p, room\.points\)\)/, 'navigation is limited to room polygons');
assert.match(source, /Math\.hypot\(event\.clientX - start\.x, event\.clientY - start\.y\) > 9/, 'drag threshold prevents accidental navigation');
assert.match(source, /pointercancel.*lostpointercapture/s, 'cancelled pointers clear the gesture');
assert.match(source, /onNavigate\(\{ x: p\.x, y: p\.y \}\)/, 'callback receives plan coordinates');
assert.match(source, /function setRoute\(points\)/);
assert.match(source, /return \{ update, setActive, setRoute \}/);
assert.match(source, /route-halo/);
assert.match(source, /route-dest/);
console.log('Mini-map radar contract checks passed');
