// Home3D · What a house job sounds like and how the dogs take it. Sound only with the site's
// sound setting on (設定「狗叫與雨聲」). Nothing runs while no house job is under way.
import { heard } from './sound_log.js';
import { jrtVoiceOn } from './room_rain_audio.js';
import { quietHours } from './jrt_voice.js';
import { ahead, vacuumBeat, stopAt } from './life_house.js';

const MAGGIE = '狗-1', SARA = '狗-2';
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Places to watch from, the far one from where he is working is taken.
const WATCH = [{ x: 890, y: 330 }, { x: 640, y: 90 }, { x: 560, y: 600 }, { x: 860, y: 520 }, { x: 620, y: 300 }];

/** Two soft notes. */
export function ringSound(ctx, dest = ctx.destination) {
  for (const [hz, at] of [[880, 0], [1175, 0.16]]) {
    const tone = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + at;
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.02, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    tone.connect(gain).connect(dest);
    tone.start(t);
    tone.stop(t + 0.32);
  }
}
/** The vacuum's filtered noise, looping until stopped. */
export function motorSound(ctx, dest = ctx.destination) {
  const n = ctx.sampleRate, buffer = ctx.createBuffer(1, n, n), data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain();
  source.buffer = buffer;
  source.loop = true;
  band.type = 'bandpass';
  band.frequency.value = 520;
  band.Q.value = 0.8;
  gain.gain.value = 0.018;
  source.connect(band).connect(gain).connect(dest);
  source.start();
  return source;
}

export function houseSound(win = globalThis.window, doc = globalThis.document, host = null) {
  let ctx = null, hum = null;
  const quiet = () => quietHours() || !jrtVoiceOn(doc) || !!doc?.hidden;   // silent 21:00 to 06:00
  function context() {
    const Audio = win?.AudioContext || win?.webkitAudioContext;
    if (!Audio) return null;
    ctx ??= new Audio();
    if (ctx.state === 'suspended') ctx.resume?.()?.catch?.(() => {});
    return ctx;
  }
  function stop() {
    hum?.stop();
    hum = null;
  }
  // A hidden page and the page's own 暫停 draw no new moments, so nothing else would stop the motor.
  const hush = () => { if (doc?.hidden || host?.hasAttribute?.('data-home-paused')) stop(); };
  doc?.addEventListener?.('visibilitychange', hush);
  const Watch = win?.MutationObserver;
  if (Watch && host?.nodeType) new Watch(hush).observe(host, { attributes: true, attributeFilter: ['data-home-paused'] });
  return {
    get humming() { return !!hum; },
    stop,
    /** Two soft notes, the way a phone on silent-ish rings. */
    ring() {
      if (quiet() || !context()) return;
      ringSound(ctx);
      heard('phone');
    },
    /** The motor: filtered noise, quiet. */
    motor(on) {
      if (!on || quiet()) return stop();
      if (hum || !context()) return;
      const source = motorSound(ctx);
      heard('vacuum');
      hum = source;
    },
  };
}

export function houseLife({ host = null, sound = houseSound(undefined, undefined, host) } = {}) {
  let running = false, clock = 0, next = 0, side = 1;
  const tokens = new Map();   // dog id → the move or trick we own
  let brain = null;
  function release() {
    for (const token of tokens.values()) brain?.playEnd?.(token);
    tokens.clear();
  }
  // A dog someone else is using, or one settled on the sofa, is left alone.
  function free(id) {
    const token = tokens.get(id);
    if (token && brain.ownsMove(token)) return true;
    if (token) return false;
    const dog = brain.poses?.find((p) => p.id === id);
    return !!dog&&!dog.sofa&&!(wipingNow&&(quietHours()||dog.state==='down'&&dog.x==null||['sleep','nest'].includes(dog.activity)))&&!brain.guiding&&!brain.isPlaying(id);
  }
  function move(id, point, speed) {
    if (!free(id)) return false;
    const token = {};
    if (!brain.playMove(id, point, speed, token)) return false;
    tokens.set(id, token);
    return true;
  }
  let watch = null, sat = false;
  function vacuum(pose, dt) {
    const beat = vacuumBeat(pose), { stop, i } = stopAt(pose);
    sound.motor(beat.sweep > 0.3);
    if (!brain || !stop) return;
    clock += dt;
    // 莎拉 goes well out of the way and watches him from there.
    if (!watch) {
      watch = WATCH.reduce((best, p) => {
        const clear = Math.min(...pose.stops.slice(1, -1).map((s) => distance(p, s.end)));
        return clear > best.clear ? { p, clear } : best;
      }, { p: null, clear: -1 }).p;
      move(SARA, watch, 120);
    }
    const sara = brain.poses?.find((p) => p.id === SARA);
    if (!sat && sara && tokens.has(SARA) && brain.ownsMove(tokens.get(SARA)) && distance(sara, watch) < 30) {
      const token = brain.playTrick(SARA, 'sit');
      if (token) {
        token.heading = Math.atan2(stop.end.y - sara.y, stop.end.x - sara.x);
        tokens.set(SARA, token);
        sat = true;
      }
    }
    // 瑪吉 chases the head: a bounce to one side of it, then the other.
    if (clock < next || !i) return;
    next = clock + 1.1;
    side = -side;
    const spot = beat.sweep > 0.3 ? ahead(stop.end, stop.yaw, 92, side * 34) : ahead(stop.end, stop.yaw, 62, side * 40);
    move(MAGGIE, spot, 150);
  }
  function quiet() { sound.stop(); release(); watch = null; running = sat = false; }
  // Both dogs stay away from the low table while he works at its edge.
  function wiping(pose) {
    if (!brain) return;
    const clear = p => Math.min(...pose.stops.map(s => distance(p,s.end)));
    const places = [...WATCH].sort((a,b) => clear(b)-clear(a));
    if (!tokens.has(MAGGIE)) move(MAGGIE, places[0], 120);
    if (!tokens.has(SARA)) move(SARA, places[1], 120);
  }
  let rung = -1, wipingNow = false;
  function phone(pose) {
    if (pose.t >= 2.4) return;
    const n = Math.floor(pose.t / 0.9);
    if (n === rung) return;
    rung = n;
    sound.ring();
    if (pose.end) brain?.lookUp?.({ ...pose.end, height: 120 }, 4);
  }
  return {
    get dogs() { return tokens; },
    // wipe: that scene, from setting out.
    tick(dt, pose, dogBrain, wipe) {
      const id = pose && (pose.weight > 0.5 || pose.id === 'phone' && pose.weight > 0) ? pose.id : null;
      if (id === 'phone') {
        brain = dogBrain;
        phone(pose);
        return;
      }
      rung = -1;
      if (id === 'wipe' || wipe) {
        if (!wipingNow) quiet();
        brain = dogBrain; running = wipingNow = true; wiping(wipe || pose); return;
      }
      if (wipingNow) { quiet(); wipingNow = false; }
      if (id !== 'vacuum') {
        if (!running) return;
        quiet();
        return;
      }
      brain = dogBrain;
      running = true;
      vacuum(pose, dt);
    },
  };
}
