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
// Writes a text only when it changed: assigning the same words again still replaces the text node, and the browser lays the walk bar
// out again (about 0.3 ms on every frame of a walk).
export function setText(element,text){if(element.textContent!==text)element.textContent=text;}
export function formatReadout(walkedMetres,totalMetres,seconds){
  const total=Math.max(0,Number(totalMetres)||0),walked=Math.min(total,Math.max(0,Number(walkedMetres)||0));
  return '已走 '+formatDistance(walked)+'／共 '+formatDistance(total)+'・散步時間 '+formatClock(seconds);
}
// Walked distance. Turning back indoors replays the way out backwards, so its distance counts down; the way home from
// outdoors is a new stretch of the route and simply counts on.
export function walkedMetres(sample,totalMetres){
  const here=(sample.walkDistance??0)/100;
  return sample.reversed?totalMetres-here:here;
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

// Gestures shown in the 操作說明 sheet: once on the first walk, then from the HUD's ? button.
export const HELP_ITEMS=[
  ['☝️','拖曳畫面','轉動視角'],
  ['🤏','兩指縮放或 ＋／－','拉近・拉遠'],
  ['⟲','重設視角','鏡頭回到人物後方'],
  ['👆','點一下畫面','暫停・繼續'],
  ['🗺️','點路線地圖上的路段','跳到那一段（戶外）']
];
export const HELP_HTML=
 '<div class="journey-help-card"><h2 id="journey-help-title">操作說明</h2><ul>'+
 HELP_ITEMS.map(([icon,what,result])=>'<li><span class="journey-help-icon" aria-hidden="true">'+icon+'</span><b>'+what+'</b><span>'+result+'</span></li>').join('')+
 '</ul><button type="button" data-help-close>知道了</button></div>';

export const HUD_HTML=
 '<div class="journey-head"><b class="journey-stage" role="status" aria-live="polite"></b>'+
 '<span class="journey-readout"></span>'+
 '<button type="button" class="journey-badge" data-quality aria-expanded="false" hidden><span>已降低畫質</span></button></div>'+
 '<p class="journey-note" role="note" hidden>'+QUALITY_NOTE+'</p>'+
 '<div class="journey-track"><div class="journey-ticks" aria-hidden="true"></div>'+
 '<input aria-label="散步進度" type="range" min="0" max="1000" value="0"></div>'+
 '<div class="journey-row">'+
 '<div class="journey-group" role="group" aria-label="播放"><button type="button" class="journey-play" data-play>暫停</button>'+
 '<select aria-label="速度"><option value="1">1×</option><option value="5">5×</option><option value="20">20×</option></select></div>'+
 '<div class="journey-group" role="group" aria-label="鏡頭"><select aria-label="鏡頭"><option value="follow">跟隨</option><option value="first">第一人稱</option></select>'+
 '<button type="button" data-zoom="in" aria-label="拉近" title="拉近">＋</button><button type="button" data-zoom="out" aria-label="拉遠" title="拉遠">－</button><button type="button" class="journey-icon" data-orbit-reset aria-label="重設視角" title="重設視角">⟲</button></div>'+
 '<div class="journey-group" role="group" aria-label="時段"><label><small>時段</small><select aria-label="時段"><option value="morning">早上</option><option value="dusk">傍晚</option><option value="night">夜晚</option></select></label></div>'+
 '<div class="journey-group journey-end" role="group" aria-label="結束"><button type="button" class="journey-icon" data-help aria-label="操作說明" title="操作說明" aria-haspopup="dialog">?</button><button type="button" class="journey-icon" data-sound aria-label="開啟聲音" aria-pressed="false">🔈</button><button type="button" class="journey-stop" data-stop>結束</button></div>'+
 '</div>';

// The help sheet: open() / close() / toggle(); onOpen/onClose let the player pause and resume the walk.
export function createJourneyHelp(doc,{onOpen=()=>{},onClose=()=>{}}={}){
  const sheet=doc.createElement('div');
  sheet.className='journey-help';sheet.hidden=true;
  sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-labelledby','journey-help-title');
  sheet.innerHTML=HELP_HTML;
  doc.body.append(sheet);
  const api={
    get isOpen(){return !sheet.hidden;},
    open(){if(!sheet.hidden)return;sheet.hidden=false;onOpen();sheet.querySelector('[data-help-close]')?.focus?.();},
    close(){if(sheet.hidden)return;sheet.hidden=true;onClose();},
    toggle(){sheet.hidden?api.open():api.close();},
    element:sheet
  };
  sheet.querySelector('[data-help-close]').onclick=()=>api.close();
  // A tap on the dimmed backdrop closes it too.
  sheet.addEventListener('click',e=>{if(e.target===sheet)api.close();});
  doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!sheet.hidden)api.close();});
  return api;
}

