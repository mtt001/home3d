import {command} from './command_feedback.js';
// Warm, low-profile first-person HUD. Kept separate from scene and XR code.
import { isCoarseQuery, touchCSS } from './touch_parity.js';

const quickIcons = {
  posture: '<circle cx="16" cy="6" r="3"/><path d="m15 11-4 8 7 2 3 7m-10-9-5 8m8-15 8 5 5-2"/>',
  avatar: '<path d="M3 16s5-9 13-9 13 9 13 9-5 9-13 9S3 16 3 16Z"/><circle cx="16" cy="16" r="4"/>',
  footstep: '<path d="M7 17c-3-5-2-12 2-13s6 4 6 9l-2 5Zm1 3 5 1-1 6-5-1Zm12-5c-2-5 0-11 4-11s5 6 3 11l-3 5Zm0 3 5 3-3 6-5-3Z"/>',
  exit: '<path d="M14 5H6v22h8m5-17 7 6-7 6m-9-6h16"/>',
  dog: '<path d="m8 11-4-5-1 11 5 3m16-9 4-5 1 11-5 3M8 13c0-10 16-10 16 0v7c0 9-16 9-16 0Z"/><path d="m13 20 3 3 3-3m-7-6h1m6 0h1"/>',
  life: '<path d="M3 15 16 4l13 11M7 13v15h18V13M12 17q0-4 4-1 4-3 4 1 0 3-4 6-4-3-4-6Z"/>',
  workout: '<path d="M4 12v8m4-11v14m16-14v14m4-11v8M8 16h16"/>',
  tv: '<rect x="3" y="8" width="26" height="17" rx="3"/><path d="m11 3 5 5 5-5m-9 26h8"/>',
  toon: '<path d="M16 3C8 3 3 9 3 17s7 12 12 12c4 0 5-3 3-5s0-4 3-4h3c8 0 7-17-8-17Z"/><circle cx="10" cy="13" r="1"/><circle cx="16" cy="9" r="1"/><circle cx="22" cy="13" r="1"/>'
};
const english={蹲下:'Crouch',站起:'Stand',第三人稱:'Third person',第一人稱:'First person',
  腳步聲開:'Steps on',腳步聲關:'Steps off',退出:'Exit',狗狗視角:'Dog view',退出狗狗視角:'Exit dog view',
  坐下看電視:'Watch TV',退出電視:'Leave TV',健身:'Workout',停止健身:'Stop workout',停止生活:'Stop life',
  '生活模式 Life':'Life',動畫風開:'Toon on',動畫風關:'Toon off'};
const quickLabels = { posture:'蹲下', avatar:'第三人稱', footstep:'腳步聲', exit:'退出', dog:'狗狗視角', tv:'坐下看電視', life:'生活模式 Life', workout:'健身', toon:'動畫風' };

