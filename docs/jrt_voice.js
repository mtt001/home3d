const CUES = new Set(['bark', 'call', 'ready', 'pick', 'pet', 'find', 'bow', 'invite', 'chase', 'pant', 'squeak', 'tug']);

// iPad Safari only treats touchend / pointerup / click as a user activation, not a touch's pointerdown.
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
// Quiet hours (owner 12/21): no barks from 21:00 to 06:00 on the viewer's clock, so nobody is
// woken up. No exception, not even the 🐶 測試叫聲 button (owner 12/21: 「先停止狗叫」).
// Taipei time, like the page's routine, whatever time zone the device is set to.
let clock = () => new Date();
export const setClock = (fn) => { clock = fn || (() => new Date()); };
export const quietHours = (d = clock()) => { const h = new Date(+d + 8 * 3600000).getUTCHours(); return h >= 21 || h < 6; };

export function installVoice(ui) {
  if (!ui || typeof ui.append !== 'function') throw new TypeError('A dog-play menu element is required');
  const button = document.createElement('button');
  button.type = 'button';
  const test = document.createElement('button');
  test.type = 'button'; test.textContent = '🐶 測試叫聲'; test.className = 'bark-test';
  ui.append(button, test);
  // On by default (owner 12/21). Browsers only allow sound after a tap, so the
  // first tap anywhere on the page unlocks audio; nothing plays before that.
  let wanted = true;
  try { wanted = globalThis.localStorage?.getItem('home3d.bark') !== 'off'; } catch {}
  let enabled = false;
  let context = null;
  let active = new Set();
  let last = -Infinity;
  const cancel = () => { for (const node of active) { try { node.stop(); } catch {} } active.clear(); };
  let roughCurve = null;
  // A real recording (owner 12/21: the synthesised bark sounded strange). CC0 "dog barking mono"
  // by Brandon Morris, OpenGameArt; four separate barks, trimmed by offset. Synth is the fallback.
  const BARKS = [[0, .215], [.505, .235], [1.105, .19], [1.67, .27]];
  // More voices (owner 12/21: 「there should be different kind of dog bark」), CC0, see LICENSES.md:
  // a play growl for tug, a contented grunt when petted, an eager whine while waiting for the throw.
  const VOICES = { tug: [[0, .62]], pet: [[.74, .6]], ready: [[1.46, .75], [2.33, .99]] };
  const LEVEL = { tug: .7, pet: .55, ready: .5 };
  let sample = null, voices = null, take = 0, whine = 0;
  const loading = new Set();
  const load = (file, done) => {
    if (loading.has(file) || !context?.decodeAudioData || typeof fetch !== 'function') return;
    loading.add(file);
    let url = './assets/' + file;
    try { url = new URL('./assets/' + file, import.meta.url).href; } catch {}
    fetch(url).then((r) => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
      .then((data) => new Promise((ok, no) => { const p = context.decodeAudioData(data, ok, no); p?.then?.(ok, no); }))
      .then(done).catch(() => loading.delete(file));
  };
  const loadSample = () => {
    load('dog_bark.mp3', (buffer) => { sample = buffer; });
    load('dog_voices.mp3', (buffer) => { voices = buffer; });
  };
  const play = (buffer, start, [at, length], tone, level) => {
    const src = context.createBufferSource(), gain = context.createGain();
    src.buffer = buffer; src.playbackRate.value = tone; gain.gain.value = level;
    src.connect(gain); gain.connect(context.destination);
    src.onended = () => active.delete(src); active.add(src);
    src.start(start, at, length);
  };
  const yap = (start, tone = 1, loud = 1) => {
    const ctx = context, dur = .15 + Math.random() * .03;
    if (sample) {
      play(sample, start, BARKS[take++ % BARKS.length], tone, .95 * loud);
      return;
    }
    roughCurve ||= (() => { const c = new Float32Array(1024); for (let n = 0; n < 1024; n++) { const x = n / 511.5 - 1; c[n] = Math.tanh(3.2 * x); } return c; })();
    const voice = ctx.createOscillator(), sub = ctx.createOscillator(), subGain = ctx.createGain();
    const shaper = ctx.createWaveShaper(), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), f1g = ctx.createGain(), f2g = ctx.createGain();
    const air = ctx.createBufferSource(), airGain = ctx.createGain(), airBand = ctx.createBiquadFilter(), out = ctx.createGain(), low = ctx.createBiquadFilter();
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .2), ctx.sampleRate), data = buffer.getChannelData(0);
    for (let n = 0; n < data.length; n++) data[n] = Math.random() * 2 - 1;
    const base = 560 * tone * (.95 + Math.random() * .1);
    voice.type = 'sawtooth'; sub.type = 'square';
    // 「ar-f」: quick rise, short hold, then a falling tail.
    voice.frequency.setValueAtTime(base * .78, start);
    voice.frequency.exponentialRampToValueAtTime(base * 1.28, start + .035);
    voice.frequency.exponentialRampToValueAtTime(base * .72, start + dur);
    sub.frequency.setValueAtTime(base * .39, start);
    sub.frequency.exponentialRampToValueAtTime(base * .64, start + .035);
    sub.frequency.exponentialRampToValueAtTime(base * .36, start + dur);
    subGain.gain.value = .35;
    shaper.curve = roughCurve;
    f1.type = 'bandpass'; f1.frequency.value = 1050 * tone; f1.Q.value = 2.2; f1g.gain.value = 1;
    f2.type = 'bandpass'; f2.frequency.value = 2500 * tone; f2.Q.value = 3; f2g.gain.value = .55;
    low.type = 'lowpass'; low.frequency.value = 5200;
    air.buffer = buffer; airBand.type = 'bandpass'; airBand.frequency.value = 1800; airBand.Q.value = .9; airGain.gain.value = .22;
    out.gain.setValueAtTime(.0001, start);
    out.gain.exponentialRampToValueAtTime(.55 * loud, start + .008);
    out.gain.setValueAtTime(.55 * loud, start + .05);
    out.gain.exponentialRampToValueAtTime(.0001, start + dur);
    voice.connect(shaper); sub.connect(subGain).connect(shaper);
    shaper.connect(f1).connect(f1g).connect(low); shaper.connect(f2).connect(f2g).connect(low);
    air.connect(airBand).connect(airGain).connect(low);
    low.connect(out).connect(ctx.destination);
    for (const node of [voice, sub, air]) { active.add(node); node.onended = () => active.delete(node); node.start(start); node.stop(start + dur + .02); }
  };
  const paint = () => {
    button.textContent = wanted ? '🔊 叫聲開' : '🔇 叫聲關';
    button.setAttribute('aria-pressed', String(wanted));
    button.setAttribute('aria-label', wanted ? '關閉狗叫聲' : '開啟狗叫聲');
  };
  const remember = () => { try { globalThis.localStorage?.setItem('home3d.bark', wanted ? 'on' : 'off'); } catch {} };
  const disable = () => { enabled = false; wanted = false; cancel(); paint(); remember(); };
  paint();
  // iPad: Web Audio follows the ringer switch unless the page asks for playback.
  const unlock = async () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    // Keep the mic's play-and-record session while voice commands listen.
    try { const session = globalThis.navigator?.audioSession; if (session && session.type !== 'play-and-record') session.type = 'playback'; } catch {}
    try { context ||= new AC(); await context.resume(); } catch { return false; }
    loadSample();
    return true;
  };
  const onGesture = async () => {
    if (!wanted || enabled && context?.state === 'running') return;
    if (await unlock() && wanted && context?.state === 'running') enabled = true;
  };
  // A tap is a user activation, so this always unlocks audio first, then barks.
  const onTest = async () => {
    if (!wanted) { wanted = true; paint(); remember(); }
    if (await unlock() && context?.state === 'running') enabled = true;
    const detail = { id: '狗-1', action: 'bark', manual: true, result: { played: false, reason: '' } };
    cue({ detail });
    test.textContent = detail.result.played ? '🐶 汪汪汪！' : '🔇 ' + (detail.result.reason || '沒有聲音');
    clearTimeout(test.timer); test.timer = setTimeout(() => { test.textContent = '🐶 測試叫聲'; }, 2500);
  };
  const onVisibility = () => { if (document.hidden) cancel(); };
  const onMute = () => { if (enabled) cancel(); };
  const onClick = async () => {
    if (enabled || wanted && context?.state === 'running') { disable(); return; }
    if (!await unlock()) return;
    wanted = enabled = true; paint(); remember();
  };
  const cue = (event) => {
    const { id, action, result, times = 3 } = event.detail || {};
    const answer = (played, reason = '') => { if (result) Object.assign(result, { played, reason }); };
    if (quietHours()) return answer(false, '🌙 21:00–06:00 安靜時間，狗狗不叫');
    if (!wanted) return answer(false, '叫聲已關閉：到「狗狗互動」打開 🔊 叫聲');
    if (!enabled || !context) return answer(false, '聲音還沒開：先點一下畫面，再說一次');
    if (context.state !== 'running') { context.resume?.().catch(() => {}); return answer(false, '聲音被系統暫停：點一下畫面後再試'); }
    if (document.hidden || !CUES.has(action) || !/[12]$/.test(String(id))) return answer(false, '這個動作沒有叫聲');
    const now = performance.now(); if (action !== 'bark' && now - last < 420) return answer(false, '剛叫過'); last = now;
    answer(true);
    const second = /2$/.test(String(id));
    if (voices && VOICES[action]) {
      const clips = VOICES[action];
      play(voices, context.currentTime + .01, clips[whine++ % clips.length], second ? 1.15 : 1, LEVEL[action]);
      return;
    }
    const squeak=action==='squeak', pant=action==='pant';
    const huff = pant || action === 'bow' || action === 'pet';
    const bursts = action==='bark'?3:squeak?1:pant?2:action==='invite' ? 2 : action==='chase' ? 1 : second && !huff ? 2 : 1;
    const pitch = action==='bark'?225:squeak?810:action==='invite' ? 235 : action==='chase' ? 265 : action==='call' ? 210 : 165;
    // Real barks: a Jack Russell 「汪」 is a short, bright, rough burst around 550–750 Hz with
    // vocal formants near 1 and 2.4 kHz (owner 12/21: the old low sawtooth sounded strange).
    if (!huff && !squeak) {
      const count = action === 'bark' ? times : bursts;
      for (let i = 0; i < count; i++) {
        const gap = action === 'bark' ? .3 : action === 'invite' ? .2 : .16;
        yap(context.currentTime + .01 + i * (gap + Math.random() * .04), (second ? 1.18 : 1) * (1 - .04 * i), action === 'bark' ? 1 : .8);
      }
      return;
    }
    for (let i = 0; i < bursts; i++) {
      const start = context.currentTime + i * (action==='invite' ? .19 : action==='bark' ? .24 : .13);
      const osc = context.createOscillator(), gain = context.createGain(), filter = context.createBiquadFilter();
      const noise = context.createBufferSource(), noiseGain = context.createGain();
      const buffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.15), context.sampleRate);
      const data = buffer.getChannelData(0); for (let n = 0; n < data.length; n++) data[n] = Math.random() * 2 - 1;
      noise.buffer = buffer; filter.type = 'lowpass'; filter.frequency.value = squeak?2900:pant?1080:huff?750:1500;
      osc.type = squeak?'sine':huff?'sine':'sawtooth'; osc.frequency.setValueAtTime((huff ? 95 : pitch*(1-.12*i)) * (second ? 1.32 : 1), start);
      osc.frequency.exponentialRampToValueAtTime(squeak?1560:(second?430:320)*(huff?.45:.94+Math.random()*.12),start+.022);
      osc.frequency.exponentialRampToValueAtTime(squeak?640:second?155:110, start + 0.15);
      // Loud enough to hear over the room on an iPad speaker (was 0.065 peak, 0.1 s).
      gain.gain.setValueAtTime(0.0001, start); gain.gain.exponentialRampToValueAtTime(pant?.05:squeak?.11:huff?.12:.34, start + 0.012); gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      noiseGain.gain.value = squeak?.04:pant?2.6:huff?1.7:.52;
      osc.connect(filter).connect(gain).connect(context.destination); noise.connect(noiseGain).connect(filter);
      active.add(osc); active.add(noise); osc.onended = () => active.delete(osc); noise.onended = () => active.delete(noise);
      osc.start(start); osc.stop(start + 0.165); noise.start(start); noise.stop(start + 0.14);
    }
  };
  button.addEventListener('click', onClick); test.addEventListener('click', onTest); window.addEventListener('home3d:dog-cue', cue);
  for (const type of GESTURES) document.addEventListener(type, onGesture, true); document.addEventListener('visibilitychange', onVisibility); window.addEventListener('mute', onMute);
  return () => { enabled = false; cancel(); button.removeEventListener('click', onClick); window.removeEventListener('home3d:dog-cue', cue); for (const type of GESTURES) document.removeEventListener(type, onGesture, true); document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('mute', onMute); button.remove(); context?.close(); };
}
