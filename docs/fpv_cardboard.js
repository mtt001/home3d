// Optional side-by-side Cardboard view for landscape touch FPV.
import {coarseMediaQuery} from './touch_parity.js';

export function createFPVCardboard({THREE, renderer, scene, camera, host, isFPVActive, isXRPresenting = () => false}) {
  const stereo = new THREE.StereoCamera();
  stereo.aspect = 0.5;
  // Home3D uses centimetres, so 6.4 cm is the default 64 mm interpupillary distance.
  stereo.eyeSep = 6.4;
  const style = document.createElement('style');
  style.textContent = `.fpv-cardboard-toggle,.fpv-cardboard-exit{position:absolute;z-index:70;left:50%;right:auto;top:auto;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);pointer-events:auto;border:1px solid #ffffff66;border-radius:999px;background:#101820ed;color:white;padding:8px 12px;min-height:40px;font:600 12px system-ui,sans-serif;touch-action:manipulation}.fpv-cardboard-toggle{bottom:max(96px,calc(env(safe-area-inset-bottom) + 84px))}.fpv-cardboard-exit{bottom:max(12px,env(safe-area-inset-bottom))}@media(max-width:699px) and (orientation:landscape){.fpv-cardboard-toggle{bottom:max(64px,calc(env(safe-area-inset-bottom) + 52px))}}@media(max-height:360px) and (orientation:landscape){.fpv-cardboard-toggle{bottom:max(52px,calc(env(safe-area-inset-bottom) + 40px))}}.fpv-cardboard-toggle[hidden],.fpv-cardboard-exit[hidden]{display:none!important}.cardboard-hidden{display:none!important}`;
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'fpv-cardboard-toggle'; toggle.textContent = '◉ Cardboard 分屏';
  toggle.setAttribute('aria-pressed', 'false'); toggle.setAttribute('aria-label', '開啟 Cardboard 左右分屏');
  const exit = document.createElement('button');
  exit.type = 'button'; exit.className = 'fpv-cardboard-exit'; exit.textContent = '退出分屏';
  exit.setAttribute('aria-label', '退出 Cardboard 左右分屏'); exit.hidden = true;
  host.append(style, toggle, exit);
  const touch = matchMedia(coarseMediaQuery('(any-pointer: coarse)', document.documentElement.classList.contains('as-touch')));
  const landscape = matchMedia('(orientation: landscape)');
  let active = false, saved = null;
  const hiddenTargets = () => [...host.querySelectorAll('.fpv-hud,.fpv-mini-map,.fpv-events,.fpv-input')];
  function available() { return !!isFPVActive() && touch.matches && landscape.matches && !isXRPresenting(); }
  function setActive(value) {
    value = !!value && available();
    if (value === active) return active;
    if (value) {
      saved = {hidden:hiddenTargets().map(el => [el, el.hidden, el.classList?.contains('cardboard-hidden')])};
      active = true; toggle.setAttribute('aria-pressed', 'true'); toggle.textContent = 'Cardboard 分屏中'; toggle.setAttribute('aria-label', 'Cardboard 左右分屏已開啟'); toggle.hidden = true; exit.hidden = false;
      for (const [el] of saved.hidden) { el.hidden = true; el.classList?.add('cardboard-hidden'); }
    } else {
      active = false;
      if (saved) {
        for (const [el, hidden, hadClass] of saved.hidden) { el.hidden = hidden; if (!hadClass) el.classList?.remove('cardboard-hidden'); }
      }
      saved = null; toggle.setAttribute('aria-pressed', 'false'); toggle.textContent = '◉ Cardboard 分屏'; toggle.setAttribute('aria-label', '開啟 Cardboard 左右分屏'); toggle.hidden = !available(); exit.hidden = true;
    }
    return active;
  }
  function render() {
    if (!active || !available()) { if (active) setActive(false); return false; }
    const size = renderer.getSize(new THREE.Vector2());
    if (!(size.x > 0 && size.y > 0)) return false;
    const viewport = renderer.getViewport(new THREE.Vector4());
    const scissor = renderer.getScissor(new THREE.Vector4());
    const scissorTest = renderer.getScissorTest(), autoClear = renderer.autoClear;
    const focus = camera.focus;
    try {
      camera.focus = 300;
      camera.updateMatrixWorld(true);
      stereo.update(camera);
      camera.focus = focus;
      const half = size.x / 2;
      renderer.setScissorTest(true); renderer.autoClear = true;
      renderer.setViewport(0, 0, half, size.y); renderer.setScissor(0, 0, half, size.y); renderer.render(scene, stereo.cameraL);
      renderer.setViewport(half, 0, size.x - half, size.y); renderer.setScissor(half, 0, size.x - half, size.y); renderer.render(scene, stereo.cameraR);
    } finally {
      camera.focus = focus;
      renderer.setScissorTest(scissorTest);
      renderer.setViewport(viewport); renderer.setScissor(scissor);
      renderer.autoClear = autoClear;
    }
    return true;
  }
  function refresh() { toggle.hidden = !available() || active; if (!available() && active) setActive(false); }
  toggle.addEventListener('click', () => setActive(!active)); exit.addEventListener('click', () => setActive(false));
  for (const query of [touch, landscape]) query.addEventListener?.('change', refresh);
  window.addEventListener('orientationchange', refresh);
  refresh();
  return {render, setActive, refresh, isActive:() => active, destroy() { setActive(false); window.removeEventListener('orientationchange', refresh); for (const query of [touch, landscape]) query.removeEventListener?.('change', refresh); style.remove(); toggle.remove(); exit.remove(); }};
}
