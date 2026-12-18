// HOME3D-CORNER-TEX: procedural canvas textures + cheap shader shading for the 中信房屋 street-corner shop fronts.
// Everything is drawn in code (no photo pixels). Textures are created lazily: nothing is allocated until a
// patched material is first compiled for rendering (or the floor decal is first drawn), i.e. when the corner is on screen.
import * as dusk from './world/layers/dusk.js';

// Hard budget for textures this module creates (GPU bytes incl. mip chain).
export const CORNER_TEX_BUDGET_BYTES = 4 * 1024 * 1024;

const rng = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const hasDom = () => typeof document !== 'undefined' && typeof document.createElement === 'function';

// ---- painters (pure canvas 2D) ------------------------------------------------------------------------------------
// Light, mostly neutral stone/ceramic tiles that multiply the material colour: 8 x 8 square tiles with grout lines,
// per-tile brightness variation and fine speckle. One repeat covers 96 cm (12 cm tiles).
export function paintTile(g, n = 512) {
  const r = rng(7311), step = n / 8;
  g.fillStyle = '#85817a'; g.fillRect(0, 0, n, n);            // grout
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const v = 226 + Math.floor(r() * 30), warm = Math.floor(r() * 6);
    g.fillStyle = `rgb(${v},${v - warm},${v - warm * 2})`;
    g.fillRect(i * step + 2, j * step + 2, step - 4, step - 4);
    const hl = g.createLinearGradient?.(i * step, j * step, i * step + step, j * step + step);
    if (hl?.addColorStop) {
      hl.addColorStop(0, 'rgba(255,255,255,.18)'); hl.addColorStop(.5, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,.10)');
      g.fillStyle = hl; g.fillRect(i * step + 2, j * step + 2, step - 4, step - 4);
    }
  }
  for (let k = 0; k < 900; k++) {
    g.fillStyle = r() < .5 ? 'rgba(70,60,55,.10)' : 'rgba(255,255,255,.14)';
    g.fillRect(r() * n, r() * n, 1 + r() * 2, 1 + r() * 2);
  }
}

