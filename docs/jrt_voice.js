const CUES = new Set(['call', 'ready', 'pick', 'pet', 'find', 'bow', 'invite', 'chase', 'pant', 'squeak']);

export function installVoice(ui) {
  if (!ui || typeof ui.append !== 'function') throw new TypeError('A dog-play menu element is required');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '🔇 叫聲關';
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', '開啟狗叫聲');
  ui.append(button);
  let enabled = false;
  let context = null;
  let active = new Set();
  let last = -Infinity;
  const cancel = () => { for (const node of active) { try { node.stop(); } catch {} } active.clear(); };
  const disable = () => { enabled = false; cancel(); button.textContent = '🔇 叫聲關'; button.setAttribute('aria-pressed', 'false'); button.setAttribute('aria-label', '開啟狗叫聲'); };
  const onVisibility = () => { if (document.hidden) cancel(); };
  const onMute = () => { if (enabled) cancel(); };
  const onClick = async () => {
    if (enabled) { disable(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { context ||= new AC(); await context.resume(); } catch { return; }
    enabled = true;
    button.textContent = '🔊 叫聲開'; button.setAttribute('aria-pressed', 'true'); button.setAttribute('aria-label', '關閉狗叫聲');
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
      const buffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.09), context.sampleRate);
      const data = buffer.getChannelData(0); for (let n = 0; n < data.length; n++) data[n] = Math.random() * 2 - 1;
      noise.buffer = buffer; filter.type = 'lowpass'; filter.frequency.value = squeak?2900:pant?1080:huff?750:1500;
      osc.type = squeak?'sine':huff?'sine':'sawtooth'; osc.frequency.setValueAtTime((huff ? 95 : pitch*(1-.12*i)) * (second ? 1.32 : 1), start);
      osc.frequency.exponentialRampToValueAtTime(squeak?1560:(second?430:320)*(huff?.45:.94+Math.random()*.12),start+.022);
      osc.frequency.exponentialRampToValueAtTime(squeak?640:second?155:110, start + 0.095);
      gain.gain.setValueAtTime(0.0001, start); gain.gain.exponentialRampToValueAtTime(pant?.009:squeak?.026:huff?.025:.065, start + 0.012); gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);
      noiseGain.gain.value = squeak?.04:pant?2.6:huff?1.7:.52;
      osc.connect(filter).connect(gain).connect(context.destination); noise.connect(noiseGain).connect(filter);
      active.add(osc); active.add(noise); osc.onended = () => active.delete(osc); noise.onended = () => active.delete(noise);
      osc.start(start); osc.stop(start + 0.105); noise.start(start); noise.stop(start + 0.085);
    }
  };
  button.addEventListener('click', onClick); window.addEventListener('home3d:dog-cue', cue); document.addEventListener('visibilitychange', onVisibility); window.addEventListener('mute', onMute);
  return () => { disable(); button.removeEventListener('click', onClick); window.removeEventListener('home3d:dog-cue', cue); document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('mute', onMute); button.remove(); context?.close(); };
}
