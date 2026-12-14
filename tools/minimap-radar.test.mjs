import assert from 'node:assert/strict';
import { createMiniMap } from '../docs/fpv_map.js';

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
assert.match(embeddedStyle, /width:clamp\(104px,min\(34vw,26vh\),150px\)!important/);
mini.setRoute([]);
assert.equal(routeLine.attrs.points, '');
console.log('Mini-map radar interaction checks passed');
