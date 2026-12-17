import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHomeOrientation, windowNormalsWorld, bearingToWorld, planBearing, loadHomeOrientation} from './home_orientation.js';
const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const data = parseHomeOrientation(read('./home_orientation.json'));
const model = read('./model.json');
const pip = ([x, y], poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[j];
    if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) c = !c;
  }
  return c;
};
const roomAt = pt => model.rooms.find(r => pip(pt, r.points))?.name;

test('north bearing is a small, documented calibration', () => {
  assert.ok(Math.abs(data.northBearingDeg) <= 5, 'model axes are within 5 deg of true north');
  assert.ok(data.uncertaintyDeg > 0 && data.uncertaintyDeg <= 3);
  const vals = data.estimates.filter(e => Number.isFinite(e.valueDeg) && e.source !== 'model.worldOrigin').map(e => e.valueDeg);
  assert.ok(vals.length >= 2, 'drawing and OSM estimates present');
  for (const v of vals) assert.ok(Math.abs(v - data.northBearingDeg) <= data.uncertaintyDeg + 0.1, `estimate ${v} within uncertainty`);
  assert.ok(Math.abs(Math.max(...vals) - Math.min(...vals) - data.disagreementDeg) < 0.05);
  assert.deepEqual(model.worldOrigin, read('./walk3d/world.json').header.origin);
});

test('every model window (and the balcony canopy window) is listed with matching geometry', () => {
  const byName = new Map(data.windows.map(w => [w.name, w]));
  const modelWindows = model.openings.filter(o => o.type === 'window' || o.type === 'canopy');
  assert.ok(modelWindows.length >= 7);
  for (const o of modelWindows) {
    const w = byName.get(o.name);
    assert.ok(w, 'missing ' + o.name);
    assert.deepEqual(w.plan, {x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y1});
    assert.equal(w.sillCm, o.sill); assert.equal(w.headCm, o.top);
    assert.ok(Math.abs(w.widthCm - Math.hypot(o.x1 - o.x0, o.y1 - o.y0)) < 0.05);
  }
});

test('normals are unit, perpendicular to the opening and point out of the room', () => {
  for (const w of data.windows) {
    const [nx, ny] = w.normalPlan, p = w.plan;
    assert.ok(Math.abs(Math.hypot(nx, ny) - 1) < 1e-6, w.name);
    assert.ok(Math.abs(nx * (p.x1 - p.x0) + ny * (p.y1 - p.y0)) < 1e-6, w.name + ' perpendicular');
    const mx = (p.x0 + p.x1) / 2, my = (p.y0 + p.y1) / 2;
    const inside = roomAt([mx - nx * 20, my - ny * 20]), outside = roomAt([mx + nx * 20, my + ny * 20]);
    assert.ok([w.room, '凸窗'].includes(inside), `${w.name}: inside is ${inside}`);
    assert.notEqual(outside, w.room, w.name + ' outward');
    if (w.exposure === 'exterior') assert.equal(outside, undefined, w.name + ' opens to outside');
    assert.ok(Math.abs(planBearing(w.normalPlan, data.northBearingDeg) - w.facingDeg) < 0.06, w.name + ' facingDeg');
  }
  const w = windowNormalsWorld(data);
  assert.equal(w.length, data.windows.length);
  for (const e of w) {
    assert.ok(Math.abs(Math.hypot(...e.normal) - 1) < 1e-9);
    assert.equal(e.normal[1], 0);
    assert.ok(e.heightCm > 0 && e.centerPlan[1] > 0);
  }
  const street = w.find(e => e.name === '客廳臨街窗');
  assert.ok(street.normal[2] < -0.99, 'street window faces north (-z)');
});

test('bearing helpers rotate with a calibration override', () => {
  const close = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} vs ${b}`));
  close(bearingToWorld(0), [0, 0, -1]); close(bearingToWorld(90), [1, 0, 0]);
  close(bearingToWorld(180), [0, 0, 1]); close(bearingToWorld(270), [-1, 0, 0]);
  const rot = windowNormalsWorld(data, {northBearingDeg: 10}).find(e => e.name === '客廳臨街窗');
  assert.ok(Math.abs(rot.bearingDeg - 10) < 1e-9);
  assert.equal(planBearing([0, -1], -1.3).toFixed(1), '358.7');
});

test('loadHomeOrientation reads through fetch and rejects bad data', async () => {
  const raw = readFileSync(new URL('./home_orientation.json', import.meta.url), 'utf8');
  const got = await loadHomeOrientation('x', async () => ({ok: true, json: async () => JSON.parse(raw)}));
  assert.equal(got.windows.length, data.windows.length);
  await assert.rejects(loadHomeOrientation('x', async () => ({ok: false, status: 404})));
  assert.throws(() => parseHomeOrientation({northBearingDeg: 0, windows: []}));
});
