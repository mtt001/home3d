import {blendForecoat} from './dog_fur_seam.js';
// Finishing touches on the sculpted dogs (dog_rig.js).
export function dressPart(THREE, mesh, name, isSara) {
  if (thinCoat()) dropHair(mesh);
  furMaterial(THREE, mesh.material);
  noHairShadow(THREE, mesh);
  if (name === 'body' || name.startsWith('front-')) blendForecoat(THREE, mesh, name, isSara);
  if (name === 'tail') featherTail(THREE, mesh, isSara);
  if (name === 'head' && !isSara) deepenTan(mesh);
}

// 瑪吉's tan is clear in the photos and cream in the sculpt: deepen only what already carries some.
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

// The sculpts (tools/blender/dog_coat.py) carry hair lying on a smooth skin. Where u > .8 the vertex is not a
// tuft of the atlas, and v says what it is: skin with the lie head to tail (< .25), skin with the lie downward
// (< .5), plain (< .75: harness, eyes, nose, mouth), single hair.

// A really small device (or ?dogFur=0) draws the skin alone. Safari may report fewer cores than an iPad has,
// and the hair costs only about 7 % more triangles, so the bound is lower than index.html's softCoat.
export function thinCoat(win = globalThis.window) {
  if (!win) return false;
  const fur = new URLSearchParams(win.location?.search).get('dogFur'), device = win.navigator || {};
  return fur === '0' || fur === 'low' || (device.hardwareConcurrency || 4) < 4 || (device.deviceMemory ?? 4) < 4;
}
export function dropHair(mesh) {
  const g = mesh.geometry, uv = g.attributes.uv, index = g.index;
  if (!uv || !index) return;
  const keep = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    if (uv.getX(a) > .8 && uv.getY(a) < .75) keep.push(a, index.getX(i + 1), index.getX(i + 2));
  }
  mesh.geometry = g.clone();
  mesh.geometry.setIndex(keep);
}

// The strand atlas: four tufts across the left three quarters, solid on the right. Drawn once, shared.
let atlas, lie, depth;
export function strandPixels(width = 256, height = 128) {
  const alpha = new Float32Array(width * height);
  let seed = 9;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const tile = width * .1875;
  for (let t = 0; t < 4; t++) for (let k = 0; k < 20; k++) {
    // Locks of hair: roots spread, ends drawn together and bent, none the same length.
    const from = tile * (.08 + .84 * random()), drift = (tile * .5 - from) * .55 + tile * .5 * (random() - .5);
    const long = .35 + .65 * random(), start = height * .2 * random() * random();
    const thick = 2 + 2 * random();
    for (let y = Math.floor(start); y < height * long; y++) {
      const u = (y - start) / (height * long - start), half = thick * (1 - .85 * u) / 2 + .2;
      const x = tile * t + from + drift * u * u;
      for (let px = Math.floor(x - half - 1); px <= x + half + 1; px++) {
        const local = px - tile * t;
        if (local < 1 || local > tile - 2) continue;
        const cover = Math.min(1, Math.max(0, half + .5 - Math.abs(px + .5 - x))) * Math.min(1, .25 + (y - start) / 8);
        const i = y * width + px;
        alpha[i] = Math.max(alpha[i], cover);
      }
    }
  }
  for (let y = 0; y < height; y++) for (let x = Math.floor(width * .78); x < width; x++) alpha[y * width + x] = 1;
  // Colour comes from the vertices alone: a card is the colour of the coat under it.
  const data = new Uint8Array(width * height * 4).fill(255);
  for (let i = 0; i < alpha.length; i++) data[4 * i + 3] = Math.round(alpha[i] * 255);
  return { data, width, height };
}

// The lie of the coat: short strokes along u, light and dark around the middle grey, tiling both ways.
export function liePixels(size = 256) {
  const value = new Float32Array(size * size).fill(.5);
  let seed = 31;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (let k = 0; k < 1500; k++) {
    const x = random() * size, y = random() * size, long = 26 + 50 * random(), tone = k % 2 ? 1 : 0;
    const slope = (random() - .5) * .25, thick = 1.5 + 2 * random();
    for (let s = 0; s < long; s++) {
      const u = s / long, half = thick * Math.sin(Math.PI * (.08 + .84 * u)) / 2, cy = y + slope * s;
      for (let py = Math.floor(cy - half); py <= cy + half; py++) {
        const i = ((py % size + size) % size) * size + (Math.floor(x + s) % size);
        value[i] += (tone - value[i]) * .75;
      }
    }
  }
  const data = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < value.length; i++) data.fill(Math.round(value[i] * 255), 4 * i, 4 * i + 3);
  return { data, width: size, height: size };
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

