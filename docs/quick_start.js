const SEEN_KEY = 'home3d-ipad-quick-start-v1';
export const STEPS = [
  {
    title: '轉動與縮放',
    text: '在空白處拖曳，轉動房間；兩指張合即可縮放。',
    icon: '<svg viewBox="0 0 96 72" aria-hidden="true"><path d="M24 42c-8-8-6-19 2-21 6-2 10 4 13 11V17c0-5 8-5 8 0v12-7c0-5 8-5 8 0v7-5c0-5 8-5 8 0v8-3c0-5 8-5 8 0v15c0 13-8 21-21 21H41c-8 0-12-8-17-13Z"/><path d="M14 27a34 34 0 0 1 12-14M13 27l1-9m-1 9 9-1M78 45a34 34 0 0 1-11 13m11-13-1 9m1-9-9 1"/><path d="M35 8h27" stroke-dasharray="3 4"/></svg>'
  },
  {
    title: '微調家具',
    text: '點選家具後微調位置；需要時可按「↶ 復原上一步」。',
    icon: '<svg viewBox="0 0 96 72" aria-hidden="true"><path d="M26 50V28h44v22M22 50h52M32 28v-9h32v9M31 50v8m34-8v8"/><path d="M48 10v7m-4-4 4 4 4-4M14 38h8m-4-4 4 4-4 4m64-4h8m-4-4-4 4 4 4"/><path d="M35 39h26" stroke-dasharray="3 4"/></svg>'
  },
  {
    title: '走進房間',
    text: '進入第一人稱後，點雷達移動；閒置時輕點可喚醒。',
    icon: '<svg viewBox="0 0 96 72" aria-hidden="true"><path d="M48 58a28 28 0 1 1 28-28M48 48a18 18 0 1 1 18-18M48 38a8 8 0 1 1 8-8"/><path d="m48 30 24-18M68 12h5v5"/><circle cx="48" cy="30" r="2" fill="currentColor" stroke="none"/></svg>'
  }
];

export function isQuickStartTarget({search = '', width = 0, height = 0, touchPoints = 0, orientation = ''} = {}) {
  if (new URLSearchParams(search).get('device') === 'ipad13') return true;
  return width === 1376 && height === 1032 && touchPoints > 0 && orientation === 'landscape';
}

export function canShowQuickStart({hidden = false, fullscreen = false, fpv = false, selected = false, stageReady = false, specialView = false} = {}) {
  return !hidden && !fullscreen && !fpv && !selected && stageReady && !specialView;
}

function boot() {
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('view3d');
  if (!stage || !canvas) return;

  const query = new URLSearchParams(location.search);
  const screen = window.screen;
  const orientation = screen.orientation?.type?.startsWith('landscape') ? 'landscape' : (innerWidth > innerHeight ? 'landscape' : 'portrait');
  if (!isQuickStartTarget({search: location.search, width: innerWidth, height: innerHeight, touchPoints: navigator.maxTouchPoints || 0, orientation})) return;

  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = new URL('./quick_start.css', import.meta.url).href;
  document.head.append(css);

  const root = document.createElement('aside');
  root.className = 'quick-start'; root.hidden = true;
  root.setAttribute('aria-label', '新手引導');
  root.innerHTML = '<div class="quick-start__top"><span class="quick-start__eyebrow">HOME3D 入門</span><button class="quick-start__skip" type="button">跳過</button></div><div class="quick-start__progress" aria-label="引導進度"><span></span></div><div class="quick-start__art"></div><h2></h2><p></p><div class="quick-start__actions"><button class="quick-start__back" type="button">上一步</button><button class="quick-start__next" type="button"></button></div>';
  stage.append(root);

  const reopen = document.getElementById('replayQuickStart');
  if (!reopen) return;
  reopen.setAttribute('aria-label', '重看新手引導');

  let step = 0, dismissed = false, shownOnce = false;
  const initialCanvasSize = `${canvas.width}x${canvas.height}`;
  const title = root.querySelector('h2'), text = root.querySelector('p'), art = root.querySelector('.quick-start__art');
  const progress = root.querySelector('.quick-start__progress span');
  const back = root.querySelector('.quick-start__back'), next = root.querySelector('.quick-start__next');
  const storeSeen = () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch {} };
  function render() {
    const data = STEPS[step];
    title.textContent = data.title; text.textContent = data.text; art.innerHTML = data.icon;
    progress.style.width = `${((step + 1) / STEPS.length) * 100}%`;
    back.disabled = step === 0; back.hidden = step === 0;
    next.textContent = step === STEPS.length - 1 ? '完成' : '下一步';
    root.setAttribute('aria-label', `新手引導，第 ${step + 1} 步，共 ${STEPS.length} 步：${data.title}`);
  }
  function show(manual = false) {
    step = 0; dismissed = false; render();
    root.hidden = false; root.classList.add('is-visible');
    if (!manual) { shownOnce = true; storeSeen(); }
  }
  function close() { root.hidden = true; root.classList.remove('is-visible'); dismissed = true; }
  root.querySelector('.quick-start__skip').addEventListener('click', close);
  back.addEventListener('click', () => { if (step > 0) { step--; render(); } });
  next.addEventListener('click', () => { if (step < STEPS.length - 1) { step++; render(); } else close(); });
  reopen.addEventListener('click', () => { if (safe()) show(true); });
  render();

  const specialView = () => location.hash.startsWith('#layout=') || [...query.keys()].some(key => ['view', 'camera', 'fpv', 'tower', 'street'].includes(key));
  const stageReady = () => !!globalThis.__view && `${canvas.width}x${canvas.height}` !== initialCanvasSize && canvas.width > 0 && canvas.height > 0 && canvas.clientWidth > 0;
  const safe = () => canShowQuickStart({
    hidden: document.hidden || !document.querySelector('#t3d')?.classList.contains('on'),
    fullscreen: !!document.fullscreenElement || stage.classList.contains('fs'),
    fpv: !!globalThis.__fpvActive || document.body.classList.contains('fpv-active'),
    selected: !!document.getElementById('selTools') && !document.getElementById('selTools').hidden,
    stageReady: stageReady(),
    specialView: specialView()
  });
  function reconcile() {
    if (!safe()) { if (!root.hidden) close(); return; }
    if (root.hidden && !dismissed && !shownOnce) {
      let seen = false;
      try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch {}
      if (!seen) show(false);
    }
  }
  const observer = new MutationObserver(reconcile);
  observer.observe(stage, {attributes:true, attributeFilter:['class']});
  observer.observe(document.body, {attributes:true, attributeFilter:['class']});
  observer.observe(canvas, {attributes:true, attributeFilter:['width','height']});
  const selected = document.getElementById('selTools');
  if (selected) observer.observe(selected, {attributes:true, attributeFilter:['hidden']});
  document.addEventListener('visibilitychange', reconcile);
  document.addEventListener('fullscreenchange', reconcile);
  document.querySelector('.tabs')?.addEventListener('click', () => setTimeout(reconcile, 0));
  window.addEventListener('hashchange', reconcile);
  const timer = setInterval(() => {
    reconcile();
    if (stageReady() || shownOnce || dismissed) { clearInterval(timer); }
  }, 500);
  setTimeout(() => clearInterval(timer), 15000);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once:true});
  else boot();
}
