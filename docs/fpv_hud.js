// Warm, low-profile first-person HUD. Kept separate from scene and XR code.
import { isCoarseQuery, touchCSS } from './touch_parity.js';

export function createHUD({ host, getActions = () => ({}) }) {
  const root = document.createElement('div');
  root.className = 'fpv-hud';
  root.setAttribute('aria-label', '第一人稱狀態介面');
  root.innerHTML = touchCSS(`<style>
    .fpv-hud{position:absolute;inset:0;z-index:45;pointer-events:none;color:#fff4e8;font:600 12px/1.3 system-ui,-apple-system,sans-serif;--hud:rgba(202,111,57,.48);--edge:rgba(255,218,180,.5)}
    .fpv-hud *{box-sizing:border-box}.fpv-hud .status{position:absolute;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);padding:8px 15px;border:1px solid var(--edge);border-radius:999px;background:var(--hud);backdrop-filter:blur(12px);white-space:nowrap;text-shadow:0 1px 4px #392014}
    .fpv-hud .reticle{position:absolute;left:50%;top:50%;width:18px;height:18px;transform:translate(-50%,-50%);border:1px solid #ffe8d2;border-radius:50%;filter:drop-shadow(0 1px 3px #321a0d);opacity:.75}
    .fpv-hud .reticle:before,.fpv-hud .reticle:after{content:"";position:absolute;background:#ffe8d2}.fpv-hud .reticle:before{width:1px;height:28px;left:8px;top:-6px}.fpv-hud .reticle:after{height:1px;width:28px;left:-6px;top:8px}
    .fpv-hud .target{position:absolute;left:50%;top:calc(50% + 27px);transform:translateX(-50%);max-width:min(70vw,320px);padding:4px 9px;border:1px solid var(--edge);border-radius:999px;background:var(--hud);backdrop-filter:blur(8px);white-space:nowrap;text-shadow:0 1px 4px #392014}
    .fpv-hud .quick{position:absolute;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:12px;pointer-events:auto}
    .fpv-hud button{width:54px;height:54px;border:1px solid var(--edge);border-radius:50%;background:var(--hud);color:#fff4e8;backdrop-filter:blur(10px);font:600 11px system-ui;box-shadow:0 4px 14px #32190c44;touch-action:manipulation}
    .fpv-hud button:active{background:rgba(239,151,89,.7);transform:scale(.95)}
    .fpv-hud button:disabled{opacity:.38;filter:saturate(.55)}
    .fpv-input .base{border:1.5px solid rgba(255,153,83,.9)!important;background:radial-gradient(circle at 50% 50%,rgba(31,24,21,.72) 0 52%,rgba(146,72,37,.58) 70%,rgba(25,21,20,.8))!important;box-shadow:inset 0 0 18px #ff9e5b33,0 0 20px #f08a4c66!important}
    .fpv-input .knob{border:1px solid #ffbd87!important;background:radial-gradient(circle at 38% 32%,#534138ef,#211d1bed 78%)!important;box-shadow:0 0 13px #ff9a55aa,inset 0 0 9px #ffb57a38!important}
    .fpv-input .arrows{position:absolute;inset:2px;display:grid;grid-template:1fr 1fr 1fr/1fr 1fr 1fr;place-items:center;color:#ffc097;font-size:14px;opacity:.76;text-shadow:0 0 7px #ff8e4b;pointer-events:none}
    .fpv-input .arrows i{font-style:normal}.fpv-input .arrows i:nth-child(1){grid-area:1/2}.fpv-input .arrows i:nth-child(2){grid-area:2/1}.fpv-input .arrows i:nth-child(3){grid-area:2/3}.fpv-input .arrows i:nth-child(4){grid-area:3/2}
    .fpv-input .look-joy .base{border-color:rgba(255,153,83,.9);background:radial-gradient(circle at 50% 50%,rgba(31,24,21,.72) 0 52%,rgba(146,72,37,.58) 70%,rgba(25,21,20,.8));box-shadow:inset 0 0 18px #ff9e5b33,0 0 20px #f08a4c66}
    .fpv-input .exit,.fpv-input .footstep{display:none}
    .fpv-events{right:max(12px,env(safe-area-inset-right));top:max(56px,calc(env(safe-area-inset-top) + 44px));bottom:auto;align-items:flex-end;max-width:42vw}
    .fpv-events .avatar,.fpv-events .posture{display:none}
    @media(any-pointer:coarse){.fpv-events{top:max(104px,calc(env(safe-area-inset-top) + 92px))!important;bottom:auto!important}.fpv-events .dog-view,.fpv-events .tv{display:none}}
    .fpv-hud.awake{animation:hud-in .15s ease-out}.fpv-hud.sleep,.fpv-hud-sleep .fpv-input,.fpv-hud-sleep .fpv-mini-map,.fpv-hud-sleep .fpv-events,.fpv-hud-sleep .fpv-gyro-toggle{opacity:0;transition:opacity .8s;pointer-events:none!important}@keyframes hud-in{from{opacity:.35}to{opacity:1}}
    @media(min-width:700px){.fpv-hud{font-size:14px}.fpv-hud .status{padding:11px 20px}.fpv-hud .quick{gap:18px}.fpv-hud button{width:68px;height:68px;font-size:13px}}
    @media(any-pointer:coarse){.fpv-hud .quick{gap:clamp(3px,1vw,10px)}.fpv-hud button{width:clamp(36px,6vw,52px);height:clamp(36px,6vw,52px);padding:0;font-size:11px}.fpv-mini-map:not(.collapsed){width:clamp(76px,21vw,190px)}.fpv-gyro-toggle{top:max(52px,calc(env(safe-area-inset-top) + 40px));bottom:auto;right:max(12px,env(safe-area-inset-right))}}
    @media(any-pointer:coarse) and (min-width:900px){.fpv-hud .quick{gap:12px}.fpv-hud button{width:64px;height:64px;font-size:14px}}
    @media(any-pointer:coarse) and (max-width:600px) and (orientation:portrait){.fpv-mini-map:not(.collapsed){width:clamp(76px,21vw,96px)}.fpv-hud .status{top:max(10px,env(safe-area-inset-top));max-width:calc(100% - 190px);overflow:hidden;text-overflow:ellipsis}}
    @media(orientation:landscape) and (max-height:600px) and (any-pointer:coarse){.fpv-hud .quick{left:50%;right:auto;bottom:max(6px,env(safe-area-inset-bottom));transform:translateX(-50%);flex-direction:row;gap:clamp(4px,1vw,8px)}.fpv-hud button{width:clamp(36px,5vw,44px);height:clamp(36px,5vw,44px);font-size:11px}.fpv-gyro-toggle{top:max(54px,calc(env(safe-area-inset-top) + 44px));bottom:auto;right:max(12px,env(safe-area-inset-right))}}
    /* Keep the existing detailed floor plan, with a circular radar presentation on touch screens. */
    @media(any-pointer:coarse){.fpv-hud .reticle{width:12px;height:12px;border-color:#ff9a59}.fpv-hud .reticle:before{left:5px;top:-7px;height:24px;background:#ff9a59}.fpv-hud .reticle:after{left:-7px;top:5px;width:24px;background:#ff9a59}.fpv-mini-map:not(.collapsed){width:clamp(112px,22vw,190px);aspect-ratio:1;overflow:hidden;border:1px solid #f0b17e99;border-radius:50%;background:rgba(113,62,38,.48);backdrop-filter:blur(7px)}.fpv-mini-map .map-card{height:100%;border:0;border-radius:50%;background:transparent;box-shadow:none}.fpv-mini-map .head{height:22px;padding:0 7px;gap:3px}.fpv-mini-map .title{font-size:9px}.fpv-mini-map .live,.fpv-mini-map .sub,.fpv-mini-map .legend{display:none}.fpv-mini-map button{width:24px;height:22px;border:0;background:transparent;font-size:11px}.fpv-mini-map .map-body{height:calc(100% - 22px);overflow:hidden}.fpv-mini-map svg{height:100%;padding:1px 9px 9px}.fpv-mini-map.collapsed{width:42px;height:42px;border-radius:50%;background:var(--hud)}}
    @media(max-height:430px) and (orientation:landscape) and (any-pointer:coarse){.fpv-mini-map:not(.collapsed){width:clamp(92px,18vh,142px)}}
    @media(any-pointer:coarse) and (max-width:600px) and (orientation:portrait){.fpv-mini-map:not(.collapsed){width:clamp(76px,21vw,96px)}}
  </style><div class="status" role="status">第一人稱　·　觸控待命</div><div class="reticle" aria-hidden="true"></div><div class="target" role="status" hidden></div><div class="quick" aria-label="快速操作"><button data-action="posture" title="切換蹲下" aria-label="切換蹲下">蹲</button><button data-action="avatar" title="切換第三人稱" aria-label="切換第三人稱">👤</button><button data-action="footstep" title="切換腳步聲" aria-label="切換腳步聲">👣</button><button data-action="exit" title="退出第一人稱" aria-label="退出第一人稱">退出</button><button data-action="dog" title="狗狗視角" aria-label="切換狗狗視角">🐕</button><button data-action="tv" title="看電視" aria-label="坐下看電視">📺</button><button data-action="toon" title="動畫風" aria-label="切換動畫風">🎨</button></div>`);
  const status = root.querySelector('.status');
  const target = root.querySelector('.target');
  let active = false, timer = 0;
  const heldPointers = new Set();
  const sleepingPointers = new Set();
  let swallowWakeClick = false;
  function blockWakeEvent(event) {
    event.preventDefault?.();
    event.stopImmediatePropagation?.();
    event.stopPropagation?.();
  }
  function sleepPointerDown(event) {
    if (!active || !isCoarseQuery() || !host.contains(event.target)) return;
    // The Cardboard exit button lives outside the HUD and must work on its first tap.
    if (event.target.closest?.('.fpv-cardboard-exit')) return;
    if (!host.classList.contains('fpv-hud-sleep')) {
      swallowWakeClick = false;
      return;
    }
    sleepingPointers.add(event.pointerId);
    swallowWakeClick = true;
    holdAwake();
    blockWakeEvent(event);
  }
  function sleepPointerContinuation(event) {
    if (!sleepingPointers.has(event.pointerId)) return;
    blockWakeEvent(event);
    if (event.type === 'pointerup' || event.type === 'pointercancel') {
      sleepingPointers.delete(event.pointerId);
      if (!sleepingPointers.size) wake();
    }
  }
  function sleepSyntheticClick(event) {
    if (!swallowWakeClick || event.detail === 0) return;
    swallowWakeClick = false;
    blockWakeEvent(event);
  }
  function wake() { if (!active) return; root.classList.remove('sleep'); root.classList.add('awake'); if (!isCoarseQuery()) return; host.classList.remove('fpv-hud-sleep'); clearTimeout(timer); if (!heldPointers.size) timer = setTimeout(() => { if (active && !heldPointers.size) { root.classList.add('sleep'); host.classList.add('fpv-hud-sleep'); } }, 3000); }
  function holdAwake() { if (!active) return; root.classList.remove('sleep'); root.classList.add('awake'); host.classList.remove('fpv-hud-sleep'); if (timer) clearTimeout(timer); timer = 0; }
  function pointerStart(event) { heldPointers.add(event.pointerId); wake(); }
  function pointerEnd(event) { heldPointers.delete(event.pointerId); if (!heldPointers.size) wake(); }
  root.addEventListener('pointerdown', e => { e.stopPropagation(); wake(); });
  let lastTouchFire = 0;
  function fire(e) {
    const button = e.target.closest?.('[data-action]'); if (!button || button.disabled) return;
    e.stopPropagation();
    if (e.type === 'click' && performance.now() - lastTouchFire < 700) return;
    if (e.type === 'pointerup') { lastTouchFire = performance.now(); e.preventDefault(); }
    try { getActions()?.[button.dataset.action]?.(); } catch (error) { console.error('FPV HUD action failed', button.dataset.action, error); }
    wake();
  }
  // iPad: fire on touch release so a swallowed synthetic click can never block 退出.
  root.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') fire(e); });
  root.addEventListener('click', fire);
  function setActive(value) {
    active = !!value; root.hidden = !active; clearTimeout(timer);
    if (active) {
      if (!root.isConnected) host.append(root);
      root.classList.remove('sleep'); host.classList.remove('fpv-hud-sleep');
      heldPointers.clear(); sleepingPointers.clear(); wake();
      window.addEventListener('pointerdown', sleepPointerDown, true);
      window.addEventListener('pointermove', sleepPointerContinuation, true);
      window.addEventListener('pointerup', sleepPointerContinuation, true);
      window.addEventListener('pointercancel', sleepPointerContinuation, true);
      window.addEventListener('click', sleepSyntheticClick, true);
      host.addEventListener('pointerdown', pointerStart, true);
      host.addEventListener('pointerup', pointerEnd, true);
      host.addEventListener('pointercancel', pointerEnd, true);
      host.addEventListener('keydown', wake, true);
    } else {
      window.removeEventListener('pointerdown', sleepPointerDown, true);
      window.removeEventListener('pointermove', sleepPointerContinuation, true);
      window.removeEventListener('pointerup', sleepPointerContinuation, true);
      window.removeEventListener('pointercancel', sleepPointerContinuation, true);
      window.removeEventListener('click', sleepSyntheticClick, true);
      swallowWakeClick = false; sleepingPointers.clear();
      host.removeEventListener('pointerdown', pointerStart, true);
      host.removeEventListener('pointerup', pointerEnd, true);
      host.removeEventListener('pointercancel', pointerEnd, true);
      host.removeEventListener('keydown', wake, true);
      host.classList.remove('fpv-hud-sleep'); heldPointers.clear(); root.remove();
    }
  }
  function update({height = 160, crouched = false, walking = false, roomName = '', dogAvailable = true, tvAvailable = false, targetName = '', navigating = false, arrived = ''} = {}) {
    status.textContent = arrived ? `抵達 ${arrived}` : `${roomName || '室內'} · ${crouched ? '蹲下' : Math.round(height) + 'cm'} · ${walking || navigating ? '移動' : '待命'}`;
    if (navigating || arrived) holdAwake();
    target.textContent = targetName;
    target.hidden = !targetName;
    root.querySelector('[data-action="dog"]').disabled = !dogAvailable;
    root.querySelector('[data-action="tv"]').disabled = !tvAvailable;
  }
  function setTarget(name = '') { target.textContent = name; target.hidden = !name; if (name) wake(); }
  host.append(root); root.hidden = true;
  return { setActive, update, wake, setTarget };
}
