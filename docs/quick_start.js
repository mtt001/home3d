const SEEN_KEY = 'home3d-ipad-quick-start-v1';
const SETTLE_MS = 900;
export const STEPS = [
  {
    title: '先看看客廳',
    text: '單指拖曳空白處旋轉。兩指一起拖曳平移，張合縮放。',
    icon: '<svg viewBox="0 0 96 72" aria-hidden="true"><path d="M24 42c-8-8-6-19 2-21 6-2 10 4 13 11V17c0-5 8-5 8 0v12-7c0-5 8-5 8 0v7-5c0-5 8-5 8 0v8-3c0-5 8-5 8 0v15c0 13-8 21-21 21H41c-8 0-12-8-17-13Z"/><path d="M14 27a34 34 0 0 1 12-14M13 27l1-9m-1 9 9-1M78 45a34 34 0 0 1-11 13m11-13-1 9m1-9-9 1"/><path d="M35 8h27" stroke-dasharray="3 4"/></svg>'
  },
  {
    title: '微調家具',
    text: '長按椅子，選「微調位置」。想放回原處就按「復原上一步」。',
    icon: '<svg viewBox="0 0 96 72" aria-hidden="true"><path d="M26 50V28h44v22M22 50h52M32 28v-9h32v9M31 50v8m34-8v8"/><path d="M48 10v7m-4-4 4 4 4-4M14 38h8m-4-4 4 4-4 4m64-4h8m-4-4-4 4 4 4"/><path d="M35 39h26" stroke-dasharray="3 4"/></svg>'
  },
  {
    title: '走進房間',
    text: '從「鏡頭」進入第一人稱，點平面圖移動。輕觸畫面可喚醒操作列。',
    icon: '<svg viewBox="0 0 96 72" aria-hidden="true"><path d="M48 58a28 28 0 1 1 28-28M48 48a18 18 0 1 1 18-18M48 38a8 8 0 1 1 8-8"/><path d="m48 30 24-18M68 12h5v5"/><circle cx="48" cy="30" r="2" fill="currentColor" stroke="none"/></svg>'
  }
];

export function isQuickStartTarget({search = '', width = 0, height = 0, touchPoints = 0, orientation = ''} = {}) {
  if (new URLSearchParams(search).get('device') === 'ipad13') return true;
  return touchPoints > 0 && orientation === 'landscape' && width > height;
}

export function isQuickStartReady(root) {
  return root?.dataset?.home3dReady === 'true';
}

export function getReplayBlockReason({ready = false, hidden = false, fullscreen = false, fpv = false, selected = false, walking = false} = {}) {
  if (!ready) return '3D 場景載入中，完成後即可重看新手引導。';
  if (hidden) return '請切回此分頁，再開啟新手引導。';
  if (fullscreen) return '請先退出全螢幕，再開啟新手引導。';
  if (fpv) return '請先退出第一人稱，再開啟新手引導。';
  if (walking) return '請先結束散步，再開啟新手引導。';
  if (selected) return '請先完成或取消家具選取，再開啟新手引導。';
  return '';
}

export function canShowQuickStart({hidden = false, fullscreen = false, fpv = false, selected = false, stageReady = false, specialView = false, walking = false} = {}) {
  return !hidden && !fullscreen && !fpv && !selected && stageReady && !specialView && !walking;
}

