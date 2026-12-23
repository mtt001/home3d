#!/usr/bin/env node
// Headless XR movement integration check. Dependencies live outside the repo:
// npm install --prefix <folder> --ignore-scripts iwer@2.9.2 three@0.160.0
// HOME3D_XR_MODULES=<folder>/node_modules. The temp folder is only a fallback: the system empties it.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const prefix = process.env.HOME3D_XR_MODULES || '/tmp/HOME3D-XR-IWER/node_modules';
const ready = !!process.env.HOME3D_XR_MODULES || ['three/build/three.module.js', 'iwer/lib/index.js'].every(f => existsSync(`${prefix}/${f}`));
const skip = !ready && 'Set HOME3D_XR_MODULES to run the headset check';
const THREE = ready ? await import(pathToFileURL(`${prefix}/three/build/three.module.js`)) : null;
const { XRDevice, XRSystem, XRFrame, XRHostInputMode, XRWebGLLayer, metaQuest3 } = ready ? await import(pathToFileURL(`${prefix}/iwer/lib/index.js`)) : {};
const movementPath = process.env.HOME3D_XR_MOVE_PATH
  ? pathToFileURL(process.env.HOME3D_XR_MOVE_PATH)
  : new URL('../docs/xr_move.js', import.meta.url);

test('IWER XR movement: teleport, snap turn, held input, transient pointer, collision', { skip }, async () => {
  const { createXRMovement } = await import(movementPath.href);
  const { XRInputSourceEvent } = await import(pathToFileURL(`${prefix}/iwer/lib/events/XRInputSourceEvent.js`));
  assert.equal(typeof createXRMovement, 'function', 'movement module must export createXRMovement');

  const element = () => ({ dataset: {}, style: {}, children: [], appendChild(child) { this.children.push(child); }, removeChild() {} });
  globalThis.document = { createElement: element, body: element() };
  globalThis.window = { innerWidth: 1024, innerHeight: 1024, dispatchEvent() {} };
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const rafQueue = [];
  globalThis.requestAnimationFrame = callback => (rafQueue.push(callback), rafQueue.length);
  globalThis.cancelAnimationFrame = () => {};
  globalThis.DOMPointReadOnly = class { constructor(x = 0, y = 0, z = 0, w = 1) { Object.assign(this, { x, y, z, w }); } };
  const device = new XRDevice(metaQuest3);
  const xr = new XRSystem(device);
  const session = await xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] });
  device.frameClearEnabled = false;
  const gl = { canvas: { width: 1024, height: 1024, style: {} }, drawingBufferWidth: 1024, drawingBufferHeight: 1024 };
  session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl) });
  const refSpace = await session.requestReferenceSpace('local-floor');
  const host = device.enableHostInput();
  const right = host.right;
  const left = host.left;
  right.mode = left.mode = XRHostInputMode.Controller;
  right.targetRayValid = left.targetRayValid = true;
  right.gripValid = left.gripValid = true;
  // A ray angled down from head height has a deterministic ballistic landing.
  const setRay = (state, xyz, pitch = -Math.PI / 4) => {
    state.targetRay.set([xyz[0], xyz[1], xyz[2], Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)]);
    state.grip.set(state.targetRay);
  };
  setRay(right, [0.9, 1.3, 0]);
  setRay(left, [0.25, 1.3, 0]);
  const setButton = (state, index, down) => {
    state.buttonPressed[index] = down ? 1 : 0;
    state.buttonTouched[index] = down ? 1 : 0;
    state.buttonValues[index] = down ? 1 : 0;
  };
  const frame = onFrame => new Promise((resolve, reject) => {
    let delivered = false;
    let callbackError = null;
    session.requestAnimationFrame((_time, xrFrame) => {
      delivered = true;
      try {
        assert.equal(xrFrame.session, session);
        assert.ok(xrFrame.getViewerPose(refSpace), 'IWER frame must provide viewer pose');
        const source = session.inputSources.find(input => input.handedness === 'right');
        assert.ok(source && xrFrame.getPose(source.targetRaySpace, refSpace), 'IWER frame must provide controller pose');
        // Keep frame-dependent reads and input handling inside IWER's active RAF.
        resolve(onFrame ? onFrame(xrFrame) : xrFrame);
      } catch (error) { callbackError = error; }
    });
    let guard = 0;
    while (!delivered && rafQueue.length && guard++ < 8) rafQueue.shift()(performance.now());
    if (!delivered) reject(new Error('IWER did not deliver an XR animation frame'));
    else if (callbackError) reject(callbackError);
  });

  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  rig.scale.setScalar(100);
  scene.add(rig);
  const camera = new THREE.PerspectiveCamera();
  rig.add(camera);
  const renderer = { xr: { getReferenceSpace: () => refSpace } };
  const M = { rooms: [{ points: [[0, 0], [1800, 0], [1800, 1200], [0, 1200]] }], walls: [], openings: [
    { type: 'door', name: '玄關', x0: -100, y0: 0, x1: -100, y1: 1200, t: 0 },
  ] };
  let furniture = [];
  let tvScreen = null;
  const movement = createXRMovement({ THREE, renderer, scene, rig, camera, M, cx: 0, cy: 0,
    getFurniture: () => furniture, getDogBrain: () => null, walkDoors: null, getTVScreen: () => tvScreen });
  movement.start(session);
  const update = (dt = 1 / 60) => frame(xrFrame => movement.update(dt, xrFrame));

  await update(); // initial tracked viewer pose calibrates the rig
  const spawn = rig.position.clone();

  // X1 TV seating path: put the TV hitbox under the left controller ray,
  // then exercise sit, stand, and end cleanup through real XR select events.
  const tv = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 4), new THREE.MeshBasicMaterial());
  await frame(xrFrame => {
    const source = session.inputSources.find(input => input.handedness === 'left');
    const pose = xrFrame.getPose(source.targetRaySpace, refSpace).transform;
    const c = Math.cos(-rig.rotation.y), s = Math.sin(-rig.rotation.y);
    const ox = rig.position.x + (pose.position.x * c - pose.position.z * s) * 100;
    const oz = rig.position.z + (pose.position.x * s + pose.position.z * c) * 100;
    const q = pose.orientation;
    const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w));
    direction.set(direction.x * c - direction.z * s, direction.y, direction.x * s + direction.z * c);
    const center = new THREE.Vector3(ox, rig.position.y + pose.position.y * 100, oz).addScaledVector(direction, 100);
    tv.position.copy(center);
    scene.add(tv);
    scene.updateMatrixWorld(true);
    tvScreen = tv;
    session.dispatchEvent(new XRInputSourceEvent('select', { frame: xrFrame, inputSource: source }));
  });
  await update();
  assert.notEqual(rig.position.y, 0, 'selecting the TV screen must enter the seated XR viewing height');
  await frame(xrFrame => {
    const source = session.inputSources.find(input => input.handedness === 'left');
    session.dispatchEvent(new XRInputSourceEvent('select', { frame: xrFrame, inputSource: source }));
  });
  await update();
  assert.equal(rig.position.y, 0, 'a second select while seated must stand the XR rig back up');
  scene.remove(tv);
  tvScreen = null;
  movement.end();
  movement.start(session);
  await update(); // restore the canonical spawn pose before the teleport checks

  setButton(right, 0, true);
  await update(); // actual IWER button edge emits session select
  setButton(right, 0, false);
  await update();
  assert.ok(rig.position.distanceTo(spawn) > 10, 'right tracked-pointer select must teleport along -local Z after release');

  const yawBefore = rig.rotation.y;
  right.axes[2] = 1;
  await update();
  assert.ok(Math.abs(rig.rotation.y - (yawBefore - Math.PI / 6)) < 1e-5,
    'right thumbstick +1 must snap right by 30 degrees');
  const yawAfterSnap = rig.rotation.y;
  await update();
  assert.equal(rig.rotation.y, yawAfterSnap, 'held stick must not repeat snap turn');
  right.axes[2] = 0;
  await update();

  // A select on a transient input source must run the transient-pointer path.
  const beforeTransient = rig.position.clone();
  const transient = Object.create(left);
  Object.defineProperty(transient, 'targetRayMode', { value: 'transient-pointer' });
  Object.defineProperty(transient, 'targetRaySpace', { value: session.inputSources.find(source => source.handedness === 'left').targetRaySpace });
  await frame(xrFrame => {
    session.dispatchEvent(new XRInputSourceEvent('select', {
      frame: xrFrame, inputSource: transient,
    }));
  });
  setButton(left, 0, false);
  await update();
  assert.ok(rig.position.distanceTo(beforeTransient) > 10, 'transient-pointer pinch select must teleport after release');

  // Put an obstacle at the measured teleport landing, restart movement, then
  // prove the same known landing is rejected by the furniture-aware nav mesh.
  const landing = { x: rig.position.x, y: rig.position.z };
  furniture = [{ x: landing.x, y: landing.y, w: 180, d: 180, h: 80, category: 'table', angle: 0 }];
  setButton(right, 0, false);
  await update(); // release the previous button edge before restarting
  movement.end();
  movement.start(session);
  setRay(right, [0.9, 1.3, 0]);
  await update();
  const beforeBlockedSelect = rig.position.clone();
  setButton(right, 0, true);
  await update();
  setButton(right, 0, false);
  await update();
  assert.ok(rig.position.distanceTo(beforeBlockedSelect) < 1,
    'teleport landing occupied by furniture must be blocked after restart and release');
  movement.end();
  assert.equal(rig.position.length(), 0, 'ending XR movement must reset the seated/teleported rig position');
  assert.deepEqual([rig.rotation.x, rig.rotation.y, rig.rotation.z], [0, 0, 0],
    'ending XR movement must reset the rig orientation');
  assert.deepEqual(scene.children, [rig],
    'ending XR movement must remove its teleport marker and arc from the scene');
  assert.equal(scene.children.includes(tv), false, 'test TV geometry must be removed before session end');
  await session.end();
  device.uninstallRuntime();
});
