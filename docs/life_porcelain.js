// A single turned shell. Radius, height in centimetres and glaze row from
// the underside to the interior. Preserve both the table and rack contacts.
const profile = [
  [0,-3.98,0], [3.18,-3.98,5], [3.29,-4.42,8], [3.37,-4.5,9],
  [3.87,-4.5,12], [3.98,-4.42,13], [4.1,-3.8,19], [4.65,-3.45,25],
  [5.7,-2.4,38], [6.5,-1,53], [7.35,1,74], [7.9,3,94],
  [8,4.3,107], [7.8,4.5,110], [7.4,4.5,113], [7.32,4.28,116],
  [7.2,3,120], [5.9,-0.6,122], [4.2,-2.7,124], [3.5,-3.32,125], [0,-3.32,127],
];
const enabled = new URLSearchParams(globalThis.location?.search).get('lifePorcelain') !== 'off';

function glaze(T) {
  const width = 512, height = 128;
  const pixels = new Uint8Array(width * height * 4).fill(255);
  const cobalt = [29, 70, 139], blue = [48, 113, 179], wash = [109, 167, 205];
  function paint(x, y, rgb) {
    const i = 4 * (y * width + ((x + width) % width));
    pixels[i] = rgb[0];
    pixels[i + 1] = rgb[1];
    pixels[i + 2] = rgb[2];
  }
  function stroke(cx, cy, angle, length, breadth, rgb) {
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let y = Math.floor(cy - length); y <= cy + length; y++) {
      for (let x = Math.floor(cx - length); x <= cx + length; x++) {
        const u = ((x - cx) * c + (y - cy) * s) / length;
        const v = ((y - cy) * c - (x - cx) * s) / breadth;
        if (u * u + v * v <= 1) paint(x, y, rgb);
      }
    }
  }
  // Four sprays around the bowl. Sweep the stem continuously over the seam.
  const stem = x => 58 + 10 * Math.sin(x * Math.PI / 64);
  for (let x = 0; x < width; x++) {
    for (const y of [15, 16, 20, 27, 28, 93, 96, 97, 98, 99, 108, 109, 115]) paint(x, y, cobalt);
    const h = Math.round(stem(x));
    for (let y = h - 1; y <= h + 1; y++) paint(x, y, blue);
  }
  for (let x = 0; x < width; x += 128) {
    for (const [dx, sign] of [[4,1], [28,-1], [76,1], [99,-1]]) {
      const y = stem(x + dx), a = sign * 0.73;
      stroke(x + dx + 11, y + sign * 10, a, 17, 6, sign > 0 ? blue : cobalt);
      stroke(x + dx + 8, y + sign * 7, a, 11, 1, wash);
    }
    for (let k = 0; k < 5; k++) {
      const a = 2 * Math.PI * k / 5 + 0.3;
      stroke(x + 58 + 10 * Math.cos(a), 66 + 10 * Math.sin(a), a, 9, 6, k % 2 ? blue : cobalt);
    }
    stroke(x + 58, 66, 0, 5, 5, [255,255,255]);
    stroke(x + 58, 66, 0, 3, 3, blue);
  }
  const map = new T.DataTexture(pixels, width, height);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function porcelainBowl(T, left, mesh) {
  if (!enabled || !T.DataTexture) return null;
  const geo = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 40);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (profile[i % profile.length][2] + 0.5) / 128);
  const bowl = mesh(left, geo, 0xfffcf3, 5, 0, 0);
  bowl.material.map = glaze(T);
  bowl.material.roughness = 0.29;
  return bowl;
}
