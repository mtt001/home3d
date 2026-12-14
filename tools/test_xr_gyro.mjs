import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const threePath = process.argv[2] || '/tmp/HOME3D-XR-IWER/node_modules/three/build/three.module.js';
const THREE = await import(pathToFileURL(threePath));
class Element {
  constructor() { this.listeners = {}; this.attrs = {}; this.hidden = false; this.textContent = ''; this.className = ''; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  removeEventListener(name) { delete this.listeners[name]; }
  setAttribute(name, value) { this.attrs[name] = value; }
  append() {}
  remove() {}
  click() { this.listeners.click?.(); }
}
const elements = [];
globalThis.document = {createElement:() => { const element = new Element(); elements.push(element); return element; }};
const listeners = new Map();
globalThis.window = {orientation:0, addEventListener:(name, fn) => listeners.set(name, fn), removeEventListener:name => listeners.delete(name), setInterval:() => 1, clearInterval:() => {}};
const screenListeners = new Map();
globalThis.screen = {orientation:{angle:0, addEventListener:(name,fn) => screenListeners.set(name,fn), removeEventListener:name => screenListeners.delete(name)}};
let permission = null;
globalThis.DeviceOrientationEvent = {requestPermission:() => { if (permission instanceof Error) throw permission; return permission ?? Promise.resolve('granted'); }};
window.DeviceOrientationEvent = globalThis.DeviceOrientationEvent;
const {createXRGyro} = await import('../docs/xr_gyro.js');
const turns = [];
const gyro = createXRGyro({host:{append(){}}, THREE, onLook:(yaw,pitch) => turns.push([yaw,pitch])});
const button = elements.find(element => element.className === 'fpv-gyro-toggle'), emit = (alpha,beta=90,gamma=0) => listeners.get('deviceorientation')?.({alpha,beta,gamma});
button.click(); await Promise.resolve(); await Promise.resolve();
assert.equal(button.attrs['aria-pressed'], 'true');
emit(0,30); emit(5,30); assert.ok(turns.at(-1)?.[0] < 0, 'increasing alpha must yield corrected negative camera yaw');
gyro.stop(); turns.length = 0;
button.click(); await Promise.resolve(); await Promise.resolve();
emit(0); emit(0,75,0); assert.ok(Math.abs(turns.at(-1)?.[1] || 0) > .001, 'portrait tilt must move pitch');
gyro.stop();
turns.length = 0; globalThis.screen.orientation.angle = 90;
button.click(); await Promise.resolve(); await Promise.resolve();
emit(0,60,0); emit(0,60,5); assert.ok(Math.abs(turns.at(-1)?.[0] || 0) + Math.abs(turns.at(-1)?.[1] || 0) > .001, 'landscape tilt should produce a look delta');
screenListeners.get('change')?.(); emit(5,60,5); emit(10,60,5); assert.ok(turns.at(-1), 'screen rotation should rebase without disabling gyro');
gyro.stop(); globalThis.screen.orientation.angle = 0;
let resolvePermission;
permission = new Promise(resolve => { resolvePermission = resolve; });
button.click(); button.click(); gyro.setActive(false); resolvePermission('granted'); await Promise.resolve(); await Promise.resolve();
assert.equal(listeners.has('deviceorientation'), false, 'late permission must not start after exit');
permission = new Error('sync failure'); button.click();
assert.equal(listeners.has('deviceorientation'), false, 'synchronous permission failure must be handled');
permission = Promise.reject(new Error('async denial'));
button.click(); await Promise.resolve(); await Promise.resolve();
assert.equal(button.attrs['aria-pressed'], 'false', 'async permission rejection must leave gyro disabled');
assert.equal(listeners.has('deviceorientation'), false, 'async permission rejection must not install orientation listener');
assert.equal(button.textContent, '方向感測權限遭拒', 'async permission rejection should explain the denial');
gyro.destroy();
console.log('xr gyro unit checks passed');
