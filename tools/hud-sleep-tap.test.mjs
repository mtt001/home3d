import assert from 'node:assert/strict';
import { createHUD } from '../docs/fpv_hud.js';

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
    const path = [window, host, root];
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
  querySelector(selector) { return selector === '.status' ? status : selector === '.target' ? targetLabel : actionButton; }
}
const window = new Target();
globalThis.window = window;
globalThis.matchMedia = () => ({ matches: true });
globalThis.document = { documentElement: { classList: new Classes() }, createElement: () => root };
const host = new Element(), root = new Element(), status = new Element(), targetLabel = new Element();
const actionButton = new Element(); actionButton.dataset.action = 'exit'; actionButton.disabled = false;
actionButton.closest = selector => selector === '[data-action]' ? actionButton : null;
root.querySelector = selector => selector === '.status' ? status : selector === '.target' ? targetLabel : actionButton;
root.isConnected = true;
let actions = 0;
const hud = createHUD({ host, getActions: () => ({ exit: () => actions++ }) });
hud.setActive(true);
host.classList.add('fpv-hud-sleep');

// First touch after sleep: window capture wakes and isolates the full sequence.
for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
  const event = window.fire(type, host, { clientX: 10, clientY: 10 });
  assert.equal(event.defaultPrevented, true, `${type} prevented`);
}
const synthetic = window.fire('click', actionButton, { detail: 1 });
assert.equal(synthetic.defaultPrevented, true, 'wake click swallowed');
assert.equal(actions, 0, 'wake tap did not activate HUD action');
assert.equal(host.classList.contains('fpv-hud-sleep'), false, 'wake tap removed sleep state');

// Cancellation is isolated too, and its following synthetic click is discarded.
host.classList.add('fpv-hud-sleep');
window.fire('pointerdown', host, { pointerId: 9 });
window.fire('pointermove', host, { pointerId: 9 });
window.fire('pointercancel', host, { pointerId: 9 });
assert.equal(window.fire('click', actionButton, { detail: 1 }).defaultPrevented, true, 'cancel click swallowed');
assert.equal(actions, 0, 'cancelled wake did not activate action');

// The next tap is delivered normally, including action dispatch on pointerup.
window.fire('pointerdown', actionButton, { pointerId: 8, clientX: 10, clientY: 10 });
window.fire('pointerup', actionButton, { pointerId: 8, clientX: 10, clientY: 10 });
assert.equal(actions, 1, 'second tap activates HUD action');
hud.setActive(false);
console.log('HUD sleep tap event regression passed');