// Arcade floor wear: transparent overlay (dark stains, ambient-occlusion at column bases and under the glazing).
// u runs along plan x (0..total cm), v along z (north wall edge at the top).
export function paintFloorWear(g, w, h, {total = 2536, columns = [0, 668, 1291, 1971, 2536], depth = 61} = {}) {
  const r = rng(4417), px = w / total, pz = h / depth;
  g.clearRect(0, 0, w, h);
  let a = g.createLinearGradient?.(0, 0, 0, h);              // wall side AO and kerb-side weathering
  if (a?.addColorStop) {
    a.addColorStop(0, 'rgba(25,20,18,.34)'); a.addColorStop(.22, 'rgba(25,20,18,.06)');
    a.addColorStop(.7, 'rgba(25,20,18,0)'); a.addColorStop(1, 'rgba(40,34,30,.14)');
    g.fillStyle = a; g.fillRect(0, 0, w, h);
  }
  for (const x of columns) {                                   // soft AO around every column footing
    const cx = x * px, rad = 52 * px;
    const rg = g.createRadialGradient?.(cx, 18 * pz, 2, cx, 18 * pz, rad);
    if (rg?.addColorStop) {
      rg.addColorStop(0, 'rgba(20,16,14,.46)'); rg.addColorStop(1, 'rgba(20,16,14,0)');
      g.fillStyle = rg; g.fillRect(cx - rad, 0, rad * 2, h);
    }
  }
  for (let k = 0; k < 150; k++) {                              // foot-traffic scuffs and old stains
    const x = r() * w, y = r() * h, rx = (3 + r() * 14) * px, ry = (1.5 + r() * 5) * pz;
    g.fillStyle = r() < .8 ? `rgba(60,50,42,${.04 + r() * .07})` : `rgba(235,230,215,${.05 + r() * .06})`;
    g.beginPath(); g.ellipse?.(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  }
  for (let k = 0; k < 26; k++) {                               // dark chewing-gum dots
    g.fillStyle = 'rgba(52,48,45,.32)'; g.fillRect(r() * w, r() * h, 2, 2);
  }
}

// Lightbox finish drawn over an existing sign canvas (plan-cm units, origin top-left): backlight glow, edge
// falloff, bevelled metal frame and faint dirt. `segments` are [x0,x1] ranges of one panel each. The lettering already
// on the canvas is left alone (only soft, mostly black overlays are added).
export function lightboxFinish(g, segments, h, seed = 1) {
  const r = rng(seed * 977 + 13);
  for (const [x0, x1] of segments) {
    const w = x1 - x0;
    const v = g.createLinearGradient?.(0, 0, 0, h);
    if (v?.addColorStop) {
      v.addColorStop(0, 'rgba(0,0,0,.22)'); v.addColorStop(.2, 'rgba(0,0,0,0)');
      v.addColorStop(.5, 'rgba(255,255,255,.08)'); v.addColorStop(.8, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.26)');
      g.fillStyle = v; g.fillRect(x0, 0, w, h);
    }
    for (const [ex, dir] of [[x0, 1], [x1, -1]]) {
      const e = g.createLinearGradient?.(ex, 0, ex + dir * Math.min(14, w * .06), 0);
      if (e?.addColorStop) { e.addColorStop(0, 'rgba(0,0,0,.24)'); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(Math.min(ex, ex + dir * 14), 0, 14, h); }
    }
    // bevelled thin metal frame: light top/left edge, dark bottom/right edge
    g.fillStyle = 'rgba(205,208,210,.55)'; g.fillRect(x0, 0, w, 1.1); g.fillRect(x0, 0, 1.0, h);
    g.fillStyle = 'rgba(28,30,32,.62)'; g.fillRect(x0, h - 1.3, w, 1.3); g.fillRect(x1 - 1.0, 0, 1.0, h);
    g.fillStyle = 'rgba(120,124,128,.5)'; g.fillRect(x0 + 1, 1.1, w - 2, .7);
    // dirt drips from the top edge, grime near the bottom edge
    const drips = Math.max(4, Math.round(w / 38));
    for (let k = 0; k < drips; k++) {
      g.fillStyle = `rgba(60,48,38,${.05 + r() * .08})`;
      g.fillRect(x0 + 3 + r() * (w - 6), 1.5, .5 + r() * 1.2, 3 + r() * (h * .28));
    }
    for (let k = 0; k < drips * 2; k++) {
      g.fillStyle = `rgba(40,34,30,${.06 + r() * .08})`;
      g.fillRect(x0 + 2 + r() * (w - 4), h - 1.6 - r() * 3, 1 + r() * 4, .6 + r());
    }
  }
}

// ---- lazy texture kit ---------------------------------------------------------------------------------------------
const mipBytes = (w, h) => Math.round(w * h * 4 * 4 / 3);

export function createCornerTextures(THREE) {
  const stats = {created: 0, bytes: 0, names: []};
  const cache = {};
  const make = (name, w, h, paint, extra) => cache[name] ??= (() => {
    if (!hasDom()) return null;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); if (!g) return null;
    paint(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    t.wrapS = t.wrapT = extra?.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    stats.created++; stats.bytes += mipBytes(w, h); stats.names.push(name);
    return t;
  })();
  return {
    stats,
    tile: () => make('tile', 512, 512, g => paintTile(g, 512), {repeat: true}),
    floorWear: () => make('floorWear', 1024, 128, (g, w, h) => paintFloorWear(g, w, h)),
  };
}

// ---- shader patches (world/local-space projection, no UV dependence, no extra draw calls) ---------------------------
const VARY = 'varying vec3 vCwP; varying vec3 vCwN;';
function patchVertex(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\n' + VARY)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 cwp4 = vec4(transformed, 1.0); vec3 cwn = objectNormal;
      #ifdef USE_INSTANCING
        cwp4 = instanceMatrix * cwp4; cwn = mat3(instanceMatrix) * cwn;
      #endif
      vCwP = cwp4.xyz; vCwN = normalize(cwn);`);
}

// Square-tile / stone pattern projected on the dominant axis of each face; `cmPerRepeat` is the tile period.
export function patchTiled(material, texKit, cmPerRepeat = 96) {
  const prior = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, ...rest) {
    prior?.call(this, shader, ...rest);
    patchVertex(shader);
    shader.uniforms.cornerMap = {value: texKit.tile()};
    shader.uniforms.uCornerScale = {value: 1 / cmPerRepeat};
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + VARY + '\nuniform sampler2D cornerMap; uniform float uCornerScale;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 an = abs(vCwN);
        vec2 cuv = an.x >= an.z ? (an.x >= an.y ? vCwP.zy : vCwP.xz) : (an.z >= an.y ? vCwP.xy : vCwP.xz);
        diffuseColor.rgb *= texture2D(cornerMap, cuv * uCornerScale).rgb;
      }`);
  };
  material.customProgramCacheKey = () => 'corner-tile-v1-' + cmPerRepeat;
  material.userData.cornerTex = 'tile';
  return material;
}

// Darker glass with a soft sky/street reflection gradient (taller = brighter) and two diagonal reflection bands.
// Pure shader maths (0 bytes of texture); reflection fades at night. glassY0/glassY1 are plan-cm heights.
export function patchGlass(material, {y0 = -1018, y1 = -776} = {}) {
  const prior = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, ...rest) {
    prior?.call(this, shader, ...rest);
    patchVertex(shader);
    shader.uniforms.uNightG = dusk.DUSK ?? {value: 0};
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + VARY + `\nuniform float uNightG;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        float gy = clamp((vCwP.y - (${y0.toFixed(1)})) / ${(y1 - y0).toFixed(1)}, 0.0, 1.0);
        float fr = fract((vCwP.x + vCwP.z) * 0.0042 + vCwP.y * 0.0021);
        float band = smoothstep(0.30, 0.42, fr) * (1.0 - smoothstep(0.42, 0.56, fr));
        float rk = (1.0 - uNightG * 0.8) * (0.16 + 0.42 * gy) * (0.65 + 0.9 * band);
        vec3 sky = mix(vec3(0.46, 0.55, 0.62), vec3(0.86, 0.91, 0.96), gy);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.6, sky, rk);
        diffuseColor.a = min(1.0, diffuseColor.a + rk * 0.20);
      }`);
  };
  material.customProgramCacheKey = () => 'corner-glass-v1';
  material.userData.cornerTex = 'glass';
  return material;
}
