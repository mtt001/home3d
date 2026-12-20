import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('./perf.js', import.meta.url), 'utf8');
const { createPerformancePanel } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

class Element extends EventTarget {
  constructor(tagName = 'div') { super(); this.tagName = tagName.toUpperCase(); this.attributes = {}; this.style = {}; this.checked = false; this.disabled = false; this.open = false; this.writes = 0; this._textContent = ''; }
  setAttribute(name, value) { this.attributes[name] = value; }
  set textContent(value) { this._textContent = value; this.writes++; }
  get textContent() { return this._textContent; }
  querySelector(selector) { return ({ '[data-first]': first, '[data-fps]': fps, '[data-smooth]': smooth })[selector]; }
}
const first = new Element('output'), fps = new Element('output'), smooth = new Element('input');
const panelNode = new Element('div');
const document = new EventTarget();
document.visibilityState = 'visible';
document.createElement = tagName => tagName === 'div' ? panelNode : new Element(tagName);
globalThis.document = document;
globalThis.devicePixelRatio = 2;

const values = new Map();
const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
const ratioChanges = [];
const renderer = { ratio: 2, getPixelRatio() { return this.ratio; }, setPixelRatio(value) { this.ratio = value; ratioChanges.push(value); } };
const inserted = [];
const host = { before(node) { inserted.push(node); } };
const details = new Element('details');
let now = 10550, visible3D = true, intervalMs = 0, intervalCallback = null;
const panel = createPerformancePanel({
  renderer, host, details, storage, now: () => now, navigationStart: 0,
  isVisible3D: () => visible3D,
  setIntervalFn(callback, delay) { intervalCallback = callback; intervalMs = delay; return 1; }
});
assert.equal(panelNode.tagName, 'DIV', 'widget avoids the global hidden section rule');
assert.deepEqual(inserted, [panelNode], 'widget is inserted directly before the documentation section');
assert.equal(intervalMs, 500, 'UI refresh is throttled to 500ms');
assert.equal(panel.enabled, false, 'default preserves image quality');

panel.recordRender();
assert.equal(first.textContent, '10.55 秒', 'first render time is sampled at render completion');
panel.recordRender(10716);
panel.recordRender(10882);
assert.equal(fps.writes, 0, 'render callbacks do not write FPS to the DOM');
details.open = true;
intervalCallback();
assert.equal(fps.textContent, '6', 'open panel shows the measured trailing-window FPS');
assert.equal(fps.writes, 1, 'FPS is written only by the throttled UI refresh');
document.visibilityState = 'hidden';
intervalCallback();
assert.equal(fps.textContent, '—', 'hidden page clears the displayed value');
document.visibilityState = 'visible';
now = 11883;
intervalCallback();
assert.equal(fps.textContent, '—', 'stalled rendering does not leave a stale FPS value');
visible3D = false;
intervalCallback();
assert.equal(fps.textContent, '—', 'non-3D views do not report FPS');
visible3D = true;

smooth.checked = true;
smooth.dispatchEvent(new Event('change'));
assert.equal(renderer.ratio, 1, 'smooth mode caps drawing DPR at one');
assert.equal(values.get('home3d-smooth-render-v1'), '1', 'preference persists');
panel.prepareForXR();
assert.equal(renderer.ratio, 2, 'normal DPR is restored before XR begins');
const ratioChangesBeforeXR = ratioChanges.length;
panel.onXRChange(true);
assert.equal(smooth.disabled, true, 'toggle is disabled on XR state transition');
assert.equal(ratioChanges.length, ratioChangesBeforeXR, 'XR entry never changes renderer DPR');
panel.onXRChange(true);
assert.equal(ratioChanges.length, ratioChangesBeforeXR, 'repeated XR state does no renderer work');
panel.onXRChange(false);
assert.equal(renderer.ratio, 1, 'saved DPR preference resumes after XR ends');
assert.equal(smooth.disabled, false);
smooth.checked = false;
smooth.dispatchEvent(new Event('change'));
assert.equal(renderer.ratio, 2, 'turning smooth mode off restores normal DPR');
assert.equal(values.get('home3d-smooth-render-v1'), '0');

Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('storage disabled'); } });
const safePanel = createPerformancePanel({ renderer, host, details, now: () => now, navigationStart: 0, setIntervalFn() {} });
assert.equal(safePanel.enabled, false, 'blocked localStorage falls back to default without crashing');
safePanel.refresh();
delete globalThis.localStorage;

console.log('perf: div placement, throttled FPS, stale/hidden handling, first-render timing, XR DPR, and storage fallback passed');

// The query-only HUD shares the FPS ring, including wrapped and stale samples.
let hud,level='iPad';
document.body={append(node){hud=node;}};
globalThis.location={search:'?perf=1'};
document.visibilityState='visible';
renderer.info={render:{calls:8,triangles:32},memory:{geometries:5,textures:2}};
const debugPanel=createPerformancePanel({renderer,host,details,storage,now:()=>now,
  getTier:()=>level,isVisible3D:enabled=>enabled&&visible3D,setIntervalFn:()=>{}});
visible3D=true;
now=0;
debugPanel.recordRender(now);
for(let i=0;i<20;i++)debugPanel.recordRender(now+=i===9?90:i===14?28:16);
assert.equal(hud.writes,0);
debugPanel.refresh();
assert.match(hud.textContent,/p95 28\.0 ms .*iPad/);
assert.match(hud.textContent,/8 draws/);
level='Low';
for(let i=0;i<600;i++)debugPanel.recordRender(now+=5);
debugPanel.refresh();
assert.match(hud.textContent,/p95 5\.0 ms .*Low/);
level=null;
debugPanel.refresh();
assert.match(hud.textContent,/未套用/);
now+=1100;
debugPanel.refresh();
assert.match(hud.textContent,/p95 — .*畫質 —/);
visible3D=false;
debugPanel.refresh();
assert.equal(hud.hidden,true);
visible3D=true;
debugPanel.recordRender(++now);
debugPanel.refresh();
assert.match(hud.textContent,/p95 —/);
