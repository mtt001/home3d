// Wok-local centimetres. Both cut faces show during a toss. Build the rind,
// flesh and core into one mesh so the spatula still moves one piece at a time.
const enabled = new URLSearchParams(globalThis.location?.search).get('lifeVegetables') !== 'off';

function slice(T, skin, flesh, core) {
  const positions = [], colors = [];
  function triangle(a, b, c, color) {
    positions.push(...a, ...b, ...c);
    const { r, g, b: blue } = new T.Color(color);
    colors.push(r, g, blue, r, g, blue, r, g, blue);
  }
  function strip(a, b, c, d, color) {
    triangle(a, b, c, color);
    triangle(a, c, d, color);
  }
  // Coins close at the centre. A pepper is an open, lobed strip.
  const n = core ? 14 : 10;
  function section(i) {
    const t = (i / n - 0.5) * (core ? 2 * Math.PI : 3.8);
    const radius = core ? 2.35 : 2.65 + 0.28 * Math.cos(5 * t);
    const point = (r, y) => [r * Math.cos(t) - (core ? 0 : 0.85), y, r * Math.sin(t)];
    const inner = core ? 0.94 + (i % 2) * 0.34 : radius - 1.12;
    return [point(radius, -0.46), point(radius, 0.46), point(radius - 0.22, 0.65),
      point(inner, 0.65), point(inner, -0.65), point(radius - 0.22, -0.65)];
  }
  const palette = [skin, skin, flesh, flesh, flesh, skin];
  let a = section(0);
  if (!core) {
    strip(a[5], a[4], a[3], a[2], flesh);
    strip(a[0], a[5], a[2], a[1], skin);
  }
  for (let i = 1; i <= n; i++) {
    const b = section(i);
    for (let j = 0; j < 6; j++) {
      if (core && j === 3) continue;
      const k = (j + 1) % 6;
      strip(a[j], a[k], b[k], b[j], palette[j]);
    }
    if (core) {
      triangle(a[3], [0, 0.65, 0], b[3], core);
      triangle(b[4], [0, -0.65, 0], a[4], core);
    }
    a = b;
  }
  if (!core) {
    strip(a[2], a[3], a[4], a[5], flesh);
    strip(a[1], a[2], a[5], a[0], skin);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function wokSlices(T) {
  if (!enabled || !T.BufferGeometry || !T.Float32BufferAttribute || !T.Color) return null;
  return [
    slice(T, 0xe95513, 0xff8424, 0xffb536),
    slice(T, 0x287334, 0xbddf70, 0xffefb0),
    slice(T, 0xc92114, 0xff4932),
    slice(T, 0xf59b10, 0xffda49),
    slice(T, 0x408725, 0x96cc32),
  ];
}
