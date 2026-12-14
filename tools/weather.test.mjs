import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
const source = await readFile(new URL('../docs/weather.js', import.meta.url), 'utf8');
const weatherModule = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const { createWeather, tintFoliage } = weatherModule;

test('season tints are distinct and original restores the exact source color', () => {
  const source = 0x365d35;
  const seasonal = ['spring', 'summer', 'autumn', 'winter'].map(season => tintFoliage(source, season));
  assert.equal(new Set(seasonal).size, 4);
  assert.equal(tintFoliage(source, 'original'), source);
  assert.equal(tintFoliage(source, 'unknown'), source);
});

test('weather tints foliage, lazily adds rain, and honors reduced motion', () => {
  const color = { value: 0x365d35, r: 0.21, g: 0.36, b: 0.20, getHex() { return this.value; }, setHex(value) { this.value = value; } };
  const material = { color };
  const added = [];
  const garden = {
    traverse(callback) { callback({ name: 'garden leaves', material }); },
    add(object) { added.push(object); }, remove(object) { added.splice(added.indexOf(object), 1); },
  };
  const THREE = {
    BufferGeometry: class { setAttribute(name, value) { this.attributes = { [name]: value }; } dispose() {} },
    BufferAttribute: class { constructor(array) { this.array = array; this.needsUpdate = false; } },
    LineBasicMaterial: class { constructor(options) { Object.assign(this, options); } dispose() {} },
    LineSegments: class { constructor(geometry, material) { Object.assign(this, { geometry, material }); } },
  };
  const weather = createWeather(THREE, { garden, reducedMotion: true });
  weather.setSeason('autumn');
  assert.notEqual(color.value, 0x365d35);
  weather.setSeason('original');
  assert.equal(color.value, 0x365d35);
  weather.setRain(true);
  assert.equal(added.length, 1);
  const positions = added[0].geometry.attributes.position;
  const before = positions.array[1];
  weather.update(0.5);
  assert.equal(positions.array[1], before);
  weather.setRain(false);
  assert.equal(added[0].visible, false);
  weather.dispose();
  assert.equal(added.length, 0);
});

test('rain advances with a bounded frame delta when motion is allowed', () => {
  const added = [];
  const garden = { traverse() {}, add(object) { added.push(object); }, remove() {} };
  const THREE = {
    BufferGeometry: class { setAttribute(name, value) { this.attributes = { [name]: value }; } dispose() {} },
    BufferAttribute: class { constructor(array) { this.array = array; this.needsUpdate = false; } },
    LineBasicMaterial: class { constructor(options) { Object.assign(this, options); } dispose() {} },
    LineSegments: class { constructor(geometry, material) { Object.assign(this, { geometry, material }); } },
  };
  const weather = createWeather(THREE, { garden });
  weather.setRain(true);
  const positions = added[0].geometry.attributes.position;
  const before = positions.array[1];
  weather.update(2);
  assert.equal(positions.array[1], before - 260);
  assert.equal(positions.needsUpdate, true);
});
