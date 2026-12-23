// Living-room TV power: the screen of the TV wall (tvScreen, face 4 = generated scenery canvas from
// tv_scenery.js, no video files) turns on/off with a short fade, a soft blue light spill on the floor
// and the niche (two additive glow quads, visible only while on: +2 draw calls), auto-off when the
// walk journey starts. State remembered in localStorage.

export const TV_STORAGE_KEY = 'home3d.livingTv';
const clamp01 = t => Math.max(0, Math.min(1, t));
const ramp = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const TV_OFF_LEVEL = .006; // dark glass of a switched-off panel

/** Pure power state: level 0..1 eases up in onSeconds, down in offSeconds; journey() turns it off once. */
export function createTvState({on = true, onSeconds = .7, offSeconds = .3} = {}) {
  let power = !!on, level = power ? 1 : 0, journey = false, autoOff = false;
  const api = {
    get on() { return power; },
    get level() { return level; },
    get autoOff() { return autoOff; },
    setOn(v) { power = !!v; autoOff = false; return power; },
    toggle() { return api.setOn(!power); },
    /** Call every frame with the journey flag: the rising edge switches the TV off. */
    journey(active) {
      active = !!active;
      if (active && !journey && power) { power = false; autoOff = true; }
      journey = active; return power;
    },
    step(dt) {
      dt = Math.max(0, dt || 0);
      level = power ? Math.min(1, level + dt / onSeconds) : Math.max(0, level - dt / offSeconds);
      return level;
    }
  };
  return api;
}

/** Screen colour multiplier (MeshBasic map * colour) for a power level. */
export function screenBrightness(level) { return TV_OFF_LEVEL + (1 - TV_OFF_LEVEL) * ramp(level); }

/** Glow opacity: follows the power level with a slow, soft picture flicker. */
export function spillOpacity(level, t, peak = .5) {
  if (!(level > 0)) return 0;
  return peak * ramp(level) * (1 + .08 * Math.sin(t * 1.7) + .05 * Math.sin(t * 4.3 + 1));
}

function glowTexture(T) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.45, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c); if ('colorSpace' in t) t.colorSpace = T.SRGBColorSpace; return t;
}

/**
 * Runtime wiring. getScreen() returns the tvScreen mesh (rebuilt with the TV wall); program is the
 * makeTVScenery() instance; isProgramPlaying() reads the ⏸/▶ choice so power-on restores it.
 */
