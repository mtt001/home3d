import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../docs/dog_guide.js', import.meta.url), 'utf8');
const { createDogGuide } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

class Element {
  constructor() { this.children = []; this.listeners = {}; this.attributes = {}; this.hidden = false; this.textContent = ''; }
  set innerHTML(_value) {
    this.nodes = new Map(['.dogs', '.rooms', '[data-status]', '.cancel'].map(selector => [selector, new Element()]));
  }
  querySelector(selector) { return this.nodes.get(selector); }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  click() { this.listeners.click?.({}); }
}

globalThis.document = { createElement:() => new Element() };
const host = new Element();
const dog = { id:'dog-1', name:'瑪吉', category:'dog', x:400, y:100 };
const room = { name:'客廳', points:[[900, 900], [1100, 900], [1100, 1100], [900, 1100]] };
const brain = {
  poses:[{id:dog.id,x:400,y:100,heading:0}], targets:[], paused:[],
  setChaseTarget(id, target) { this.targets.push({id,target}); },
  clearChaseTarget(id) { this.targets.push({id,target:null}); },
  pauseDog(id) { this.paused.push(id); }, resumeDog(id) { this.paused.push(`resume:${id}`); },
};
const playerTargets = [], cancelRoutes = [];
const guide = createDogGuide({host,model:{rooms:[room]},getFurniture:() => [dog],getDogBrain:() => brain,
  onTarget:target => playerTargets.push(target),onCancel:() => cancelRoutes.push(true)});
assert.equal(guide.update({x:120,y:100},.1), null);
guide.setActive(true);
guide.update({x:120,y:100},.1);
const [dogButton] = guideRootChildren(guide, host, '.dogs');
dogButton.click();
guideRootChildren(guide, host, '.rooms')[0].click();
assert.deepEqual(brain.targets.at(-1), {id:dog.id,target:{x:1000,y:1000}});
assert.ok(playerTargets.length);
assert.equal(guide.update({x:120,y:100},.25), 'leading');
for (let i=0;i<40;i++) guide.update({x:120,y:100},.25);
assert.equal(guide.update({x:120,y:100},.25), 'rejoining');
assert.deepEqual({x:playerTargets.at(-1).x,y:playerTargets.at(-1).y}, {x:400,y:100});
assert.equal(brain.paused.at(-1), dog.id);
brain.poses[0].x = 130;
assert.equal(guide.update({x:120,y:100},.1), 'waiting');
guide.cancel();
assert.equal(guide.update({x:120,y:100},.1), null);
assert.ok(cancelRoutes.length >= 1);
assert.equal(brain.paused.at(-1), `resume:${dog.id}`);
console.log('dog guide: selection, independent target, stalled regroup, rejoin, cancel PASS');

function guideRootChildren(controller, parent, selector) {
  // The controller mounts its panel as the host's first child.
  assert.ok(parent.children[0]);
  return parent.children[0].querySelector(selector).children;
}
