#!/usr/bin/env node
import assert from 'node:assert/strict';
import test from 'node:test';
import { createXRSession } from '../docs/xr_session.js';

class Group {
  constructor() { this.children = []; this.visible = true; this.scale = {setScalar() {}}; }
  add(child) { this.children.push(child); }
}
class PerspectiveCamera { constructor() { this.name = ''; } }
const THREE = {Group, PerspectiveCamera};

function harness({requestSession = async () => makeSession(), setSession = async () => {}, movementStart = () => {}, supported = true} = {}) {
  const listeners = new Map();
  const button = {attrs:{}, setAttribute(key, value) { this.attrs[key] = value; }};
  globalThis.document = {getElementById: id => id === 'bvr' ? button : null};
  const xr = {
    isSessionSupported: async () => supported,
    requestSession,
  };
  Object.defineProperty(globalThis, 'navigator', {configurable:true, value:{xr}});
  const object = {visible:true};
  const renderer = {shadowMap:{enabled:true}, xr:{enabled:false,
    setReferenceSpaceType() {}, setFramebufferScaleFactor() {}, setSession}};
  const controls = {enabled:true};
  const scene = {add() {}};
  const movementCalls = [];
  const messages = [];
  const api = createXRSession({THREE, renderer, scene, camera:{}, controls,
    createXRMovement:() => ({start:session => { movementCalls.push(['start',session]); return movementStart(session); }, end:() => movementCalls.push(['end'])}),
    M:{}, cx:0, cy:0, getFurniture:() => [], getDogBrain:() => null,
    getFarObjects:() => [object], toast:message => messages.push(message)});
  return {api, renderer, controls, object, movementCalls, messages, button, listeners};
}

function makeSession() {
  const events = new Map();
  return {ended:false, addEventListener(name, fn) { events.set(name, fn); },
    async end() { this.ended = true; events.get('end')?.(); }};
}

test('XR session enables presentation only after renderer setup and restores on exit', async () => {
  let requestCalled = false;
  const session = makeSession();
  const h = harness({requestSession:() => { requestCalled = true; return Promise.resolve(session); }});
  const entering = h.api.enter();
  assert.equal(requestCalled, true, 'requestSession must be called before any support-check await');
  await entering;
  assert.equal(h.api.isPresenting(), true);
  assert.equal(h.object.visible, false);
  assert.equal(h.renderer.shadowMap.enabled, false);
  assert.equal(h.controls.enabled, false);
  await session.end();
  assert.equal(h.api.isPresenting(), false);
  assert.equal(h.object.visible, true);
  assert.equal(h.renderer.shadowMap.enabled, true);
  assert.equal(h.renderer.xr.enabled, false);
  assert.equal(h.controls.enabled, true);
  assert.deepEqual(h.movementCalls.map(([name]) => name), ['start', 'end']);
});

test('repeated entry while requestSession is pending creates only one session request', async () => {
  let resolveSession;
  let requests = 0;
  const session = makeSession();
  const h = harness({requestSession:() => {
    requests++;
    return new Promise(resolve => { resolveSession = resolve; });
  }});
  const first = h.api.enter();
  await Promise.resolve(); // allow the mocked request to start
  await h.api.enter();
  assert.equal(requests, 1);
  resolveSession(session);
  await first;
  assert.equal(h.api.isPresenting(), true);
  await session.end();
  assert.equal(h.api.isPresenting(), false);
});

test('XR exit restores the pre-existing disabled controls and hidden far objects', async () => {
  const session = makeSession();
  const h = harness({requestSession:() => Promise.resolve(session)});
  h.renderer.shadowMap.enabled = false;
  h.controls.enabled = false;
  h.object.visible = false;
  await h.api.enter();
  assert.equal(h.api.isPresenting(), true);
  await session.end();
  assert.equal(h.renderer.shadowMap.enabled, false);
  assert.equal(h.controls.enabled, false);
  assert.equal(h.object.visible, false);
  assert.equal(h.renderer.xr.enabled, false);
});

test('unsupported device and permission denial show toast without changing scene state', async () => {
  const noXR = harness({supported:false});
  await new Promise(resolve => setImmediate(resolve));
  await noXR.api.enter();
  assert.deepEqual(noXR.messages, ['此裝置不支援 VR']);

  const denied = harness({requestSession:() => Promise.reject(Object.assign(new Error('denied'), {name:'NotAllowedError'}))});
  await denied.api.enter();
  assert.deepEqual(denied.messages, ['已取消 VR 權限']);
  assert.equal(denied.renderer.shadowMap.enabled, true);
  assert.equal(denied.object.visible, true);
  assert.equal(denied.api.isPresenting(), false);
});

test('session ending while renderer setup is pending never hides scene or leaves XR enabled', async () => {
  const session = makeSession();
  let finishSetup;
  const h = harness({requestSession:() => Promise.resolve(session),
    setSession:() => new Promise(resolve => { finishSetup = resolve; })});
  const entering = h.api.enter();
  await Promise.resolve(); await Promise.resolve();
  assert.equal(typeof finishSetup, 'function');
  await session.end();
  finishSetup();
  await entering;
  assert.equal(h.api.isPresenting(), false);
  assert.equal(h.object.visible, true);
  assert.equal(h.renderer.shadowMap.enabled, true);
  assert.equal(h.renderer.xr.enabled, false);
  assert.deepEqual(h.movementCalls, []);
});

test('renderer setup failure ends acquired session and restores scene', async () => {
  const session = makeSession();
  const h = harness({requestSession:() => Promise.resolve(session),
    setSession:() => Promise.reject(new Error('renderer setup failed'))});
  await h.api.enter();
  assert.equal(session.ended, true);
  assert.equal(h.api.isPresenting(), false);
  assert.equal(h.object.visible, true);
  assert.equal(h.controls.enabled, true);
  assert.equal(h.renderer.shadowMap.enabled, true);
  assert.equal(h.renderer.xr.enabled, false);
});

test('movement startup failure ends acquired session and restores presentation state', async () => {
  const session = makeSession();
  const h = harness({requestSession:() => Promise.resolve(session),
    movementStart:() => Promise.reject(new Error('movement startup failed'))});
  await h.api.enter();
  assert.equal(session.ended, true);
  assert.equal(h.api.isPresenting(), false);
  assert.equal(h.object.visible, true);
  assert.equal(h.controls.enabled, true);
  assert.equal(h.renderer.shadowMap.enabled, true);
  assert.equal(h.renderer.xr.enabled, false);
  assert.deepEqual(h.movementCalls.map(([name]) => name), ['start', 'end']);
});
