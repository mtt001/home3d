import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { makePose, movePose, YOGA } from './avatar_exercise.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('floor yoga keeps each loaded palm fixed until it lifts', { skip }, async () => {
  const { avatar, THREE, bone } = await load();
  const palms = ['palml', 'palmr'].map(bone);
  const pose = makePose(), move = YOGA.find(m => m.id === 'yoFloor');
  for (const fps of [60, 30, 10]) {
    const anchors = [null, null];
    let slide = 0;
    for (let k = 0; k <= move.seconds * fps; k++) {
      movePose(pose, move, k / fps);
      avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: 1 / fps, exercise: { pose } });
      for (let i = 0; i < 2; i++) {
        const p = palms[i].getWorldPosition(new THREE.Vector3()), h = pose.hands[i];
        if (h.floor > .999 && h.u <= 3.3 && p.y < 3) {
          anchors[i] ??= p.clone();
          slide = Math.max(slide, p.distanceTo(anchors[i]));
        } else anchors[i] = null;
      }
    }
    assert.ok(slide <= 1.5, `${fps} fps: ${slide.toFixed(2)} cm`);
  }
});
