import assert from 'node:assert/strict';
import { createMiniMap } from '../docs/fpv_map.js';
import { readFile } from 'node:fs/promises';
import { createNav } from '../docs/fpv_nav.js';
import { findMapPath } from '../docs/fpv_map_path.js';
import { createStopQueue } from '../docs/fpv_stops.js';

class FakeNode {
  constructor(tag = 'div') { this.tag = tag; this.attrs = {}; this.listeners = {}; this.children = []; this.classList = { values: new Set(), toggle: (name, on) => on ? this.classList.values.add(name) : this.classList.values.delete(name) }; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  append(...nodes) { this.children.push(...nodes); }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  dispatch(k, e) { for (const fn of this.listeners[k] || []) fn(e); }
  querySelector(selector) { return this.parts[selector]; }
  setPointerCapture() {}
  getScreenCTM() { return { inverse: () => ({ scale: 2, tx: -10, ty: 5 }) }; }
}
const root = new FakeNode();
let embeddedStyle = '';
Object.defineProperty(root, 'innerHTML', { set(value) { embeddedStyle = value;
  const svg = new FakeNode('svg'), button = new FakeNode('button');
  button.setAttribute = FakeNode.prototype.setAttribute; button.attrs = {};
  this.parts = { '.map-card': new FakeNode(), button, svg };
} });
globalThis.document = { documentElement: { classList: { contains: () => false } }, createElement: () => root, createElementNS: (_ns, tag) => new FakeNode(tag) };
globalThis.matchMedia = () => ({ matches: true });
globalThis.DOMPoint = class { constructor(x, y) { this.x=x; this.y=y; } matrixTransform(m) { return { x: this.x * m.scale + m.tx, y: this.y * m.scale + m.ty }; } };
const host = new FakeNode();
const navigations = [];
const mini = createMiniMap({ host, M: { rooms: [{ points: [[0,0],[100,0],[100,100],[0,100]] }, { points: [[130,0],[230,0],[230,100],[130,100]] }], openings: [] }, onNavigate: p => navigations.push(p) });
const svg = root.parts.svg;
const toggle = root.parts.button;
assert.ok(root.classList.values.has('radar'), 'coarse pointer receives the circular radar class');
assert.match(embeddedStyle, /\.fpv-mini-map\.radar \.head\{[^}]*justify-content:center/);
assert.match(embeddedStyle, /\.fpv-mini-map\.radar \.head \.title[^}]*display:none/);
assert.match(embeddedStyle, /\.fpv-mini-map\.radar\.collapsed \.head button\{top:11px/);
function event(x, y, extra = {}) { return { isPrimary:true, pointerType:'touch', pointerId:1, clientX:x, clientY:y, stopPropagation(){}, preventDefault(){ this.prevented=true; }, ...extra }; }
function tap(x, y) { svg.dispatch('pointerdown', event(x,y)); svg.dispatch('pointerup', event(x,y)); }
tap(20, 20); // maps to plan (30,45)
assert.deepEqual(navigations, [{ x:30, y:45 }]);
svg.dispatch('click', { stopPropagation(){} });
assert.equal(navigations.length, 1, 'the synthesized click after pointerup cannot navigate twice');
tap(115, 20); // wall/door band between room polygons, within 15 cm
assert.equal(navigations.length, 2);
tap(260, 20); // blank area
assert.equal(navigations.length, 2);
svg.dispatch('pointerdown', event(20,20)); svg.dispatch('pointermove', event(35,20)); svg.dispatch('pointermove', event(20,20)); svg.dispatch('pointerup', event(20,20));
assert.equal(navigations.length, 2, 'once dragged past threshold, returning to origin cannot navigate');
svg.dispatch('pointerdown', event(20,20)); svg.dispatch('pointercancel', event(20,20)); svg.dispatch('pointerup', event(20,20));
assert.equal(navigations.length, 2, 'cancelled gesture cannot navigate');
toggle.dispatch('pointerdown', { isPrimary:true, pointerId:2, stopPropagation(){} });
toggle.dispatch('pointerup', { pointerId:2, preventDefault(){}, stopPropagation(){} });
assert.equal(toggle.attrs['aria-expanded'], 'false', 'pointerup toggles the radar closed');
toggle.dispatch('click', { detail:1, preventDefault(){}, stopPropagation(){} });
assert.equal(toggle.attrs['aria-expanded'], 'false', 'the synthesized pointer click is deduplicated');
toggle.dispatch('click', { detail:0, preventDefault(){}, stopPropagation(){} });
assert.equal(toggle.attrs['aria-expanded'], 'true', 'keyboard click remains operable');
mini.setRoute([{x:1,y:2},{x:3,y:4}]);
const routeHalo = svg.children.find(n => n.attrs.class === 'route-halo');
const routeLine = svg.children.find(n => n.attrs.class === 'route-line');
const destHalo = svg.children.find(n => n.attrs.class === 'route-dest-halo');
const dest = svg.children.find(n => n.attrs.class === 'route-dest');
assert.equal(routeLine.attrs.points, '1,2 3,4');
assert.equal(routeHalo.attrs.fill, 'none'); assert.equal(routeHalo.attrs.stroke, '#14231f'); assert.equal(routeHalo.attrs['stroke-width'], '5');
assert.equal(routeLine.attrs.fill, 'none'); assert.equal(routeLine.attrs.stroke, '#ffe044'); assert.equal(routeLine.attrs['stroke-width'], '2.6');
for (const line of [routeHalo, routeLine]) { assert.equal(line.attrs['vector-effect'], 'non-scaling-stroke'); assert.equal(line.attrs['stroke-linecap'], 'round'); assert.equal(line.attrs['stroke-linejoin'], 'round'); }
assert.equal(destHalo.attrs.r, '36'); assert.equal(destHalo.attrs.stroke, '#fff');
assert.equal(dest.attrs.r, '29'); assert.equal(dest.attrs.fill, '#ff604f'); assert.equal(dest.attrs.stroke, '#14231f');
assert.match(embeddedStyle, /width:clamp\(210px,24vw,240px\)!important/);
assert.match(embeddedStyle, /@media\(min-width:1200px\) and \(min-height:900px\)\{\s*\.fpv-mini-map\.radar:not\(\.collapsed\)\{width:334px!important/);
assert.match(embeddedStyle, /\.radar:not\(\.collapsed\) \.head button\{left:calc\(100% \+ 4px\);top:0;transform:none/);
assert.match(embeddedStyle, /width:clamp\(104px,min\(34vw,26vh\),150px\)!important/);
mini.setRoute([]);
assert.equal(routeLine.attrs.points, '');
console.log('Mini-map radar interaction checks passed');

// Exercise the actual model and the SVG viewBox at iPad coarse dimensions.
const model = JSON.parse(await readFile(new URL('../docs/model.json', import.meta.url), 'utf8'));
const taps = [];
createMiniMap({ host, M: model, onNavigate: p => taps.push(p) });
const realSvg = root.parts.svg;
const box = embeddedStyle.match(/<svg viewBox="([^"]+)"/)[1].split(' ').map(Number);
const [vx, vy, vw, vh] = box;
const size = 334, scale = Math.min(size / vw, size / vh);
const ox = (size - vw * scale) / 2, oy = (size - vh * scale) / 2;
realSvg.getScreenCTM = () => ({ a: scale, b: 0, inverse: () => ({
  scale: 1 / scale, tx: vx - ox / scale, ty: vy - oy / scale
}) });
function planTap(x, y) {
  const sx = ox + (x - vx) * scale, sy = oy + (y - vy) * scale;
  assert.ok(Math.hypot(sx - size / 2, sy - size / 2) < size / 2, 'room center is inside the circle');
  realSvg.dispatch('pointerdown', event(sx, sy));
  realSvg.dispatch('pointerup', event(sx, sy));
}
planTap(-11.5, 489);
assert.ok(Math.abs(taps[0].x + 11.5) < 1e-8 && Math.abs(taps[0].y - 489) < 1e-8);
planTap(269, 606);
assert.ok(Math.abs(taps[1].x - 269) < 1e-8, 'kitchen retains its own hit');
for (const offset of [-14, 14]) {
  planTap(-11.5 + offset / scale, 489);
  assert.ok(Math.abs(taps.at(-1).x - (-11.5 + offset / scale)) < 1e-8,
    'both 14px offsets from balcony center remain in the balcony');
}
const next = taps.length;
planTap(68, 580);
assert.ok(Math.abs(taps[next].x - 68) < 1e-8, 'a kitchen hit beside the door stays in the kitchen');
planTap(50, 580);
assert.ok(Math.abs(taps[next + 1].x - 50) < 1e-8, 'a balcony hit beside the door stays in the balcony');
planTap(-80, 489);
assert.ok(taps[next + 2].x > -75 && taps[next + 2].x < 52, 'touch margin projects into the balcony');
const nav = createNav(model, () => model.furniture);
const stops = createStopQueue({ plan: (a, b) => findMapPath(nav, a, b, model) });
const first = stops.start({ x: 269, y: 606 }, taps[0]);
assert.ok(first);
assert.ok(first.goal.x > -75 && first.goal.x < 52 && first.goal.y > 295 && first.goal.y < 683,
  'blocked balcony center snaps to a standable point inside the balcony');
let prev = { x: 269, y: 606 }, crossesDoor = false;
for (const p of first.path) {
  assert.ok(nav.free(p.x, p.y));
  if ((prev.x - 59.5) * (p.x - 59.5) <= 0 && prev.x !== p.x) {
    const y = prev.y + (p.y - prev.y) * (59.5 - prev.x) / (p.x - prev.x);
    if (y > 545 && y < 620) crossesDoor = true;
  }
  prev = p;
}
assert.ok(crossesDoor, 'kitchen route crosses the rear door');
assert.ok(stops.add(first.goal, taps[1]), 'return to kitchen can be queued');
const second = stops.next(first.goal);
assert.ok(second && second.goal.x > 60, 'queued leg returns to kitchen');
