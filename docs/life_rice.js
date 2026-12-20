// A single opaque grain pattern on the dinner surface. Keep all lighting
// variation in bowl space so it stays still under the moving chopsticks.
const enabled = new URLSearchParams(globalThis.location?.search).get('lifeRice') !== 'off';
const size = 256;

function grains(T) {
  const pixels = new Uint8Array(size * size * 4);
  let seed = 631;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 182;
    pixels[i + 1] = 157;
    pixels[i + 2] = 126;
    pixels[i + 3] = 255;
  }
  // Two overlapping passes of short, rounded grains. A darker edge gives
  // the neighbouring grains contact shadows without a second texture.
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y <= size; y += 7) for (let x = 0; x <= size; x += 8) {
      const cx = x + 7 * random() - 3.5, cy = y + 7 * random() - 3.5;
      const angle = Math.PI * random(), c = Math.cos(angle), s = Math.sin(angle);
      const length = 5.1 + 1.8 * random(), width = 2.5 + 0.9 * random();
      const tint = random() * 18;
      for (let j = Math.max(0, Math.floor(cy - 8)); j <= cy + 8 && j < size; j++) {
        for (let i = Math.max(0, Math.floor(cx - 8)); i <= cx + 8 && i < size; i++) {
          const dx = i - cx, dy = j - cy;
          const u = (dx * c + dy * s) / length, v = (dy * c - dx * s) / width;
          const r = u * u + v * v;
          if (r > 1.35) continue;
          const k = (j * size + i) * 4;
          const shade = 168 + 80 * Math.sqrt(Math.max(0, 1 - r)) + tint - 3 * dy;
          const alpha = Math.min(1, (1.35 - r) * 2.2);
          for (let ch = 0; ch < 3; ch++) {
            pixels[k + ch] += (Math.min(255, shade - ch * (7 + 5 * r)) - pixels[k + ch]) * alpha;
          }
        }
      }
    }
  }
  const map = new T.DataTexture(pixels, size, size);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function steamedRice(T, bowl, mesh) {
  if (!enabled || !T.DataTexture || !T.PlaneGeometry) return null;
  // Map a square grid onto the bowl, then use planar UVs to keep the grain
  // size uniform at the edge. Leave the centre at the original pickup height.
  const geo = new T.PlaneGeometry(2, 2, 18, 18);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const a = position.getX(i), b = position.getY(i);
    const x = a * Math.sqrt(1 - b * b / 2), z = -b * Math.sqrt(1 - a * a / 2);
    const r2 = x * x + z * z;
    const height = 0.15 - 0.32 * r2 ** 3 + 0.14 * Math.sin(9 * x) * Math.sin(11 * z) * (1 - r2);
    position.setXYZ(i, x * 7.34, height, z * 7.34);
    uv.setXY(i, (1 + x) / 2, (1 - z) / 2);
  }
  geo.computeVertexNormals();
  const rice = mesh(bowl, geo, 0xffffff, 0, 4.2, 0);
  rice.material.map = grains(T);
  rice.material.roughness = 0.88;
  return rice;
}
