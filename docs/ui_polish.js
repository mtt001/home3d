// Main-page UI polish: labelled icon buttons, grouped tool column, neighbour room-label declutter.
export const TOOL_LABELS = {
  bz_in: ['放大', '放大'], bz_out: ['縮小', '縮小'], bauto: ['自轉', '自動旋轉'],
  bwindow: ['窗景', '窗外景觀視角'], btv: ['電視', '暫停／播放電視節目'], bfs: ['全螢幕', '全螢幕']
};
export const ARIA_ONLY = {
  benv: ['顯示／隱藏大環境（街道、鄰棟、地形）'], btower: ['顯示完整大樓外觀（點室內返回）'],
  binterior: ['返回室內模型'], bstreetCorner: ['街角 1F 視角'], bstreetShops: ['店面 1F 視角'],
  bar: ['匯出室內模型並以 AR 檢視'], bfpv: ['從入口進入第一人稱走動'], breset: ['重設視角']
};

/** Opacity/scale of a neighbour (4A/4B) room label for a camera distance; 4C labels are untouched. */
export function neighborLabelStyle(distance, nearDistance = 1500, farDistance = 2300) {
  if (!(distance > 0)) return {opacity: .6, scale: .78};
  if (distance >= farDistance) return {opacity: 0, scale: .78};
  if (distance <= nearDistance) return {opacity: .6, scale: .78};
  const t = (distance - nearDistance) / (farDistance - nearDistance);
  return {opacity: +(.6 * (1 - t)).toFixed(3), scale: .78};
}

export function labelTools(doc = document) {
  for (const [id, [label, aria]] of Object.entries(TOOL_LABELS)) {
    const b = doc.getElementById(id); if (!b) continue;
    b.dataset.label = label;
    if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', aria);
    if (!b.title) b.title = aria;
  }
  for (const [id, [text]] of Object.entries(ARIA_ONLY)) {
    const b = doc.getElementById(id); if (!b) continue;
    if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', text);
    if (!b.title) b.title = text;
  }
  const tools = doc.querySelector('.tools'); tools?.setAttribute('role', 'toolbar'); tools?.setAttribute('aria-label', '3D 視角工具');
}

function boot() {
  labelTools();
  // benv is injected by world.js after load; label it as soon as it exists.
  if (!document.getElementById('benv')) {
    const tools = document.querySelector('.tools');
    if (tools) { const mo = new MutationObserver(() => { if (document.getElementById('benv')) { labelTools(); mo.disconnect(); } }); mo.observe(tools, {childList: true}); }
  }
  let sprites = null, lastKey = '';
  const apply = () => {
    const view = globalThis.__view, labels = globalThis.__roomLabels;
    if (!view || !labels) return;
    if (!sprites) {
      sprites = labels.filter(s => s.userData?.neighborLabel).map(s => ({s, base: s.scale.clone()}));
      if (!sprites.length) { sprites = null; return; }
    }
    const d = view.camera.position.distanceTo(view.controls.target);
    const st = neighborLabelStyle(d), key = st.opacity + '|' + sprites.length;
    if (key === lastKey) return; lastKey = key;
    for (const {s, base} of sprites) { s.userData.overviewOpacity = st.opacity; s.scale.set(base.x * st.scale, base.y * st.scale, 1); }
  };
  const tryHook = () => {
    const c = globalThis.__view?.controls;
    if (!c || !globalThis.__roomLabels) return setTimeout(tryHook, 400);
    c.addEventListener('change', apply); apply();
    setInterval(apply, 700);   // damping/animated fly-to also fire 'change'; this is only a safety net
  };
  tryHook();
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once: true}); else boot();
}
