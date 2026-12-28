import { walkTrail } from './life_trail.js';
import { deskWave } from './life_desk_pause.js';
import { notes, pitch, walkNote } from './life_note.js';
import { deskMouse } from './life_mouse.js';
import { extendedLife, smooth, pulse } from './life_story.js';
export const typing = extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeTyping') !== 'off';

export function keyboard(T, base, root, head, box) {
  const board = new T.Group();
  board.name = 'life-keyboard';
  base.add(board);
  board.position.set(0, 76.4, -45);
  box(board, 0x263544, 0, 0.5, 0, 30, 1, 11);
  const keys = new T.InstancedMesh(new T.BoxGeometry(1.77, 0.59, 1.69), new T.MeshStandardMaterial(), 70);
  board.add(keys);
  const matrix = new T.Matrix4(), color = new T.Color();
  for (let i = 0; i < 70; i++) {
    keys.setMatrixAt(i, matrix.makeTranslation((i % 14 - 6.5) * 2.05, 1.29, (Math.floor(i / 14) - 2) * 2));
    keys.setColorAt(i, color.setHex(i === 0 || i === 41 ? 0xd97b43 : i < 14 || i >= 56 ? 0x688295 : 0xe5e9dd));
  }
  // A compact staggered phrase, with a pause to reread the screen.
  const strokes = [[0, 0], [0.33, 1], [0.65, 2], [0.97, 1], [1.32, 3], [1.69, 0],
    [2.18, 1], [2.51, 2], [2.83, 0], [3.12, 3], [3.49, 1], [3.85, 0]];
  const accent = new T.Color(0xff9e4d);
  const caps = [46, 51, 31, 38];
  const previous = [-1, -1, -1, -1];
  const press = [0, 0, 0, 0];
  const eye = new T.Vector3(), aim = new T.Vector3();
  // A private, procedural document. Each key bottom advances one glyph.
  const page = new T.Group();
  base.add(page);
  page.name = 'life-typing-page';
  const glyphs = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 100);
  page.add(glyphs);
  let count = 0;
  function line(x, y, w, h, ink) {
    glyphs.setMatrixAt(count, matrix.makeScale(w, h, 0.04).setPosition(25 - x - w / 2, y, 0));
    glyphs.setColorAt(count++, color.setHex(ink));
  }
  if (!notes) {
    line(0, 13, 15, 1.55, 0x7ad7cf);
    line(0, 10, 49, 0.18, 0x7296af);
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 6 - row % 3; i++) {
        line(i * 8, 6.7 - row * 3, 4 + (i + row) % 4, 0.87, row === 3 ? 0xe8b27a : 0xd0e3e7);
      }
    }
  }
  const note = notes && walkNote(T, page);
  const trail = notes ? walkTrail(T, page) : null;
  const fixed = count;
  for (let i = 0; i < strokes.length; i++) line(pitch * i, notes ? -14 : -10,
    notes ? 3.45 : 1.28, notes ? 0.19 : 1.32, notes ? 0x78b2bb : 0xd0e3e7);
  const cursor = box(page, 0xffbe71, 25, -10, 0, 0.32, 2, 0.05);
  const mouse = deskMouse(T, base, page, box);
  const wave = deskWave(T, root, head);
  const hand = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2);
  let fading = false;
  const frame = { hands: [new T.Quaternion(), new T.Quaternion()], brace: 1 };
  const axis = new T.Vector3(), q = new T.Quaternion();
  frame.anchor = (pose, x, z, yaw) => {
    if (Number.isFinite(x) && Number.isFinite(z)) {
      root.worldToLocal(base.position.set(x, 0, z));
      base.rotation.y = Number.isFinite(yaw) ? -yaw - root.rotation.y : 0;
    }
    base.scale.setScalar(1);
    if (pose.weight < 1 || fading) {
      base.traverse(part => {
        if (!part.material) return;
        part.material.transparent = pose.weight < 1;
        part.material.opacity = pose.weight;
      });
      fading = pose.weight < 1;
    }
  };
  frame.tap = (arms, side, i, weight) => {
    arms.grip(side, weight * (0.19 - i * frame.wave * 0.16));
    axis.set(1, 0, 0).applyQuaternion(frame.hands[i]);
    for (let j = 0; j < 2; j++) {
      const finger = arms.sides[side].fingers[j]?.[0];
      const bend = (j ? 0.09 : 0.33) * press[2 * j + i] + (i && !j && mouse ? mouse.bend : 0);
      if (finger) arms.turn(finger, q.setFromAxisAngle(axis, -bend * weight));
    }
  };
  return (pose, points, arms) => {
    const t = pose.t;
    const beat = (t + 5) % 6;
    const panel = pose.seat?.panel;
    page.visible = !!panel;
    if (page.visible) {
      page.position.set(panel.x, panel.y, panel.z).applyQuaternion(q.setFromAxisAngle(axis.set(0, 1, 0), pose.yaw));
      page.rotation.y = pose.yaw - panel.angle;
      let typed = 0;
      while (typed < strokes.length && beat >= strokes[typed][0] + 0.12) typed++;
      if (note) {
        trail?.(pose.trailTime ?? t);
        if (t < 1) typed = 0;
        // Keep the previous line until the first replacement key bottoms.
        if (t >= 7 && !typed) {
          typed = strokes.length;
          note(t - 0.13, typed);
        } else note(t, typed);
      }
      glyphs.count = fixed + typed;
      cursor.position.x = 25 - pitch * typed;
      cursor.visible = beat < 4.2 || beat % 0.9 < 0.54;
    }
    press.fill(0);
    for (const [start, key] of strokes) {
      if (beat >= start && beat <= start + 0.3) press[key] = pulse(beat, start, start + 0.3, 0.12);
    }
    let dirty = false;
    for (let j = 0; j < caps.length; j++) {
      const index = caps[j];
      const travel = smooth((press[j] - (j < 2 ? 0.81 : 0.48)) / (j < 2 ? 0.19 : 0.52));
      if (travel === previous[j]) continue;
      previous[j] = travel;
      dirty = true;
      keys.setMatrixAt(index, matrix.makeTranslation((index % 14 - 6.5) * 2.05, 1.29 - 0.25 * travel, j < 2 ? 2 : 0));
      keys.setColorAt(index, color.setHex(0xe5e9dd).lerp(accent, travel));
    }
    if (dirty) keys.instanceMatrix.needsUpdate = keys.instanceColor.needsUpdate = true;
    if (head) {
      const glance = pulse(beat, 0.15, 3.86, 0.83);
      head.localToWorld(eye.set(0, 0.175, 0.256));
      aim.set(-8, 114 - root.position.y, -81);
      if (panel) aim.set(page.position.x, page.position.y - root.position.y, page.position.z);
      root.localToWorld(aim.lerp(axis.set(0, 78 - root.position.y, -45), glance));
      aim.sub(eye).normalize();
      axis.set(0, -0.29 * glance, 1).transformDirection(head.matrixWorld);
      arms.turn(head, q.setFromUnitVectors(axis, aim), pose.weight * smooth(t / 0.95));
    }
    for (let i = 0; i < 2; i++) {
      frame.hands[i].copy(root.quaternion).multiply(hand);
      points[i] = [i ? 7.8 : -7.8, 31, 83.92];
    }
    mouse?.update(t, beat, points[1], panel, pose.yaw);
    if (mouse?.bend) frame.hands[1].multiply(q.setFromAxisAngle(axis.set(1, 0, 0), -0.10 * Math.min(1, mouse.bend / .17)));
    frame.wave = 0;
    if (pose.pause) wave(pose, points, frame, arms);
    return frame;
  };
}
