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
    this.children = ['posture','avatar','leashes','dog-view','tv','window','seat-confirm','hint'].map(name => new Element(name));
  }
}

globalThis.document = {createElement:() => new Element()};
globalThis.window = {addEventListener() {}, removeEventListener() {}};
const host = {append(element) { element.isConnected = true; this.root = element; }};
const leashChanges = [];
let brain = null, guidedDog = null;
const events = createEvents({host, M:{}, getDogBrain:() => brain, getDogGuideId:() => guidedDog, onLeashesToggle:enabled => leashChanges.push(enabled)});
events.setActive(true);
events.update({x:0,y:0}, 0, 0);
assert.equal(events.canDogView(), true, 'dog view should be exposed to the HUD while available');
assert.equal(events.canWatchTV(), false, 'TV quick action stays unavailable until near the screen');
const dogButton = host.root.querySelector('.dog-view');
const postureButton = host.root.querySelector('.posture');
const leashButton = host.root.querySelector('.leashes');
assert.equal(leashButton.hidden, true, 'leash control starts hidden outside third-person mode');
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
assert.equal(leashButton.hidden, false, 'leash button appears in third-person mode');
leashButton.click();
assert.equal(leashButton.getAttribute('aria-pressed'), 'true', 'leash button toggles on');
assert.equal(leashChanges.at(-1), true, 'enabling leashes reaches the avatar');
leashButton.click();
assert.equal(leashButton.getAttribute('aria-pressed'), 'false', 'leash button toggles off');
assert.equal(leashChanges.at(-1), false, 'disabling leashes reaches the avatar');
leashButton.click();
assert.equal(leashButton.getAttribute('aria-pressed'), 'true', 'leashes can be enabled before leaving third person');
events.setAvatarEnabled(false);
assert.equal(dogButton.hidden, false, 'dog-view button returns in first-person mode');
assert.equal(leashButton.hidden, true, 'leash button hides when leaving third-person mode');
assert.equal(leashButton.getAttribute('aria-pressed'), 'false', 'leashes reset when leaving third-person mode');
assert.equal(leashChanges.at(-1), false, 'leaving third person disables leash rendering');
dogButton.click();
events.setActive(false);
assert.equal(events.height(), 160, 'exiting FPV resets dog-view and crouch');
events.setActive(true);
assert.equal(events.height(), 160, 're-entering FPV starts at the normal height');
const targets = new Map();
brain = {
  poses: [{id:'dog-1', x:705, y:275}, {id:'dog-2', x:690, y:350}],
  setChaseTarget(id, target) { targets.set(id, target); },
  clearChaseTarget(id) { return targets.delete(id); }
};
const walk = () => events.update({x:720, y:310}, Math.PI / 2, 1/60);
events.setAvatarEnabled(true);
walk();
assert.equal(targets.size, 0, 'normal living room greetings are left alone');
leashButton.click();
walk();
assert.equal(targets.size, 2, 'both companions follow on leashes in the living room');
leashButton.click();
walk();
assert.equal(targets.size, 0, 'return control to the greeting routine on release');
guidedDog = 'dog-1';
brain.isPlaying = id => id === 'dog-2';
leashButton.click();
walk();
assert.equal(targets.size, 0, 'leashes never override guidance or play');
events.setActive(false);
console.log('FPV dog-view unit checks passed');
