import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('./perf.js', import.meta.url), 'utf8');
const { createPerformancePanel } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

class Element extends EventTarget {
  constructor() { super(); this.attributes = {}; this.textContent = ''; this.checked = false; this.disabled = false; }
  setAttribute(name, value) { this.attributes[name] = value; }
}
const first = new Element(), fps = new Element(), smooth = new Element();
const section = { style: {}, children: [], setAttribute() {}, append(node) { this.children.push(node); }, querySelector(selector) { return ({ '[data-first]': first, '[data-fps]': fps, '[data-smooth]': smooth })[selector]; } };
globalThis.document = { visibilityState: 'visible', createElement: () => section };
globalThis.devicePixelRatio = 2;
globalThis.performance = { getEntriesByType: () => [{ startTime: 0 }] };
const values = new Map();
const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
const ratios = [];
const renderer = { ratio: 2, getPixelRatio() { return this.ratio; }, setPixelRatio(value) { this.ratio = value; ratios.push(value); } };
const host = { append(node) { this.node = node; } };
let now = 10000, visible3D = true, xr = false;
const panel = createPerformancePanel({ renderer, host, storage, now: () => now, navigationStart: 0, isXR: () => xr, isVisible3D: () => visible3D });
assert.equal(host.node, section, 'panel is added dynamically');
assert.equal(panel.enabled, false, 'default preserves image quality');
panel.recordRender(10500);
assert.equal(first.textContent, '10.50 秒', 'first submitted frame uses navigation start time');
panel.recordRender(11500);
assert.match(fps.textContent, /^1（近 2 秒實測）$/);
document.visibilityState = 'hidden';
panel.refresh(11600);
assert.equal(fps.textContent, '暫無資料', 'hidden page is not reported');
document.visibilityState = 'visible';
visible3D = false;
panel.recordRender(11700);
assert.equal(fps.textContent, '暫無資料', 'non-3D tab is not reported');
visible3D = true;
smooth.checked = true;
smooth.dispatchEvent(new Event('change'));
assert.equal(renderer.ratio, 1, 'smooth mode caps drawing DPR at one');
assert.equal(values.get('home3d-smooth-render-v1'), '1', 'preference persists');
xr = true;
panel.refresh(11800);
assert.equal(renderer.ratio, 2, 'XR restores the normal drawing DPR');
assert.equal(smooth.disabled, true, 'toggle is unavailable in XR');
xr = false;
panel.refresh(11900);
assert.equal(renderer.ratio, 1, 'saved preference resumes after XR');
smooth.checked = false;
smooth.dispatchEvent(new Event('change'));
assert.equal(renderer.ratio, 2, 'turning off restores normal DPR');
assert.equal(values.get('home3d-smooth-render-v1'), '0');
console.log('perf: first render, measured FPS, visibility, XR DPR, and persistent smooth mode passed');
