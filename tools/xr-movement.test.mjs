#!/usr/bin/env node
// Small headless XR movement check. Dependencies live outside the repository:
// npm install --prefix /tmp/HOME3D-XR-IWER --ignore-scripts iwer@2.9.2 three@0.160.0
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const prefix = '/tmp/HOME3D-XR-IWER/node_modules';
const THREE = await import(pathToFileURL(`${prefix}/three/build/three.module.js`));
const { XRDevice, metaQuest3 } = await import(pathToFileURL(`${prefix}/iwer/lib/index.js`));
const movementPath = new URL('../docs/xr_move.js', import.meta.url);

test('XR movement: X1 teleport, snap turn, and furniture collision', {
  skip: !existsSync(movementPath),
}, async () => {
  const { createXRMovement } = await import(movementPath.href);
  assert.equal(typeof createXRMovement, 'function', 'docs/xr_move.js must export createXRMovement');

  // IWER host mode creates its real Quest Touch Plus profiles without needing a DOM.
  const device = new XRDevice(metaQuest3, { host: {} });
  const realSources = device.inputSources;
  const right = realSources.find(source => source.handedness === 'right');
  assert.ok(right, 'IWER must provide a right-hand XR controller');
  assert.ok(right.profiles.includes('meta-quest-touch-plus'), 'expected Quest Touch Plus profile');

  // Keep IWER's genuine XRInputSource/profile and adapt only the mutable gamepad
  // snapshot so each test frame is deterministic and independent of wall time.
  const controller = (buttons = [], axes = [0, 0, 0, 0]) => new Proxy(right, {
    get(target, key, receiver) {
      if (key !== 'gamepad') return Reflect.get(target, key, receiver);
      return {
        buttons: Array.from({ length: 7 }, (_, i) => ({
          pressed: Boolean(buttons[i]), value: buttons[i] ? 1 : 0,
        })),
        axes,
      };
    },
  });
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  rig.scale.setScalar(100);
  scene.add(rig);
  const camera = new THREE.PerspectiveCamera();
  rig.add(camera);
  const refSpace = {};
  const renderer = { xr: { getReferenceSpace: () => refSpace } };
  const M = {
    rooms: [{ points: [[0, 0], [1800, 0], [1800, 1200], [0, 1200]] }],
    walls: [], openings: [],
  };
  let furniture = [];
  let head = { x: 0, y: 1.6, z: 0 };
  const frameWith = (source = controller()) => ({
    session: { inputSources: [source] },
    getViewerPose: space => {
      assert.equal(space, refSpace);
      return { transform: { position: head, orientation: { x: 0, y: 0, z: 0, w: 1 } } };
    },
  });
  const movement = createXRMovement({
    THREE, renderer, scene, rig, camera, M, cx: 0, cy: 0,
    getFurniture: () => furniture, getDogBrain: () => null, walkDoors: null,
    getTVScreen: () => globalThis.__tvScreenMesh,
  });
  assert.deepEqual(Object.keys(movement).sort(), ['end', 'start', 'update']);
  movement.start({ inputSources: [right] });

  const beforeTeleport = rig.position.clone();
  movement.update(1 / 60, frameWith(controller([1, 0, 0, 0, 0, 0, 0])));
  assert.ok(rig.position.distanceTo(beforeTeleport) > 1,
    'right trigger press should teleport the rig');

  const beforeTurn = rig.rotation.y;
  movement.update(1 / 60, frameWith(controller([], [0, 0, 1, 0])));
  assert.notEqual(rig.rotation.y, beforeTurn, 'right thumbstick should turn the rig');

  // An obstacle placed at the current plan position must prevent walking through it.
  furniture = [{
    x: rig.position.x + 0, y: -rig.position.z + 0, w: 100, d: 100, h: 80,
    category: 'table', angle: 0,
  }];
  const beforeCollision = rig.position.clone();
  head = { x: 0, y: 1.6, z: -0.5 };
  movement.update(1 / 60, frameWith(controller([], [0, 0, 0, -1])));
  assert.ok(rig.position.distanceTo(beforeCollision) < 1,
    'movement must not pass through blocking furniture');
  movement.end();
  device.uninstallRuntime();
});
