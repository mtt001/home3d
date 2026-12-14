const PREF_KEY = 'home3d-smooth-render-v1';

export function createPerformancePanel({ renderer, host, isXR = () => false, isVisible3D = () => true, now = () => performance.now(), storage = globalThis.localStorage, navigationStart = globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.startTime }) {
  const section = document.createElement('section');
  section.className = 'perfSection';
  section.setAttribute('aria-labelledby', 'perfTitle');
  section.innerHTML = '<h3 id="perfTitle">效能</h3><p>本次載入至首次 3D 提交：<output data-first>量測中</output></p><p>最近 FPS：<output data-fps>量測中</output><br><small>最近 2 秒實際 3D 繪圖提交次數；頁面隱藏、非 3D 或超過 1.5 秒無提交時顯示「暫無資料」。</small></p><label><input type="checkbox" data-smooth> 流暢模式（降低繪圖解析度）</label>';
  section.style.cssText = 'margin-top:14px;padding:12px;border:1px solid #d7e2f4;border-radius:12px;font-size:14px;line-height:1.5;';
  host.append(section);
  const first = section.querySelector('[data-first]');
  const fps = section.querySelector('[data-fps]');
  const smooth = section.querySelector('[data-smooth]');
  const baseDpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const startedAt = navigationStart ?? now();
  let frames = [];
  let firstSubmitted = false;
  let enabled = false;
  try { enabled = storage?.getItem(PREF_KEY) === '1'; } catch {}

  function applyDpr() {
    const desiredDpr = isXR() ? baseDpr : enabled ? Math.min(baseDpr, 1) : baseDpr;
    if (renderer.getPixelRatio() !== desiredDpr) renderer.setPixelRatio(desiredDpr);
  }
  function syncXR() {
    smooth.disabled = isXR();
    applyDpr();
  }
  smooth.checked = enabled;
  smooth.addEventListener('change', () => {
    enabled = smooth.checked;
    try { storage?.setItem(PREF_KEY, enabled ? '1' : '0'); } catch {}
    applyDpr();
  });
  applyDpr();

  function recordRender(timestamp = now()) {
    if (!firstSubmitted) {
      firstSubmitted = true;
      first.textContent = `${(Math.max(0, timestamp - startedAt) / 1000).toFixed(2)} 秒`;
    }
    if (globalThis.document.visibilityState !== 'visible' || !isVisible3D()) {
      frames = [];
      fps.textContent = '暫無資料';
      return;
    }
    frames.push(timestamp);
    frames = frames.filter(value => timestamp - value <= 2000);
    if (timestamp - frames.at(-1) > 1500) {
      fps.textContent = '暫無資料';
    } else if (frames.length >= 2) {
      fps.textContent = `${Math.round((frames.length - 1) * 1000 / (frames.at(-1) - frames[0]))}（近 2 秒實測）`;
    } else fps.textContent = '量測中';
  }
  function refresh(timestamp = now()) {
    syncXR();
    frames = frames.filter(value => timestamp - value <= 2000);
    if (globalThis.document.visibilityState !== 'visible' || !isVisible3D() || !frames.length || timestamp - frames.at(-1) > 1500) fps.textContent = '暫無資料';
  }
  return { recordRender, refresh, syncXR, get enabled() { return enabled; } };
}
