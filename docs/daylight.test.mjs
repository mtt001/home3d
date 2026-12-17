import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('./daylight.js', import.meta.url), 'utf8');
const { createDaylight } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const { solarPosition, curtainAmount } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
assert.ok(solarPosition(new Date('2026-06-21T04:00:00Z')).elevation > 0);
assert.equal((solarPosition(new Date('2026-06-21T04:00:00Z'),25.08,121.56,15).azimuth-solarPosition(new Date('2026-06-21T04:00:00Z')).azimuth+360)%360,15);
assert.equal(curtainAmount(-5,90,90),0);
const events = new EventTarget();
globalThis.addEventListener = events.addEventListener.bind(events);
globalThis.removeEventListener = events.removeEventListener.bind(events);
const position = { x: -600, y: 1400, z: -900 };
const makePosition = () => ({
  clone() { return { ...this, copy(other) { Object.assign(this, other); } }; },
  set(x, y, z) { Object.assign(this, { x, y, z }); },
  copy(other) { Object.assign(this, other); }
});
const hemisphere = { intensity: 2.25 };
const sun = { intensity: 1.25, position: makePosition(), color: {
  hex: 0xffffff,
  clone() { return { hex: this.hex }; },
  setHex(hex) { this.hex = hex; },
  copy(color) { this.hex = color.hex; }
} };
Object.assign(sun.position, position);
const fill = { intensity: 0 };
class Color {
  constructor(hex = 0xc8d7e4) { this.hex = hex; }
  clone() { return new Color(this.hex); }
  setHex(hex) { this.hex = hex; }
  copy(color) { this.hex = color.hex; }
}
const scene = { background: new Color() };
const interiorLights = [{ intensity: 0 }, { intensity: 0 }, { intensity: 0 }];
const attrs = {};
const button = {
  textContent: '', title: '',
  setAttribute(key, value) { attrs[key] = value; },
  addEventListener(type, listener) { this.listener = listener; }
};
const daylight = createDaylight({ THREE: { Color }, scene, hemisphere, sun, fill, interiorLights, button });

assert.deepEqual([hemisphere.intensity, sun.intensity, fill.intensity], [2.25, 1.25, 0]);
for (const period of ['morning', 'day', 'dusk', 'night']) {
  assert.equal(daylight.setPeriod(period), true);
  assert.equal(daylight.period, period);
  assert.ok(hemisphere.intensity > 0 && sun.intensity >= 0 && fill.intensity >= 0);
  assert.equal(scene.background.hex, ({ morning:0xc8d4e4, day:0xc8d7e4, dusk:0xf0a06a, night:0x07142f })[period]);
}
assert.equal(daylight.setPeriod('invalid'), false);
events.dispatchEvent(new CustomEvent('home3d:daylight', { detail: { period: 'dusk' } }));
assert.equal(daylight.period, 'dusk');
events.dispatchEvent(new CustomEvent('home3d:daylight', { detail: { period: 'night' } }));
assert.equal(hemisphere.intensity, 2.25 * 0.25);
assert.ok(interiorLights.every(light => light.intensity === 42000));
assert.equal(daylight.setPeriod('default'), true);
assert.deepEqual([hemisphere.intensity, sun.intensity, fill.intensity], [2.25, 1.25, 0]);
assert.ok(interiorLights.every(light => light.intensity === 0));
assert.equal(scene.background.hex, 0xc8d7e4);
assert.deepEqual([sun.position.x, sun.position.y, sun.position.z], [-600, 1400, -900]);
assert.equal(button.textContent, '光線：原始');
daylight.dispose();
console.log('daylight: presets, event API, and restore passed');
