const PREF_KEY = 'home3d-smooth-render-v1';
const WINDOW_MS = 2000;
const STALE_MS = 1000;
const FRAME_CAPACITY = 512;

// Can anyone see the canvas? Another tab (display:none), a page scrolled past
// the stage, or a full-window panel over it all mean a frame would be wasted.
export function watchStage(canvas, { cover = null, Observer = globalThis.IntersectionObserver } = {}) {
  let onScreen = true;
  if (Observer) new Observer(entries => { onScreen = entries[entries.length - 1].isIntersecting; }).observe(canvas);
  return () => onScreen && !(cover && !cover.hidden);
}

export function createPerformancePanel({ renderer, host, details, getTier = () => null, isVisible3D = () => true, now = () => globalThis.performance.now(), storage, navigationStart = globalThis.performance?.getEntriesByType?.('navigation')?.[0]?.startTime, setIntervalFn = globalThis.setInterval }) {
  const panel = document.createElement('div');
  panel.className = 'perfSection';
  panel.setAttribute('aria-labelledby', 'perfTitle');
  panel.innerHTML = '<h3 id="perfTitle" style="margin:0 0 4px;font-size:14px">效能</h3><div style="min-height:32px;display:flex;align-items:center;gap:6px">載入至首次繪圖：<output data-first>量測中</output></div><div style="min-height:32px;display:flex;align-items:center;gap:6px">最近 2 秒 FPS：<output data-fps>—</output></div><label style="min-height:44px;display:flex;align-items:center;gap:9px;cursor:pointer;touch-action:manipulation"><input type="checkbox" data-smooth style="width:20px;height:20px">流暢模式</label>';
  panel.style.cssText = 'margin-top:12px;padding:10px 12px;border:1px solid #d7e2f4;border-radius:12px;font-size:13px;line-height:1.4;';
  host.before(panel);
  const first = panel.querySelector('[data-first]');
  const fps = panel.querySelector('[data-fps]');
  const smooth = panel.querySelector('[data-smooth]');
  const baseDpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const startedAt = navigationStart ?? now();
  const frameTimes = new Float64Array(FRAME_CAPACITY);
  let frameHead = 0, frameCount = 0, lastFrameAt = 0;
  let firstSubmitted = false, enabled = false, xrActive = false, xrPrepared = false;
  let displayedFps = '—';
  let preferenceStorage;
  try {
    preferenceStorage = storage ?? globalThis.localStorage;
    enabled = preferenceStorage?.getItem(PREF_KEY) === '1';
  } catch {}

  let indoorCap=Infinity;
  function setIndoorCap(cap){indoorCap=cap;applyDpr();}
  function applyDpr() {
    if (xrActive || xrPrepared) return;
    const desiredDpr = Math.min(indoorCap, enabled ? Math.min(baseDpr, 1) : baseDpr);
    if (renderer.getPixelRatio() !== desiredDpr) renderer.setPixelRatio(desiredDpr);
  }
  function setXRState(active) {
    if (active) {
      if (xrActive) return;
      xrActive = true;
      xrPrepared = false;
      smooth.disabled = true;
      return;
    }
    if (!xrActive && !xrPrepared) return;
    xrActive = false;
    xrPrepared = false;
    smooth.disabled = false;
    applyDpr();
  }
  function prepareForXR() {
    if (xrActive || xrPrepared) return;
    xrPrepared = true;
    smooth.disabled = true;
    if (renderer.getPixelRatio() !== baseDpr) renderer.setPixelRatio(baseDpr);
  }

  smooth.checked = enabled;
  smooth.addEventListener('change', () => {
    if (xrActive || xrPrepared) return;
    enabled = smooth.checked;
    try {
      preferenceStorage ??= storage ?? globalThis.localStorage;
      preferenceStorage?.setItem(PREF_KEY, enabled ? '1' : '0');
    } catch {}
    applyDpr();
  });
  applyDpr();

  function recordRender(timestamp = now(), held = false) {
    if (held) return;   // shaders still linking: nothing was drawn
    if (!firstSubmitted) {
      firstSubmitted = true;
      first.textContent = `${(Math.max(0, timestamp - startedAt) / 1000).toFixed(2)} 秒`;
    }
    if (frameCount && (timestamp <= lastFrameAt || timestamp - lastFrameAt > STALE_MS)) frameHead = frameCount = 0;
    if (frameCount === FRAME_CAPACITY) {
      frameHead = (frameHead + 1) % FRAME_CAPACITY;
      frameCount--;
    }
    frameTimes[(frameHead + frameCount) % FRAME_CAPACITY] = timestamp;
    frameCount++;
    lastFrameAt = timestamp;
  }

  let overlay, intervals;
  if(new URLSearchParams(globalThis.location?.search).get('perf')==='1'){
    intervals=new Float64Array(FRAME_CAPACITY-1);
    overlay=document.createElement('output');
    overlay.setAttribute('aria-live','off');
    overlay.className='perf-hud';
    (document.getElementById?.('stage') ?? document.body).append(overlay);
  }
  function refresh() {
    const timestamp = now();
    let value = '—';
    let p95='—';
    const visible=globalThis.document.visibilityState==='visible' && isVisible3D(!!overlay);
    if (visible) {
      if (frameCount && timestamp - lastFrameAt <= STALE_MS) {
        let count = 0, firstAt = 0, lastAt = 0;
        for (let i = frameCount - 1; i >= 0; i--) {
          const frameAt = frameTimes[(frameHead + i) % FRAME_CAPACITY];
          if (timestamp - frameAt > WINDOW_MS) break;
          if (!count) lastAt = frameAt;
          if (intervals && count) intervals[count-1] = firstAt-frameAt;
          firstAt = frameAt;
          count++;
        }
        if (count > 1 && lastAt > firstAt) value = String(Math.round((count - 1) * 1000 / (lastAt - firstAt)));
        else if (count) value = '量測中';
        // Nearest rank over complete frame intervals. Never sort on the render path.
        if (intervals && count>1) {
          const sorted=intervals.subarray(0,count-1).sort();
          p95=sorted[Math.ceil(sorted.length*.95)-1].toFixed(1)+' ms';
        }
      }
    } else {
      frameHead = frameCount = 0;
      lastFrameAt = 0;
    }
    if(overlay){
      overlay.hidden=!visible;
      const tier=value==='—'?'—':getTier()??'未套用';
      const {render,memory}=renderer.info;
      overlay.textContent=`${value} FPS   p95 ${p95}   畫質 ${tier}\n${render.calls} draws · ${render.triangles} tris · GPU ${memory.geometries} geo / ${memory.textures} tex`;
    }
    if (details.open && value !== displayedFps) {
      displayedFps = value;
      fps.textContent = value;
    }
  }
  setIntervalFn(refresh, 500);
  details.addEventListener('toggle', refresh);
  globalThis.document.addEventListener('visibilitychange', refresh);
  return { setIndoorCap, recordRender, refresh, prepareForXR, onXRChange: setXRState, get indoorLimit() { return smooth.indoorLimit; }, get enabled() { return enabled; } };
}