function textures(THREE) {
  if (atlas) return;
  const base = strandPixels();
  atlas = new THREE.DataTexture(base.data, base.width, base.height);
  atlas.mipmaps = mipmaps(base, .4);
  atlas.generateMipmaps = false;
  const grain = liePixels();
  lie = new THREE.DataTexture(grain.data, grain.width, grain.height);
  lie.wrapS = lie.wrapT = THREE.RepeatWrapping;
  lie.generateMipmaps = true;
  for (const texture of [atlas, lie]) {
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  }
}

function furMaterial(THREE, material) {
  if (!material?.isMeshStandardMaterial || material.map) return;
  textures(THREE);
  material.map = atlas;
  material.alphaTest = .4;
  material.alphaToCoverage = true;   // soft edges under multisampling, nothing sorted
  material.side = THREE.DoubleSide;
  material.onBeforeCompile = shader => {
    shader.uniforms.dogLie = { value: lie };
    shader.vertexShader = 'varying vec3 dogAt, dogOut;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ndogAt = position; dogOut = objectNormal;');
    shader.fragmentShader = 'uniform sampler2D dogLie; varying vec3 dogAt, dogOut;\n' + shader.fragmentShader
      // About 8 cm to a tile, streaks running head to tail on body and head, downward on legs and tail.
      .replace('#include <map_fragment>', `#include <map_fragment>
        float dogGrain = .5;
        if (vMapUv.x > .8 && vMapUv.y < .5 && vColor.r > .16) {
          vec3 w = dogOut * dogOut / max(dot(dogOut, dogOut), 1e-4), q = dogAt * .125;
          dogGrain = vMapUv.y < .25
            ? texture2D(dogLie, q.xy).r * w.z + texture2D(dogLie, q.xz).r * w.y + texture2D(dogLie, q.yz).r * w.x
            : texture2D(dogLie, q.yx).r * w.z + texture2D(dogLie, q.yz).r * w.x + texture2D(dogLie, q.xz).r * w.y;
          diffuseColor.rgb *= 1. + (dogGrain - .5) * .12;
        }`)
      // A card seen from behind is lit like the coat it lies on, not like the underside of a sheet.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dFdx(dogGrain) * r1 + dFdy(dogGrain) * r2) * .045;
          normal = normalize(abs(det) * normal - grad);
        }`);
  };
  material.customProgramCacheKey = () => 'dog-strand-fur';
  material.needsUpdate = true;
}

// Hair lies on the coat and would only speckle it with its own shadow.
function noHairShadow(THREE, mesh) {
  if (!mesh.geometry.attributes.uv) return;
  if (!depth) {
    depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    depth.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 dogKind;\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\ndogKind = uv;');
      shader.fragmentShader = 'varying vec2 dogKind;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif (dogKind.x < .8 || dogKind.y > .75) discard;');
    };
    depth.customProgramCacheKey = () => 'dog-hairless-shadow';
  }
  mesh.customDepthMaterial = depth;
}

export function tintInnerLip(g,skinIds,sara,ease){
  const {position:p,color:c}=g.attributes;
  // The sculpt folds back into the mouth below the whisker pad. Its upper
  // shelf has pale coat pigment, which catches the light as a white sliver
  // when the jaw opens. Tint the inward-facing fold before adding the beard.
  const normals=g.attributes.normal;
  for(const i of skinIds){
    const x=p.getX(i),y=p.getY(i),z=Math.abs(p.getZ(i));
    const foldY=sara?.45:-1.15;
    const w=ease(9.8,10.9,x)*(1-ease(12.5,13.5,x))*
      (1-ease(4.3,5.1,z))*(1-ease(foldY+.20,foldY+1.10,y))*
      ease(foldY-2.2,foldY-1.3,y);
    if(!w)continue;
    const r=c.getX(i),gr=c.getY(i),b=c.getZ(i);
    c.setXYZ(i,r*(1-w)+.19*w,gr*(1-w)+.075*w,b*(1-w)+.052*w);
    if(normals.getY(i)>.35)p.setY(i,y-.12*w);
  }
}
