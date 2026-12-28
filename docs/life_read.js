// The book is in centimetres, with +Z facing the reader. One clock drives
// the flexible leaf, the free wrist and the lap dog's delayed glance.
import { extendedLife, smooth } from './life_story.js';
export const pageTurns =
  extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeRead') !== 'off';

export function reading(t) {
  const beat = t % 10;
  return {
    lift: smooth((beat - 3) / 1.3) * smooth((9 - beat) / 1.3),
    turn: smooth((beat - 5) / 1.6),
    touch: smooth((beat - 4.35) / 0.65) * smooth((7.7 - beat) / 1.1),
    listen: smooth((beat - 5.18) / 0.64) * smooth((7.75 - beat) / 0.95),
  };
}

// Integrate a chain of equal-length strips. The outer edge trails the
// spine, then settles flat. Sample the actual rim for the IK constraint.
const strips = 16;

// Print both stationary pages and the leaf from one small local texture.
// Matching the print at the endpoints avoids a flash when the leaf rests.
function printPage(T) {
  const data = new Uint8Array(64 * 96 * 4);
  for (let y = 0; y < 96; y++)
    for (let x = 0; x < 64; x++) {
      const title = y > 75 && y < 85 && x > 7 && x < 56;
      const line = y > 9 && y < 70 && y % 6 < 2 && x > 7 && x < (y % 24 < 6 ? 43 : 56);
      const rgb = title ? 0xb85838 : line ? 0x495966 : 0xfff1d2;
      const offset = (64 * y + x) * 4;
      data[offset] = rgb >> 16;
      data[offset + 1] = (rgb >> 8) & 255;
      data[offset + 2] = rgb & 255;
      data[offset + 3] = 255;
    }
  const map = new T.DataTexture(data, 64, 96);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return new T.MeshStandardMaterial({ map, side: T.DoubleSide });
}
export function makeBook(T, left, box) {
  const book = new T.Group();
  left.add(book);
  const paper = printPage(T);
  for (const side of [-1, 1]) {
    box(book, 0x145064, side * 7.5, 0, 0, 15, 22, 1);
    box(book, 0xfff1d2, side * 7.35, 0, 0.7, 14.7, 21, 0.8);
    const print = new T.Mesh(new T.PlaneGeometry(14.6, 20.8), paper);
    print.position.set(side * 7.3, 0, 1.14);
    print.scale.x = side;
    book.add(print);
  }
  box(book, 0xde7043, 0, 0, -0.55, 2.5, 22, 0.5);
  box(book, 0xffbd54, -4, -10, 1.2, 1.3, 8, 0.12);
  const disc = (x, y, r, color) => {
    const mark = new T.Mesh(new T.CircleGeometry(r, 20), new T.MeshStandardMaterial({ color }));
    mark.rotation.y = Math.PI;
    mark.position.set(x, y, -0.56);
    book.add(mark);
  };
  disc(7.5, 0, 5.8, 0xffbd54);
  disc(7.5, -1.3, 2.2, 0x145064);
  for (const dx of [-3, -1, 1, 3]) disc(7.5 + dx, Math.abs(dx) === 1 ? 2.4 : 1, 0.93, 0x145064);
  const geo = new T.PlaneGeometry(1, 20.8, strips, 1);
  const leaf = new T.Mesh(geo, paper);
  leaf.name = 'life-leaf';
  leaf.frustumCulled = false;
  book.add(leaf);
  const rim = new T.Vector3(),
    goal = new T.Vector3(), offset = new T.Vector3();
  let last;
  const turnPage = ({ turn, touch, lift }, target) => {
    leaf.visible = turn > 0 && turn < 1;
    if (turn !== last) {
      let x = 0,
        z = 1.24;
      for (let j = 0; j <= strips; j++) {
        if (j) {
          const angle = Math.PI * turn + 0.52 * Math.sin(Math.PI * turn) * (1 - (2 * j - 1) / strips);
          x += (Math.cos(angle) * 14.6) / strips;
          z += (Math.sin(angle) * 14.6) / strips;
        }
        for (const i of [j, j + strips + 1]) {
          geo.attributes.position.setX(i, x);
          geo.attributes.position.setZ(i, z);
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
      rim.set(x, 8, z);
      last = turn;
    }
    goal.copy(rim);
    book.localToWorld(goal);
    turnPage.contact.copy(goal);
    // The wrist stays outside the leaf; the curled fingertips meet its corner.
    book.localToWorld(goal.copy(rim).add(offset.set(7,0,2+7*(1-touch))));
    target.lerp(goal, touch);
  };
  turnPage.contact = new T.Vector3();
  return turnPage;
}
