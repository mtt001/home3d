// Offline orthographic review frames from actual skinned triangles. Pipe
// RGB24 to ffmpeg at 15 fps for quarter speed. No browser or GPU required.
import { naturalness } from './motion_natural.mjs';
import { load } from './motion_fixture.mjs';
import { readFileSync, writeSync } from 'node:fs';
import { makeDogRig } from '../docs/dog_rig.js';
const { THREE: T } = await load();
const width = 480,
  height = 480,
  pixels = Buffer.alloc(width * height * 3),
  depth = new Float32Array(width * height);
const v = new T.Vector3(),
  world = new T.Vector3(),
  color = new T.Color();
function triangle(a, b, c, rgb) {
  const ux = b.x - a.x,
    uy = b.y - a.y,
    vx = c.x - a.x,
    vy = c.y - a.y;
  const det = ux * vy - uy * vx;
  if (Math.abs(det) < 0.01) return;
  const minX = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))),
    maxX = Math.min(width - 1, Math.floor(Math.max(a.x, b.x, c.x)));
  const minY = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))),
    maxY = Math.min(height - 1, Math.floor(Math.max(a.y, b.y, c.y)));
  const nx = uy * (c.z - a.z) - (b.z - a.z) * vy,
    ny = (b.z - a.z) * vx - ux * (c.z - a.z);
  const shade =
    0.64 +
    0.36 * Math.max(0, (Math.sign(det) * (-0.38 * nx - 0.65 * ny + 0.65 * det)) / Math.hypot(nx, ny, det));
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const u = ((x - a.x) * vy - (y - a.y) * vx) / det,
        w = ((y - a.y) * ux - (x - a.x) * uy) / det;
      if (u < 0 || w < 0 || u + w > 1) continue;
      const z = a.z + (b.z - a.z) * u + (c.z - a.z) * w,
        i = y * width + x;
      if (z <= depth[i]) continue;
      depth[i] = z;
      pixels[3 * i] = rgb.r * 255 * shade;
      pixels[3 * i + 1] = rgb.g * 255 * shade;
      pixels[3 * i + 2] = rgb.b * 255 * shade;
    }
}
const cache = new WeakMap();
// Compact raster titles keep previews self-contained even with a minimal ffmpeg.
const glyphs = {
  A: '25755',
  B: '65656',
  C: '34443',
  D: '65556',
  E: '74647',
  F: '74644',
  G: '34553',
  H: '55755',
  I: '72227',
  J: '11152',
  K: '55655',
  L: '44447',
  M: '57755',
  N: '57775',
  O: '25552',
  P: '65644',
  R: '65655',
  S: '34216',
  T: '72222',
  U: '55557',
  V: '55552',
  W: '55775',
  Y: '55222',
  1: '26227',
  2: '61247',
  4: '55711',
  X: '55255',
  '/': '11244',
};
function label(text, x, y) {
  for (const letter of text) {
    const glyph = glyphs[letter] || '00000';
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 3; c++)
        if (glyph[r] & (4 >> c)) {
          for (let j = 0; j < 3; j++)
            for (let k = 0; k < 3; k++) {
              const i = ((y + r * 3 + j) * width + x + 3 * c + k) * 3;
              pixels[i] = 32;
              pixels[i + 1] = 61;
              pixels[i + 2] = 83;
            }
        }
    x += 13;
  }
}
function draw(name, root) {
  const owner = !name.startsWith('狗'),
    scale = owner ? 2.24 : 4.65;
  const angle = name === 'pet' ? 2.15 : owner ? -2.15 : 0.25;
  const cs = Math.cos(angle),
    sn = Math.sin(angle);
  root.getWorldPosition(world);
  depth.fill(-Infinity);
  for (let i = 0; i < width * height; i++) {
    const y = Math.floor(i / width),
      x = i % width;
    const floor = y >= 432,
      shadow = floor ? Math.max(0, 1 - Math.hypot((x - 240) / 170, (y - 432) / 14)) * 35 : 0;
    pixels[i * 3] = (floor ? 209 : 241) - shadow;
    pixels[i * 3 + 1] = (floor ? 217 : 244) - shadow;
    pixels[i * 3 + 2] = (floor ? 221 : 246) - shadow;
  }
  root.traverseVisible((mesh) => {
    if (
      !mesh.isMesh ||
      !mesh.layers.isEnabled(0) ||
      Array.isArray(mesh.material) ||
      mesh.material.opacity < 0.25
    )
      return;
    const { position, color: colors } = mesh.geometry.attributes,
      idx = mesh.geometry.index;
    if (!position) return;
    if (!cache.has(mesh))
      cache.set(
        mesh,
        Array.from({ length: position.count }, () => new T.Vector3()),
      );
    const points = cache.get(mesh);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      if (mesh.isSkinnedMesh) mesh.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld).sub(world);
      points[i].set(240 + (cs * v.x + sn * v.z) * scale, 432 - v.y * scale, (cs * v.z - sn * v.x) * scale);
    }
    for (let j = 0; j < (idx?.count ?? position.count); j += 3) {
      const a = idx ? idx.getX(j) : j,
        b = idx ? idx.getX(j + 1) : j + 1,
        c = idx ? idx.getX(j + 2) : j + 2;
      if (colors && mesh.material.vertexColors) color.fromBufferAttribute(colors, a);
      else color.copy(mesh.material.color);
      triangle(points[a], points[b], points[c], color.convertLinearToSRGB());
    }
  });
  label(process.argv[2] === 'before' ? 'BEFORE' : 'AFTER', 20, 20);
  label(
    name === 'owner60'
      ? 'WALK'
      : name === 'owner36'
        ? 'BRISK'
        : name === 'pet'
          ? 'REACH'
          : name === 'seat'
            ? 'SIT AND RISE'
            : name.endsWith('16')
              ? 'SPRINT'
              : 'TROT',
    185,
    20,
  );
  label('1/4X', 400, 20);
  for (let n = 0; n < pixels.length; ) n += writeSync(1, pixels, n, pixels.length - n);
}
await naturalness(draw);
const { avatar } = await load();
const scene = new T.Group();
scene.add(avatar.root);
const dog = makeDogRig(
  T,
  JSON.parse(readFileSync(new URL('../docs/model.json', import.meta.url))).furniture.find(
    (f) => f.id === '狗-1',
  ),
);
scene.add(dog.root);
const chair = new T.Group();
scene.add(chair);
function support(x, y, z, w, h, d) {
  const part = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: 0x567b84 }));
  part.position.set(x, y, z);
  chair.add(part);
}
support(0, 43, 24, 54, 6, 48);
support(0, 67, 47, 54, 52, 5);
for (const x of [-23, 23]) for (const z of [4, 43]) support(x, 20, z, 4, 40, 4);
for (const name of ['seat', 'pet']) {
  chair.visible = name === 'seat';
  dog.root.visible = name === 'pet';
  for (let i = -100; i < 132; i++) {
    const bend = Math.max(0, Math.min(1, i / 36, (132 - i) / 36));
    const w = bend * bend * (3 - 2 * bend);
    dog.update(1 / 60, { x: 24, y: -56, heading: Math.PI / 2, state: 'sit', playMood: 'pet' });
    const target = dog.root.getObjectByName('head').getWorldPosition(new T.Vector3());
    target.y += 11;
    target.x += 4 * Math.sin(i * 0.15);
    avatar.update({
      visible: true,
      x: 0,
      z: 0,
      yaw: 0,
      walking: false,
      dt: 1 / 60,
      seated: name === 'seat' && i >= 0 && i < 78,
      seatOffset: 6,
      play: name === 'pet' && w ? { phase: 'pet', age: i / 60, bend: w, weight: w, target } : null,
    });
    scene.updateMatrixWorld(true);
    if (i >= 0) draw(name, scene);
  }
}
