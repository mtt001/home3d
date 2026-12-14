// Warm, low-profile first-person HUD. Kept separate from scene and XR code.
export function createHUD({ host, getActions = () => ({}) }) {
  const root = document.createElement('div');
  root.className = 'fpv-hud';
  root.setAttribute('aria-label', '第一人稱狀態介面');
  root.innerHTML = `<style>
    .fpv-hud{position:absolute;inset:0;z-index:45;pointer-events:none;color:#fff4e8;font:600 12px/1.3 system-ui,-apple-system,sans-serif;--hud:rgba(202,111,57,.48);--edge:rgba(255,218,180,.5)}
    .fpv-hud *{box-sizing:border-box}.fpv-hud .status{position:absolute;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);padding:8px 15px;border:1px solid var(--edge);border-radius:999px;background:var(--hud);backdrop-filter:blur(12px);white-space:nowrap;text-shadow:0 1px 4px #392014}
    .fpv-hud .reticle{position:absolute;left:50%;top:50%;width:18px;height:18px;transform:translate(-50%,-50%);border:1px solid #ffe8d2;border-radius:50%;filter:drop-shadow(0 1px 3px #321a0d);opacity:.75}
    .fpv-hud .reticle:before,.fpv-hud .reticle:after{content:"";position:absolute;background:#ffe8d2}.fpv-hud .reticle:before{width:1px;height:28px;left:8px;top:-6px}.fpv-hud .reticle:after{height:1px;width:28px;left:-6px;top:8px}
    .fpv-hud .quick{position:absolute;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:12px;pointer-events:auto}
    .fpv-hud button{width:54px;height:54px;border:1px solid var(--edge);border-radius:50%;background:var(--hud);color:#fff4e8;backdrop-filter:blur(10px);font:600 11px system-ui;box-shadow:0 4px 14px #32190c44;touch-action:manipulation}
    .fpv-hud button:active{background:rgba(239,151,89,.7);transform:scale(.95)}
    .fpv-input .base{border:1.5px solid rgba(255,153,83,.9);background:radial-gradient(circle at 50% 50%,rgba(31,24,21,.72) 0 52%,rgba(146,72,37,.58) 70%,rgba(25,21,20,.8));box-shadow:inset 0 0 18px #ff9e5b33,0 0 20px #f08a4c66}
    .fpv-input .knob{border:1px solid #ffbd87;background:radial-gradient(circle at 38% 32%,#534138ef,#211d1bed 78%);box-shadow:0 0 13px #ff9a55aa,inset 0 0 9px #ffb57a38}
    .fpv-input .arrows{position:absolute;inset:2px;display:grid;grid-template:1fr 1fr 1fr/1fr 1fr 1fr;place-items:center;color:#ffc097;font-size:14px;opacity:.76;text-shadow:0 0 7px #ff8e4b;pointer-events:none}
    .fpv-input .arrows i{font-style:normal}.fpv-input .arrows i:nth-child(1){grid-area:1/2}.fpv-input .arrows i:nth-child(2){grid-area:2/1}.fpv-input .arrows i:nth-child(3){grid-area:2/3}.fpv-input .arrows i:nth-child(4){grid-area:3/2}
    .fpv-input .look-joy .base{border-color:rgba(255,153,83,.9);background:radial-gradient(circle at 50% 50%,rgba(31,24,21,.72) 0 52%,rgba(146,72,37,.58) 70%,rgba(25,21,20,.8));box-shadow:inset 0 0 18px #ff9e5b33,0 0 20px #f08a4c66}
    .fpv-input .exit,.fpv-input .footstep{display:none}
    .fpv-events{right:max(12px,env(safe-area-inset-right));top:max(56px,calc(env(safe-area-inset-top) + 44px));bottom:auto;align-items:flex-end;max-width:42vw}
    .fpv-events .avatar,.fpv-events .posture{display:none}
    .fpv-hud.awake{animation:hud-in .15s ease-out}.fpv-hud.sleep,.fpv-hud-sleep .fpv-input,.fpv-hud-sleep .fpv-mini-map,.fpv-hud-sleep .fpv-events,.fpv-hud-sleep .fpv-gyro-toggle{opacity:0;transition:opacity .8s;pointer-events:none!important}@keyframes hud-in{from{opacity:.35}to{opacity:1}}
    @media(min-width:700px){.fpv-hud{font-size:14px}.fpv-hud .status{padding:11px 20px}.fpv-hud .quick{gap:18px}.fpv-hud button{width:68px;height:68px;font-size:13px}}
    @media(orientation:landscape) and (max-height:600px) and (any-pointer:coarse){.fpv-hud .quick{left:50%;right:auto;bottom:max(6px,env(safe-area-inset-bottom));transform:translateX(-50%);flex-direction:row;gap:8px}.fpv-hud button{width:38px;height:38px;font-size:10px}.fpv-input .joy-area,.fpv-input .look-joy{bottom:max(58px,calc(env(safe-area-inset-bottom) + 48px))}.fpv-gyro-toggle{top:max(54px,calc(env(safe-area-inset-top) + 44px));bottom:auto;right:max(12px,env(safe-area-inset-right))}}
    /* Keep the existing detailed floor plan, with a circular radar presentation on touch screens. */
    @media(any-pointer:coarse){.fpv-hud .reticle{width:12px;height:12px;border-color:#ff9a59}.fpv-hud .reticle:before{left:5px;top:-7px;height:24px;background:#ff9a59}.fpv-hud .reticle:after{left:-7px;top:5px;width:24px;background:#ff9a59}.fpv-mini-map:not(.collapsed){width:clamp(112px,22vw,190px);aspect-ratio:1;overflow:hidden;border:1px solid #f0b17e99;border-radius:50%;background:rgba(113,62,38,.48);backdrop-filter:blur(7px)}.fpv-mini-map .map-card{height:100%;border:0;border-radius:50%;background:transparent;box-shadow:none}.fpv-mini-map .head{height:22px;padding:0 7px;gap:3px}.fpv-mini-map .title{font-size:9px}.fpv-mini-map .live,.fpv-mini-map .sub,.fpv-mini-map .legend{display:none}.fpv-mini-map button{width:24px;height:22px;border:0;background:transparent;font-size:11px}.fpv-mini-map .map-body{height:calc(100% - 22px);overflow:hidden}.fpv-mini-map svg{height:100%;padding:1px 9px 9px}.fpv-mini-map.collapsed{width:42px;height:42px;border-radius:50%;background:var(--hud)}}
    @media(max-height:430px) and (orientation:landscape){.fpv-mini-map:not(.collapsed){width:clamp(92px,18vh,142px)}}
  </style><div class="status" role="status">第一人稱　·　觸控待命</div><div class="reticle" aria-hidden="true"></div><div class="quick" aria-label="快速操作"><button data-action="posture" aria-label="切換蹲下">蹲下</button><button data-action="avatar" aria-label="切換第三人稱">視角</button><button data-action="footstep" aria-label="切換腳步聲">腳步</button><button data-action="exit" aria-label="退出第一人稱">退出</button></div>`;
  const status = root.querySelector('.status');
  let active = false, timer = 0;
  const heldPointers = new Set();
  function wake() { if (!active) return; root.classList.remove('sleep'); root.classList.add('awake'); if (!matchMedia('(any-pointer: coarse)').matches) return; host.classList.remove('fpv-hud-sleep'); clearTimeout(timer); if (!heldPointers.size) timer = setTimeout(() => { if (active && !heldPointers.size) { root.classList.add('sleep'); host.classList.add('fpv-hud-sleep'); } }, 3000); }
  function pointerStart(event) { heldPointers.add(event.pointerId); wake(); }
  function pointerEnd(event) { heldPointers.delete(event.pointerId); if (!heldPointers.size) wake(); }
  root.addEventListener('pointerdown', e => { e.stopPropagation(); wake(); });
  root.addEventListener('click', e => { const button = e.target.closest('[data-action]'); if (!button) return; e.stopPropagation(); getActions()?.[button.dataset.action]?.(); wake(); });
  function setActive(value) {
    active = !!value; root.hidden = !active; clearTimeout(timer);
    if (active) { if (!root.isConnected) host.append(root); root.classList.remove('sleep'); host.classList.remove('fpv-hud-sleep'); heldPointers.clear(); wake(); host.addEventListener('pointerdown', pointerStart, true); host.addEventListener('pointerup', pointerEnd, true); host.addEventListener('pointercancel', pointerEnd, true); host.addEventListener('keydown', wake, true); }
    else { host.removeEventListener('pointerdown', pointerStart, true); host.removeEventListener('pointerup', pointerEnd, true); host.removeEventListener('pointercancel', pointerEnd, true); host.removeEventListener('keydown', wake, true); host.classList.remove('fpv-hud-sleep'); heldPointers.clear(); root.remove(); }
  }
  function update({height = 160, crouched = false, walking = false} = {}) { status.textContent = `第一人稱　·　${crouched ? '蹲下' : '眼高 ' + Math.round(height) + ' cm'}　·　${walking ? '移動中' : '待命'}`; }
  host.append(root); root.hidden = true;
  return { setActive, update, wake };
}
