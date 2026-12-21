const CUES = new Set(['call', 'ready', 'pick', 'pet', 'find', 'bow', 'invite', 'chase', 'pant', 'squeak']);

export function installVoice(ui) {
  if (!ui || typeof ui.append !== 'function') throw new TypeError('A dog-play menu element is required');
  const button = document.createElement('button');
  button.type = 'button';
  ui.append(button);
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
    try { if (globalThis.navigator?.audioSession) globalThis.navigator.audioSession.type = 'playback'; } catch {}
    try { context ||= new AC(); await context.resume(); } catch { return false; }
    return true;
  };
  const onGesture = async () => {
    if (!wanted || enabled) return;
    if (await unlock() && wanted) enabled = true;
  };
  const onVisibility = () => { if (document.hidden) cancel(); };
  const onMute = () => { if (enabled) cancel(); };
  const onClick = async () => {
    if (enabled || wanted && context?.state === 'running') { disable(); return; }
    if (!await unlock()) return;
    wanted = enabled = true; paint(); remember();
  };
  const cue = (event) => {
    const { id, action } = event.detail || {};
    if (!enabled || document.hidden || !CUES.has(action) || !/[12]$/.test(String(id)) || !context || context.state !== 'running') return;
    const now = performance.now(); if (now - last < 420) return; last = now;
    const second = /2$/.test(String(id));
    const squeak=action==='squeak', pant=action==='pant';
    const huff = pant || action === 'bow' || action === 'pet';
    const bursts = squeak?1:pant?2:action==='invite' ? 2 : action==='chase' ? 1 : second && !huff ? 2 : 1;
    const pitch = squeak?810:action==='invite' ? 235 : action==='chase' ? 265 : action==='call' ? 210 : 165;
    for (let i = 0; i < bursts; i++) {
      const start = context.currentTime + i * (action==='invite' ? .19 : .13);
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
  button.addEventListener('click', onClick); window.addEventListener('home3d:dog-cue', cue);
  document.addEventListener('pointerdown', onGesture, true); document.addEventListener('keydown', onGesture, true); document.addEventListener('visibilitychange', onVisibility); window.addEventListener('mute', onMute);
  return () => { enabled = false; cancel(); button.removeEventListener('click', onClick); window.removeEventListener('home3d:dog-cue', cue); document.removeEventListener('pointerdown', onGesture, true); document.removeEventListener('keydown', onGesture, true); document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('mute', onMute); button.remove(); context?.close(); };
}
