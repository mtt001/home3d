// Local cabinet lighting only. The scanned appliance and room lights are untouched.
import { smooth } from './life_story.js';
export const stocked = new URLSearchParams(globalThis.location?.search).get('lifeCold') !== 'off';

export function coldShelf(T, base, back, shelves) {
  const inside = new T.Group();
  inside.name = 'life-cold-shelf';
  base.add(inside);
  const colors = [],
    matrix = new T.Matrix4(),
    q = new T.Quaternion();
  const pos = new T.Vector3(),
    size = new T.Vector3(),
    axis = new T.Vector3(0, 0, 1);
  function batch(geometry, name, capacity) {
    const m = new T.InstancedMesh(geometry, new T.MeshStandardMaterial(), capacity);
    m.name = name;
    inside.add(m);
    m.count = 0;
    colors.push(m.material.color);
    const color = new T.Color();
    return (ink, x, y, z, w, h, d, angle = 0) => {
      matrix.compose(pos.set(x, y, z), q.setFromAxisAngle(axis, angle), size.set(w, h, d));
      m.setMatrixAt(m.count, matrix);
      m.setColorAt(m.count++, color.setHex(ink));
    };
  }
  const box = batch(new T.BoxGeometry(), 'life-cold-trim', 16);
  const fruit = batch(new T.SphereGeometry(1, 12, 8), 'life-cold-produce', 32);
  const jar = batch(new T.CylinderGeometry(1, 1, 1, 16), 'life-cold-jars', 20);
  // The front edge of the compartment is z = -34. Keep the picking
  // lane clear all the way up from the milk shelf to the next shelf.
  for (const y of [135, 161]) box(0xecffff, 24, y, -38, 25, 0.8, 2);
  for (const [x, ink, h] of [
    [15, 0xfeb229, 13],
    [23, 0xd34250, 7],
    [31, 0x68aa53, 9],
  ]) {
    const y = 136.5 + h;
    jar(ink, x, y - h / 2, -38.6, 3.28, h, 3.28);
    jar(0xfff5d9, x, y - h * 0.53, -38.6, 3.32, 4.3, 3.32);
    jar(ink, x, y + 0.32, -38.6, 2.56, 0.75, 2.56);
    jar(0x23718a, x, y + 1.18, -38.6, 2.84, 1.1, 2.84);
    fruit(ink, x, y - h * 0.53, -35.29, 1.2, 1.22, 0.14);
    fruit(0x337741, x + 0.4, y - h * 0.53 + 1.29, -35.23, 0.64, 0.31, 0.14, 0.56);
  }
  box(0x99ccce, 24, 86, -38.5, 26, 1, 8);
  for (let i = 0; i < 4; i++) {
    const x = 14.4 + 6.36 * i;
    fruit(i < 2 ? 0xea4226 : 0xffac23, x, 89.6, -38.5, 3.12, 3.1, 3.1);
    fruit(0x478532, x + 0.67, 92.72, -38.5, 1.35, 0.58, 0.66, 0.42);
  }
  box(0xd9edf2, 24, 87.7, -34.38, 26, 2.5, 0.48);
  box(0x659da8, 24, 89.2, -34.38, 26, 0.45, 0.48);
  // Bake the falloff of each shelf strip once into the prop's own rear panel.
  const wall = back.material;
  const pixels = new Uint8Array(29 * 84 * 4);
  for (let row = 0; row < 84; row++) {
    const y = 85.5 + row;
    const above = y < 99 ? 99 : y < 136 ? 136 : y < 162 ? 162 : 169;
    for (let col = 0; col < 29; col++) {
      const edge = 1 - 0.69 * ((col - 14) / 14) ** 2;
      const glow = 0.11 + 0.86 * Math.exp((y - above) / 14);
      const i = 4 * (row * 29 + col);
      pixels.fill(Math.round(255 * glow * edge), i, i + 3);
      pixels[i + 3] = 255;
    }
  }
  const map = new T.DataTexture(pixels, 29, 84);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  wall.emissiveMap = map;
  const light = new T.Color(0xb5e1ea);
  // The bottle hangs beside the cabinet group, not inside it.
  const milk = (base.parent ?? base).getObjectByName('life-milk-body');
  const center = new T.Vector3();
  let previous;
  return (open) => {
    const level = smooth((open - 0.03) / 0.51);
    inside.visible = open > 0;
    // The bottle loses the cabinet reflection as it clears the door.
    center.copy(milk.position).applyQuaternion(milk.parent.quaternion).add(milk.parent.position).sub(base.position);
    const reflected = smooth((-center.z - 30) / 8) * smooth((center.x - 9) / 8);
    milk.children[0].material.emissive.copy(light).multiplyScalar(0.32 * level * reflected);
    if (previous === level) return;
    previous = level;
    wall.emissive.copy(light).multiplyScalar(0.64 * level);
    for (const shelf of shelves) shelf.material.emissive.copy(light).multiplyScalar(0.28 * level);
    for (const color of colors) color.setScalar(1 + level * 2.4);
  };
}
