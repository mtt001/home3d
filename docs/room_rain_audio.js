// Room rain ambience: generated WebAudio noise (no audio files) while the weather is rain.
// Muted by default behind the same switch as the dog voice (jrt_voice.js 🔇/🔊 叫聲): this module only
// READS that button's state. Louder and brighter when the living window is open and when the
// first-person owner stands near it (or leans out).
import {heard} from './sound_log.js';

// Model wall segments already stop at openings. Ignore grazing a jamb
// or hitting the source window itself, and cap attenuation at two walls.
export function wallCount(walls,a,b){
  const dx=b.x-a.x,dy=b.y-a.y;
  let count=0;
  for(const w of walls){
    const u=w.x1-w.x0,v=w.y1-w.y0,det=dx*v-dy*u;
    if(Math.abs(det)<1e-6)continue;
    const x=w.x0-a.x,y=w.y0-a.y;
    const t=(x*v-y*u)/det,s=(x*dy-y*dx)/det;
    if(t>0&&t<1&&s>0&&s<1&&++count===2)break;
  }
  return count;
}

export function rainPan(dx,dy,yaw){
  const d=Math.hypot(dx,dy);
  return d>1&&Number.isFinite(yaw) ? .8*(dx*Math.cos(yaw)+dy*Math.sin(yaw))/d:0;
}
const clamp01 = t => Math.max(0, Math.min(1, t));

/** Nearness to the window 0..1 from the listener's distance in cm (1 within 80 cm, 0 beyond 500 cm). */
export function nearWindowFactor(distCm) {
  if (!Number.isFinite(distCm)) return 0;
  return clamp01(1 - (distCm - 80) / 420);
}

/**
 * Target loudness and low-pass cutoff. windowOpen 0..1 (sash travel), near 0..1.
 * Closed window: soft, muffled through the glass; open: louder and brighter.
 */
export function rainGain({raining = false, muted = true, hidden = false, walls = 0, windowOpen = 0, near = 0} = {}) {
  if (!raining || muted || hidden) return {gain: 0, cutoff: 700};
  const o = clamp01(windowOpen), k = clamp01(near);
  const gain = .03 + .02 * k + o * (.05 + .05 * k);
  const cutoff = 700 + 600 * k + o * (2200 + 1200 * k);
  return {gain: +(gain*.55**walls).toFixed(4), cutoff: Math.round(cutoff*.68**walls)};
}

/** The dog-voice switch: on when its button says 關閉狗叫聲 / aria-pressed=true. Missing = muted. */
export function jrtVoiceOn(doc = globalThis.document) {
  const b = doc?.querySelector?.('button[aria-label="關閉狗叫聲"],button[aria-label="開啟狗叫聲"]');
  return !!b && b.getAttribute('aria-pressed') === 'true';
}

/** Two seconds of soft rain: pink-ish noise plus sparse droplet ticks; loops seamlessly enough. */
function rainBuffer(ctx) {
  const n = Math.floor(ctx.sampleRate * 2), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, drop = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0526;
      if (Math.random() < .0009) drop = .6 + Math.random() * .4;
      drop *= .985;
      d[i] = (b0 + b1 + b2 + w * .1848) * .11 + drop * w * .5;
    }
    // Fade the seam.
    const f = Math.floor(ctx.sampleRate * .03);
    for (let i = 0; i < f; i++) { const k = i / f; d[n - 1 - i] = d[n - 1 - i] * k + d[i] * (1 - k); }
  }
  return buf;
}

/** The rain loop through its low-pass, silent until the caller sets and connects the gain. */
export function rainLoop(ctx) {
  const gain = ctx.createGain(); gain.gain.value = 0;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 700; filter.Q.value = .4;
  const source = ctx.createBufferSource(); source.buffer = rainBuffer(ctx); source.loop = true;
  source.connect(filter).connect(gain);
  return {source, filter, gain};
}

/** Thunder: the rain noise at low speed through a low-pass envelope. */
export function rumbleSound(ctx, buffer, dest) {
  const noise=ctx.createBufferSource(),low=ctx.createBiquadFilter(),env=ctx.createGain();
  noise.buffer=buffer;noise.playbackRate.value=.26;
  low.type='lowpass';low.frequency.value=135;
  const t=ctx.currentTime;
  env.gain.setValueAtTime(0,t);
  env.gain.linearRampToValueAtTime(2.8,t+.22);
  env.gain.exponentialRampToValueAtTime(.001,t+3.6);
  noise.connect(low).connect(env).connect(dest);
  noise.start(t);noise.stop(t+3.7);
  return noise;
}

