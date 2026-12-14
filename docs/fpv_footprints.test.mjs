import test from 'node:test';
import assert from 'node:assert/strict';
import {createFootprints} from './fpv_footprints.js';

class Shape {
  points = [];
  moveTo(x, y) { this.points.push([x, y]); }
  lineTo(x, y) { this.points.push([x, y]); }
  closePath() {}
}
class ShapeGeometry {
  constructor(shape) { this.shape = shape; }
  scale(x, y, z) { this.scaling = [x, y, z]; }
}
class Material { constructor(options) { Object.assign(this, options); } }
class Group {
  children = [];
  position = {set:(x,y,z) => Object.assign(this.position, {x,y,z})};
  scale = {set:(x,y,z) => Object.assign(this.scale, {x,y,z})};
  rotation = {};
  add(child) { this.children.push(child); }
}
class Mesh extends Group {
  constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
}
const THREE = {Shape, ShapeGeometry, MeshBasicMaterial:Material, Group, Mesh, DoubleSide:2};
const room = {name:'Room', points:[[0,0],[300,0],[300,300],[0,300]]};
const finish = {points:[[40,40],[100,40],[100,100],[40,100]]};
function setup({furniture = [], walls = [], floors = [finish]} = {}) {
  const roots = [];
  const scene = {add:root => roots.push(root)};
  const api = createFootprints({THREE, scene, M:{rooms:[room],walls,floorFinishes:floors}, cx:10, cy:20,
    nav:{free:() => { throw new Error('nav.free must not be used'); }}, getFurniture:() => furniture});
  return {api, roots};
}

test('stamps valid left and right prints with mirrored world transforms and finish height', () => {
  const {api, roots} = setup();
  assert.equal(api.stamp({x:70,y:70,yaw:0,side:'left'}), true);
  assert.equal(api.stamp({x:180,y:180,yaw:0,side:'right'}), true);
  assert.equal(roots[0].scale.x, -1);
  assert.equal(roots[1].scale.x, 1);
  assert.equal(roots[0].position.y, 0.56);
  assert.equal(roots[1].position.y, 0.035);
  assert.equal(roots[0].children.length, 4);
  assert.equal(roots[0].children[0].rotation.x, Math.PI / 2);
  assert.equal(roots[0].children[0].castShadow, false);
  assert.equal(roots[0].children[0].receiveShadow, false);
});

test('keeps raw sole coordinates so the rotated toe points toward local -Z', () => {
  const {roots} = setup();
  const sole = roots[0].children[1];
  const toe = sole.geometry.shape.points.reduce((lowest, point) => point[1] < lowest[1] ? point : lowest);
  const rotatedZ = toe[1] * Math.sin(sole.rotation.x);
  assert.equal(sole.rotation.x, Math.PI / 2);
  assert.equal(toe[1], -19);
  assert.ok(rotatedZ < 0);
});

test('rejects invalid sides and any print crossing a room boundary or wall', () => {
  const {api, roots} = setup({walls:[{x0:120,y0:40,x1:120,y1:100,t:4}]});
  assert.equal(api.stamp({x:70,y:70,yaw:0,side:'dog'}), false);
  assert.equal(api.stamp({x:5,y:70,yaw:0,side:'left'}), false);
  assert.equal(api.stamp({x:120,y:70,yaw:0,side:'right'}), false);
  assert.equal(roots.every(root => root.visible === false), true);
});

test('checks the full sole against oriented furniture footprint', () => {
  const furniture = [{x:70,y:70,w:50,d:50,h:70,angle:Math.PI / 4}];
  const {api, roots} = setup({furniture});
  assert.equal(api.stamp({x:70,y:70,yaw:0,side:'right'}), false);
  assert.equal(roots.every(root => !root.visible), true);
});

test('reuses twelve slots, fades over 2.6 seconds, and clear hides every print', () => {
  const {api, roots} = setup({floors:[]});
  for (let i = 0; i < 13; i++) assert.equal(api.stamp({x:150,y:150,yaw:0,side:i % 2 ? 'left' : 'right'}), true);
  assert.equal(roots.length, 12);
  const first = roots[0];
  assert.equal(first.visible, true);
  api.update(1.3);
  assert.ok(first.children[0].material.opacity > 0.4 && first.children[0].material.opacity < 0.5);
  api.update(1.3);
  assert.equal(first.visible, false);
  api.stamp({x:150,y:150,yaw:0,side:'left'});
  api.clear();
  assert.equal(roots.every(root => root.visible === false), true);
});