// One visual language with the main page (ui_polish.css): white cards, 12 px corners, 44 px targets,
// 15 px text, the page accent for the primary action and progress.
export const HUD_CSS=`
:root{--j-ink:#1f2328;--j-mute:#4b5563;--j-line:#d5dde8;--j-card:#fffffff2;--j-accent:var(--accent,#2f6fde);--j-radius:12px;--j-shadow:0 6px 24px #0f1e3a33}
.journey-hud{position:fixed;left:max(12px,env(safe-area-inset-left));right:max(12px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));z-index:45;
  background:var(--j-card);color:var(--j-ink);padding:10px 14px 12px;border:1px solid #0000000f;border-radius:16px;font-size:15px}
.journey-hud:not([hidden]){display:flex;flex-direction:column;gap:6px;box-sizing:border-box;max-width:1100px;margin:0 auto;box-shadow:var(--j-shadow)}
.journey-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.journey-stage{font-size:20px;line-height:28px;font-weight:700;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.journey-readout{font-size:16px;line-height:24px;white-space:nowrap;color:var(--j-mute);font-variant-numeric:tabular-nums}
.journey-badge{min-height:44px;min-width:44px;padding:0 4px;border:0;background:none;font:inherit;color:var(--j-ink)}
.journey-badge span{display:inline-block;padding:2px 10px;border-radius:999px;background:#fff3cd;border:1px solid #c9a227;font-size:13px;line-height:20px}
.journey-note{margin:0;padding:6px 10px;border-radius:8px;background:#fff3cd;font-size:14px;line-height:20px}
.journey-track{position:relative;height:44px}
.journey-ticks{position:absolute;left:16px;right:16px;top:0;bottom:0;pointer-events:none}
.journey-ticks i{position:absolute;top:12px;bottom:12px;width:3px;margin-left:-1px;border-radius:2px;background:var(--j-ink);opacity:.4}
.journey-hud input[type=range]{position:absolute;inset:0;width:100%;height:44px;margin:0;background:none;touch-action:none;-webkit-appearance:none;appearance:none}
.journey-hud input[type=range]::-webkit-slider-runnable-track{height:8px;border-radius:4px;background:#dbe3ee}
.journey-hud input[type=range]::-moz-range-track{height:8px;border-radius:4px;background:#dbe3ee}
.journey-hud input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:32px;height:32px;margin-top:-12px;border-radius:50%;background:var(--j-accent);border:3px solid #fff;box-shadow:0 1px 4px #0006}
.journey-hud input[type=range]::-moz-range-thumb{width:26px;height:26px;border-radius:50%;background:var(--j-accent);border:3px solid #fff}
.journey-row{display:flex;flex-wrap:nowrap;gap:8px 14px;align-items:center}
.journey-group{display:flex;align-items:center;gap:6px;flex:none}
.journey-group+.journey-group:not(.journey-end){padding-left:14px;border-left:1px solid var(--j-line)}
.journey-end{margin-left:auto}
.journey-hud button,.journey-hud select{min-width:44px;min-height:44px;padding:4px 12px;border:1px solid var(--j-line);border-radius:var(--j-radius);background:#fff;box-sizing:border-box;font:inherit;font-size:15px;color:var(--j-ink);touch-action:manipulation}
.journey-hud .journey-icon{width:44px;padding:0;font-size:20px;line-height:1}
.journey-hud .journey-icon[data-orbit-reset]{font-size:26px;font-weight:700}
.journey-hud .journey-icon[data-help]{font-weight:700;font-size:19px;color:var(--j-accent)}
.journey-hud .journey-play{min-width:72px;font-weight:600}
.journey-hud .journey-stop{font-weight:600;color:#b42318}
.journey-hud button[aria-pressed="true"]{background:var(--j-accent);border-color:var(--j-accent);color:#fff}
.journey-hud button:active{background:#dbe6fb}
.journey-hud button.journey-badge{border:0;background:none;padding:0 4px}
.journey-hud label{display:flex;align-items:center;gap:6px;min-height:44px}
.journey-hud label small{font-size:14px;white-space:nowrap;color:var(--j-mute)}
@media(max-width:820px){
  .journey-row{flex-wrap:wrap;gap:6px 10px}
  .journey-group+.journey-group:not(.journey-end){padding-left:0;border-left:0}
}
@media(max-width:600px){
  .journey-hud{left:max(6px,env(safe-area-inset-left));right:max(6px,env(safe-area-inset-right));bottom:max(6px,env(safe-area-inset-bottom))}
  .journey-hud:not([hidden]){gap:4px;padding:8px}
  .journey-stage{font-size:18px;flex-basis:100%}
  .journey-readout{font-size:16px;white-space:normal}
  .journey-row{gap:4px 6px}
  .journey-group{gap:4px}
  .journey-group{order:1}
  .journey-group:first-child,.journey-end{order:0}
  .journey-hud button,.journey-hud select{padding:4px 8px}
  .journey-hud label small{display:none}
}
/* 出發 bar and 散步紀錄 inside the 散步路線 panel */
.journey-bar{display:flex;gap:10px 16px;align-items:center;flex-wrap:wrap;padding:10px 16px;background:#f7f9fc;color:var(--j-ink);border-bottom:1px solid var(--j-line)}
.journey-bar label{display:flex;align-items:center;gap:6px;font-size:14px;color:var(--j-mute)}
.journey-bar select,.journey-bar button,.journey-history button{min-height:44px;padding:8px 14px;font:inherit;font-size:15px;border:1px solid var(--j-line);border-radius:var(--j-radius);background:#fff;color:var(--j-ink);touch-action:manipulation}
.journey-bar button{min-width:96px;font-weight:700;background:var(--j-accent);border-color:var(--j-accent);color:#fff}
.journey-bar button:disabled{opacity:.45}
.journey-history{padding:4px 16px 8px;color:var(--j-ink);background:#f7f9fc;border-bottom:1px solid var(--j-line);font-size:14px}
.journey-history summary{min-height:44px;font-size:15px}
/* 載入大環境 dialog */
.journey-loading{position:fixed;z-index:100;left:50%;top:40%;transform:translate(-50%,-50%);min-width:280px;background:var(--j-card);color:var(--j-ink);padding:20px 24px;border-radius:16px;text-align:center;box-shadow:var(--j-shadow)}
.journey-loading p{margin:0 0 12px;font-size:16px;font-weight:600}
.journey-loading progress{display:block;width:100%;height:8px;margin:0 0 14px;border:0;border-radius:4px;overflow:hidden;-webkit-appearance:none;appearance:none;background:#dbe3ee;accent-color:var(--j-accent)}
.journey-loading progress::-webkit-progress-bar{background:#dbe3ee;border-radius:4px}
.journey-loading progress::-webkit-progress-value{background:var(--j-accent);border-radius:4px;transition:width .2s}
.journey-loading progress::-moz-progress-bar{background:var(--j-accent);border-radius:4px}
.journey-loading button,.journey-complete button,.journey-return{min-height:44px;padding:8px 18px;border:1px solid var(--j-line);border-radius:var(--j-radius);background:#fff;color:var(--j-ink);font:inherit;font-size:15px;touch-action:manipulation}
.journey-complete{position:fixed;left:50%;top:25%;transform:translateX(-50%);z-index:50;background:var(--j-card);color:var(--j-ink);padding:20px 24px;border-radius:16px;box-shadow:var(--j-shadow);text-align:center}
.journey-complete button:first-of-type{background:var(--j-accent);border-color:var(--j-accent);color:#fff;font-weight:600}
.journey-return{position:fixed;top:max(12px,env(safe-area-inset-top));left:max(12px,env(safe-area-inset-left));z-index:45;font-weight:600;background:var(--j-card);box-shadow:0 2px 10px #0f1e3a26}
/* 操作說明 sheet */
.journey-help{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:16px;background:#0f1e3a59}
.journey-help[hidden]{display:none}
.journey-help-card{width:min(420px,100%);box-sizing:border-box;padding:20px 22px;border-radius:16px;background:#fff;color:var(--j-ink);box-shadow:var(--j-shadow)}
.journey-help h2{margin:0 0 10px;font-size:19px}
.journey-help ul{list-style:none;margin:0 0 16px;padding:0;display:grid;gap:2px}
.journey-help li{display:grid;grid-template-columns:36px minmax(0,1fr);column-gap:10px;align-items:center;padding:7px 0;border-bottom:1px solid #eef1f5}
.journey-help li b{font-size:15px}
.journey-help li span:last-child{grid-column:2;color:var(--j-mute);font-size:14px}
.journey-help-icon{grid-row:span 2;font-size:22px;text-align:center}
.journey-help li:nth-child(3) .journey-help-icon{font-size:28px;font-weight:700}
.journey-help button{display:block;width:100%;min-height:44px;border:0;border-radius:var(--j-radius);background:var(--j-accent);color:#fff;font:inherit;font-size:16px;font-weight:700;touch-action:manipulation}`;
