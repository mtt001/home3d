// Journey HUD: markup, styles and the small pure helpers behind the readouts.
// Presentation only: it never touches the journey's motion or camera.
export const HUD_MIN_TOUCH=44;

// 320 公尺 below one kilometre, 1.25 公里 above.
export function formatDistance(metres){
  const m=Math.max(0,Number(metres)||0);
  return m<1000?Math.round(m)+' 公尺':(m/1000).toFixed(2)+' 公里';
}
// 2:35, or 1:02:35 once the walk passes an hour.
export function formatClock(seconds){
  const n=Math.max(0,Math.round(Number(seconds)||0)),h=Math.floor(n/3600),m=Math.floor(n%3600/60),s=n%60;
  const two=v=>String(v).padStart(2,'0');
  return h?h+':'+two(m)+':'+two(s):m+':'+two(s);
}
export function formatReadout(walkedMetres,totalMetres,seconds){
  const total=Math.max(0,Number(totalMetres)||0),walked=Math.min(total,Math.max(0,Number(walkedMetres)||0));
  return '已走 '+formatDistance(walked)+'／共 '+formatDistance(total)+'・散步時間 '+formatClock(seconds);
}
// Walked distance: forward walks count from the start; the way back counts on from the turning point.
export function walkedMetres(sample,totalMetres){
  const here=(sample.walkDistance??0)/100;
  return sample.returning?totalMetres-here:here;
}
// One tick where each stage (a run of segments with the same label) begins, as 0..1 of the whole walk.
// Ticks closer than minGap to the previous one are dropped so tiny stages do not clutter the bar.
export function stageTicks(segments,total,minGap=.006){
  const ticks=[];
  if(!(total>0))return ticks;
  let last=null;
  for(const s of segments){
    if(s.label===last)continue;
    last=s.label;
    const at=Math.max(0,Math.min(1,s.start/total));
    if(at>0&&ticks.length&&at-ticks.at(-1).at<minGap)continue;
    if(at>0)ticks.push({at,label:s.label});
  }
  return ticks;
}
export function renderTicks(box,segments,total){
  box.replaceChildren();
  for(const t of stageTicks(segments,total)){
    const i=box.ownerDocument.createElement('i');
    i.style.left=(t.at*100).toFixed(2)+'%';i.title=t.label;box.append(i);
  }
}

export const QUALITY_NOTE='為了維持流暢，已自動關閉陰影並降低細節。';

export const HUD_HTML=
 '<div class="journey-head"><b class="journey-stage" role="status" aria-live="polite"></b>'+
 '<span class="journey-readout"></span>'+
 '<button type="button" class="journey-badge" data-quality aria-expanded="false" hidden><span>已降低畫質</span></button></div>'+
 '<p class="journey-note" role="note" hidden>'+QUALITY_NOTE+'</p>'+
 '<div class="journey-track"><div class="journey-ticks" aria-hidden="true"></div>'+
 '<input aria-label="散步進度" type="range" min="0" max="1000" value="0"></div>'+
 '<div class="journey-row">'+
 '<div class="journey-group" role="group" aria-label="播放"><button type="button" data-play>暫停</button>'+
 '<select aria-label="速度"><option value="1">1×</option><option value="5">5×</option><option value="20">20×</option></select></div>'+
 '<div class="journey-group" role="group" aria-label="鏡頭距離"><select aria-label="鏡頭"><option value="follow">跟隨</option><option value="first">第一人稱</option><option value="wide">遠景</option></select>'+
 '<button type="button" data-zoom="in" aria-label="拉近">＋</button><button type="button" data-zoom="out" aria-label="拉遠">－</button><button type="button" data-orbit-reset aria-label="重設視角" title="重設視角">⟲</button></div>'+
 '<div class="journey-group" role="group" aria-label="時間"><label><small>時間：</small><select aria-label="時間"><option value="morning">早上</option><option value="dusk">傍晚</option></select></label></div>'+
 '<div class="journey-group journey-end" role="group" aria-label="結束"><button type="button" data-sound aria-label="開啟聲音" aria-pressed="false">🔈</button><button type="button" data-stop>結束</button></div>'+
 '</div>';

export const HUD_CSS=`
.journey-hud:not([hidden]){display:flex;flex-direction:column;gap:6px;box-sizing:border-box;max-width:1100px;margin:0 auto;box-shadow:0 2px 12px #0004}
.journey-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.journey-stage{font-size:20px;line-height:28px;font-weight:700;flex:1 1 auto;min-width:0}
.journey-readout{font-size:16px;line-height:24px;white-space:nowrap}
.journey-badge{min-height:44px;min-width:44px;padding:0 4px;border:0;background:none;font:inherit;color:#173c32}
.journey-badge span{display:inline-block;padding:2px 10px;border-radius:999px;background:#fff3cd;border:1px solid #c9a227;font-size:13px;line-height:20px}
.journey-note{margin:0;padding:6px 10px;border-radius:8px;background:#fff3cd;font-size:14px;line-height:20px}
.journey-track{position:relative;height:44px}
.journey-ticks{position:absolute;left:16px;right:16px;top:0;bottom:0;pointer-events:none}
.journey-ticks i{position:absolute;top:10px;bottom:10px;width:3px;margin-left:-1px;border-radius:2px;background:#173c32;opacity:.55}
.journey-hud input[type=range]{position:absolute;inset:0;width:100%;height:44px;margin:0;background:none;touch-action:none;-webkit-appearance:none;appearance:none}
.journey-hud input[type=range]::-webkit-slider-runnable-track{height:8px;border-radius:4px;background:#9db8ab}
.journey-hud input[type=range]::-moz-range-track{height:8px;border-radius:4px;background:#9db8ab}
.journey-hud input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:32px;height:32px;margin-top:-12px;border-radius:50%;background:#173c32;border:3px solid #fff;box-shadow:0 1px 4px #0006}
.journey-hud input[type=range]::-moz-range-thumb{width:26px;height:26px;border-radius:50%;background:#173c32;border:3px solid #fff}
.journey-row{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center}
.journey-group{display:flex;align-items:center;gap:8px}
.journey-end{margin-left:auto}
.journey-hud button,.journey-hud select{min-width:44px;min-height:44px;padding:4px 12px;border:1px solid #77958a;border-radius:10px;background:#fff;box-sizing:border-box;font:inherit;color:#173c32}
.journey-hud button.journey-badge{border:0;background:none;padding:0 4px}
.journey-hud label{display:flex;align-items:center;gap:4px;min-height:44px}
.journey-hud label small{font-size:14px;white-space:nowrap}
@media(max-width:600px){
  .journey-hud:not([hidden]){gap:4px;padding:8px}
  .journey-stage{font-size:18px}
  .journey-readout{font-size:16px;white-space:normal}
  .journey-row{gap:4px 8px}
  .journey-group{gap:4px}
  .journey-hud button,.journey-hud select{padding:4px 8px}
}`;