export function installLivingTv({T, scene, getScreen, program, isProgramPlaying = () => true, canvas = null, camera = null,
  fpv = null, toolbar = null, after = null, isJourney = () => false, night = () => 1, storage = (()=>{try{return globalThis.localStorage;}catch{return null;}})()}) {
  let stored = null; try { stored = storage?.getItem(TV_STORAGE_KEY); } catch {}
  const state = createTvState({on: stored !== 'off'});
  let screen = null, face = null, time = 0, sampleAt = 0, shownLevel = -1;
  const blue = new T.Color('#9db4d6'), tint = new T.Color('#9db4d6'), sampled = new T.Color('#5d8fff');
  const tex = typeof document !== 'undefined' ? glowTexture(T) : null;
  const glowMat = () => new T.MeshBasicMaterial({map: tex, color: tint, transparent: true, opacity: 0, depthWrite: false,
    blending: T.AdditiveBlending, fog: false, toneMapped: false});
  const floor = new T.Mesh(new T.PlaneGeometry(1, 1), glowMat()), halo = new T.Mesh(new T.PlaneGeometry(1, 1), glowMat());
  floor.name = 'tv light spill (floor)'; halo.name = 'tv light spill (niche)';
  for (const m of [floor, halo]) { m.visible = false; m.renderOrder = 2; m.userData.excludeFromAR = true; scene.add(m); }
  const p = new T.Vector3(), n = new T.Vector3(), s = new T.Vector3(), q = new T.Quaternion();
  const lastMatrix = new Float32Array(16), back = new T.Vector3(), probeRay = new T.Raycaster();

  function place() {
    screen.updateWorldMatrix(true, false);
    const e = screen.matrixWorld.elements;
    let same = true; for (let i = 0; i < 16; i++) if (lastMatrix[i] !== e[i]) { same = false; lastMatrix[i] = e[i]; }
    if (same) return;
    screen.matrixWorld.decompose(p, q, s);
    const params = screen.geometry.parameters || {width: 100, height: 55};
    const w = params.width * s.x, h = params.height * s.y;
    n.set(0, 0, 1).applyQuaternion(q); n.y = 0; n.normalize();
    const yaw = Math.atan2(n.x, n.z);
    floor.position.set(p.x + n.x * 95, .6, p.z + n.z * 95);
    floor.rotation.set(-Math.PI / 2, 0, yaw); floor.scale.set(w * 2.1, 170, 1); // x along the screen, y into the room
    // Halo on the niche wall behind the set: first surface of the TV wall behind the screen (<= 80 cm).
    back.set(-n.x, 0, -n.z); probeRay.set(p, back); probeRay.far = 80;
    const hits = screen.parent ? probeRay.intersectObjects(screen.parent.children, true) : [];
    const wall = hits.find(h => h.object !== screen && h.distance > 7);
    const d = wall ? wall.distance - .8 : 6;
    halo.position.set(p.x - n.x * d, p.y, p.z - n.z * d);
    halo.rotation.set(0, yaw, 0); halo.scale.set(w * 1.9, h * 2.2, 1);
  }
  function findScreen() {
    const m = getScreen?.();
    if (m === screen) return;
    screen = m || null; face = null; shownLevel = -1; lastMatrix.fill(NaN);
    if (!screen) return;
    const mats = Array.isArray(screen.material) ? screen.material : [screen.material];
    face = mats.find(x => x?.map) || null;
  }
  function sampleColour() {
    // Never read the picture back: getImageData made the whole page wait for the
    // GPU, 30-140 ms twice a second (owner 12/22: the iPad lagged).
    const d = program?.colour?.();
    if (d) sampled.setRGB(d[0] / 255, d[1] / 255, d[2] / 255, T.SRGBColorSpace);
  }
  let button = null;
  if (toolbar && typeof document !== 'undefined') {
    button = document.createElement('button');
    button.type = 'button'; button.id = 'btvpower'; button.textContent = '📺'; button.dataset.label = '電源';
    toolbar.insertBefore(button, after?.nextSibling || null);
    let lastTouch = -Infinity;
    button.addEventListener('pointerup', e => { if (e.pointerType === 'touch') { e.preventDefault(); lastTouch = performance.now(); toggle(); } });
    button.addEventListener('click', e => { if (!e.detail || performance.now() - lastTouch > 600) toggle(); });
  }
  function label() {
    if (!button) return;
    const text = state.on ? '關閉電視' : '打開電視';
    button.setAttribute('aria-pressed', String(state.on)); button.setAttribute('aria-label', text); button.title = text;
  }
  label();
  function toggle() {
    state.toggle(); label();
    try { storage?.setItem(TV_STORAGE_KEY, state.on ? 'on' : 'off'); } catch {}
    return state.on;
  }
  // FPV: tap the screen.
  let down = null;
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  canvas?.addEventListener('pointerdown', e => { down = {x: e.clientX, y: e.clientY}; });
  canvas?.addEventListener('pointerup', e => {
    if (!down || !fpv?.active || !screen || !camera) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if (moved > 8) return;
    const r = canvas.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(screen, false)[0];
    if (hit && hit.distance < 600) toggle();
  });

  let wasOn = state.on;
  function tick(dt) {
    dt = Math.max(0, Math.min(.1, dt || 0)); time += dt;
    const before = state.on;
    state.journey(isJourney());
    if (before !== state.on) label();
    findScreen();
    const level = state.step(dt);
    if (state.on !== wasOn) {
      wasOn = state.on;
      // Off: freeze the generated programme (no canvas redraws); on: back to the ⏸/▶ choice.
      program?.setPlaying?.(state.on ? !!isProgramPlaying() : false);
    } else if (!state.on && program?.isPlaying?.()) program.setPlaying(false); // ▶ pressed while off
    const visible = level > 0 && !!screen && screen.visible !== false;
    floor.visible = halo.visible = visible;
    if (!screen) return;
    if (face && level !== shownLevel) { face.color.setScalar(screenBrightness(level)); shownLevel = level; }
    if (!visible) return;
    place();
    if (time >= sampleAt) { sampleAt = time + .5; sampleColour(); }
    tint.copy(blue).lerp(sampled, .2);
    floor.material.color.copy(tint); halo.material.color.copy(tint);
    // By day the room outshines the screen: only a trace of its light is left on the floor.
    const seen = .12 + .88 * Math.max(0, Math.min(1, night()));
    floor.material.opacity = spillOpacity(level, time, .13) * seen;
    halo.material.opacity = spillOpacity(level, time + .4, .42) * seen;
  }
  // Start state (programme frozen when stored off).
  if (!state.on) program?.setPlaying?.(false);
  return {tick, toggle, state, setOn(v) { if (state.on !== !!v) toggle(); return state.on; },
    get on() { return state.on; }, get level() { return state.level; }, spill: [floor, halo]};
}
