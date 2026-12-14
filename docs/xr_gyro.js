const wrap = value => Math.atan2(Math.sin(value), Math.cos(value));

// Optional phone look control for FPV. Permission is requested only from the
// user's button click, as required by iOS Safari.
export function createXRGyro({host, onLook}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'fpv-gyro-toggle';
  button.textContent = '📱 轉動看四周';
  button.setAttribute('aria-pressed', 'false');
  const style = document.createElement('style');
  style.textContent = `.fpv-gyro-toggle{position:absolute;z-index:35;right:14px;top:108px;pointer-events:auto;border:1px solid #ffffff55;border-radius:999px;background:#101820dd;color:white;padding:10px 14px;min-height:42px;font:600 13px system-ui,sans-serif;backdrop-filter:blur(12px);touch-action:manipulation}.fpv-gyro-toggle[aria-pressed="true"]{background:#176b58ed}@media(max-width:699px){.fpv-gyro-toggle{right:12px;top:108px;padding:9px 11px;font-size:12px}}`;
  host.append(style, button);
  let enabled = false, last = null, base = null, lastSignal = 0, output = null;
  let smoothYaw = null, smoothPitch = null, timer = 0;
  const screenRotation = () => (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;
  const stop = (message = '') => {
    if (!enabled && !message) return;
    enabled = false; last = base = smoothYaw = smoothPitch = output = null;
    clearInterval(timer); timer = 0;
    window.removeEventListener('deviceorientation', sample);
    screen.orientation?.removeEventListener?.('change', orientationChanged);
    button.setAttribute('aria-pressed', 'false');
    button.textContent = message || '📱 轉動看四周';
  };
  function orientationChanged() {
    // Keep the view continuous when the browser rotates the screen.
    last = null; base = null; smoothYaw = smoothPitch = output = null;
  }
  function sample(event) {
    if (event.alpha == null || event.beta == null || event.gamma == null) return;
    const yaw = event.alpha * Math.PI / 180 + screenRotation();
    // Roll/pitch axes swap in landscape; rotate the gravity tilt into view axes.
    const angle = screenRotation(), beta = event.beta * Math.PI / 180, gamma = event.gamma * Math.PI / 180;
    const pitch = beta * Math.cos(angle) + gamma * Math.sin(angle);
    if (!base) { base = {yaw, pitch}; last = {yaw, pitch}; lastSignal = Date.now(); return; }
    const dy = wrap(yaw - last.yaw), dp = pitch - last.pitch;
    last = {yaw, pitch}; lastSignal = Date.now();
    // Recalibrate on discontinuities instead of allowing the offset to drift.
    if (Math.abs(dy) > .65 || Math.abs(dp) > .55) { base = {yaw, pitch}; smoothYaw = smoothPitch = output = null; return; }
    const targetYaw = wrap(yaw - base.yaw), targetPitch = pitch - base.pitch;
    smoothYaw = smoothYaw == null ? targetYaw : smoothYaw + wrap(targetYaw - smoothYaw) * .28;
    smoothPitch = smoothPitch == null ? targetPitch : smoothPitch + (targetPitch - smoothPitch) * .28;
    const deliveredYaw = wrap(smoothYaw), deliveredPitch = Math.max(-1.25, Math.min(1.25, smoothPitch));
    if (output) onLook(wrap(deliveredYaw - output.yaw), deliveredPitch - output.pitch);
    output = {yaw:deliveredYaw, pitch:deliveredPitch};
  }
  function enable() {
    if (!('DeviceOrientationEvent' in window)) { stop('不支援手機方向感測'); return; }
    const permission = DeviceOrientationEvent.requestPermission;
    const grant = typeof permission === 'function' ? permission.call(DeviceOrientationEvent) : Promise.resolve('granted');
    grant.then(result => {
      if (result !== 'granted') { stop('方向感測權限遭拒'); return; }
      enabled = true; base = last = output = null; lastSignal = Date.now();
      button.setAttribute('aria-pressed', 'true'); button.textContent = '📱 感測中・點按關閉';
      window.addEventListener('deviceorientation', sample);
      screen.orientation?.addEventListener?.('change', orientationChanged);
      timer = window.setInterval(() => { if (enabled && Date.now() - lastSignal > 3500) stop('無方向訊號・點按重試'); }, 500);
    }).catch(() => stop('方向感測權限遭拒'));
  }
  button.addEventListener('click', () => enabled ? stop() : enable());
  return {setActive(active) { button.hidden = !active; if (!active) stop(); }, stop, destroy() { stop(); button.remove(); style.remove(); }};
}
