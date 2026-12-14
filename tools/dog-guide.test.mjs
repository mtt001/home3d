import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../docs/dog_guide.js', import.meta.url), 'utf8');
const { createDogGuide } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const brainSource = await readFile(new URL('../docs/dog_brain.js', import.meta.url), 'utf8');
const { makeDogBrain } = await import(`data:text/javascript;base64,${Buffer.from(brainSource).toString('base64')}`);

class Element {
  constructor(tagName = 'div') { this.tagName = tagName; this.children = []; this.listeners = {}; this.attributes = {}; this.hidden = false; this.textContent = ''; }
  set innerHTML(_value) {
    this.nodes = new Map(['.dogs', '.rooms', '[data-status]', '.cancel', '.toggle', '.guide-body'].map(selector => [selector, new Element()]));
    this.nodes.get('.guide-body').hidden = true;
  }
  querySelector(selector) { return this.nodes.get(selector); }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  click() { this.listeners.click?.({}); }
}

globalThis.document = { createElement:tagName => new Element(tagName) };
const host = new Element();
const dog = { id:'dog-1', name:'瑪吉', category:'dog', x:400, y:100 };
const room = { name:'客廳', points:[[900, 900], [1100, 900], [1100, 1100], [900, 1100]] };
const brain = {
  poses:[{id:dog.id,x:400,y:100,heading:0}], targets:[], paused:[],
  setChaseTarget(id, target) { this.targets.push({id,target}); },
  clearChaseTarget(id) { this.targets.push({id,target:null}); },
  setGuideTarget(id, target) { this.targets.push({id,target}); },
  clearGuideTarget(id) { this.targets.push({id,target:null}); },
  findRoomGoal() { return {x:1000,y:1000}; },
  pauseDog(id) { this.paused.push(id); }, resumeDog(id) { this.paused.push(`resume:${id}`); },
};
const playerTargets = [], cancelRoutes = [];
const guide = createDogGuide({host,model:{rooms:[room]},getFurniture:() => [dog],getDogBrain:() => brain,
  onTarget:target => playerTargets.push(target),onCancel:() => cancelRoutes.push(true)});
assert.equal(guide.update({x:120,y:100},.1), null);
guide.setActive(true);
const panel = host.children[0], panelToggle = panel.querySelector('.toggle'), panelBody = panel.querySelector('.guide-body');
assert.equal(panel.tagName, 'div'); // A div avoids the page's global section{display:none} rule.
panelToggle.click(); assert.equal(panelBody.hidden, false);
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
for (let i=0;i<48;i++) guide.update({x:120,y:100},.25);
assert.equal(guide.update({x:120,y:100},.25), 'leading', 'the first regroup timeout retries the room route');
for (let i=0;i<40;i++) guide.update({x:120,y:100},.25);
assert.equal(guide.update({x:120,y:100},.25), 'rejoining');
for (let i=0;i<49;i++) guide.update({x:120,y:100},.25);
assert.equal(guide.update({x:120,y:100},.25), null, 'a second regroup timeout stops safely for a fresh choice');
brain.poses[0].x = 130;
guide.cancel();
assert.equal(guide.update({x:120,y:100},.1), null);
assert.ok(cancelRoutes.length >= 1);
assert.equal(brain.paused.at(-1), `resume:${dog.id}`);

const model = JSON.parse(await readFile(new URL('../docs/model.json', import.meta.url), 'utf8'));
const realDog = model.furniture.find(item => item.id === '狗-1');
realDog.x = 100; realDog.y = 100; // Begin in the bedroom to exercise a real inter-room route.
const livingRoom = model.rooms.find(item => /客廳/.test(item.name));
assert.ok(!inside(realDog.x, realDog.y, livingRoom.points), 'integration route starts outside the living room');
const realBrain = makeDogBrain(model, model.furniture);
const livingGoal = realBrain.findRoomGoal(realDog.id, livingRoom.points);
assert.ok(livingGoal && inside(livingGoal.x, livingGoal.y, livingRoom.points), 'room goal is a walkable point inside the living room');
realBrain.setGuideTarget(realDog.id, livingGoal);
let reached = false;
for (let i = 0; i < 700; i++) {
  realBrain.update(.1);
  const pose = realBrain.poses.find(item => item.id === realDog.id);
  if (inside(pose.x, pose.y, livingRoom.points)) { reached = true; break; }
}
assert.ok(reached, 'Maggie reaches the living room through the real model navigation grid');
console.log('dog guide: selection, visibility, stall/rejoin/cancel, real-model living-room route PASS');

function guideRootChildren(controller, parent, selector) {
  // The controller mounts its panel as the host's first child.
  assert.ok(parent.children[0]);
  return parent.children[0].querySelector(selector).children;
}

function inside(x, y, points) {
  let result = false;
  for (let i=0,j=points.length-1;i<points.length;j=i++) {
    const [xi,yi]=points[i],[xj,yj]=points[j];
    if ((yi>y)!==(yj>y) && x<(xj-xi)*(y-yi)/(yj-yi)+xi) result=!result;
  }
  return result;
}
