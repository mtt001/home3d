const CUES = new Set(['bark', 'call', 'ready', 'pick', 'pet', 'find', 'bow', 'invite', 'chase', 'pant', 'squeak']);

// iPad Safari only treats touchend / pointerup / click as a user activation, not a touch's pointerdown.
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];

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
    const detail = { id: '狗-1', action: 'bark', result: { played: false, reason: '' } };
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
    const { id, action, result } = event.detail || {};
    const answer = (played, reason = '') => { if (result) Object.assign(result, { played, reason }); };
    if (!wanted) return answer(false, '叫聲已關閉：到「狗狗互動」打開 🔊 叫聲');
    if (!enabled || !context) return answer(false, '聲音還沒開：先點一下畫面，再說一次');
    if (context.state !== 'running') { context.resume?.().catch(() => {}); return answer(false, '聲音被系統暫停：點一下畫面後再試'); }
    if (document.hidden || !CUES.has(action) || !/[12]$/.test(String(id))) return answer(false, '這個動作沒有叫聲');
    const now = performance.now(); if (action !== 'bark' && now - last < 420) return answer(false, '剛叫過'); last = now;
    answer(true);
    const second = /2$/.test(String(id));
    const squeak=action==='squeak', pant=action==='pant';
    const huff = pant || action === 'bow' || action === 'pet';
    const bursts = action==='bark'?3:squeak?1:pant?2:action==='invite' ? 2 : action==='chase' ? 1 : second && !huff ? 2 : 1;
    const pitch = action==='bark'?225:squeak?810:action==='invite' ? 235 : action==='chase' ? 265 : action==='call' ? 210 : 165;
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
