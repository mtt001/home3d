import { dogVoiceCuts } from './dog_voice_cuts.js';
import { heard } from './sound_log.js';
const CUES = new Set(['bark', 'call', 'ready', 'pick', 'pet', 'find', 'bow', 'invite', 'chase', 'pant', 'squeak', 'tug']);

// iPad Safari only treats touchend / pointerup / click as a user activation, not a touch's pointerdown.
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
// Quiet hours (owner 12/21): no barks from 21:00 to 06:00 on the viewer's clock, so nobody is
// woken up. No exception, not even the 🐶 測試叫聲 button (owner 12/21: 「先停止狗叫」).
// Taipei time, like the page's routine, whatever time zone the device is set to.
let clock = () => new Date();
export const setClock = (fn) => { clock = fn || (() => new Date()); };
export const quietHours = (d = clock()) => { const h = new Date(+d + 8 * 3600000).getUTCHours(); return h >= 21 || h < 6; };

// Owner-selected recordings. Each bark file contains one or two complete barks.
const mealCuts = dogVoiceCuts;
const BARK = {
  maji: { single: dogVoiceCuts.single, double: dogVoiceCuts.double },
  sara: ['sara-single.mp3', 'sara-double.mp3']
};
const EXTRA = {
  pant: ['pant.mp3', 'pant-2.mp3', 'pant-3.mp3'],
  squeak: ['squeak.mp3', 'squeak-41.mp3', 'squeak-42.mp3', 'squeak-43.mp3', 'squeak-44.mp3', 'squeak-45.mp3', 'squeak-46.mp3', 'squeak-48.mp3']
};
const BARK_LEVEL = { 'sara-single.mp3': .65, 'sara-double.mp3': .85 };
// Attenuation from decoded mean levels, measured without playback. Never boost.
const EXTRA_LEVEL = {
  'pant.mp3': .50, 'pant-2.mp3': .22, 'pant-3.mp3': .22,
  'squeak.mp3': .44, 'squeak-41.mp3': .66, 'squeak-42.mp3': .14,
  'squeak-43.mp3': .89, 'squeak-44.mp3': .70, 'squeak-45.mp3': .86,
  'squeak-46.mp3': .73, 'squeak-48.mp3': .72
};
const VOICES = { tug: [[0, .62]], pet: [[.74, .6]], ready: [[1.46, .75], [2.33, .99]] };
const LEVEL = { tug: .7, pet: .55, ready: .5 };
const PANT_LIMIT = 1.55;

/** One recording of one dog, as the 「測試聲音」 page and its log name it. */
export const soundKey = (second, file, at) => 'd' + (second ? 1 : 0) + ':' + file + (at ? '@' + at : '');

/** Every recording of one dog by kind, for the 「狗叫」 page: each clip is a list of parts played in
 * a row, with the same level and pitch as in play. A kind she has no recording for is not listed. */
export function voiceClips(second) {
  const part = (file, level, more) => ({ file, level, fade: true, ...more });
  const bark = (file, level) => part(file, BARK_LEVEL[file] ?? level);
  const singles = second ? [BARK.sara[0]] : [...BARK.maji.single, ...dogVoiceCuts.ownerSingle];
  const doubles = second ? [BARK.sara[1]] : BARK.maji.double;
  const cut = (action) => VOICES[action].map(([at, length]) =>
    [{ file: 'dog_voices.mp3', at, length, tone: second ? 1.15 : 1, level: LEVEL[action] }]);
  const meal = (files, level) => files.map(file => [part(file, level)]);
  return {
    single: singles.map(f => [bark(f, .72)]),
    double: doubles.map(f => [bark(f, .55)]),
    triple: Array.from({ length: Math.max(singles.length, doubles.length) },
      (_, i) => [bark(doubles[i % doubles.length], .55), bark(singles[i % singles.length], .72)]),
    ...(second ? {} : { hungry: meal([...mealCuts.hungry, ...mealCuts.hungryDouble], .65), whine: meal(mealCuts.whine, .35) }),
    ready: cut('ready'), tug: cut('tug'), pet: cut('pet'),
    pant: EXTRA.pant.map(f => [part(f, EXTRA_LEVEL[f], { limit: PANT_LIMIT })]),
    squeak: EXTRA.squeak.map(f => [part(f, EXTRA_LEVEL[f])])
  };
}

