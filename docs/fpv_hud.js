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
    .fpv-input .exit,.fpv-input .footstep{display:none}
    .fpv-events{right:max(12px,env(safe-area-inset-right));top:max(56px,calc(env(safe-area-inset-top) + 44px));bottom:auto;align-items:flex-end;max-width:42vw}
    .fpv-events .avatar,.fpv-events .posture{display:none}
    .fpv-hud.awake{animation:hud-in .15s ease-out}.fpv-hud.sleep{opacity:0;transition:opacity .8s;pointer-events:none}@keyframes hud-in{from{opacity:.35}to{opacity:1}}
    @media(min-width:700px){.fpv-hud{font-size:14px}.fpv-hud .status{padding:11px 20px}.fpv-hud .quick{gap:18px}.fpv-hud button{width:68px;height:68px;font-size:13px}}
    @media(orientation:landscape) and (max-height:600px){.fpv-hud .quick{left:auto;right:max(12px,env(safe-area-inset-right));bottom:50%;transform:translateY(50%);flex-direction:column;gap:7px}.fpv-hud button{width:44px;height:44px}}
    /* Keep the existing detailed floor plan, with a circular radar presentation on touch screens. */
    @media(any-pointer:coarse){.fpv-mini-map:not(.collapsed){width:clamp(112px,22vw,190px);aspect-ratio:1;overflow:hidden;border:1px solid #f0b17e99;border-radius:50%;background:rgba(113,62,38,.48);backdrop-filter:blur(7px)}.fpv-mini-map .map-card{height:100%;border:0;border-radius:50%;background:transparent;box-shadow:none}.fpv-mini-map .head{height:22px;padding:0 7px;gap:3px}.fpv-mini-map .title{font-size:9px}.fpv-mini-map .live,.fpv-mini-map .sub,.fpv-mini-map .legend{display:none}.fpv-mini-map button{width:24px;height:22px;border:0;background:transparent;font-size:11px}.fpv-mini-map .map-body{height:calc(100% - 22px);overflow:hidden}.fpv-mini-map svg{height:100%;padding:1px 9px 9px}.fpv-mini-map.collapsed{width:42px;height:42px;border-radius:50%;background:var(--hud)}}
    @media(max-height:430px) and (orientation:landscape){.fpv-mini-map:not(.collapsed){width:clamp(92px,18vh,142px)}}
  </style><div class="status" role="status">第一人稱　·　觸控待命</div><div class="reticle" aria-hidden="true"></div><div class="quick" aria-label="快速操作"><button data-action="posture" aria-label="切換蹲下">蹲下</button><button data-action="avatar" aria-label="切換第三人稱">視角</button><button data-action="footstep" aria-label="切換腳步聲">腳步</button><button data-action="exit" aria-label="退出第一人稱">退出</button></div>`;
  const status = root.querySelector('.status');
  let active = false, timer = 0;
  function wake() { if (!active) return; root.classList.remove('sleep'); root.classList.add('awake'); clearTimeout(timer); timer = setTimeout(() => root.classList.add('sleep'), 3000); }
  root.addEventListener('pointerdown', e => { e.stopPropagation(); wake(); });
  root.addEventListener('click', e => { const button = e.target.closest('[data-action]'); if (!button) return; e.stopPropagation(); getActions()?.[button.dataset.action]?.(); wake(); });
  function setActive(value) {
    active = !!value; root.hidden = !active; clearTimeout(timer);
    if (active) { if (!root.isConnected) host.append(root); root.classList.remove('sleep'); wake(); host.addEventListener('pointerdown', wake, true); host.addEventListener('keydown', wake, true); }
    else { host.removeEventListener('pointerdown', wake, true); host.removeEventListener('keydown', wake, true); root.remove(); }
  }
  function update({height = 160, crouched = false, walking = false} = {}) { status.textContent = `第一人稱　·　${crouched ? '蹲下' : '眼高 ' + Math.round(height) + ' cm'}　·　${walking ? '移動中' : '待命'}`; }
  host.append(root); root.hidden = true;
  return { setActive, update, wake };
}