/**
 * isRaining(): weather is rain (the 天氣 select, kept in sync by the solar panel).
 * getWindowOpen(): 0..1 sash travel. getListener(): {dist (cm) or null, leaning}.
 */
export function installRoomRainAudio({isRaining = () => false, getWindowOpen = () => 0, getListener = () => null,
  isMuted = null, doc = globalThis.document, win = globalThis.window} = {}) {
  isMuted ||= () => !jrtVoiceOn(doc);
  let panner=null, lastPan=0;
  let ctx = null, gainNode = null, filter = null, source = null, target = {gain: 0, cutoff: 700}, idle = 0;
  let wasAudible = false, hardMute = false, muteMark = null, lastApplied = null, disposed = false;
  const ensure = () => {
    if (disposed || ctx || !isRaining()) return;
    const AC = win?.AudioContext || win?.webkitAudioContext; if (!AC) return;
    try {
      ctx = new AC();
      ({source, filter, gain: gainNode} = rainLoop(ctx));
      panner=ctx.createStereoPanner?.();
      gainNode.connect(panner||ctx.destination);
      panner?.connect(ctx.destination); source.start();
    } catch { ctx = null; }
  };
  // Audio needs a user gesture (iPad): create / resume on any tap, e.g. the dog-voice switch itself.
  const gesture = () => { ensure(); if (ctx && ctx.state !== 'running' && target.gain > 0) ctx.resume?.().catch?.(() => {}); };
  const onGesture = () => { gesture(); setTimeout(gesture, 0); };
  doc?.addEventListener?.('pointerup', onGesture, true);
  doc?.addEventListener?.('click', onGesture, true);
  // A global 'mute' (same event the dog voice listens to) silences until the voice switch changes.
  const onMute = () => { hardMute = true; muteMark = jrtVoiceOn(doc); };
  win?.addEventListener?.('mute', onMute);

  function compute() {
    if (hardMute && jrtVoiceOn(doc) !== muteMark) hardMute = false;
    const l = getListener?.() || {};
    const pan=rainPan(l.dx,l.dy,l.yaw);
    if(panner&&Math.abs(pan-lastPan)>.015){
      panner.pan.setTargetAtTime(pan,ctx.currentTime,.08);lastPan=pan;
    }
    const near = l.leaning ? 1 : l.dist == null ? .3 : nearWindowFactor(l.dist);
    return rainGain({raining: !!isRaining(), muted: hardMute || !!isMuted(), hidden: !!doc?.hidden,
      walls:l.walls, windowOpen: +getWindowOpen?.() || 0, near});
  }
  function tick(dt) {
    const next = compute();
    // Before a user gesture there may be a target but no AudioNodes yet.
    // Compare against the last scheduled values so small steps accumulate.
    const changed = !lastApplied || Math.abs(next.gain - lastApplied.gain) > .0015 ||
      Math.abs(next.cutoff - lastApplied.cutoff) > 40;
    target = next;
    if (!ctx) return;
    // Logged when the rain becomes audible, not while it goes on.
    const audible = next.gain > 0 && ctx.state === 'running';
    if (audible && !wasAudible) heard('rain');
    wasAudible = audible;
    if (changed) {
      const t = ctx.currentTime;
      gainNode.gain.setTargetAtTime(target.gain, t, .5);
      filter.frequency.setTargetAtTime(target.cutoff, t, .4);
      lastApplied = target;
    }
    // Suspend after a few silent seconds (battery); resume when audible again.
    if (target.gain > 0) { idle = 0; if (ctx.state === 'suspended') ctx.resume?.().catch?.(() => {}); }
    else if ((idle += Math.max(0, dt || 0)) > 3 && ctx.state === 'running') ctx.suspend?.().catch?.(() => {});
  }
  return {
    tick,
    rumble(){
      if(!ctx||!source||compute().gain<=0)return;
      rumbleSound(ctx,source.buffer,gainNode);
      heard('thunder');
    },
    get target() { return {...target}; },
    get running() { return ctx?.state === 'running'; },
    get level() { return gainNode ? gainNode.gain.value : 0; },
    dispose() {
      disposed = true;
      doc?.removeEventListener?.('pointerup', onGesture, true); doc?.removeEventListener?.('click', onGesture, true);
      win?.removeEventListener?.('mute', onMute);
      try { source?.stop(); } catch {} ctx?.close?.(); ctx = null;
    }
  };
}
