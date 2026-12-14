import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import RAPIER from '@dimforge/rapier3d-compat';
import { createNav } from '../../docs/fpv_nav.js';

await RAPIER.init();

function makeNav(walls) {
  return createNav({
    rooms: [{ name: 'fixture', points: [[-250, -250], [250, -250], [250, 250], [-250, 250]] }],
    walls: walls.map(([x0, y0, x1, y1]) => ({ x0, y0, x1, y1, t: 10 })),
    openings: []
  });
}

function makeRapier({ walls = [], step = false, autostep = true } = {}) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.1, 5).setTranslation(0, -0.1, 0), fixed);
  for (const [x0, x1] of walls) {
    world.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, 1.5, 0.05)
      .setTranslation((x0 + x1) / 2, 1.5, 0), fixed);
  }
  if (step) world.createCollider(RAPIER.ColliderDesc.cuboid(0.8, 0.1, 0.25).setTranslation(0, 0.1, 0), fixed);
  const characterBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.9, -2));
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(0.6, 0.3), characterBody);
  const controller = world.createCharacterController(0.01);
  controller.setUp({ x: 0, y: 1, z: 0 });
  controller.setSlideEnabled(true);
  if (autostep) controller.enableAutostep(0.3, 0.2, false);
  else controller.disableAutostep();
  world.step(); // Build the broad/narrow-phase query structures before the first controller query.
  return { world, capsule, characterBody, controller };
}

function rapierMove(scene, delta) {
  scene.controller.computeColliderMovement(scene.capsule, delta);
  const move = scene.controller.computedMovement();
  const start = scene.characterBody.translation();
  const end = { x: start.x + move.x, y: start.y + move.y, z: start.z + move.z };
  scene.characterBody.setNextKinematicTranslation(end);
  scene.characterBody.setTranslation(end, true);
  return { end, grounded: scene.controller.computedGrounded(), collisions: scene.controller.numComputedCollisions() };
}

const start = performance.now();
const wallNav = makeNav([[ -250, 0, 250, 0 ]]);
const wallOld = wallNav.move({ x: 0, y: -100 }, 0, 200);
const wallRapierScene = makeRapier({ walls: [[-2.5, 2.5]] });
const wallRapier = rapierMove(wallRapierScene, { x: 0, y: 0, z: 4 });

const doorWalls = [[-250, 0, -40, 0], [40, 0, 250, 0]];
const doorNav = makeNav(doorWalls);
const doorOld = doorNav.move({ x: 0, y: -100 }, 0, 200);
const doorScene = makeRapier({ walls: [[-2.5, -0.4], [0.4, 2.5]] });
const doorRapier = rapierMove(doorScene, { x: 0, y: 0, z: 4 });

const stepNav = makeNav([]);
const stepOld = stepNav.move({ x: 0, y: -100 }, 0, 200);
const stepBlockedScene = makeRapier({ step: true, autostep: false });
const stepBlocked = rapierMove(stepBlockedScene, { x: 0, y: 0, z: 4 });
const stepAutoScene = makeRapier({ step: true, autostep: true });
const stepAuto = rapierMove(stepAutoScene, { x: 0, y: 0, z: 4 });

const elapsedMs = performance.now() - start;
const results = {
  wall: {
    currentNav: { start: [0, -100], end: [wallOld.x, wallOld.y], crossed: wallOld.y > 0 },
    rapier: { start: [0, -2], end: [wallRapier.end.x, wallRapier.end.z], crossed: wallRapier.end.z > 0, collisions: wallRapier.collisions }
  },
  narrowDoor80cm: {
    currentNav: { end: [doorOld.x, doorOld.y], crossed: doorOld.y > 0 },
    rapier: { end: [doorRapier.end.x, doorRapier.end.z], crossed: doorRapier.end.z > 0, collisions: doorRapier.collisions }
  },
  step20cm: {
    currentNav2D: { end: [stepOld.x, stepOld.y], crossed: stepOld.y > 0, heightAware: false },
    rapierWithoutAutostep: { end: [stepBlocked.end.x, stepBlocked.end.y, stepBlocked.end.z], crossed: stepBlocked.end.z > 0, grounded: stepBlocked.grounded },
    rapierWithAutostep30cm: { end: [stepAuto.end.x, stepAuto.end.y, stepAuto.end.z], crossed: stepAuto.end.z > 0, grounded: stepAuto.grounded }
  },
  singleRunElapsedMs: Number(elapsedMs.toFixed(3)),
  note: '單次本機功能煙測總耗時；不是效能基準。'
};

assert.equal(results.wall.currentNav.crossed, false, 'currentNav should stop at the wall');
assert.equal(results.wall.rapier.crossed, false, 'Rapier should stop at the wall');
assert.equal(results.narrowDoor80cm.currentNav.crossed, true, 'currentNav should pass the clear door');
assert.equal(results.narrowDoor80cm.rapier.crossed, true, 'Rapier capsule should pass the 80 cm door');
assert.equal(results.step20cm.rapierWithoutAutostep.crossed, false, 'controller without autostep should stop');
assert.equal(results.step20cm.rapierWithAutostep30cm.crossed, true, 'controller should climb the 20 cm step');
console.log(JSON.stringify(results, null, 2));
wallRapierScene.controller.free(); wallRapierScene.world.free();
doorScene.controller.free(); doorScene.world.free();
stepBlockedScene.controller.free(); stepBlockedScene.world.free();
stepAutoScene.controller.free(); stepAutoScene.world.free();
