import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../docs/fpv.js', import.meta.url), 'utf8');
const between = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));

assert.match(source, /import \{ createStopQueue \} from '\.\/fpv_stops\.js';/);
assert.match(source, /import \{ consumeRoute \} from '\.\/fpv_route\.js';/);
const startGuide = between('onRoute:(path, name, hold=false) => {', 'onArrive:');
assert.ok(startGuide.indexOf('cancelMapNavigation()') < startGuide.indexOf('route = path.map'), 'starting a guide clears previous stops first');
const look = between('onLook:(deltaYaw, deltaPitch) => {', 'onTap:');
assert.ok(look.indexOf('guide.cancel()') < look.indexOf('yaw += deltaYaw'), 'looking interrupts and cancels the guide');
const radar = between('const miniMap = createMiniMap', 'function setMapLabel()');
assert.ok(radar.indexOf('guide.cancel()') < radar.indexOf('if (autoNavigate && route.length)'), 'radar tap cancels a guide before multi-stop append');
assert.match(radar, /stops\.add\(autoNavigate\.goal, target\)/, 'ordinary multi-stop navigation remains available');
const clear = between('}, onClear:() => {', 'function setMapLabel()');
assert.ok(clear.indexOf('guide.cancel()') < clear.indexOf('if (!autoNavigate && !route.length)'), 'route clear cancels a guide before map cleanup');
console.log('dog guide interrupt and multi-stop integration checks passed');