function boot() {
  const stage = document.getElementById('stage');
  const reopen = document.getElementById('replayQuickStart');
  const info = document.getElementById('homeInfo');
  const status = document.getElementById('quickStartStatus');
  if (!stage || !reopen) {
    if (reopen) { reopen.disabled = true; reopen.title = '找不到 3D 場景。'; }
    if (status) { status.hidden = false; status.textContent = '目前無法載入新手引導。'; }
    return;
  }

  const query = new URLSearchParams(location.search);
  const orientation = innerWidth > innerHeight ? 'landscape' : 'portrait';
  const autoTarget = innerWidth>=900 || isQuickStartTarget({search: location.search, width: innerWidth, height: innerHeight, touchPoints: navigator.maxTouchPoints || 0, orientation});
  const autoSuppressed = location.hash.startsWith('#layout=') || [...query.keys()].some(key => ['view', 'camera', 'fpv', 'tower', 'street'].includes(key));

  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = new URL('./quick_start.css', import.meta.url).href;
  document.head.append(css);

  const root = document.createElement('aside');
  root.className = 'quick-start'; root.hidden = true;
  root.setAttribute('aria-label', '新手引導');
  root.innerHTML = '<div class="quick-start__top"><span class="quick-start__eyebrow">3D 住家 入門</span><button class="quick-start__skip" type="button">略過</button></div><div class="quick-start__progress" aria-label="引導進度"><span></span></div><div class="quick-start__art"></div><h2></h2><p></p><div class="quick-start__actions"><button class="quick-start__back" type="button">上一步</button><button class="quick-start__next" type="button"></button></div>';
  stage.append(root);
  reopen.setAttribute('aria-label', '重看新手引導');
  if (status) reopen.setAttribute('aria-describedby', status.id);

  let settle = 0;
  let step = 0, dismissed = false, shownOnce = false;
  const title = root.querySelector('h2'), text = root.querySelector('p'), art = root.querySelector('.quick-start__art');
  const progress = root.querySelector('.quick-start__progress span');
  const back = root.querySelector('.quick-start__back'), next = root.querySelector('.quick-start__next');
  const storeSeen = () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch {} };
  function render() {
    const data = STEPS[step];
    root.querySelector('.quick-start__eyebrow').textContent='操作入門　'+(step+1)+' / '+STEPS.length;
    title.setAttribute('aria-live','polite');
    title.textContent = data.title; text.textContent = data.text; art.innerHTML = data.icon;
    progress.style.width = `${((step + 1) / STEPS.length) * 100}%`;
    back.disabled = step === 0; back.hidden = step === 0;
    next.textContent = step === STEPS.length - 1 ? '開始探索' : '下一步';
    root.setAttribute('aria-label', `新手引導，第 ${step + 1} 步，共 ${STEPS.length} 步：${data.title}`);
  }
  function show() {
    step = 0; dismissed = false; shownOnce = true; render();
    root.hidden = false; root.classList.add('is-visible');
  }
  // Only an explicit 略過／完成 marks it seen; an automatic close (app switch, FPV) lets it come back next visit.
  function close(byUser = false) { root.hidden = true; root.classList.remove('is-visible'); dismissed = true; if (byUser) storeSeen(); }
  root.querySelector('.quick-start__skip').addEventListener('click', () => close(true));
  back.addEventListener('click', () => { if (step > 0) { step--; render(); } });
  // One tap on the model itself (rotate/zoom attempt) also dismisses it, so it never blocks the scene.
  stage.addEventListener('pointerdown', e => { if (!root.hidden && e.target?.id === 'view3d') close(true); });
  next.addEventListener('click', () => { if (step < STEPS.length - 1) { step++; render(); } else close(true); });

  const selectedTools = document.getElementById('selTools');
  // 開始散步 leaves the indoor view first; the guide must not open over the walk's loading panel.
  const walking = () => ['journey-starting', 'journey-active'].some(c => document.body.classList.contains(c));
  function blockReason() {
    return getReplayBlockReason({
      ready: isQuickStartReady(document.documentElement),
      hidden: document.hidden,
      fullscreen: !!document.fullscreenElement || stage.classList.contains('fs'),
      fpv: !!globalThis.__fpvActive || document.body.classList.contains('fpv-active'),
      selected: !!selectedTools && !selectedTools.hidden,
      walking: walking()
    });
  }
  function updateReplayButton() {
    const reason = blockReason();
    reopen.disabled = !!reason;
    reopen.title = reason || '重看新手引導';
    if (status) { status.hidden = !reason; status.textContent = reason; }
    return reason;
  }
  function stageVisible() { return !!document.querySelector('#t3d')?.classList.contains('on'); }
  function autoSafe() {
    return canShowQuickStart({
      hidden: document.hidden || !stageVisible(),
      fullscreen: !!document.fullscreenElement || stage.classList.contains('fs'),
      fpv: !!globalThis.__fpvActive || document.body.classList.contains('fpv-active'),
      selected: !!selectedTools && !selectedTools.hidden,
      stageReady: isQuickStartReady(document.documentElement),
      walking: walking(),
      specialView: autoSuppressed
    });
  }
  reopen.addEventListener('click', () => {
    const reason = updateReplayButton();
    if (reason) return;
    info.open = false;
    if (!stageVisible()) document.querySelector('.tabs button[data-t="t3d"]')?.click();
    requestAnimationFrame(() => {
      if (blockReason()) { updateReplayButton(); return; }
      show();
    });
  });
  root.addEventListener('click', updateReplayButton);
  render();

  function reconcile() {
    updateReplayButton();
    if (!root.hidden && blockReason()) close();
    if (!shownOnce && !dismissed && autoTarget && autoSafe()) {
      let seen = false;
      try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch {}
      // Leaving the indoor view is often one step of something else (a walk, the street): look again shortly after.
      if (!seen) { clearTimeout(settle); settle = setTimeout(() => { if (!shownOnce && !dismissed && autoSafe()) show(); }, SETTLE_MS); }
    }
  }
  const observer = new MutationObserver(reconcile);
  observer.observe(document.documentElement, {attributes:true, attributeFilter:['data-home3d-ready']});
  observer.observe(stage, {attributes:true, attributeFilter:['class']});
  observer.observe(document.body, {attributes:true, attributeFilter:['class']});
  if (selectedTools) observer.observe(selectedTools, {attributes:true, attributeFilter:['hidden']});
  const t3d = document.getElementById('t3d');
  if (t3d) observer.observe(t3d, {attributes:true, attributeFilter:['class']});
  document.addEventListener('visibilitychange', reconcile);
  document.addEventListener('fullscreenchange', reconcile);
  document.querySelector('.tabs')?.addEventListener('click', () => requestAnimationFrame(reconcile));
  window.addEventListener('hashchange', reconcile);
  updateReplayButton();
  reconcile();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once:true});
  else boot();
}
