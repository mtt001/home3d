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

// Each bite takes a little from the edge of the last scoop. Use the same
// profile for the tip height and the rice surface, even after a time jump.
const scoops = [[0, 0], [1.46, 0.42], [-0.46, 1.5], [-0.95, -1.28], [1.25, -1.12]];
const dents = new URLSearchParams(globalThis.location?.search).get('lifeScoops') !== 'off';

export function riceScoops(T, rice, centre) {
  if (!dents || !rice.material?.map || rice.geometry?.type !== 'PlaneGeometry') return null;
  const geo = rice.geometry, pos = geo.attributes.position;
  function depth(x, z, count) {
    let sum = 0, nearest = Infinity;
    for (let i = 0; i < count; i++) {
      const dx = (x - scoops[i][0]) / 2.42, dz = (z - scoops[i][1]) / 2.05;
      const distance2 = dx * dx + dz * dz;
      nearest = Math.min(nearest, distance2);
      const falloff = Math.max(0, 1 - distance2);
      sum += falloff * falloff;
    }
    // Displaced grains gather along the outside lip of the combined cuts.
    // Leave the grain colours untouched. Light falls across the new normals.
    const edge = Math.max(0, 1 - ((Math.sqrt(nearest) - 0.96) / 0.34) ** 2);
    const taper = Math.max(0, Math.min(1, (5 - Math.hypot(x + centre.x, z + centre.z)) / 0.7));
    return 1.88 * (1 - Math.exp(-0.8 * sum)) - 0.32 * edge * edge * taper;
  }
  // Cache only affected vertices. Interpolate absolute depths so repeated
  // updates, paused playback and reverse seeks cannot accumulate drift.
  const patch = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) - centre.x, z = pos.getZ(i) - centre.z;
    if (Math.hypot(pos.getX(i), pos.getZ(i)) >= 5) continue;
    const levels = Array.from({ length: scoops.length + 1 }, (_, n) => depth(x, z, n));
    patch.push({ i, y: pos.getY(i), levels });
  }
  const normal = geo.attributes.normal;
  const uncut = normal.clone();
  const slope = new T.Vector3(), base = new T.Vector3();
  let previous = 0;
  function dig(portion) {
    const amount = Math.max(0, Math.min(scoops.length, portion));
    if (amount === previous) return;
    previous = amount;
    const n = Math.min(Math.floor(amount), scoops.length - 1);
    for (const { i, y, levels } of patch) {
      const d = levels[n] + (levels[n + 1] - levels[n]) * (amount - n);
      pos.setY(i, y - d);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    // Diffuse the steep inner wall like a loose pile of grains. Keep the
    // silhouette and UVs intact, including at a low camera angle.
    if (amount > 0) for (const { i } of patch) {
      base.fromBufferAttribute(uncut, i);
      slope.fromBufferAttribute(normal, i).lerp(base, 0.40).normalize();
      normal.setXYZ(i, slope.x, slope.y, slope.z);
    }
  }
  function aim(index, shift) {
    const n = Math.min(index, scoops.length);
    const [x, z] = scoops[n] ?? scoops[0];
    shift.set(x, -depth(x, z, n), z);
  }
  return { dig, aim };
}
