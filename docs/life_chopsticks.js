// Centimetres along the original 24 cm shaft, with the eating end at -Z.
// The last column rounds the square grip into a circular eating tip.
const profile = [
  [-12, 0.17, 1], [-11.94, 0.2, 1], [-10, 0.205, 1],
  [-3, 0.26, 0.9], [2, 0.325, 0.57], [4, 0.325, 0.50],
  [4.12, 0.325, 0.50], [4.42, 0.325, 0.50], [4.55, 0.325, 0.50],
  [10.9, 0.325, 0.50], [11.1, 0.325, 0.50], [11.9, 0.325, 0.50], [12, 0.25, 0.5],
];
const enabled = new URLSearchParams(globalThis.location?.search).get('lifeChopsticks') !== 'off';

export function chopstickGeometry(T) {
  if (!enabled || !T.Float32BufferAttribute || !T.BufferGeometry) return null;
  const pos = [], colors = [], indices = [];
  const sides = 12;
  const wood = new T.Color(0xc78a50), amber = new T.Color(0xffcf79), lacquer = new T.Color(0x76261e);
  const rounded = (v, power) => Math.sign(v) * Math.abs(v) ** power;
  function ring([z, radius, power], color) {
    for (let i = 0; i < sides; i++) {
      const a = i * 2 * Math.PI / sides;
      pos.push(radius * rounded(Math.cos(a), power), radius * rounded(Math.sin(a), power), z);
      const grain = color === wood ? 0.86 + 0.14 * Math.sin(i * 8.4 + z * 0.12) : 1;
      colors.push(color.r * grain, color.g * grain, color.b * grain);
    }
  }
  // Duplicate rings at finish changes so the narrow bands retain crisp edges.
  for (let k = 1; k < profile.length; k++) {
    const z = profile[k - 1][0];
    const tint = z < 4 ? wood : [4, 4.42, 10.9].includes(z) ? amber : lacquer;
    const base = pos.length / 3;
    ring(profile[k - 1], tint);
    ring(profile[k], tint);
    for (let i = 0; i < sides; i++) {
      const a = base + i, b = base + (i + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const end = pos.length / 3 - sides;
  for (let i = 1; i < sides - 1; i++) indices.push(0, i + 1, i, end, end + i, end + i + 1);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