// Read the same controls that the actions invoke, including changes from keyboard shortcuts.
export function quickPresentation(host, doc = document) {
  const pressed = selector => host.querySelector(selector)?.getAttribute?.('aria-pressed') === 'true';
  const posture = host.dataset?.fpvSeated==='true'?'站起':host.querySelector('.fpv-events .posture')?.textContent || '';
  const dog = pressed('.fpv-events .dog-view');
  const avatar = pressed('.fpv-events .avatar');
  const footstep = pressed('.fpv-input .footstep');
  const workout = host.dataset?.fpvWorkout === '1';
  const toon = doc.getElementById?.('btoon')?.getAttribute?.('aria-pressed') === 'true';
  return {
    posture:{ label:posture.includes('站起') ? '站起' : '蹲下', pressed:posture.includes('站起') },
    avatar:{ label:avatar ? '第一人稱' : '第三人稱', pressed:avatar },
    footstep:{ label:footstep ? '腳步聲開' : '腳步聲關', pressed:footstep },
    dog:{ label:dog ? '退出狗狗視角' : '狗狗視角', pressed:dog },
    toon:{ label:toon ? '動畫風開' : '動畫風關', pressed:toon },
    life:{label:host.dataset?.fpvLife==='1'?'停止生活':'生活模式 Life',pressed:host.dataset?.fpvLife==='1'},
    workout:{ label:workout ? '停止健身' : '健身', pressed:workout },
    exit:{ label:'退出' }, tv:{ label:host.dataset?.fpvWatching==='true'?'退出電視':'坐下看電視', pressed:host.dataset?.fpvWatching==='true' }
  };
}
function quickMarkup() {
  return Object.entries(quickLabels).map(([action, label]) =>
    `<button type="button" data-action="${action}" aria-label="${label}" title="${label}"><span class="quick-icon" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${quickIcons[action]}</svg></span><span class="quick-label">${label}</span></button>`
  ).join('');
}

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
    .fpv-hud .quick{position:absolute;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;align-items:flex-end;gap:12px;pointer-events:auto}
    .fpv-hud .quick button{display:flex;flex-direction:column;align-items:center;gap:3px;padding:0;border:0;background:none;color:#fff4e8;font:600 18px/1.2 system-ui,-apple-system,sans-serif;white-space:nowrap;touch-action:manipulation;cursor:pointer}
    .fpv-hud .quick-icon{display:grid;place-items:center;width:54px;height:54px;border:1px solid #ffd0a1b3;border-radius:50%;background:rgba(192,99,43,.68);backdrop-filter:blur(10px);box-shadow:0 3px 12px #32190c55}
    .fpv-hud .quick-icon svg{width:32px;height:32px}
    .fpv-hud .quick-label,.fpv-input .hint{color:#fff7ee;background:rgba(30,22,18,.82);border-radius:6px;padding:2px 5px;text-shadow:0 1px 3px #160c08;white-space:nowrap}
    .fpv-input .hint{bottom:-25px;font-weight:600}
    .fpv-hud .quick button:active .quick-icon,.fpv-hud .quick button[aria-pressed="true"] .quick-icon{background:rgba(230,132,62,.85)}
    .fpv-hud .quick button:disabled{opacity:.5;cursor:default}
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
    @media(min-width:700px){.fpv-hud{font-size:14px}.fpv-hud .status{padding:11px 20px}.fpv-hud .quick{gap:18px}.fpv-hud .quick-icon{width:64px;height:64px}}
    @media(any-pointer:coarse){.fpv-hud .quick{gap:clamp(4px,1vw,12px)}.fpv-mini-map:not(.collapsed){width:clamp(76px,21vw,190px)}.fpv-gyro-toggle{top:max(52px,calc(env(safe-area-inset-top) + 40px));bottom:auto;right:max(12px,env(safe-area-inset-right))}}
    @media(any-pointer:coarse) and (min-width:900px){.fpv-hud .quick{gap:16px}}
    @media(any-pointer:coarse) and (max-width:600px) and (orientation:portrait){.fpv-mini-map:not(.collapsed){width:clamp(76px,21vw,96px)}.fpv-hud .status{top:max(10px,env(safe-area-inset-top));max-width:calc(100% - 190px);overflow:hidden;text-overflow:ellipsis}}
    @media(any-pointer:coarse) and (max-width:600px) and (orientation:portrait){
      .fpv-hud .quick{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px 4px;width:min(100% - 12px,380px);bottom:max(4px,env(safe-area-inset-bottom));justify-items:center}
      .fpv-hud .quick [data-action="life"]{grid-column:1/-1;grid-row:1;flex-direction:row;min-height:44px}
      .fpv-hud .quick [data-action="life"] .quick-icon{width:36px;height:36px}
      .fpv-hud .quick-icon{width:44px;height:44px}
      .fpv-hud .quick button{gap:1px}
      .fpv-input .joy-area,.fpv-input .look-joy{bottom:calc(max(4px,env(safe-area-inset-bottom)) + 170px)!important}
    }
    @media(orientation:landscape) and (max-height:600px) and (any-pointer:coarse){
      .fpv-hud .quick{bottom:max(4px,env(safe-area-inset-bottom));gap:clamp(3px,.7vw,8px)}
      .fpv-hud .quick-icon{width:34px;height:34px}
      .fpv-hud .quick button{gap:1px}
      .fpv-gyro-toggle{top:max(54px,calc(env(safe-area-inset-top) + 44px));bottom:auto;right:max(12px,env(safe-area-inset-right))}
    }
    /* Keep the existing detailed floor plan, with a circular radar presentation on touch screens. */
    @media(any-pointer:coarse){.fpv-hud .reticle{width:12px;height:12px;border-color:#ff9a59}.fpv-hud .reticle:before{left:5px;top:-7px;height:24px;background:#ff9a59}.fpv-hud .reticle:after{left:-7px;top:5px;width:24px;background:#ff9a59}.fpv-mini-map:not(.collapsed){width:clamp(112px,22vw,190px);aspect-ratio:1;overflow:hidden;border:1px solid #f0b17e99;border-radius:50%;background:rgba(113,62,38,.48);backdrop-filter:blur(7px)}.fpv-mini-map .map-card{height:100%;border:0;border-radius:50%;background:transparent;box-shadow:none}.fpv-mini-map .head{height:22px;padding:0 7px;gap:3px}.fpv-mini-map .title{font-size:9px}.fpv-mini-map .live,.fpv-mini-map .sub,.fpv-mini-map .legend{display:none}.fpv-mini-map button{width:24px;height:22px;border:0;background:transparent;font-size:11px}.fpv-mini-map .map-body{height:calc(100% - 22px);overflow:hidden}.fpv-mini-map svg{height:100%;padding:1px 9px 9px}.fpv-mini-map.collapsed{width:42px;height:42px;border-radius:50%;background:var(--hud)}}
    @media(max-height:430px) and (orientation:landscape) and (any-pointer:coarse){.fpv-mini-map:not(.collapsed){width:clamp(92px,18vh,142px)}}
    @media(any-pointer:coarse) and (max-width:600px) and (orientation:portrait){.fpv-mini-map:not(.collapsed){width:clamp(76px,21vw,96px)}}
    @media(max-width:1000px){.fpv-hud .quick [data-action="life"] .quick-label{font-size:12px;white-space:normal}}
    /* Workout list: bottom-right, above the look joystick, clear of the quick bar (bottom centre), the minimap (top left)
       and the orbit / dog buttons (top right and 43%). Rows are at least 44 px tall. */
    .fpv-hud .workout-panel{position:absolute;right:max(76px,calc(env(safe-area-inset-right) + 72px));bottom:max(190px,calc(env(safe-area-inset-bottom) + 176px));width:clamp(212px,17vw,232px);max-height:calc(100% - 340px);overflow:auto;overscroll-behavior:contain;scroll-padding-top:55px;display:flex;flex-direction:column;gap:5px;padding:8px;border:1px solid var(--edge,rgba(255,190,140,.5));border-radius:16px;background:rgba(36,26,21,.62);backdrop-filter:blur(14px);box-shadow:0 8px 26px #0005;pointer-events:auto;touch-action:manipulation}
    .fpv-hud .workout-panel .wp-head{position:sticky;top:0;z-index:1;display:flex;gap:2px;background:#332924;border-radius:12px}
    .fpv-hud .wp-head button{flex:1;min-height:44px;color:white;font:600 13px system-ui;padding:2px;white-space:nowrap;background:transparent;border:0;border-radius:9px;cursor:pointer}
    .fpv-hud .wp-head button[aria-pressed=true]{color:#382314;background:#ffd2aa}
    .fpv-hud .workout-panel .wp-row[aria-current=true] .n small{color:#fff}
    .fpv-hud .wp-coach{font-size:14px;line-height:1.6;text-align:center;color:#ffe3cc}
    .fpv-hud .wp-coach:empty{display:none}
    .fpv-hud .wp-playback,.fpv-hud .wp-review{display:flex;align-items:center;gap:5px}
    .fpv-hud .wp-review[hidden],.fpv-hud .wp-playback [hidden]{display:none}
    .fpv-hud .wp-playback .wp-coach{flex:1;min-width:0;line-height:1.4;text-align:left;padding-left:4px;text-wrap:pretty}
    .fpv-hud :is(.wp-playback,.wp-review) button{font:600 14px system-ui;color:#fff;cursor:pointer;min-height:44px;min-width:52px;background:#ffffff14;padding:4px 7px;border:1px solid #ffffff40;border-radius:11px;touch-action:manipulation}
    .fpv-hud .wp-review{display:grid;grid-template-columns:1fr 1fr}
    .fpv-hud .wp-review button:is([data-move=rate],[data-move=repeat]){min-height:58px;min-width:0;font-size:14px;font-weight:700;white-space:nowrap;padding:4px 2px}
    .fpv-hud .wp-review button[hidden]{display:none}
    .fpv-hud .wp-review [data-move=rate][hidden]+[data-move=repeat]{grid-column:1/-1}
    /* Read from where he exercises along, a metre and a half away: the left edge, clear of him. */
    .fpv-hud .wp-board{position:absolute;left:max(16px,env(safe-area-inset-left));top:392px;width:300px;box-sizing:border-box;padding:12px 18px;border-radius:18px;background:rgba(36,26,21,.8);color:#fff4e8;font:700 34px/1.2 system-ui,-apple-system,"PingFang TC",sans-serif;pointer-events:none}
    .fpv-hud .wp-board[hidden]{display:none}
    .fpv-hud .wp-board small{display:block;font:500 17px/1.3 system-ui;color:#ffd9b8}
    .fpv-hud .wp-count{font-size:76px;line-height:1.1;font-variant-numeric:tabular-nums;color:#ffd2aa;white-space:nowrap}
    .fpv-hud .wp-next{font:600 21px/1.3 system-ui,-apple-system,"PingFang TC",sans-serif;color:#ffe3cc}
    .fpv-hud .wp-next:empty{display:none}
    @media(max-width:920px),(max-height:700px){.fpv-hud .wp-board{display:none}}
    /* The mini can fit a whole pose but only part of the exercise list.
       Keep the progress cue and pause control above scrolling rows. */
    @media(min-width:921px) and (min-height:611px) {
      .fpv-hud .workout-panel{scroll-padding-top:108px}
      .fpv-hud .workout-panel .wp-playback{position:sticky;top:45px;z-index:1;background:#332924;border-radius:10px}
    }
    .fpv-hud .wp-playback button{background:#ffdcbd;color:#3d2516;white-space:nowrap}
    .fpv-hud .wp-review button[aria-pressed=true]{background:#ffe3c6;color:#432914}
    .fpv-hud .wp-playback button[aria-pressed=true]{background:#bef3db;color:#153932}
    .fpv-hud :is(.wp-playback,.wp-review) button:focus-visible{outline:2px solid #fff;outline-offset:1px}
    .fpv-hud .wp-series{display:flex;gap:3px;background:#211c1ac4;border-radius:12px;padding:2px}
    .fpv-hud .wp-series[hidden]{display:none}
    .fpv-hud .wp-series button{flex:1;border:0;border-radius:10px;background:none;color:white;cursor:pointer;font:600 14px system-ui;min-height:44px;padding:1px}
    .fpv-hud .wp-series button[aria-pressed=true]{background:#984921;box-shadow:inset 0 0 0 1px #ffd8ab99}
    .fpv-hud .wp-areas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
    .fpv-hud .wp-view{display:flex;flex-wrap:wrap;padding:2px;gap:2px;border-radius:12px;background:#211c1ac4}
    .fpv-hud .wp-view[hidden]{display:none}
    .fpv-hud .wp-view button{flex:1 0 44px;min-width:44px;min-height:44px;white-space:nowrap;background:none;color:white;border:0;font:600 14px system-ui;cursor:pointer;border-radius:10px;padding:1px}
    .fpv-hud .wp-view button[aria-pressed=true]{box-shadow:inset 0 0 0 1px #ffd8ab99;background:#964d29;color:#fff4e3}
    .fpv-hud .wp-sound{padding:4px 8px;border-block:1px solid #ffffff35;font:500 14px system-ui;color:#fff1df;font-variant-numeric:tabular-nums}
    .fpv-hud .wp-sound[hidden]{display:none}
    .fpv-hud .wp-sound>div,.fpv-hud .wp-sound label{display:flex;align-items:center;justify-content:space-between;gap:6px;white-space:nowrap}
    .fpv-hud .wp-sound button{background:#ffffff10;border:1px solid #ffd2aa70;border-radius:10px;color:#fff8ed;font:650 15px system-ui;min-width:76px;min-height:44px;cursor:pointer}
    .fpv-hud .wp-sound button[aria-pressed=true]{color:#352216;background:#ffd2aa}
    .fpv-hud .wp-sound input{flex:1;width:0;min-width:46px;height:44px;margin:0;accent-color:#ffbc81;touch-action:none}
    .fpv-hud .wp-sound output{min-width:3em;text-align:right}
    .fpv-hud .workout-panel[hidden]{display:none}
    /* Four programmes and the menu button share one narrow row. */
    #stage .fpv-hud .workout-panel .wp-head button{min-width:44px;padding-left:0;padding-right:0}
    .fpv-hud:has(.workout-panel:not([hidden])) .reticle{display:none}
    .fpv-hud .workout-panel .wp-head{padding:2px;font-size:11px;letter-spacing:.04em;color:#ffd9b8;text-transform:uppercase}
    .fpv-hud .workout-panel .wp-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;width:100%;padding:4px 10px;border:1px solid transparent;border-radius:12px;background:rgba(255,255,255,.06);color:#fff4e8;font:600 13px/1.2 system-ui,-apple-system,"PingFang TC",sans-serif;text-align:left;cursor:pointer}
    .fpv-hud .workout-panel .wp-row .n{display:flex;flex-direction:column;min-width:0}.fpv-hud .workout-panel .wp-row small{font-weight:500;font-size:11px;color:#ffd9b8cc}
    .fpv-hud .workout-panel .wp-row .c{flex:none;font-variant-numeric:tabular-nums;font-size:12px;color:#ffe3cc}
    .fpv-hud .workout-panel .wp-row[aria-current="true"]{border-color:#ffbd87;background:linear-gradient(135deg,rgba(230,132,62,.92),rgba(192,99,43,.82));box-shadow:0 0 14px #f08a4c88}
    .fpv-hud .workout-panel .wp-row[aria-current="true"] .c{font-size:15px;font-weight:700;color:#fff}
    .fpv-hud .workout-panel .wp-row:active{background:rgba(230,132,62,.55)}
    .fpv-hud .workout-panel>*{flex-shrink:0}
    .fpv-hud .wp-menu,.fpv-hud .wp-current{display:none}
    .fpv-hud .wp-course{padding:8px;background:#14111088;border-radius:12px;color:white;font:500 14px/1.45 system-ui}
    .fpv-hud .wp-course small{display:block;color:#f0dbc9;font-size:13px;margin:3px 0 7px}
    .fpv-hud .wp-course>div,.fpv-hud .wp-block{display:flex;gap:4px}
    .fpv-hud :is(.wp-course,.wp-block) button{flex:1;min-height:44px;padding:3px;color:white;background:#fff1;border:1px solid #fff3;border-radius:9px;font:600 14px system-ui;white-space:nowrap;cursor:pointer}
    .fpv-hud .wp-course button{background:#ffd8b0;color:#3d2516}
    .fpv-hud .wp-course button span{display:block;font:650 14px system-ui;color:#67422a}
    .fpv-hud .workout-panel :is(.wp-block,.wp-course,.wp-block button)[hidden]{display:none}
    .fpv-hud .workout-panel .wp-head .wp-menu{flex:0 0 44px;min-height:44px;place-items:center;padding:0}
    .fpv-hud .wp-head .wp-stage{display:grid;flex:1;align-content:center;gap:6px;padding:4px 6px;font:650 14px system-ui;color:#fff;letter-spacing:0;font-variant-numeric:tabular-nums}
    .fpv-hud .wp-stage small{justify-self:start;border-radius:5px;padding:1px 6px;background:#a3e9cf;color:#19342d;font-size:13px}
    .fpv-hud .wp-recap{position:absolute;left:50%;transform:translateX(-50%);top:max(82px,11%);width:294px;padding:15px;box-sizing:border-box;pointer-events:auto;touch-action:manipulation;border-radius:18px;background:#21353bf7;color:#fff;text-align:center;box-shadow:0 5px 18px #17202633;font:500 16px/1.5 system-ui}
    .fpv-hud .wp-recap strong{display:block;color:#adefd3;font-size:20px}
    .fpv-hud .wp-recap p{display:flex;justify-content:space-evenly;flex-wrap:wrap;gap:3px 9px;margin:4px 0 12px;font-variant-numeric:tabular-nums}
    .fpv-hud .wp-recap p span{white-space:nowrap}
    .fpv-hud .wp-recap div{display:flex;gap:8px}
    .fpv-hud .wp-recap button{min-height:44px;flex:1;border-radius:10px;padding:3px 6px;border:1px solid #fff4;font:650 16px system-ui;cursor:pointer;color:#fff;background:#ffffff10}
    .fpv-hud .wp-recap button:first-child{flex:1.5;background:#a3e9cf;color:#133930}
    @media(max-height:610px),(max-width:700px) and (orientation:portrait){
      .fpv-hud .wp-recap{width:min(224px,54vw);padding:9px;top:max(10px,env(safe-area-inset-top));left:auto;right:max(10px,env(safe-area-inset-right));transform:none;font-size:14px}
      .fpv-hud .wp-recap p{margin:4px 0 8px}
      .fpv-hud .wp-recap strong{font-size:17px}
      #stage[data-fpv-recap="1"]:has(.wp-recap:not([hidden])) .fpv-events{top:max(162px,calc(env(safe-area-inset-top) + 152px))!important}
    }
    @media(max-height:610px) and (orientation:landscape){
      #stage[data-fpv-recap="1"]:has(.wp-recap:not([hidden])) .fpv-orbit{top:42%;right:max(16px,env(safe-area-inset-right));transform:none}
      #stage[data-fpv-recap="1"]:has(.wp-recap:not([hidden])) .fpv-events{top:42%!important;right:max(179px,calc(163px + env(safe-area-inset-right)))}
      #stage[data-fpv-recap="1"] .fpv-events .leashes{font-size:14px;padding-inline:9px}
    }
    .fpv-hud .wp-stage progress{height:6px;width:100%;accent-color:#a3e9cf;border:0;border-radius:6px;overflow:hidden}
    .fpv-hud .wp-stage progress::-webkit-progress-bar{background:#ffffff2e}
    .fpv-hud .wp-stage progress::-webkit-progress-value{background:#a3e9cf}
    .fpv-hud .workout-panel[data-course=true] .wp-current{display:block;color:#fff;font-weight:650}
    /* On small screens keep only the program selector and the current
       coaching cue open. The control rail to the right stays reachable. */
    @media(max-width:920px),(max-height:610px){
      .fpv-hud .workout-panel{width:228px;max-height:calc(100% - 226px);right:max(68px,calc(env(safe-area-inset-right) + 58px));top:max(70px,calc(env(safe-area-inset-top) + 52px));bottom:auto;padding:6px;gap:4px}
      .fpv-hud .wp-menu{display:block;color:#ffdbb8;background:#fff1}
      .fpv-hud .wp-head button{min-width:44px}
      .fpv-hud .wp-current:not(:empty){display:inline;color:#fff;font-weight:700;margin-right:6px;font-variant-numeric:tabular-nums}
      .fpv-hud .workout-panel:not([data-expanded=true])>:is(.wp-series,.wp-review,.wp-view,.wp-sound,.wp-row,.wp-course){display:none}
      .fpv-hud .workout-panel .wp-row{padding:3px 8px}
      .fpv-hud .wp-coach{font-size:13px;line-height:1.4}
    }
    /* A transient command notice near the bottom of a phone can cover
       Stop workout. Give only the open action sheet priority over it. */
    #stage.grouped[data-fpv-recap="1"] .home-dock:has(.dock-sheet:not([hidden])),
    #stage.grouped[data-fpv-workout="1"] .home-dock:has(.dock-sheet:not([hidden])){z-index:90}
    @media(orientation:portrait){ .fpv-hud .workout-panel{min-width:268px;box-sizing:border-box} }
    @media(max-width:920px),(max-height:610px){
      /* Keep the radar, zoom buttons and the completion notice off the
         instructor's face. Only the active workout changes these rails. */
      #stage[data-fpv-workout="1"] .fpv-hud{z-index:76}
      #stage[data-fpv-workout="1"] .workout-panel{top:max(9px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right))}
      #stage[data-fpv-recap="1"]:has(.fpv-hud:not([hidden])) :is(.home-status,.command-stack),
      #stage[data-fpv-workout="1"]:has(.fpv-hud:not([hidden])) :is(.home-status,.command-stack){top:max(10px,env(safe-area-inset-top));max-width:calc(100% - 504px)}
    }
    @media(min-width:921px) and (orientation:landscape) and (min-height:611px){
      #stage[data-fpv-workout="1"] .fpv-cardboard-toggle{transform:none;left:max(30px,env(safe-area-inset-left));top:max(265px,37%);bottom:auto}
    }
    @media(max-width:700px) and (orientation:portrait){
      #stage[data-fpv-workout="1"] .workout-panel{width:clamp(210px,59vw,254px);max-height:calc(100% - 245px - env(safe-area-inset-top))}
      #stage:is([data-fpv-recap="1"],[data-fpv-workout="1"]) .fpv-mini-map.radar:not(.collapsed){width:clamp(74px,calc(100vw - 263px),112px)!important}
      #stage:is([data-fpv-recap="1"],[data-fpv-workout="1"]) .fpv-mini-map.radar:not(.collapsed) .head button{left:0;top:116px;transform:none}
      /* During a demo both sticks remain available to walk away. Keep the
         shoes clear of the dials and fit transient feedback between them. */
      #stage[data-fpv-workout="1"] .fpv-input :is(.joy-area,.look-joy){width:84px;height:84px;bottom:calc(96px + env(safe-area-inset-bottom))!important}
      #stage[data-fpv-workout="1"] .fpv-input .knob{width:44px;height:44px;margin:-22px}
      #stage[data-fpv-recap="1"]:has(.fpv-hud:not([hidden])) :is(.home-status,.command-stack),
      #stage[data-fpv-workout="1"]:has(.fpv-hud:not([hidden])) :is(.home-status,.command-stack){top:auto;bottom:calc(88px + env(safe-area-inset-bottom));max-width:calc(100% - 206px)}
    }
    @media(orientation:portrait){
      #stage[data-fpv-workout="1"] .workout-panel{
        top:calc(112px + env(safe-area-inset-top));bottom:auto;
        max-height:calc(100% - 310px - env(safe-area-inset-top));
      }
    }
    @media(orientation:landscape) and (max-height:610px){
      #stage[data-fpv-workout="1"] .workout-panel{max-height:calc(100% - 150px - env(safe-area-inset-bottom))}
      #stage[data-fpv-workout="1"] .fpv-orbit{display:flex;top:42%;transform:none;right:max(16px,env(safe-area-inset-right))}
      #stage[data-fpv-workout="1"] .fpv-orbit[hidden]{display:none}
      #stage[data-fpv-recap="1"] .fpv-cardboard-toggle,
      #stage[data-fpv-workout="1"] .fpv-cardboard-toggle{transform:none;left:max(134px,calc(130px + env(safe-area-inset-left)));top:25%;bottom:auto;min-height:44px}
    }
  </style><div class="status" role="status">第一人稱　・　觸控待命</div><div class="reticle" aria-hidden="true"></div><div class="target" role="status" hidden></div><div class="quick" aria-label="快速操作">${quickMarkup()}</div><div class="wp-recap" hidden>
    <strong></strong><p aria-live="polite"><span></span> <span></span></p>
    <div><button type="button" data-action="coach" data-move="again">再來一次</button>
    <button type="button" data-action="coach" data-move="dismiss">結束</button></div>
  </div><div class="wp-board" aria-hidden="true" hidden><div class="wp-name"></div><div class="wp-count"></div><div class="wp-next"></div></div><div class="workout-panel" role="group" aria-label="健身項目 Workout" hidden><div class="wp-head">健身 Workout</div><div class="wp-playback">
      <div class="wp-coach"><span class="wp-current"></span><span class="wp-tip"></span></div>
      <button type="button" data-action="coach" data-move="pause" aria-label="暫停示範 Pause" aria-pressed="false" hidden>暫停・Pause</button>
    </div>
    <div class="wp-block" role="group" aria-label="跟練控制" hidden>
      <button type="button" data-action="coach" data-move="next">下一段</button>
      <button type="button" data-action="coach" data-move="finish">結束跟練</button>
    </div>
    <div class="wp-review" role="group" aria-label="複習動作" hidden>
      <button type="button" data-action="coach" data-move="rate" aria-label="半速示範 Slow motion" aria-pressed="false">慢動作・0.5×</button>
      <button type="button" data-action="coach" data-move="repeat" aria-label="重播這個動作 Replay current movement">再看一次</button>
      <button type="button" data-action="coach" data-move="prev" aria-label="上一個動作 Previous">上一式・Prev</button>
      <button type="button" data-action="coach" data-move="skip" aria-label="下一個動作 Next">下一式・Next</button>
    </div>
    <div class="wp-series" role="group" aria-label="拉筋課程" hidden>
      <button type="button" data-action="workoutGo" data-move="stretch-set" aria-label="全身拉筋，六式">全身 6 式</button>
      <button type="button" data-action="workoutGo" data-move="mobility-set" aria-label="肩髖拉筋，四式">肩髖 4 式</button>
      <button type="button" data-action="workoutGo" hidden></button>
      <button type="button" data-action="workoutGo" hidden></button>
    </div>
    <div class="wp-areas wp-series" role="group" aria-label="分區訓練 Training areas" hidden>
      ${[['upper','上半身','Upper body'],['core','核心','Core'],['legs','下半身','Lower body'],['stretch','伸展','Stretch']].map(([id,zh,en])=>
        `<button type="button" data-action="workoutGo" data-move="${id==='stretch'?'stretch-area':id}-set" aria-label="${zh} ${en}">${zh}・${en}</button>`).join('')}
    </div>
    <div class="wp-view" role="group" aria-label="健身鏡頭" hidden>
      ${Object.entries({auto:'示範',front:'正面',side:'側面',coach:'45°',follow:'跟隨'}).map(([id,title])=>
        `<button type="button" data-action="formView" data-move="${id}" aria-label="${title}視角">${title}</button>`).join('')}
    </div>
    <div class="wp-course" role="group" aria-label="定時跟練，選擇慢跑時間" hidden>
      <strong>定時跟練</strong>
      <small>暖身 6 分 → 超慢跑 → 緩和 5 分 → 拉筋 2 分</small>
      <div>${[1,3,5].map(n=>`<button type="button" data-action="workoutGo" data-move="course-${n}" aria-label="慢跑 ${n} 分鐘，全程約 ${13+n} 分鐘">跑 ${n} 分<span>共 ${13+n} 分</span></button>`).join('')}</div>
    </div>
    <div class="wp-sound" hidden><div><button type="button" data-action="beatToggle" aria-label="節拍聲 Beat sound" aria-pressed="true">節拍 開</button><span>180 BPM</span></div>
      <label>音量<input type="range" min="0" max="100" step="1" value="45" aria-label="節拍音量"><output>45%</output></label>
    </div></div>`);
  const quick=root.querySelector('.quick');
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
    if (host.hasAttribute?.('data-six') || event.target.closest?.('.command-stack,.home-dock,.restore-ui')) { swallowWakeClick=false; wake(); return; }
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
  function wake() { if (!active) return; root.classList.remove('sleep'); root.classList.add('awake'); if (!isCoarseQuery()) return; host.classList.remove('fpv-hud-sleep'); clearTimeout(timer); if (!heldPointers.size) timer = setTimeout(() => { if (active && !heldPointers.size && !workoutVisible) { root.classList.add('sleep'); host.classList.add('fpv-hud-sleep'); } }, 3000); }
  function holdAwake() { if (!active) return; root.classList.remove('sleep'); root.classList.add('awake'); host.classList.remove('fpv-hud-sleep'); if (timer) clearTimeout(timer); timer = 0; }
  function pointerStart(event) { heldPointers.add(event.pointerId); wake(); }
  function pointerEnd(event) { heldPointers.delete(event.pointerId); if (!heldPointers.size) wake(); }
  root.addEventListener('pointerdown', e => { e.stopPropagation(); wake(); });
  let lastTouchFire = -Infinity;
  function fire(e) {
    const button = e.target.closest?.('[data-action]'); if (!button || button.disabled) return;
    e.stopPropagation();
    if (e.type === 'click' && e.detail && performance.now() - lastTouchFire < 700) return;
    if (e.type === 'pointerup') { lastTouchFire = performance.now(); e.preventDefault(); }
    try {
      const action=button.dataset.action, invoke=()=>getActions()?.[action]?.(button.dataset.move);
      if(action==='workoutMenu') setWorkoutMenu(wpanel.dataset.expanded!=='true');
      else if(button.getAttribute?.('aria-disabled')==='true')getActions().explainAction?.(action);
      else if (action==='coach') {
        invoke();
        if(wpanel.dataset.expanded==='true')setWorkoutMenu(false);
      }
      else if (['tv','workout','beatToggle','toon','posture','avatar','footstep'].includes(action)) invoke();
      else command(action,(action==='dog'?'鏡頭':'主人')+' → '+(button.getAttribute?.('aria-label')||button.textContent),t=>{
        if(root.isConnected===false||button.disabled)return t.fail('請先進入可操作的視角');
        invoke();
        // A set selection starts the demonstration just like a move row.
        // Fold the compact sheet immediately so it cannot hide the owner.
        if ((action==='formView' || action==='workoutGo') && wpanel?.dataset.expanded==='true')
          setWorkoutMenu(false);
        t.done();
      });
    } catch (error) { console.error('FPV HUD action failed', button.dataset.action, error); }
    if(button.closest?.('.dock-quick') && button.getAttribute?.('aria-disabled')!=='true')
      host.querySelector('.home-dock [aria-expanded=true][data-group]')?.click();
    syncQuick();
    wake();
  }
  // iPad: fire on touch release so a swallowed synthetic click can never block 退出.
  root.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') fire(e); });
  root.addEventListener('click', fire);
  quick?.addEventListener?.('pointerover',e=>{
    const b=e.target.closest?.('[aria-disabled=true]');
    if(b&&e.pointerType==='mouse'&&!b.contains(e.relatedTarget))getActions().explainAction?.(b.dataset.action);
  });
  function quickRelease(e){if(e.pointerType!=='mouse')fire(e);}
  function setActive(value) {
    active = !!value; root.hidden = !active; clearTimeout(timer);
    if (active) {
      if (!root.isConnected) host.append(root);
      const mount=host.querySelector?.('.dock-quick');
      if(mount?.append && quick?.addEventListener){
        mount.append(quick);
        quick.addEventListener('pointerup',quickRelease);
        quick.addEventListener('click',fire);
      }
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
      if(quick?.parentElement?.classList.contains('dock-quick')){
        quick.removeEventListener('pointerup',quickRelease);
        quick.removeEventListener('click',fire);
        root.append(quick);
      }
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
  function syncQuick(watching=false) {
    const presentation = quickPresentation(host);
    if(watching){presentation.tv.label='退出電視';presentation.tv.pressed=true;}
    for (const [action, item] of Object.entries(presentation)) {
      const button = (quick?.querySelector?.(`[data-action="${action}"]`) || root.querySelector(`[data-action="${action}"]`));
      const en=english[item.label],lang=host.dataset?.language;
      if(en&&lang)item.label=lang==='en'?en:item.label.replace(' Life','')+(lang==='both'?' / '+en:'');
      const label = button.querySelector?.('.quick-label');
      if (label && label.textContent !== item.label) label.textContent = item.label;
      if (button.setAttribute) {
        if(button.getAttribute?.('aria-label')!==item.label)button.setAttribute('aria-label', item.label);
        if(button.title!==item.label)button.title = item.label;
        if (item.pressed !== undefined&&button.getAttribute?.('aria-pressed')!==String(item.pressed)) button.setAttribute('aria-pressed', String(item.pressed));
      }
    }
  }
  const recapPanel=root.querySelector('.wp-recap');
  let previousRecap=null;
  function update({recap=null, height = 160, seated = false, watching = false, crouched = false, walking = false, roomName = '', dogAvailable = true, tvAvailable = false, targetName = '', navigating = false, arrived = '', workout = ''} = {}) {
    host.dataset.fpvSeated=String(seated);
    host.dataset.fpvWatching=String(watching);
    syncQuick(watching);
    status.textContent = workout ? `${roomName || '室內'}・${workout}` : seated ? (roomName || '室內') + (watching?'・坐著看電視':'・坐下') : arrived ? `抵達 ${arrived}` : `${roomName || '室內'}・${crouched ? '蹲下' : Math.round(height) + 'cm'}・${walking || navigating ? '移動' : '待命'}`;
    if (recapPanel && recap!==previousRecap) {
      previousRecap=recap;
      recapPanel.hidden=!recap;
      if (recap) {
        const {seconds,steps,skipped}=recap;
        const time=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
        recapPanel.querySelector('strong').textContent=skipped?'跟練結束・略過 '+skipped+' 段':'全程完成';
        recapPanel.querySelector('p span:first-child').textContent='動作時間 '+time;
        recapPanel.querySelector('p span:last-child').textContent='慢跑示範 '+steps+' 步';
      } else wake();
    }
    if (navigating || arrived || recap) holdAwake();
    if(target.textContent!==targetName)target.textContent = targetName;
    if(target.hidden!==!targetName)target.hidden = !targetName;
    for(const [action,ok] of [['dog',dogAvailable],['tv',tvAvailable]]){
      const b=quick?.querySelector?.(`[data-action="${action}"]`)||root.querySelector(`[data-action="${action}"]`);
      if(b.getAttribute?.('aria-disabled')!==String(!ok))b.setAttribute?.('aria-disabled',String(!ok));
    }
  }
  // Workout list: one row per move (Chinese and English name, reps or seconds). The running move is highlighted with its live
  // count; tapping a row calls the `workoutGo` action with the move id. `state` is the exercise state (or null to hide).
  const wpanel = root.querySelector('.workout-panel');
  const soundPanel = wpanel?.querySelector?.('.wp-sound');
  const level = soundPanel?.querySelector?.('input');
  level?.addEventListener?.('input', () => {
    getActions()?.beatVolume?.(Number(level.value));
    wake();
  });
  function setBeat({enabled, volume, muted, blocked, unavailable}) {
    const key = soundPanel?.querySelector?.('button');
    if (!key || !level) return;
    key.disabled = !!unavailable || !!muted;
    level.disabled = !!unavailable;
    key.textContent = unavailable ? '無音訊' : muted ? '已靜音' : !enabled ? '節拍 關' :
      blocked ? '點按出聲' : '節拍 開';
    key.setAttribute('aria-pressed',String(!!enabled && !muted && !unavailable));
    if (Number.isFinite(volume)) {
      level.value = String(volume);
      soundPanel.querySelector('output').textContent = volume + '%';
    }
  }
  let workoutVisible = false;
  let wpKey = '', wpCurrent = '', wpCount = '';
  const board=root.querySelector('.wp-board');
  let boardKey='';
  // Current item and count large, the next item below (nothing is next in the open-ended jog).
  function setBoard(state, moves) {
    if (!board) return;
    board.hidden = !state;
    if (!state) { boardKey=''; return; }
    const c=state.course, at=moves.findIndex(m=>m.id===state.move), move=moves[at];
    if (!move) return;
    const jog=state.move==='jog';
    const count=state.preparing?'準備':jog?String(c?c.steps:state.count)
      :state.move==='warmMarch'?Math.floor(state.count/60)+':'+String(state.count%60).padStart(2,'0')
      :move.seconds?state.count+' 秒':state.count+'/'+state.total;
    const once=state.area||state.program==='calm';
    const next=jog?(c?'下一段：緩和':''):at+1<moves.length?'下一個：'+moves[at+1].name
      :c?'':once?'下一個：完成':'下一個：'+moves[0].name;
    const side=state.direction&&!state.preparing?state.direction:'';
    const key=[state.move,count,next,side].join('|');
    if (key===boardKey) return;
    boardKey=key;
    board.querySelector('.wp-name').innerHTML=move.name+'<small>'+move.en+(side?'・'+side:'')+'</small>';
    board.querySelector('.wp-count').textContent=count;
    board.querySelector('.wp-next').textContent=next;
  }
  const wpRows = new Map();
  const pauseKey=wpanel?.querySelector?.('[data-move="pause"]');
  const reviewKeys=wpanel?.querySelector?.('.wp-review');
  const slowKey=reviewKeys?.querySelector?.('[data-move="rate"]');
  let playbackKey='';
  const planned = (m) => m.id==='warmMarch'?'3 分鐘':m.id==='shoulderRoll'?'2 組 × 10':m.id==='jog'?'180 步/分':m.paired ? `${m.seconds/2}s × 2` : m.seconds ? `${m.seconds} s` : m.perSide ? `×${m.perSide} 左右` : `×${m.reps}`;
  function setWorkoutMenu(open) {
    wpanel.dataset.expanded=String(open);
    const key=wpanel.querySelector('.wp-menu');
    if(key){
      key.setAttribute('aria-expanded',String(open));
      key.textContent=open?'收起':'選單 ▾';
    }
    wpanel.scrollTop=0;
  }
  function setWorkout(state, moves = []) {
    const show = !!(state?.active && !state.ending && moves.length);
    if(workoutVisible!==show){
      workoutVisible=show;
      if(show)setWorkoutMenu(false);
      wake();
    }
    wpanel.hidden = !show;
    if (soundPanel) soundPanel.hidden = !show || !['jog','area'].includes(state.program) && state.playback?.rate!==.5;
    if (!show) { wpCurrent = ''; wpCount = ''; setBoard(null); return; }
    setBoard(state, moves);
    const viewPanel=wpanel.querySelector?.('.wp-view');
    if (viewPanel) {
      viewPanel.hidden=!state.formMode;
      if (state.formMode && viewPanel.dataset.choice!==state.formMode) {
        viewPanel.dataset.choice=state.formMode;
        for (const b of viewPanel.querySelectorAll('button'))
          b.setAttribute('aria-pressed',String(b.dataset.move===state.formMode));
      }
    }
    const c=state.course;
    const areas=wpanel.querySelector?.('.wp-areas');
    if(areas){
      areas.hidden=!!c || !['fitness','area'].includes(state.program);
      for(const b of areas.querySelectorAll('button'))
        if(areas.dataset.choice!==(state.area||''))b.setAttribute('aria-pressed',String(b.dataset.move===(state.area==='stretch'?'stretch-area':state.area)+'-set'));
      areas.dataset.choice=state.area||'';
    }
    const key = [state.program, state.area || '', state.series || '', c ? 'course-' + c.minutes : '', ...moves.map(m => m.id)].join('|');
    if (key !== wpKey) {
      wpKey = key; wpRows.clear();
      const head=wpanel.querySelector('.wp-head');
      if(head && state.program){
        head.innerHTML=(c ? '<div class="wp-stage"><small>慢跑 '+c.minutes+' 分</small><span></span><progress aria-label="本段進度"></progress></div>'
          : Object.entries({fitness:'健身',stretch:'拉筋',jog:'超慢跑',baduanjin:'舒緩'}).map(([id,title])=>
          `<button type="button" data-action="workoutGo" data-move="${id}-set" aria-label="${title}" aria-pressed="${state.program===(id==='baduanjin'?'calm':id)}">${title}</button>`
        ).join(''))+'<button type="button" class="wp-menu" aria-label="動作、鏡頭和節拍設定" data-action="workoutMenu"></button>';
        setWorkoutMenu(wpanel.dataset.expanded==='true');
      }
      const timed=wpanel.querySelector?.('.wp-course');
      if(timed) {
        wpanel.dataset.course=String(!!c);
        timed.hidden=!!c || state.program!=='jog';
        wpanel.querySelector('.wp-block').hidden=!c;
        wpanel.querySelector('[data-move="next"]').hidden=c?.phase===3;
        if(c) wpanel.scrollTop=0;
      }
      const series=wpanel.querySelector?.('.wp-series');
      if(series){
        const fitness=state.program==='fitness';
        series.hidden=!!c || !fitness && state.program!=='stretch' && state.program!=='calm';
        series.setAttribute?.('aria-label',fitness?'健身課程':state.program==='calm'?'舒緩課程':'拉筋課程');
        const choices=state.program==='calm' ? [['baduanjin','八段錦 8 式','八段錦，八式'],['taichi','太極 6 式','太極，六式'],['yoga','瑜伽 6 式','瑜伽，六式'],['dynamic','動態伸展 7 式','動態伸展，七式']]
          : fitness ? [['warmup','暖身 5 式・Warm-up','暖身五式，約六分鐘'],['fitness','訓練 8 式・Fitness','肌力和有氧八式']]
          : [['stretch','全身 6 式','全身拉筋，六式'],['mobility','肩髖 4 式','肩髖拉筋，四式']];
        let i=0;
        for(const btn of series.querySelectorAll('button')){
          const choice=choices[i++];
          btn.hidden=!choice;
          if(!choice) continue;
          const [id,caption,label]=choice;
          btn.dataset.move=id+'-set'; btn.textContent=caption;
          btn.setAttribute('aria-label',label);
          btn.setAttribute('aria-pressed',String(id===(state.series||state.program)));
        }
      }
      for (const old of wpanel.querySelectorAll('.wp-row')) old.remove();
      if (!c) for (const m of moves) {
        const row = doc_createRow(m);
        wpanel.append(row); wpRows.set(m.id, row);
      }
      wpCurrent = ''; wpCount = '';
    }
    const playback=state.playback;
    const paused=!!playback?.paused, slow=playback?.rate===.5;
    const bpm=soundPanel?.querySelector('span');
    const currentMove=moves.find(m=>m.id===state.move);
    if(bpm && currentMove && !soundPanel.hidden){
      const label=state.program==='jog'?'180 BPM':
        Math.round(60*(playback?.rate||1)/(currentMove.repTime?currentMove.repTime/2:1))+' BPM';
      if(bpm.textContent!==label)bpm.textContent=label;
    }
    const mode=playback ? state.program+'-'+paused+'-'+slow+'-'+!!c+'-'+(c?.phase??'') : 'off';
    if (mode!==playbackKey) {
      playbackKey=mode;
      if (pauseKey) {
        pauseKey.hidden=!playback;
        pauseKey.textContent=paused?'繼續・Resume':'暫停・Pause';
        pauseKey.setAttribute?.('aria-label',paused?'繼續示範':'暫停示範');
        pauseKey.setAttribute?.('aria-pressed',String(paused));
      }
      if (reviewKeys) {
        reviewKeys.hidden=!playback;
        const jog=state.program==='jog'&&(!c||c.phase===1);
        for (const b of reviewKeys.querySelectorAll?.('button')??[]) {
          const move=b.dataset.move;
          b.hidden=move==='rate'?jog:move==='repeat'?jog&&!!c:!!c||jog;
        }
      }
      slowKey?.setAttribute?.('aria-pressed',String(slow));
      if(slowKey){
        slowKey.textContent=slow?'正常速度・1×':'慢動作・0.5×';
        slowKey.setAttribute?.('aria-label',slow?'正常速度 Normal speed':'半速示範 Slow motion');
      }
    }
    const coach=wpanel.querySelector('.wp-tip');
    if (c) {
      const tick=[state.move,c.remaining,c.steps,state.tip,state.preparing,state.direction].join('|');
      if (tick===wpCount) return;
      wpCount=tick;
      const clock=Math.floor(c.remaining/60)+':'+String(c.remaining%60).padStart(2,'0');
      const stage=wpanel.querySelector('.wp-stage');
      stage.querySelector('span').textContent=(c.phase+1)+'/4　'+c.name+' '+clock;
      const progress=stage.querySelector('progress');
      progress.max=c.duration; progress.value=c.duration-c.remaining;
      wpanel.querySelector('.wp-current').textContent=c.phase===1 ? '示範 '+c.steps+' / '+c.target+' 步'
        : c.moveName+(moves.length>1 ? ' '+c.index+'/'+moves.length : '');
      coach.textContent=(c.phase===3&&state.direction&&!state.preparing ? state.direction+'・' : '')+(state.tip||'');
      return;
    }
    if(coach){
      const tip=state.program==='jog'?`${state.count} 步・${state.tip}`:(slow?'0.5×　':'')+(state.tip||'');
      if(coach.textContent!==tip)coach.textContent=tip;
    }
    const count = state.preparing ? '準備' : state.series==='warmup'
      ? state.move==='warmMarch' ? Math.floor(state.count/60)+':'+String(state.count%60).padStart(2,'0')
        : (state.direction||'')+' '+state.count+'/'+state.total
      : state.program==='jog' ? state.direction : (state.program==='stretch'||state.area==='stretch') ? `${state.direction||''} ${state.count}s`.trim() : state.move === 'plank' || state.move === 'rest' ? `${state.count}/${state.total} s` : `${state.count}/${state.total}`;
    if (state.move !== wpCurrent) {
      for (const [id, row] of wpRows) {
        const on = id === state.move;
        row.setAttribute('aria-current', String(on));
        if (!on) row.querySelector('.c').textContent = planned(moves.find(m => m.id === id));
      }
      const current=wpRows.get(state.move);
      if(current && wpanel.clientHeight){
        const offset=current.offsetTop-wpanel.scrollTop;
        const sticky=playback && !wpanel.querySelector('.wp-menu')?.offsetWidth;
        const top=sticky ? 54+(wpanel.querySelector('.wp-playback')?.offsetHeight||0) : 52;
        if(offset<top||offset+current.offsetHeight>wpanel.clientHeight)wpanel.scrollTop=current.offsetTop-top-4;
      }
      wpCurrent = state.move; wpCount = '';
    }
    if (count !== wpCount) {
      wpRows.get(state.move).querySelector('.c').textContent = count;
      const current=wpanel.querySelector('.wp-current');
      if(current)current.textContent=state.program==='jog'?'180 BPM':(moves.find(m=>m.id===state.move)?.name||'')+' '+count;
      wpCount = count;
    }
  }
  function doc_createRow(m) {
    const row = document.createElement('button');
    row.type = 'button'; row.className = 'wp-row'; row.dataset.action = 'workoutGo'; row.dataset.move = m.id;
    row.setAttribute('aria-current', 'false'); row.setAttribute('aria-label', `${m.name} ${m.en}`);
    row.innerHTML = `<span class="n">${m.name}<small>${m.en}</small></span><span class="c">${planned(m)}</span>`;
    return row;
  }
  function setTarget(name = '') { target.textContent = name; target.hidden = !name; if (name) wake(); }
  host.append(root); root.hidden = true;
  return { setActive, update, wake, setTarget, setWorkout, setBeat };
}