export function installVoice(ui) {
  if (!ui || typeof ui.append !== 'function') throw new TypeError('A dog-play menu element is required');
  const button = document.createElement('button');
  button.type = 'button';
  const test = document.createElement('button');
  test.type = 'button'; test.textContent = '🐶 測試叫聲'; test.className = 'bark-test'; test.setAttribute('aria-label', '測試叫聲');
  ui.append(button, test);
  // On by default (owner 12/21). Browsers only allow sound after a tap, so the
  // first tap anywhere on the page unlocks audio; nothing plays before that.
  let wanted = true;
  try { wanted = globalThis.localStorage?.getItem('home3d.bark') !== 'off'; } catch {}
  let enabled = false;
  let context = null;
  let active = new Set();
  let last = -Infinity;
  const cancel = () => { for (const node of active) { try { node.stop(); } catch {} } active.clear(); mealNodes.clear(); };
  const previous = {};
  const choose = (action) => {
    const options = EXTRA[action].filter(file => buffers.has(file) && file !== previous[action]);
    if (!options.length) return null;
    return options[Math.min(options.length - 1, Math.floor(Math.random() * options.length))];
  };
  const rotation = {};
  const rotate = (key, files) => {
    const start = rotation[key] ?? 0;
    for (let n = 0; n < files.length; n++) {
      const i = (start + n) % files.length;
      if (buffers.has(files[i])) { rotation[key] = (i + 1) % files.length; return files[i]; }
    }
    return null;
  };
  let clipUntil = 0;   // while he listens on the 「狗叫」 page, the dogs' own sounds stay out of it
  const mealNodes = new Set();
  const stopMeal = () => { for (const node of mealNodes) { try { node.stop(); } catch {} } mealNodes.clear(); };
  const buffers = new Map();
  let whine = 0, majiDouble = 0, turn = 0;
  const loading = new Set();
  const load = (file) => {
    if (buffers.has(file) || loading.has(file) || !context?.decodeAudioData || typeof fetch !== 'function') return;
    loading.add(file);
    let url = './assets/' + file;
    try { url = new URL('./assets/' + file, import.meta.url).href; } catch {}
    fetch(url).then((r) => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
      .then((data) => new Promise((ok, no) => { const p = context.decodeAudioData(data, ok, no); p?.then?.(ok, no); }))
      .then((buffer) => buffers.set(file, buffer)).catch(() => {}).finally(() => loading.delete(file));
  };
  const loadSample = () => {
    for (const file of [...BARK.maji.single, ...BARK.maji.double, ...mealCuts.hungry, ...mealCuts.hungryDouble, ...mealCuts.whine, ...BARK.sara, 'dog_voices.mp3', ...Object.values(EXTRA).flat()]) load(file);
  };
  const play = (buffer, start, [at, length], tone, level, fade = false) => {
    const src = context.createBufferSource(), gain = context.createGain();
    src.buffer = buffer; src.playbackRate.value = tone;
    if (fade) {
      // Fade within the decoded audio, including the short pant excerpt.
      const duration = length / tone;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(level, start + Math.min(.012, duration / 4));
      gain.gain.setValueAtTime(level, start + Math.max(duration / 2, duration - .04));
      gain.gain.linearRampToValueAtTime(0, start + duration);
    } else gain.gain.value = level;
    src.connect(gain); gain.connect(context.destination);
    src.onended = () => active.delete(src); active.add(src);
    src.start(start, at, length);
    return src;
  };
  const whole = (file, start, level, limit = Infinity) => {
    const buffer = buffers.get(file);
    const length = Math.min(buffer.duration, limit);
    play(buffer, start, [0, length], 1, level, true);
    return length;
  };
  const notify = () => window.dispatchEvent?.(new Event('home3d:voice-status'));
  const paint = () => {
    button.textContent = wanted ? '🔊 叫聲開' : '🔇 叫聲關';
    button.setAttribute('aria-pressed', String(wanted));
    button.setAttribute('aria-label', wanted ? '關閉狗叫聲' : '開啟狗叫聲');
    notify();
  };
  const remember = () => { try { globalThis.localStorage?.setItem('home3d.bark', wanted ? 'on' : 'off'); } catch {} };
  let testRevision = 0;
  const resetTest = () => {
    testRevision++; clearTimeout(test.timer); test.textContent = '🐶 測試叫聲'; notify();
  };
  const disable = () => { resetTest(); enabled = false; wanted = false; cancel(); paint(); remember(); };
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
    const revision = ++testRevision;
    if (!wanted) {
      test.textContent = '🔇 叫聲已關閉：請先開啟叫聲'; notify();
      clearTimeout(test.timer); test.timer = setTimeout(() => { test.textContent = '🐶 測試叫聲'; notify(); }, 2500);
      return;
    }
    const unlocked = await unlock();
    if (revision !== testRevision || !wanted) return;
    if (unlocked && context?.state === 'running') enabled = true;
    const detail = { id: '狗-1', action: 'bark', manual: true, result: { played: false, reason: '' } };
    cue({ detail });
    test.textContent = detail.result.played ? '🐶 汪汪汪！' : '🔇 ' + (detail.result.reason || '沒有聲音');
    notify();
    clearTimeout(test.timer); test.timer = setTimeout(() => { test.textContent = '🐶 測試叫聲'; notify(); }, 2500);
  };
  const onVisibility = () => { if (document.hidden) cancel(); };
  const onMute = () => { if (enabled) cancel(); };
  const onClick = async () => {
    if (enabled || wanted && context?.state === 'running') { disable(); return; }
    resetTest();
    if (!await unlock()) return;
    wanted = enabled = true; paint(); remember();
  };
  const cue = (event) => {
    const detail = event.detail || {};
    const { id, action, times = 3 } = detail;
    // The answer goes on the cue itself, so that any listener (the 「狗叫」 page) can read what happened.
    const result = detail.result ||= { played: false, reason: '' };
    const answer = (played, reason = '') => { Object.assign(result, { played, reason }); };
    if (quietHours()) return answer(false, '🌙 21:00–06:00 安靜時間，狗狗不叫');
    if (!wanted) return answer(false, '叫聲已關閉：到「狗狗互動」打開 🔊 叫聲');
    if (!enabled || !context) return answer(false, '聲音還沒開：先點一下畫面，再說一次');
    if (context.state !== 'running') { context.resume?.().catch(() => {}); return answer(false, '聲音被系統暫停：點一下畫面後再試'); }
    if (document.hidden || !CUES.has(action) || !/[12]$/.test(String(id))) return answer(false, '這個動作沒有叫聲');
    if (action === 'bow') return answer(false, '這個動作沒有錄音');
    if (performance.now() < clipUntil) return answer(false, '正在試聽叫聲');
    const second = /2$/.test(String(id));
    const count = action === 'bark' ? Math.max(1, Math.min(3, Math.trunc(times) || 1))
      : action === 'invite' || action === 'chase' ? (turn % 2 ? 1 : 2) : 1;
    if (!second && (count === 1 || count === 3)) dogVoiceCuts.ownerSingle.forEach(load);
    const single = second ? BARK.sara[0] : (count === 1 || count === 3 ? rotate('single', [...BARK.maji.single, ...dogVoiceCuts.ownerSingle]) : null);
    const double = second ? BARK.sara[1] : (count >= 2 ? rotate('double', BARK.maji.double) : null);
    const extra = EXTRA[action] ? choose(action) : null;
    if (EXTRA[action] && !extra) return answer(false, '沒有可用且不同於上一段的錄音');
    const required = VOICES[action] ? ['dog_voices.mp3']
      : EXTRA[action] ? [extra]
      : count === 1 ? [single] : count === 2 ? [double] : [double, single];
    if (required.some(file => !buffers.has(file))) return answer(false, '聲音錄音尚未載入');
    // Include the scheduling offset, playback rate and the gap before a third bark.
    const duration = VOICES[action] ? VOICES[action][whine % VOICES[action].length][1] / (second ? 1.15 : 1)
      : EXTRA[action] ? Math.min(buffers.get(extra).duration, action === 'pant' ? PANT_LIMIT : Infinity)
      : count === 3 ? buffers.get(double).duration + .12 + buffers.get(single).duration
      : buffers.get(count === 2 ? double : single).duration;
    const wall = +clock() + 8 * 3600000;
    const end = new Date(wall);
    end.setUTCHours(21, 0, 0, 0);
    if (wall + (duration + .01) * 1000 >= +end) return answer(false, '🌙 聲音將跨越 21:00 安靜時間');
    const now = performance.now(); if (action !== 'bark' && now - last < 420) return answer(false, '剛叫過'); last = now;
    if (VOICES[action]) {
      const clips = VOICES[action];
      const clip = clips[whine++ % clips.length];
      play(buffers.get('dog_voices.mp3'), context.currentTime + .01, clip, second ? 1.15 : 1, LEVEL[action]);
      heard(soundKey(second, 'dog_voices.mp3', clip[0]));
    } else if (EXTRA[action]) {
      const file = extra;
      whole(file, context.currentTime + .01, EXTRA_LEVEL[file], action === 'pant' ? PANT_LIMIT : Infinity);
      previous[action] = file;
      heard(soundKey(second, file));
    } else {
      const start = context.currentTime + .01;
      if (count === 1) whole(single, start, (BARK_LEVEL[single] ?? .72));
      else {
        const length = whole(double, start, (BARK_LEVEL[double] ?? .55));

        if (count === 3) whole(single, start + length + .12, (BARK_LEVEL[single] ?? .72));
      }
      for (const file of count === 1 ? [single] : count === 2 ? [double] : [double, single]) heard(soundKey(second, file));
      if (action === 'invite' || action === 'chase') turn++;
    }
    answer(true);
  };
  const mealCue = ({detail = {}}) => {
    // Every phase change or interruption stops all previously scheduled meal sources.
    stopMeal();
    if (!['hungry', 'whine'].includes(detail.kind)) return;
    const answer = (played, reason = '') => { Object.assign(detail.result ||= {}, { played, reason }); };
    if (quietHours()) return answer(false, '🌙 21:00–06:00 安靜時間，狗狗不叫');
    if (!wanted) return answer(false, '叫聲已關閉');
    if (!enabled || context?.state !== 'running' || document.hidden) return answer(false, '聲音還沒開：先點一下畫面');
    if (performance.now() < clipUntil) return answer(false, '正在試聽叫聲');
    const key = detail.kind === 'hungry' && detail.double ? 'hungryDouble' : detail.kind;
    const file = rotate(key, mealCuts[key]);
    if (!file) return answer(false, '聲音錄音尚未載入');
    const duration = buffers.get(file).duration, wall = +clock() + 8 * 3600000;
    const end = new Date(wall); end.setUTCHours(21, 0, 0, 0);
    if (wall + (duration + .02) * 1000 >= +end) return answer(false, '🌙 聲音將跨越 21:00 安靜時間');
    const node = play(buffers.get(file), context.currentTime + .01, [0, duration], 1,
      detail.kind === 'whine' ? .35 : .65, true);
    mealNodes.add(node);
    heard(soundKey(false, file));
    answer(true);
  };
  // One recording chosen on the 「狗叫」 page. The rotation and the pause between barks are not touched.
  const clipNodes = new Set();
  const stopClip = () => { for (const node of clipNodes) { try { node.stop(); } catch {} } clipNodes.clear(); clipUntil = 0; };
  const clipCue = ({detail = {}}) => {
    const { parts, result } = detail;
    const answer = (played, reason = '', duration = 0) => { if (result) Object.assign(result, { played, reason, duration }); };
    stopClip();
    if (quietHours()) return answer(false, '🌙 21:00–06:00 安靜時間，狗狗不叫');
    if (!wanted) return answer(false, '叫聲已關閉');
    if (!enabled || !context) return answer(false, '聲音還沒開：先點一下畫面，再點一次');
    if (context.state !== 'running') { context.resume?.().catch(() => {}); return answer(false, '聲音被系統暫停：點一下畫面後再試'); }
    if (document.hidden || !parts?.length) return answer(false, '現在無法播放');
    if (parts.some(p => !buffers.has(p.file))) { parts.forEach(p => load(p.file)); return answer(false, '聲音還沒載入'); }
    const lengths = parts.map(p => p.length ?? Math.min(buffers.get(p.file).duration, p.limit ?? Infinity));
    const tone = (p) => p.tone ?? 1;
    const duration = parts.reduce((n, p, i) => n + lengths[i] / tone(p), .12 * (parts.length - 1));
    const wall = +clock() + 8 * 3600000;
    const end = new Date(wall); end.setUTCHours(21, 0, 0, 0);
    if (wall + (duration + .01) * 1000 >= +end) return answer(false, '🌙 聲音將跨越 21:00 安靜時間');
    let start = context.currentTime + .01;
    parts.forEach((p, i) => {
      clipNodes.add(play(buffers.get(p.file), start, [p.at ?? 0, lengths[i]], tone(p), p.level, p.fade));
      start += lengths[i] / tone(p) + .12;
    });
    clipUntil = performance.now() + duration * 1000 + 500;
    answer(true, '', duration);
  };
  const loadOwner = () => { if (context && enabled) dogVoiceCuts.ownerSingle.forEach(load); };
  window.addEventListener('home3d:dog-owner-load', loadOwner);
  window.addEventListener('home3d:dog-clip', clipCue); window.addEventListener('home3d:dog-clip-stop', stopClip);
  window.addEventListener('home3d:dog-meal-voice', mealCue);
  button.addEventListener('click', onClick); test.addEventListener('click', onTest); window.addEventListener('home3d:dog-cue', cue);
  for (const type of GESTURES) document.addEventListener(type, onGesture, true); document.addEventListener('visibilitychange', onVisibility); window.addEventListener('mute', onMute);
  return () => { testRevision++; clearTimeout(test.timer); enabled = false; cancel(); window.removeEventListener('home3d:dog-meal-voice', mealCue); window.removeEventListener('home3d:dog-owner-load', loadOwner); window.removeEventListener('home3d:dog-clip', clipCue); window.removeEventListener('home3d:dog-clip-stop', stopClip); button.removeEventListener('click', onClick); window.removeEventListener('home3d:dog-cue', cue); for (const type of GESTURES) document.removeEventListener(type, onGesture, true); document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('mute', onMute); test.removeEventListener('click', onTest); test.remove(); button.remove(); context?.close(); };
}
