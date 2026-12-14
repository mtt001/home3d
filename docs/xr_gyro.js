const wrap = value => Math.atan2(Math.sin(value), Math.cos(value));

// Optional phone look control for FPV. Permission is requested only from the
// user's button click, as required by iOS Safari.
export function createXRGyro({host, onLook, THREE = globalThis.THREE}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'fpv-gyro-toggle';
  button.textContent = '📱 轉動看四周';
  button.setAttribute('aria-pressed', 'false');
  const style = document.createElement('style');
  style.textContent = `.fpv-gyro-toggle{position:absolute;z-index:35;right:14px;top:108px;pointer-events:auto;border:1px solid #ffffff55;border-radius:999px;background:#101820dd;color:white;padding:10px 14px;min-height:42px;font:600 13px system-ui,sans-serif;backdrop-filter:blur(12px);touch-action:manipulation}.fpv-gyro-toggle[aria-pressed="true"]{background:#176b58ed}@media(max-width:699px){.fpv-gyro-toggle{right:12px;top:auto;bottom:calc(env(safe-area-inset-bottom,0px) + 86px);padding:9px 11px;font-size:12px}}`;
  const help = document.createElement('div');
  help.className = 'fpv-gyro-help'; help.hidden = true; help.setAttribute('role', 'status');
  help.textContent = 'iPhone／iPad 記住了「不允許」。解法：完全關閉 Safari（或主畫面 App）再重開，回到這裡點「📱 轉動看四周」並選「允許」。仍不行：設定 › App › Safari › 進階 › 網站資料，刪除 github.io 後再試。';
  help.style.cssText = 'position:absolute;z-index:36;right:max(12px,env(safe-area-inset-right));top:calc(max(52px,env(safe-area-inset-top) + 40px) + 56px);max-width:min(340px,80vw);padding:10px 12px;border-radius:12px;background:#101820ee;color:#fff;font:14px/1.45 system-ui,sans-serif;pointer-events:auto';
  help.addEventListener('click', () => { help.hidden = true; });
  let helpTimer = 0;
  const showHelp = () => { help.hidden = false; clearTimeout(helpTimer); helpTimer = setTimeout(() => { help.hidden = true; }, 15000); };
  host.append(style, button, help);
  let enabled = false, pending = false, generation = 0, last = null, base = null, lastSignal = 0, output = null, lastYaw = null;
  let smoothYaw = null, smoothPitch = null, timer = 0;
  const screenRotation = () => (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;
  const stop = (message = '') => {
    generation++; pending = false; enabled = false; last = base = smoothYaw = smoothPitch = output = lastYaw = null;
    clearInterval(timer); timer = 0;
    window.removeEventListener('deviceorientation', sample);
    screen.orientation?.removeEventListener?.('change', orientationChanged);
    button.setAttribute('aria-pressed', 'false');
    button.textContent = message || '📱 轉動看四周';
    if (message === '方向感測權限遭拒') { button.textContent = '方向感測被拒・點看解法'; showHelp(); } else if (!message) help.hidden = true;
  };
  function orientationChanged() {
    // Rebase after rotation so the current view remains continuous.
    last = base = null; smoothYaw = smoothPitch = lastYaw = null; output = null;
  }
  function sample(event) {
    if (event.alpha == null || event.beta == null || event.gamma == null) return;
    const angle = screenRotation(), rotation = THREE?.Euler && THREE?.Vector3
      ? new THREE.Quaternion().setFromEuler(new THREE.Euler(event.beta * Math.PI / 180, event.gamma * Math.PI / 180, event.alpha * Math.PI / 180, 'ZXY'))
      : null;
    let fx, fy, fz;
    if (rotation) {
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(rotation);
      const c = Math.cos(angle), s = Math.sin(angle);
      fx = forward.x * c - forward.y * s; fy = forward.x * s + forward.y * c; fz = forward.z;
    } else {
      const a = event.alpha * Math.PI / 180, b = event.beta * Math.PI / 180, g = event.gamma * Math.PI / 180;
      fx = -Math.sin(a) * Math.cos(b) * Math.cos(g) - Math.cos(a) * Math.sin(g);
      fy = Math.sin(b) * Math.cos(g);
      fz = -Math.cos(a) * Math.cos(b) * Math.cos(g) + Math.sin(a) * Math.sin(g);
      const c = Math.cos(angle), s = Math.sin(angle), x = fx * c - fy * s; fy = fx * s + fy * c; fx = x;
    }
    const pitch = Math.asin(Math.max(-1, Math.min(1, fy)));
    let yaw = Math.atan2(fx, -fz);
    if (Math.hypot(fx, fz) < 1e-5 && lastYaw != null) yaw = lastYaw;
    lastYaw = yaw;
    if (!base) { base = {yaw, pitch}; last = {yaw, pitch}; smoothYaw = smoothPitch = 0; output = {yaw:0, pitch:0}; lastSignal = Date.now(); return; }
    const dy = wrap(yaw - last.yaw), dp = pitch - last.pitch;
    last = {yaw, pitch}; lastSignal = Date.now();
    // Recalibrate on discontinuities instead of allowing the offset to drift.
    if (Math.abs(dy) > .65 || Math.abs(dp) > .55) { base = {yaw, pitch}; smoothYaw = smoothPitch = 0; output = {yaw:0, pitch:0}; return; }
    const targetYaw = wrap(yaw - base.yaw), targetPitch = pitch - base.pitch;
    smoothYaw = smoothYaw + wrap(targetYaw - smoothYaw) * .28;
    smoothPitch = smoothPitch + (targetPitch - smoothPitch) * .28;
    const deliveredYaw = wrap(smoothYaw), deliveredPitch = Math.max(-1.25, Math.min(1.25, smoothPitch));
    onLook(wrap(deliveredYaw - output.yaw), deliveredPitch - output.pitch);
    output = {yaw:deliveredYaw, pitch:deliveredPitch};
  }
  function enable() {
    if (pending || enabled) return;
    if (!('DeviceOrientationEvent' in window)) { stop('不支援手機方向感測'); return; }
    const permission = DeviceOrientationEvent.requestPermission;
    pending = true; const request = ++generation;
    let grant;
    try { grant = typeof permission === 'function' ? permission.call(DeviceOrientationEvent) : Promise.resolve('granted'); }
    catch { pending = false; stop('方向感測權限遭拒'); return; }
    Promise.resolve(grant).then(result => {
      if (request !== generation || !pending) return;
      pending = false;
      if (result !== 'granted') { stop('方向感測權限遭拒'); return; }
      enabled = true; base = last = output = null; lastSignal = Date.now();
      button.setAttribute('aria-pressed', 'true'); button.textContent = '📱 感測中・點按關閉';
      window.addEventListener('deviceorientation', sample);
      screen.orientation?.addEventListener?.('change', orientationChanged);
      timer = window.setInterval(() => { if (enabled && Date.now() - lastSignal > 3500) stop('無方向訊號・點按重試'); }, 500);
    }).catch(() => { if (request === generation) { pending = false; stop('方向感測權限遭拒'); } });
  }
  button.addEventListener('click', () => enabled ? stop() : enable());
  return {setActive(active) { button.hidden = !active; if (!active) { stop(); help.hidden = true; } }, stop, destroy() { stop(); clearTimeout(helpTimer); button.remove(); help.remove(); style.remove(); }};
}
