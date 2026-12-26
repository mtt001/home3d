// One footfall per beat. Exercise time is the only clock: do not use an
// independent interval which can drift from the 180-step animation.
import {heard} from './sound_log.js';

const VOLUME = 'home3d.jog.volume', ENABLED = 'home3d.jog.beat';
const clampVolume = n => Math.max(0, Math.min(100, Math.round(n)));

/** The volume he last chose for the beat; the default when none, or when he turned it right down. */
export function savedJogVolume(storage) {
  try { return clampVolume(+(storage ?? globalThis.localStorage)?.getItem(VOLUME)) || 45; } catch { return 45; }
}
/** A soft, quick wooden tick, slightly higher on the left. */
export function jogTick(ctx, number, at, volume, dest = ctx.destination) {
  const pitch = number % 2 ? 1160 : 980;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(pitch, at);
  osc.frequency.exponentialRampToValueAtTime(pitch*.58, at+.038);
  gain.gain.setValueAtTime(.00001, at);
  gain.gain.exponentialRampToValueAtTime(.12 * volume / 100, at+.003);
  gain.gain.exponentialRampToValueAtTime(.00001, at+.049);
  osc.connect(gain).connect(dest);
  osc.start(at); osc.stop(at+.052);
  return {osc, gain};
}

export function createJogBeat({unlock, changed, storage} = {}) {
  const read = key => { try { return (storage ?? globalThis.localStorage)?.getItem(key); } catch { return null; } };
  const write = (key,v) => { try { (storage ?? globalThis.localStorage)?.setItem(key,String(v)); } catch {} };
  const saved = read(VOLUME);
  let volume = saved != null && saved !== '' && Number.isFinite(+saved) ? clampVolume(+saved) : 45;
  let enabled = read(ENABLED) !== '0', muted = false, hidden = false;
  let ctx = null, last = null, step0 = 0, scheduled = 0, armed = false, blocked = false;
  const active = new Set();
  const soundOn = () => enabled && volume > 0 && !muted && !hidden;
  const notify = () => changed?.({enabled, volume, muted, blocked});
  function silence() {
    last = null; scheduled = 0;
    for (const osc of active) { try { osc.stop(); } catch {} }
    active.clear();
  }
  function release() {
    silence();
    ctx = null; armed = false; blocked = false;
  }
  // Called synchronously by the tap handler. The audio context is shared
  // with FPV footsteps and owned (and closed) by FPV.
  function arm() {
    armed = true;
    if (soundOn()) {
      try { ctx = unlock?.() || null; } catch { ctx = null; }
      blocked = !ctx || ctx.state === 'closed';
    }
    notify();
  }
  // A quiet stretch session must never overwrite the saved jog preference.
  let stretch=false, savedEnabled;
  function setStretch(on) {
    if (stretch===on) return;
    silence();
    if (on) savedEnabled=enabled;
    enabled=on ? false : savedEnabled;
    stretch=on;
    blocked=false;
    notify();
  }
  function toggle() {
    if (blocked && enabled && !muted) { arm(); return; }
    enabled = !enabled;
    if (!stretch) write(ENABLED, enabled ? 1 : 0);
    if (enabled) arm();
    else { silence(); notify(); }
  }
  function setVolume(value) {
    if (!Number.isFinite(value)) return;
    const wasSilent = volume === 0;
    volume = clampVolume(value);
    write(VOLUME, volume);
    if (!volume) silence();
    if (wasSilent && volume && enabled) arm();
    else notify();
  }
  function mute(value) {
    muted = !!value;
    if (muted) silence();
    if (!muted && armed) arm();
    else notify();
  }
  function visibility(value) {
    hidden = !!value; silence();
    if (!hidden && soundOn() && ctx && ctx.state !== 'running') {
      try { ctx.resume?.()?.catch?.(() => {}); } catch {}
    }
  }
  function click(number, at) {
    const {osc, gain} = jogTick(ctx, number, at, volume);
    active.add(osc);
    osc.onended = () => { active.delete(osc); osc.disconnect?.(); gain.disconnect?.(); };
    heard('jog');
  }
  function update(state) {
    if (!armed) return;
    if (state?.playback?.paused) { if(last!==null) silence(); return; }
    // iOS requires the original tap to prime the audio context. Keep it
    // armed, but silent, during the optional six-minute warm-up.
    if (state?.active && !state.ending && state.course?.phase===0) {
      if(last!==null) silence();
      return;
    }
    // Allow the last 52 ms tick to decay across the jog-to-walk blend.
    if (state?.active && !state.ending && state.course?.phase===2 &&
        state.course.steps===state.course.target && state.seconds===0) return;
    if (state?.program !== 'jog' || !state.active || state.ending) { release(); return; }
    if (!soundOn()) return;
    const suspended = ctx?.state !== 'running';
    if (blocked !== suspended) { blocked = suspended; notify(); }
    if (suspended) { if (last !== null) silence(); return; }
    const {seconds, count, total} = state;
    if (!(total>0) || !Number.isFinite(seconds) || !Number.isFinite(count)) return;
    // Discontinuity, restart, or return from a hidden tab: only the NEXT
    // landing is eligible. Never replay a backlog of missed beats. A slow
    // frame is not a discontinuity (the exercise clock steps up to 0.5 s).
    const step = last === null ? 0 : seconds-last;
    if (last === null || step < 0 || step > .6) {
      silence(); scheduled = count; step0 = 0;
    } else step0 = step;
    last = seconds;
    // Keep the next tick queued, so a hitch or a slow page does not drop it.
    const horizon = Math.max(.32, Math.min(.7, step0*1.5));
    try {
      if (count > scheduled) {
        // A tick that would sound late is left out rather than played off the foot.
        if (seconds - count*60/total <= .02) click(count, ctx.currentTime);
        scheduled = count;
      }
      for (let next = scheduled+1; next <= (state.course?.target ?? Infinity); next++) {
        const lead = next*60/total - seconds;
        if (lead > horizon) break;
        if (lead >= 0) click(next, ctx.currentTime + lead);
        scheduled = next;
      }
    } catch {
      // Missing Web Audio support must not stop the motion.
      silence(); ctx = null; blocked = true; notify();
    }
  }
  notify();
  return {setStretch, arm, release, suspend:silence, toggle, setVolume, mute, visibility, update};
}
