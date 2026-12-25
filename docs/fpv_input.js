// First-person navigation input and compact touch controls.
import { isCoarseQuery, touchCSS } from './touch_parity.js';

export function mapMode2Sticks(left = {x:0,y:0}, right = {x:0,y:0}) {
  return { forward:right.y, right:right.x, turn:left.x, elevation:left.y };
}

/** What a stick does: held sideways on a tablet the right one walks and the left one looks, else the other way round. */
export const stickKind = (left, mode2) => left !== mode2 ? 'move' : 'look';
const sideways = () => !!isCoarseQuery('(orientation: landscape) and (any-pointer: coarse)');

export function createInput({ canvas, host, orbitEnabled, onExit, onLook, onTap, onManual, onFootstepToggle }) {
  if (!canvas || !host) throw new TypeError('需要 canvas 與 host');
  const keys = new Set(), pointers = new Map();
  let active = false, joyId = null, lookJoyId = null, joy = { x: 0, y: 0 }, lookJoy = {x:0,y:0}, joyCenter = null, lookJoyCenter = null, oldPosition = '', oldTouchAction = '', footstepEnabled = false;
  let forward = 0, right = 0, turn = 0, elevation = 0, hintTimer = 0;
  const root = document.createElement('div');
  root.className = 'fpv-input';
  root.setAttribute('aria-label', '第一人稱操作');
  root.innerHTML = touchCSS(`<style>
    .fpv-input{position:absolute;inset:0;z-index:30;touch-action:none;pointer-events:none;user-select:none;-webkit-user-select:none;font:500 14px system-ui,sans-serif;color:#fff}
    .fpv-input *{box-sizing:border-box}.fpv-input .exit{position:absolute;z-index:2;right:14px;top:14px;pointer-events:auto;border:1px solid #ffffff55;border-radius:999px;background:#10182099;color:white;padding:10px 16px;backdrop-filter:blur(12px);box-shadow:0 5px 18px #0003}
    .fpv-input .footstep{position:absolute;z-index:2;right:14px;top:64px;pointer-events:auto;border:1px solid #ffffff55;border-radius:999px;background:#10182099;color:white;padding:8px 13px;backdrop-filter:blur(12px)}
    .fpv-input .look{position:absolute;inset:0;pointer-events:none;touch-action:none}
    .fpv-input .joy-area{position:absolute;left:max(20px,env(safe-area-inset-left));bottom:max(22px,env(safe-area-inset-bottom));width:144px;height:144px;pointer-events:auto;touch-action:none}
    .fpv-input .base{position:absolute;inset:0;border:1px solid #ffffff70;border-radius:50%;background:radial-gradient(circle at 40% 30%,#ffffff32,#0e182566 74%);box-shadow:inset 0 0 20px #ffffff18,0 8px 26px #0003;backdrop-filter:blur(8px)}
    .fpv-input .knob{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px;border:1px solid #ffffffa0;border-radius:50%;background:linear-gradient(145deg,#ffffffad,#d9e8f26b);box-shadow:0 4px 14px #0005;transform:translate(0,0);transition:transform .04s}
    .fpv-input .hint{position:absolute;left:50%;bottom:-22px;transform:translateX(-50%);font-size:11px;white-space:nowrap;color:#ffffffbd;text-shadow:0 1px 4px #000}
    .fpv-input .joy-area{z-index:1}
    .fpv-input .look-joy{display:none;position:absolute;right:max(20px,env(safe-area-inset-right));bottom:max(22px,env(safe-area-inset-bottom));width:144px;height:144px;pointer-events:auto;touch-action:none;z-index:1}
    .fpv-input .look-joy .base{background:radial-gradient(circle at 40% 30%,#f9b47b38,#7a3e285c 74%)}
    @media(min-width:700px){.fpv-input .joy-area,.fpv-input .look-joy{width:178px;height:178px}.fpv-input .joy-area{left:max(30px,env(safe-area-inset-left))}.fpv-input .look-joy{right:max(30px,env(safe-area-inset-right))}}
    @media(orientation:landscape) and (max-height:600px){.fpv-input .joy-area,.fpv-input .look-joy{width:112px;height:112px;bottom:max(12px,env(safe-area-inset-bottom))}.fpv-input .joy-area{left:max(12px,env(safe-area-inset-left))}.fpv-input .look-joy{right:max(68px,calc(env(safe-area-inset-right) + 55px))}.fpv-input .knob{width:48px;height:48px;margin:-24px}}
    .fpv-input .hint{pointer-events:none}
    .fpv-input .instructions{position:absolute;z-index:2;left:50%;top:64px;transform:translateX(-50%);pointer-events:none;text-align:center;font-size:12px;line-height:1.45;color:#ffffffdf;text-shadow:0 1px 5px #000;white-space:normal;background:#10182088;padding:5px 10px;border-radius:8px;transition:opacity .7s}
    .fpv-input .instructions.faded{opacity:0}
    .fpv-input .instructions .desktop{display:inline}.fpv-input .instructions .touch{display:none}
    @media (max-width:699px),(any-pointer:coarse){.fpv-input .joy-area,.fpv-input .look-joy{display:block}.fpv-input .instructions .desktop{display:none}.fpv-input .instructions .touch{display:inline}}
    @media (max-width:699px){.fpv-input .instructions{top:112px;width:calc(100% - 30px);white-space:normal}}
    @media(any-pointer:coarse) and (max-width:600px) and (orientation:portrait){.fpv-input .joy-area,.fpv-input .look-joy{width:112px;height:112px;bottom:max(66px,calc(env(safe-area-inset-bottom) + 56px))}.fpv-input .joy-area{left:max(12px,env(safe-area-inset-left))}.fpv-input .look-joy{right:max(12px,env(safe-area-inset-right))}.fpv-input .knob{width:42px;height:42px;margin:-21px}}
    @media(orientation:landscape) and (max-height:600px) and (any-pointer:coarse){.fpv-input .joy-area,.fpv-input .look-joy{bottom:max(58px,calc(env(safe-area-inset-bottom) + 48px))}}
  </style><div class="look" aria-label="拖曳轉動視角"></div><div class="instructions"><span class="desktop">桌面：WASD／方向鍵移動・點擊地面前往・拖曳轉頭・Esc 退出</span><span class="touch">左搖桿升降／轉向・右搖桿移動・點地前往</span></div><div class="joy-area" aria-label="左虛擬搖桿"><div class="base"><span class="arrows" aria-hidden="true"><i>↑</i><i>←</i><i>→</i><i>↓</i></span></div><div class="knob"></div><span class="hint">升降・轉向</span></div><div class="look-joy" aria-label="右虛擬移動搖桿"><div class="base"><span class="arrows" aria-hidden="true"><i>↑</i><i>←</i><i>→</i><i>↓</i></span></div><div class="knob"></div><span class="hint">前後・左右</span></div><button class="footstep" type="button" aria-pressed="false">腳步聲：關</button><button class="exit" type="button">退出第一人稱</button>`);
  const joyArea = root.querySelector('.joy-area'), knob = joyArea.querySelector('.knob'), lookArea = root.querySelector('.look-joy'), lookKnob = lookArea.querySelector('.knob');
  const instructions = root.querySelector('.instructions');
  const prevent = e => { e.preventDefault(); e.stopPropagation(); };
  function update() {
    const keyForward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    const keyRight = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    const mode2 = sideways();
    if (mode2) {
      const axes = mapMode2Sticks(joy, lookJoy);
      forward = Math.max(-1, Math.min(1, keyForward + axes.forward));
      right = Math.max(-1, Math.min(1, keyRight + axes.right));
      turn = axes.turn; elevation = axes.elevation;
    } else {
      forward = Math.max(-1, Math.min(1, keyForward + joy.y));
      right = Math.max(-1, Math.min(1, keyRight + joy.x));
      turn = 0; elevation = 0;
    }
  }
  function keydown(e) {
    if (!active) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') { prevent(e); onExit?.(); return; }
    if (['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)) {
      prevent(e); keys.add(k); update(); onManual?.('move');
    }
  }
  function keyup(e) { keys.delete(e.key.toLowerCase()); update(); }
  function pointerdown(e) {
    if (e.target.closest?.('.fpv-mini-map')) return;
    if (!active) return;
    if (host.classList.contains('fpv-hud-sleep')) return;
    if (e.target === canvas && orbitEnabled?.()) return;
    if (joyArea.contains(e.target) && joyId !== null) return;
    const isJoy = joyArea.contains(e.target) && joyId === null, isLookJoy = lookArea.contains(e.target) && lookJoyId === null;
    if (!isJoy && e.target.closest?.('button,a,input,select,textarea,[role="button"]')) return;
    prevent(e);
    try { e.target.setPointerCapture(e.pointerId); } catch {}
    if (isJoy || isLookJoy) {
      const area = isJoy ? joyArea : lookArea;
      if (isJoy) joyId = e.pointerId; else lookJoyId = e.pointerId;
      const r = area.getBoundingClientRect(), center = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      if (isJoy) joyCenter = center; else lookJoyCenter = center;
      onManual?.(stickKind(isJoy, sideways()));
      pointers.set(e.pointerId, { type: isJoy ? 'joy' : 'movejoy', x:e.clientX, y:e.clientY }); setJoy(e.clientX, e.clientY, isJoy); return;
    }
    if (!isJoy) { pointers.set(e.pointerId, { type: 'look', x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY }); }
  }
  function setJoy(x, y, left = true) {
    const center = left ? joyCenter : lookJoyCenter; if (!center) return;
    const area=left ? joyArea : lookArea, activeKnob=left ? knob : lookKnob;
    const dx = x - center.x, dy = y - center.y, max = Math.min(43, Math.max(1, (area.clientWidth - activeKnob.clientWidth) / 2)), len = Math.hypot(dx, dy), scale = len > max ? max / len : 1, value={x:dx*scale/max,y:-dy*scale/max};
    if (left) { joy=value; knob.style.transform = `translate(${dx * scale}px,${dy * scale}px)`; }
    else { lookJoy=value; lookKnob.style.transform = `translate(${dx * scale}px,${dy * scale}px)`; }
    update(); if (Math.abs(value.x) + Math.abs(value.y) > .12) onManual?.(stickKind(left, sideways()));
  }
  function pointermove(e) {
    const p = pointers.get(e.pointerId); if (!active || !p) return;
    prevent(e);
    if (p.type === 'joy') setJoy(e.clientX, e.clientY, true);
    else if (p.type === 'movejoy') {
      const dx=e.clientX-p.x, dy=e.clientY-p.y; p.x=e.clientX; p.y=e.clientY; setJoy(e.clientX, e.clientY, false);
      if (!isCoarseQuery('(orientation: landscape) and (any-pointer: coarse)')) onLook?.(dx*.004,-dy*.004);
    }
    else { const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; onLook?.(dx * .004, -dy * .004); }
  }
  function pointerup(e) {
    const p = pointers.get(e.pointerId); if (!p) return;
    prevent(e); pointers.delete(e.pointerId);
    if (e.type !== 'pointercancel' && p.type === 'look' && Math.hypot(e.clientX-p.startX,e.clientY-p.startY) < 8) onTap?.(e.clientX,e.clientY);
    if (p.type === 'joy' || p.type === 'movejoy') { if (p.type === 'joy') { joyId=null; joyCenter=null; joy={x:0,y:0}; knob.style.transform='translate(0,0)'; } else { lookJoyId=null; lookJoyCenter=null; lookJoy={x:0,y:0}; lookKnob.style.transform='translate(0,0)'; } update(); }
  }
  function block(e) {
    if(e.target?.closest?.('.six,.home-dock'))return;
    if (e.type==='wheel' && e.target===canvas && orbitEnabled?.()) return;
    if (active) prevent(e);
  }
  function setActive(value) {
    value = Boolean(value); if (active === value) return; active = value;
    if (active) {
      if (!root.isConnected) host.append(root);
      oldPosition = host.style.position; oldTouchAction = host.style.touchAction; host.style.position ||= 'relative'; host.style.touchAction = 'none';
      instructions.classList.remove('faded'); clearTimeout(hintTimer); hintTimer = setTimeout(() => instructions.classList.add('faded'), 5000);
      window.addEventListener('keydown', keydown, true); window.addEventListener('keyup', keyup, true); window.addEventListener('blur', resetInput, true);
      host.addEventListener('pointerdown', pointerdown, true); window.addEventListener('pointermove', pointermove, true); window.addEventListener('pointerup', pointerup, true); window.addEventListener('pointercancel', pointerup, true);
      for (const type of ['wheel','contextmenu']) host.addEventListener(type, block, true);
      root.querySelector('.exit').addEventListener('click', exit);
    } else clear();
  }
  function resetInput() {
    keys.clear(); pointers.clear(); joyId = lookJoyId = null; joyCenter = lookJoyCenter = null; joy = lookJoy = { x: 0, y: 0 }; forward = right = turn = elevation = 0; knob.style.transform = lookKnob.style.transform = 'translate(0,0)';
  }
  function clear() {
    active = false; clearTimeout(hintTimer); resetInput();
    window.removeEventListener('keydown', keydown, true); window.removeEventListener('keyup', keyup, true); window.removeEventListener('blur', resetInput, true);
    host.removeEventListener('pointerdown', pointerdown, true); window.removeEventListener('pointermove', pointermove, true); window.removeEventListener('pointerup', pointerup, true); window.removeEventListener('pointercancel', pointerup, true);
    for (const type of ['wheel','contextmenu']) host.removeEventListener(type, block, true);
    root.querySelector('.exit').removeEventListener('click', exit); root.remove(); host.style.position = oldPosition; host.style.touchAction = oldTouchAction;
  }
  function exit(e) { e?.stopPropagation?.(); onExit?.(); }
  const footstepButton = root.querySelector('.footstep');
  const toggleFootstep = () => { footstepEnabled = !footstepEnabled; footstepButton.textContent = `腳步聲：${footstepEnabled ? '開' : '關'}`; footstepButton.setAttribute('aria-pressed', String(footstepEnabled)); onFootstepToggle?.(footstepEnabled); };
  footstepButton.addEventListener('click', toggleFootstep);
  function setFootstepEnabled(value) { footstepEnabled = Boolean(value); footstepButton.textContent = `腳步聲：${footstepEnabled ? '開' : '關'}`; footstepButton.setAttribute('aria-pressed', String(footstepEnabled)); }
  return { setActive, setFootstepEnabled, read: () => { update(); return { forward, right, turn, elevation }; } };
}
