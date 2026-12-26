// Finishing touches on the sculpted dogs, loaded with their models (dog_rig.js).
export function dressPart(THREE, mesh, name, isSara) {
  furMaterial(THREE, mesh.material);
  if (name === 'tail') featherTail(THREE, mesh, isSara);
  if (name === 'head' && !isSara) deepenTan(mesh);
}

// 瑪吉's ears and eye patches are a clear tan in the photos; the sculpt has them almost cream. Only
// vertices that already carry some tan change, by how much they carry, so the white stays white.
function deepenTan(mesh) {
  const g = mesh.geometry, c = g.attributes.color;
  if (!c) return;
  const color = g.attributes.color = c.clone();
  for (let i = 0; i < c.count; i++) {
    const r = c.getX(i), gr = c.getY(i), b = c.getZ(i);
    if (r < .2 || gr >= r) continue;   // eyes, nose, mouth and white
    const t = Math.min(1, Math.max(0, (1 - b / r - .12) / .3));
    if (t) color.setXYZ(i, r * (1 - .08 * t), gr * (1 - .22 * t), b * (1 - .34 * t));
  }
}

// Their tails are full plumes (reference photos), not the smooth tube of the sculpt. Push the surface out
// along its normals, most in the middle and little at the root and tip, ragged like long hair. The same
// triangles; vertices split along a seam move together, so no crack opens.
function featherTail(THREE, mesh, isSara) {
  if (!mesh.geometry.attributes.normal) return;
  const g = mesh.geometry = mesh.geometry.clone(), p = g.attributes.position, n = g.attributes.normal;
  const key = i => `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`, normals = new Map();
  let long = 1, ahead = 1, high = 1;
  for (let i = 0; i < p.count; i++) {
    const k = key(i), sum = normals.get(k) || normals.set(k, new THREE.Vector3()).get(k);
    sum.x += n.getX(i); sum.y += n.getY(i); sum.z += n.getZ(i);
    long = Math.max(long, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)));
    ahead = Math.max(ahead, p.getX(i)); high = Math.max(high, p.getY(i));
  }
  // The plume curls forward over the back, so its end is the part furthest ahead.
  const end = new THREE.Vector3(); let ends = 0;
  for (let i = 0; i < p.count; i++) if (p.getX(i) > ahead - 1.2 && p.getY(i) > high * .35) {
    end.x += p.getX(i); end.y += p.getY(i); end.z += p.getZ(i); ends++;
  }
  end.divideScalar(ends || 1);
  const full = isSara ? 1.15 : 1.2, out = new Float32Array(p.count * 3);
  const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = Math.hypot(x, y, z) / long, d = normals.get(key(i)).normalize();
    const ragged = Math.sin(x * 2.3 + y * 1.3) * Math.sin(y * 2.1 - z * 1.9);
    // Full in the middle, then a long even taper to a wisp at the end.
    const far = Math.hypot(x - end.x, y - end.y, z - end.z), tip = 1 - ease(0, 7, far);
    const push = full * ease(.08, .42, s) * ease(3, 13, far) * (1 + .5 * ragged) - 1.3 * tip;
    out.set([x + d.x * push, y + d.y * push, z + d.z * push], 3 * i);
  }
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g.computeBoundingSphere();
}

// Strand fur (tools/blender/dog_coat.py): the sculpts carry cards whose texture coordinates fall in four
// tufts across the left of this atlas; the skin maps to the solid strip on the right. Drawn once, shared.
let atlas;
export function strandPixels(width = 320, height = 128) {
  const alpha = new Float32Array(width * height), shade = new Float32Array(width * height).fill(1);
  let seed = 9;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const tile = width / 5;
  for (let t = 0; t < 4; t++) for (let k = 0; k < 22; k++) {
    // Locks of hair: roots spread, ends drawn together and bent, none the same length.
    const from = tile * (.08 + .84 * random()), drift = tile * (.5 - from / tile) * .55 + tile * .5 * (random() - .5);
    const long = .35 + .65 * random(), start = height * .2 * random() * random();
    const thick = 2.2 + 2.2 * random(), tone = k % 3 ? .95 + .05 * random() : .85 + .08 * random();
    for (let y = Math.floor(start); y < height * long; y++) {
      const u = (y - start) / (height * long - start), half = thick * (1 - .8 * u) / 2 + .25;
      const x = tile * t + from + drift * u * u;
      for (let px = Math.floor(x - half - 1); px <= x + half + 1; px++) {
        const local = px - tile * t;
        if (local < 1 || local > tile - 2) continue;
        const cover = Math.min(1, Math.max(0, half + .5 - Math.abs(px + .5 - x))) * Math.min(1, .25 + (y - start) / 8);
        const i = y * width + px;
        if (cover > alpha[i]) { alpha[i] = cover; shade[i] = tone * (.91 + .09 * Math.min(1, u * 1.5)); }
      }
    }
  }
  for (let y = 0; y < height; y++) for (let x = Math.floor(tile * 4); x < width; x++) alpha[y * width + x] = 1;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < alpha.length; i++) {
    const c = Math.round(shade[i] * 255);
    data.set([c, c, c, Math.round(alpha[i] * 255)], 4 * i);
  }
  return { data, width, height };
}

// Plain mipmaps thin the strands away with distance; each level keeps the share of pixels that pass.
function mipmaps(base, cut) {
  const share = (level, k) => {
    let n = 0, all = 0;
    for (let i = 3; i < level.data.length; i += 4) { n += level.data[i] * k > cut * 255; all++; }
    return n / all;
  };
  const levels = [base], want = share(base, 1);
  let last = base;
  while (last.width > 1 || last.height > 1) {
    const width = Math.max(1, last.width >> 1), height = Math.max(1, last.height >> 1);
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 4; c++) {
      let sum = 0;
      for (const dy of [0, 1]) for (const dx of [0, 1])
        sum += last.data[4 * (Math.min(last.height - 1, 2 * y + dy) * last.width + Math.min(last.width - 1, 2 * x + dx)) + c];
      data[4 * (y * width + x) + c] = Math.round(sum / 4);
    }
    last = { data, width, height };
    let low = 1, high = 1.8;
    for (let i = 0; i < 8; i++) { const mid = (low + high) / 2; if (share(last, mid) < want) low = mid; else high = mid; }
    const boosted = data.slice();
    for (let i = 3; i < boosted.length; i += 4) boosted[i] = Math.min(255, Math.round(boosted[i] * low));
    levels.push({ data: boosted, width, height });
  }
  return levels;
}

function furMaterial(THREE, material) {
  if (!material?.isMeshStandardMaterial || material.map) return;
  if (!atlas) {
    const base = strandPixels();
    atlas = new THREE.DataTexture(base.data, base.width, base.height);
    atlas.mipmaps = mipmaps(base, .4);
    atlas.generateMipmaps = false;
    atlas.magFilter = THREE.LinearFilter;
    atlas.minFilter = THREE.LinearMipmapLinearFilter;
    atlas.anisotropy = 4;
    atlas.needsUpdate = true;
  }
  material.map = atlas;
  material.alphaTest = .4;
  material.alphaToCoverage = true;   // soft edges under multisampling, nothing sorted
  material.side = THREE.DoubleSide;
  // A card seen from behind is lit like the coat it lies on, not like the underside of a sheet.
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;');
  };
  material.customProgramCacheKey = () => 'dog-strand-fur';
  material.needsUpdate = true;
}
