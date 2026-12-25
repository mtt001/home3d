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
  // A real recording (owner 12/21: the synthesised bark sounded strange). CC0 "dog barking mono"
  // by Brandon Morris, OpenGameArt; four separate barks, trimmed by offset.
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
    play(sample, start, BARKS[take++ % BARKS.length], tone, .95 * loud);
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
    try { context ||= new AC(); if (context.state !== 'running') await context.resume(); } catch { return false; }
    loadSample();
    return true;
  };
  const onGesture = async () => {
    if (enabled && context?.state === 'running') { loadSample(); return; }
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
    const recordedBark = ['bark', 'call', 'pick', 'find', 'invite', 'chase'].includes(action);
    if (recordedBark ? !sample : VOICES[action] ? !voices : true) {
      return answer(false, recordedBark ? '叫聲錄音尚未載入' : VOICES[action] ? '聲音錄音尚未載入' : '這個動作沒有錄音');
    }
    const now = performance.now(); if (action !== 'bark' && now - last < 420) return answer(false, '剛叫過'); last = now;
    const second = /2$/.test(String(id));
    if (VOICES[action]) {
      const clips = VOICES[action];
      play(voices, context.currentTime + .01, clips[whine++ % clips.length], second ? 1.15 : 1, LEVEL[action]);
    } else {
      const bursts = action === 'bark' ? times : action === 'invite' ? 2 : action === 'chase' ? 1 : second ? 2 : 1;
      for (let i = 0; i < bursts; i++) {
        const gap = action === 'bark' ? .3 : action === 'invite' ? .2 : .16;
        yap(context.currentTime + .01 + i * (gap + Math.random() * .04), (second ? 1.18 : 1) * (1 - .04 * i), action === 'bark' ? 1 : .8);
      }
    }
    answer(true);
  };
  button.addEventListener('click', onClick); test.addEventListener('click', onTest); window.addEventListener('home3d:dog-cue', cue);
  for (const type of GESTURES) document.addEventListener(type, onGesture, true); document.addEventListener('visibilitychange', onVisibility); window.addEventListener('mute', onMute);
  return () => { enabled = false; cancel(); button.removeEventListener('click', onClick); window.removeEventListener('home3d:dog-cue', cue); for (const type of GESTURES) document.removeEventListener(type, onGesture, true); document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('mute', onMute); test.removeEventListener('click', onTest); test.remove(); button.remove(); context?.close(); };
}
