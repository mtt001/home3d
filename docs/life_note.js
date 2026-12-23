// Original 5 × 7 lettering. Each row is a five-bit mask. Merge adjacent
// pixels into a stroke and reveal prebuilt strokes without raster uploads.
import { smooth } from './life_story.js';
export const notes = new URLSearchParams(globalThis.location?.search).get('lifeNote') !== 'off';
const font = {
  M: [17,27,21,21,17,17,17], O: [14,17,17,17,17,17,14],
  R: [30,17,17,30,20,18,17], N: [17,25,25,21,19,19,17],
  I: [14,4,4,4,4,4,14], G: [14,17,16,23,17,17,14],
  W: [17,17,17,21,21,21,10], A: [14,17,17,31,17,17,17],
  L: [16,16,16,16,16,16,31], K: [17,18,20,24,20,18,17],
  E: [31,16,16,30,16,16,31], V: [17,17,17,17,17,10,4],
};
export const pitch = notes ? 4.1 : 1.8;

export function walkNote(T, page) {
  const matrix = new T.Matrix4(), color = new T.Color();
  const blocks = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 380);
  blocks.name = 'life-walk-note';
  page.add(blocks);
  let count = 0;
  const rect = (x, y, w, h, ink, z = -0.045) => {
    blocks.setMatrixAt(count, matrix.makeScale(w, h, 0.015).setPosition(-x, y, z));
    blocks.setColorAt(count++, color.setHex(ink));
  };
  // A panorama of overlapping ridges above the editable caption.
  const sky = new T.Mesh(new T.PlaneGeometry(54, 19), new T.MeshBasicMaterial({ side: T.DoubleSide }));
  sky.position.set(0, 5.5, 0.05);
  page.add(sky);
  const sun = new T.Mesh(new T.CircleGeometry(3.2, 32), new T.MeshBasicMaterial({ side: T.DoubleSide }));
  sun.position.set(15, 9, 0.015);
  page.add(sun);
  for (let i = 0; i < 72; i++) {
    const x = -26.625 + i * 0.75;
    const far = 6 + Math.max(0, 7 - Math.abs(x - 9) * 0.76, 4 - Math.abs(x + 4) * 0.47);
    const near = 3.9 + 1.7 * Math.sin(x * 0.17) + 0.045 * x;
    rect(x, far / 2 - 4, 0.76, far, 0x497383);
    rect(x, near / 2 - 4, 0.76, near, 0x163c46, -0.075);
  }
  for (const x of [-22, -19, 18, 20, 23]) {
    const h = x % 2 ? 4.8 : 7.3;
    rect(x, h / 2 - 2, 0.46, h, 0x102e39, -0.095);
    for (let j = 0; j < 6; j++) rect(x, h - 1 - j * 0.72, 0.62 + j * 0.53, 0.75, 0x102e39, -0.095);
  }
  const landscape = count;
  const words = ['MORNING WALK', 'EVENING WALK'];
  const dawn = new T.Color(0x75cdda), dusk = new T.Color(0xf19574);
  const light = new T.Color(0xffedab), sunset = new T.Color(0xffcd76);
  let previous = -1, ends;
  return (t, typed) => {
    const turn = Math.max(0, Math.floor((t - 1) / 6));
    // The words and the sky follow the Taipei clock; only the afternoon shows both (owner 12/24).
    const hour = new Date(Date.now() + 8 * 3600000).getUTCHours();
    const fixed = hour < 12 ? 0 : hour >= 18 ? 1 : null;
    const word = fixed ?? turn % 2;
    if (word !== previous) {
      previous = word;
      ends = [landscape];
      count = landscape;
      for (const [i, ch] of [...words[word]].entries()) {
        (font[ch] || []).forEach((row, y) => {
          for (let x = 0; x < 5;) {
            if (!(row & (16 >> x))) { x++; continue; }
            const start = x++;
            while (x < 5 && row & (16 >> x)) x++;
            rect(-25 + i * pitch + (start + x) * 0.32, -10 + (3 - y) * 0.62,
              (x - start) * 0.64, 0.63, 0xfff4d8);
          }
        });
        ends.push(count);
      }
      blocks.instanceMatrix.needsUpdate = blocks.instanceColor.needsUpdate = true;
    }
    blocks.count = ends[typed];
    const shift = smooth((t - 1 - turn * 6 - 1.95) / 1.25);
    const evening = fixed ?? (!turn ? 0 : word ? shift : 1 - shift);
    sky.material.color.copy(dawn).lerp(dusk, evening);
    sun.material.color.copy(light).lerp(sunset, evening);
    sun.position.y = 10.6 - 4.6 * evening;
  };
}
