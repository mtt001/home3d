import { notes, pitch } from './life_note.js';
import { smooth, pulse } from './life_story.js';

const enabled = new URLSearchParams(globalThis.location?.search).get('lifeMouse') !== 'off';

// A small desk extension supports the mouse beyond the diagonal keyboard.
// All coordinates are relative to the existing seated workstation.
export function deskMouse(T, base, page, box) {
  if (!enabled) return null;
  const support = new T.Group();
  base.add(support);
  const pad = box(support, 0x253943, 22.5, 76.58, -42, 14, 1.06, 21);
  pad.name = 'life-mouse-pad';
  box(support, 0x477574, 22.5, 77.16, -42, 13.6, 0.12, 20.6);
  // Clamp at the front lip of the 4C desk. The lower jaw stays
  // under the 3 cm top and stops short of the recessed apron.
  const clamp = new T.Group();
  support.add(clamp);
  clamp.name = 'life-mouse-clamp';
  const steel = 0x354454;
  box(clamp, steel, 0, 73.8, -0.94, 5, 4.5, 1.7);
  box(clamp, steel, 0, 72.35, -0.02, 5, 1.2, 3.5);
  box(clamp, steel, 0, 75.47, -5.5, 4.8, 1.14, 9.4);
  const mouse = new T.Group();
  mouse.name = 'life-mouse';
  support.add(mouse);
  const shell = new T.Mesh(new T.SphereGeometry(1, 20, 14), new T.MeshStandardMaterial({ color: 0xc7d7d8 }));
  shell.scale.set(3.4, 1.7, 5.4);
  shell.position.set(0, 1.69, 0.8);
  // Leave clearance for the lowered switches across the nose.
  const vertices = shell.geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getZ(i) < -0.28) vertices.setY(i, Math.min(vertices.getY(i), 0.28));
  }
  shell.geometry.computeVertexNormals();
  mouse.add(shell);
  const button = box(mouse, 0x9fb8bc, -1.52, 2.45, -2.9, 2.9, 0.46, 4.1);
  button.name = 'life-mouse-button';
  box(mouse, 0x9fb8bc, 1.52, 2.45, -2.9, 2.9, 0.46, 4.1);
  box(mouse, 0x213742, 0, 2.72, -2.9, 0.45, 0.68, 1.62);

  const selection = new T.Mesh(new T.BoxGeometry(1, notes ? 5.7 : 2.6, 0.05), new T.MeshBasicMaterial({ color: 0x287497 }));
  selection.position.set(0, -10, 0.065);
  page.add(selection);
  selection.name = 'life-selection';
  const pointer = new T.Group();
  page.add(pointer);
  box(pointer, 0xffb448, 0, 0, 0, 0.39, 3, 0.05);
  for (const s of [-1, 1]) box(pointer, 0xffb448, 0, 1.5 * s, 0, 1.35, 0.29, 0.05);

  const up = new T.Vector3(0, 1, 0);
  const span = notes ? 12 * pitch + 0.4 : 22;
  const frame = { bend: 0 };
  frame.update = (time, beat, wrist, panel, yaw) => {
    support.visible = !!panel;
    if (!panel) {
      frame.bend = 0;
      return;
    }
    clamp.rotation.y = yaw - panel.angle;
    clamp.position.set(-49, 0, 15).applyAxisAngle(up, clamp.rotation.y);
    const active = time >= 4.9 && beat >= 3.98;
    const hold = active ? pulse(beat, 3.98, 5.98, 0.46) : 0;
    const click = active ? pulse(beat, 4.51, 5.47, 0.14) : 0;
    const drag = active ? smooth((beat - 4.69) / 0.56) : 0;
    // Start each pass where the previous drag ended. Never reset an
    // unattended mouse to its original position between phrases.
    const reverse = Math.floor((time + 1.1) / 6) % 2 === 0;
    const move = active ? (reverse ? 1 - drag : drag) : (Math.floor((time + 1) / 6) % 2);
    mouse.position.set(20.2 + 4.6 * move, 77.22, -41 - 0.65 * Math.sin(Math.PI * move));
    button.position.y = 2.45 - 0.18 * click;
    frame.bend = hold * (0.17 + 0.055 * click);
    wrist[0] += (mouse.position.x + 1.1 - wrist[0]) * hold;
    wrist[1] += (-mouse.position.z - 10 - wrist[1]) * hold;
    wrist[2] += 1.55 * hold + 4.4 * Math.sin(Math.PI * hold);
    selection.visible = active && drag > 0;
    selection.scale.x = span * drag;
    selection.position.x = 25.6 - span * (reverse ? 1 - drag / 2 : drag / 2);
    pointer.visible = active && hold > 0.95;
    pointer.position.set(25.6 - span * move, -10, -0.13);
  };
  return frame;
}
