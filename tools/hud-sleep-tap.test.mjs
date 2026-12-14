import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHUD } from '../docs/fpv_hud.js';

const indexHtml = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
assert.match(indexHtml, /t\.style\.cssText = '[^']*pointer-events:none/, 'toast does not intercept pointer input');

class Classes {
  values = new Set();
  add(value) { this.values.add(value); }
  remove(value) { this.values.delete(value); }
  contains(value) { return this.values.has(value); }
}
class Target {
  listeners = new Map();
  addEventListener(type, fn, capture = false) { const list = this.listeners.get(type) || []; list.push({ fn, capture }); this.listeners.set(type, list); }
  removeEventListener(type, fn, capture = false) { this.listeners.set(type, (this.listeners.get(type) || []).filter(x => x.fn !== fn || x.capture !== capture)); }
  fire(type, target, extras = {}) {
    const event = { type, target, pointerId: 7, pointerType: 'touch', detail: 1, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.propagationStopped = true; }, stopImmediatePropagation() { this.immediateStopped = this.propagationStopped = true; }, ...extras };
    const path = host.contains(target) ? [window, host, root] : [window];
    for (const node of path) for (const l of node.listeners?.get(type) || []) if (l.capture) { l.fn(event); if (event.immediateStopped) return event; }
    if (!event.propagationStopped) for (const node of [...path].reverse()) for (const l of node.listeners?.get(type) || []) if (!l.capture) { l.fn(event); if (event.immediateStopped) return event; }
    return event;
  }
}
class Element extends Target {
  classList = new Classes(); hidden = false; style = {}; dataset = {};
  setAttribute() {}
  append() { this.isConnected = true; }
  remove() { this.isConnected = false; }
  contains(node) { return node === host || node === root || node === actionButton || node === cardboardExit; }
  querySelector(selector) { return selector === '.status' ? status : selector === '.target' ? targetLabel : actionButton; }
}
const window = new Target();
globalThis.window = window;
globalThis.matchMedia = () => ({ matches: true });
globalThis.performance = { now: () => 1000 };
const pendingTimers = new Map(); let nextTimer = 0;
globalThis.setTimeout = (fn, delay) => { const id = ++nextTimer; pendingTimers.set(id, { fn, delay }); return id; };
globalThis.clearTimeout = id => pendingTimers.delete(id);
globalThis.document = { documentElement: { classList: new Classes() }, createElement: () => root };
const host = new Element(), root = new Element(), status = new Element(), targetLabel = new Element();
const actionButton = new Element(); actionButton.dataset.action = 'exit'; actionButton.disabled = false;
actionButton.closest = selector => selector === '[data-action]' ? actionButton : null;
const cardboardExit = new Element();
cardboardExit.closest = selector => selector === '.fpv-cardboard-exit' ? cardboardExit : null;
root.querySelector = selector => selector === '.status' ? status : selector === '.target' ? targetLabel : actionButton;
root.isConnected = true;
let actions = 0;
const hud = createHUD({ host, getActions: () => ({ exit: () => actions++ }) });
hud.setActive(true);
host.classList.add('fpv-hud-sleep');

const outside = new Element();
const outsideTap = window.fire('pointerdown', outside, { pointerId: 6 });
assert.equal(outsideTap.defaultPrevented, undefined, 'outside pointerdown is untouched');
assert.equal(host.classList.contains('fpv-hud-sleep'), true, 'outside pointerdown does not wake HUD');

// First touch after sleep: window capture wakes and isolates the full sequence.
for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
  const event = window.fire(type, host, { clientX: 10, clientY: 10 });
  if (type === 'pointerdown') assert.equal([...pendingTimers.values()].some(timer => timer.delay === 3000), false, 'long press has no sleep timer');
  if (type === 'pointerup') assert.equal([...pendingTimers.values()].some(timer => timer.delay === 3000), true, 'sleep timer starts at release');
  assert.equal(event.defaultPrevented, true, `${type} prevented`);
}
const synthetic = window.fire('click', actionButton, { detail: 1 });
assert.equal(synthetic.defaultPrevented, true, 'wake click swallowed');
assert.equal(actions, 0, 'wake tap did not activate HUD action');
assert.equal(host.classList.contains('fpv-hud-sleep'), false, 'wake tap removed sleep state');

// Cardboard exit is outside the HUD controls and must bypass the sleeping HUD guard.
host.classList.add('fpv-hud-sleep');
const cardboardDown = window.fire('pointerdown', cardboardExit, { pointerId: 12 });
assert.equal(cardboardDown.defaultPrevented, undefined, 'Cardboard exit pointerdown is delivered while HUD sleeps');
const cardboardUp = window.fire('pointerup', cardboardExit, { pointerId: 12 });
assert.equal(cardboardUp.defaultPrevented, undefined, 'Cardboard exit pointerup is delivered while HUD sleeps');
const cardboardClick = window.fire('click', cardboardExit, { detail: 1 });
assert.equal(cardboardClick.defaultPrevented, undefined, 'Cardboard exit click is not swallowed');
assert.equal(host.classList.contains('fpv-hud-sleep'), false, 'Cardboard tap wakes HUD without suppressing exit');

// Cancellation is isolated too, and its following synthetic click is discarded.
host.classList.add('fpv-hud-sleep');
window.fire('pointerdown', host, { pointerId: 9 });
window.fire('pointermove', host, { pointerId: 9 });
window.fire('pointercancel', host, { pointerId: 9 });
assert.equal(window.fire('click', actionButton, { detail: 1 }).defaultPrevented, true, 'cancel click swallowed');
assert.equal(actions, 0, 'cancelled wake did not activate action');

// If wake produced no synthetic click, the next mouse press clears the flag.
host.classList.add('fpv-hud-sleep');
window.fire('pointerdown', host, { pointerId: 10 });
window.fire('pointerup', host, { pointerId: 10 });
const mouseDown = window.fire('pointerdown', actionButton, { pointerId: 11, pointerType: 'mouse' });
assert.equal(mouseDown.defaultPrevented, undefined, 'next mouse down is delivered');
const mouseClick = window.fire('click', actionButton, { pointerType: 'mouse', detail: 1 });
assert.equal(mouseClick.defaultPrevented, undefined, 'next real mouse click is delivered');
assert.equal(actions, 1, 'next mouse click activates action');

// The next tap is delivered normally, including action dispatch on pointerup.
window.fire('pointerdown', actionButton, { pointerId: 8, clientX: 10, clientY: 10 });
window.fire('pointerup', actionButton, { pointerId: 8, clientX: 10, clientY: 10 });
assert.equal(actions, 2, 'second tap activates HUD action');
hud.setActive(false);
console.log('HUD sleep tap event regression passed');
