// TV screen: simple procedural scenery animation (no video file).
// Usage:  import { makeTVScenery } from './tv_scenery.js';
//         const tv = makeTVScenery(THREE);  screenMesh.material.map = tv.texture;
//         in the render loop: tv.update(performance.now() / 1000);   tv.setPlaying(false) to pause.
// Three scenes cross-fade every ~18 s: mountain lake at sunrise, sea with a sailing boat, moonlit hills.

import { load } from './adaptive_load.js';

export function makeTVScenery(THREE, { width = 512, height = 288, sceneSeconds = 18 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  const layerA = document.createElement('canvas'), layerB = document.createElement('canvas');
  for (const c of [layerA, layerB]) { c.width = width; c.height = height; }
  const texture = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in texture) texture.colorSpace = THREE.SRGBColorSpace;
  const W = width, H = height;
  let playing = true, frozenT = 0, lastDraw = -1;

  // deterministic pseudo-random so stars/trees do not jump between frames
  const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  const grad = (g, y0, y1, stops) => { const lg = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, c]) => lg.addColorStop(o, c)); return lg; };

  function ridge(g, base, amp, freq, phase, color) {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) {
      const y = base - amp * (0.6 * Math.sin(x * freq + phase) + 0.3 * Math.sin(x * freq * 2.3 + phase * 1.7) + 0.1 * Math.sin(x * freq * 5.1));
      g.lineTo(x, y);
    }
    g.lineTo(W, H); g.closePath(); g.fill();
  }

  function cloud(g, x, y, s, a) {
    g.fillStyle = `rgba(255,255,255,${a})`;
    for (const [dx, dy, r] of [[0, 0, 14], [14, -6, 12], [28, 0, 13], [12, 5, 12]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); g.fill(); }
  }

  function bird(g, x, y, t) {
    const f = Math.sin(t * 8) * 3; g.strokeStyle = 'rgba(40,40,50,0.8)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x - 6, y - f); g.quadraticCurveTo(x - 3, y - 3, x, y); g.quadraticCurveTo(x + 3, y - 3, x + 6, y - f); g.stroke();
  }

  // Scene 1: mountain lake at sunrise
  function lake(g, t) {
    const horizon = H * 0.62;
    g.fillStyle = grad(g, 0, horizon, [[0, '#ff9e6d'], [0.5, '#ffd39a'], [1, '#fff1cf']]); g.fillRect(0, 0, W, horizon);
    const sunY = horizon - 30 - 10 * Math.sin(t * 0.15);
    g.fillStyle = 'rgba(255,240,180,0.95)'; g.beginPath(); g.arc(W * 0.68, sunY, 22, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 4; i++) cloud(g, ((i * 160 + t * (8 + i * 3)) % (W + 120)) - 80, 40 + i * 18, 0.9 + rnd(i) * 0.5, 0.7);
    ridge(g, horizon - 40, 45, 0.012, 1.3, '#8a7fa8');
    ridge(g, horizon - 10, 35, 0.02, 4.1, '#5d6f86');
    ridge(g, horizon + 2, 18, 0.035, 0.7, '#3f5a4c');
    // water with sun reflection and ripples
    g.fillStyle = grad(g, horizon, H, [[0, '#9fb7c9'], [1, '#4f6f8a']]); g.fillRect(0, horizon, W, H - horizon);
    for (let k = 0; k < 14; k++) {
      const y = horizon + 6 + k * 7, w = 30 - k * 1.5 + 6 * Math.sin(t * 2 + k);
      g.fillStyle = `rgba(255,230,170,${0.55 - k * 0.035})`; g.fillRect(W * 0.68 - w / 2 + 4 * Math.sin(t * 1.3 + k), y, w, 2);
    }
    for (let k = 0; k < 3; k++) bird(g, ((t * 25 + k * 40) % (W + 60)) - 30, 70 + k * 9 + 4 * Math.sin(t + k), t + k);
  }

  // Scene 2: sea with a sailing boat
  function sea(g, t) {
    const horizon = H * 0.55;
    g.fillStyle = grad(g, 0, horizon, [[0, '#4aa3df'], [1, '#bfe6ff']]); g.fillRect(0, 0, W, horizon);
    g.fillStyle = 'rgba(255,255,210,0.95)'; g.beginPath(); g.arc(W * 0.18, 50, 20, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 5; i++) cloud(g, ((i * 130 + t * (10 + i * 2)) % (W + 120)) - 80, 30 + (i % 3) * 22, 0.8 + rnd(i + 9) * 0.6, 0.9);
    ridge(g, horizon + 2, 10, 0.02, 2.0, '#6f9a7a');   // distant island
    for (let band = 0; band < 6; band++) {
      const y0 = horizon + band * ((H - horizon) / 6);
      g.fillStyle = `hsl(${200 - band * 4}, 60%, ${48 - band * 4}%)`; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 6) g.lineTo(x, y0 + 3 * Math.sin(x * 0.04 + t * (1.5 + band * 0.3) + band));
      g.lineTo(W, H); g.closePath(); g.fill();
    }
    const bx = ((t * 18) % (W + 120)) - 60, by = horizon + 26 + 2 * Math.sin(t * 2);
    g.fillStyle = '#7a4a2a'; g.beginPath(); g.moveTo(bx - 22, by); g.lineTo(bx + 22, by); g.lineTo(bx + 15, by + 8); g.lineTo(bx - 15, by + 8); g.fill();
    g.fillStyle = '#fafafa'; g.beginPath(); g.moveTo(bx, by - 2); g.lineTo(bx, by - 40); g.lineTo(bx + 20, by - 4); g.fill();
    g.fillStyle = '#ffe9b0'; g.beginPath(); g.moveTo(bx - 2, by - 4); g.lineTo(bx - 2, by - 32); g.lineTo(bx - 16, by - 4); g.fill();
    for (let k = 0; k < 2; k++) bird(g, W - (((t * 22 + k * 70) % (W + 60)) - 30), 60 + k * 14, t * 1.2 + k);
  }

  // Scene 3: moonlit hills with stars and fireflies
  function night(g, t) {
    g.fillStyle = grad(g, 0, H, [[0, '#0b1433'], [0.7, '#24345e'], [1, '#2f4a5a']]); g.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) {
      const a = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.5 + rnd(i) * 2) + i));
      g.fillStyle = `rgba(255,255,240,${a})`; g.fillRect(rnd(i) * W, rnd(i + 99) * H * 0.6, 1.6, 1.6);
    }
    const mx = W * 0.75, my = 60;
    g.fillStyle = 'rgba(255,250,220,0.15)'; g.beginPath(); g.arc(mx, my, 34, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff8dc'; g.beginPath(); g.arc(mx, my, 20, 0, Math.PI * 2); g.fill();
    if (((t * 0.2) % 6) < 0.6) {  // occasional shooting star
      const p = ((t * 0.2) % 6) / 0.6; g.strokeStyle = `rgba(255,255,255,${1 - p})`; g.lineWidth = 2;
      g.beginPath(); g.moveTo(80 + p * 200, 30 + p * 60); g.lineTo(60 + p * 200, 20 + p * 60); g.stroke();
    }
    ridge(g, H * 0.68, 40, 0.01, 2.2, '#1d2d3f');
    ridge(g, H * 0.8, 25, 0.018, 5.0, '#14202c');
    for (let i = 0; i < 18; i++) {   // fireflies
      const x = rnd(i + 50) * W + 10 * Math.sin(t * 0.7 + i), y = H * 0.75 + rnd(i + 70) * H * 0.2 + 6 * Math.sin(t * 1.1 + i * 2);
      g.fillStyle = `rgba(220,255,140,${0.3 + 0.7 * Math.abs(Math.sin(t * 2 + i))})`; g.beginPath(); g.arc(x, y, 1.8, 0, Math.PI * 2); g.fill();
    }
  }

  const scenes = [lake, sea, night];
  // The light each scene throws into the room, measured once from its own picture.
  const colours = [[255, 229, 186], [180, 224, 252], [29, 43, 82]];

  function draw(t) {
    const cycle = t / sceneSeconds, idx = Math.floor(cycle) % scenes.length, frac = cycle - Math.floor(cycle);
    const fade = 1.5 / sceneSeconds;   // 1.5 s cross-fade at the end of each scene
    const ga = layerA.getContext('2d');
    scenes[idx](ga, t);
    ctx.globalAlpha = 1; ctx.drawImage(layerA, 0, 0);
    if (frac > 1 - fade) {
      const gb = layerB.getContext('2d');
      scenes[(idx + 1) % scenes.length](gb, t);
      ctx.globalAlpha = (frac - (1 - fade)) / fade; ctx.drawImage(layerB, 0, 0); ctx.globalAlpha = 1;
    }
    texture.needsUpdate = true;
  }

  function update(seconds) {
    const t = playing ? seconds : frozenT;
    if (playing) frozenT = seconds;
    if (t - lastDraw < 1 / (load.strain ? 8 : 15)) return;   // slow scenery: few pictures a second keep the upload cheap
    lastDraw = t; draw(t);
  }

  draw(0);
  return { texture, canvas, update, colour: () => colours[Math.floor(Math.max(0, frozenT) / sceneSeconds) % scenes.length], setPlaying(v) { playing = !!v; }, isPlaying: () => playing };
}
