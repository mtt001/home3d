import assert from 'node:assert/strict';
import {createEvents} from '../docs/fpv_events.js';

class Element {
  constructor(className = '') { this.className = className; this.listeners = {}; this.attrs = {}; this.hidden = false; this.textContent = ''; this.isConnected = false; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  removeEventListener(name) { delete this.listeners[name]; }
  setAttribute(name, value) { this.attrs[name] = value; }
  getAttribute(name) { return this.attrs[name] ?? null; }
  append(element) { element.isConnected = true; }
  remove() { this.isConnected = false; }
  click() { this.listeners.click?.(); }
  querySelector(selector) { return this.children.find(child => child.className === selector.slice(1)); }
  set innerHTML(value) {
    this.children = ['posture','avatar','dog-view','tv','window','seat-confirm','hint'].map(name => new Element(name));
  }
}

globalThis.document = {createElement:() => new Element()};
globalThis.window = {addEventListener() {}, removeEventListener() {}};
const host = {append(element) { element.isConnected = true; this.root = element; }};
const events = createEvents({host, M:{}, getDogBrain:() => null});
events.setActive(true);
events.update({x:0,y:0}, 0, 0);
assert.equal(events.canDogView(), true, 'dog view should be exposed to the HUD while available');
assert.equal(events.canWatchTV(), false, 'TV quick action stays unavailable until near the screen');
const dogButton = host.root.querySelector('.dog-view');
const postureButton = host.root.querySelector('.posture');
assert.equal(events.height(), 160, 'standing first-person height remains 160 cm');
assert.equal(dogButton.hidden, false, 'dog-view button appears during first-person mode');
dogButton.click();
assert.equal(events.height(), 30, 'dog-view lowers the first-person camera to 30 cm');
assert.equal(dogButton.getAttribute('aria-pressed'), 'true');
dogButton.click();
assert.equal(events.height(), 160, 'second press restores the standing height');

postureButton.click();
assert.equal(events.height(), 100, 'existing crouch height remains 100 cm');
dogButton.click();
assert.equal(events.height(), 30, 'dog-view also works while crouched');
dogButton.click();
assert.equal(events.height(), 100, 'restoring dog-view preserves the crouched height');

events.setAvatarEnabled(true);
assert.equal(dogButton.hidden, true, 'dog-view button hides in third-person mode');
events.setAvatarEnabled(false);
assert.equal(dogButton.hidden, false, 'dog-view button returns in first-person mode');
dogButton.click();
events.setActive(false);
assert.equal(events.height(), 160, 'exiting FPV resets dog-view and crouch');
events.setActive(true);
assert.equal(events.height(), 160, 're-entering FPV starts at the normal height');
console.log('FPV dog-view unit checks passed');
