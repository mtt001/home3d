// The walk's 回家・暫停・結束: the same place and look as 返回・暫停・結束 indoors (home_menu.css .transport).
// It only moves the walk's own buttons up here; their handlers and words stay where they were.
export const TRANSPORT_CSS=`
.journey-transport{position:fixed;top:max(12px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));z-index:45;
  display:flex;align-items:center;gap:6px;box-sizing:border-box;min-height:60px;padding:6px 10px;
  background:rgba(255,253,245,.97);border:1px solid #fff9;border-radius:24px;box-shadow:0 4px 22px #16271635;
  color:#193f38;font:600 clamp(16px,1.65vw,23px)/1.35 system-ui,"PingFang TC",sans-serif}
.journey-transport[hidden]{display:none}
.journey-transport button{box-sizing:border-box;min-width:44px;min-height:44px;padding:0 12px;margin:0;border:0;border-radius:14px;
  background:transparent;color:inherit;font:inherit;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-touch-callout:none}
.journey-transport button[hidden]{display:none}
.journey-transport button+button:not([hidden]){margin-left:5px;padding-left:16px}
.journey-transport button:not([hidden])~button{border-left:1px solid #18342f36;border-radius:0}
.journey-transport button:last-child{color:#93391d}
.journey-transport button[aria-pressed=true]{background:#096456;color:#fff}
.journey-transport button:focus-visible{outline:3px solid #c57523;outline-offset:-4px;border-radius:10px}
/* The floor plan sits under the bar, and 街景 takes the corner 回家 left. */
.journey-map{top:calc(max(12px,env(safe-area-inset-top)) + 72px)!important}
.journey-return[aria-haspopup=dialog]{top:max(12px,env(safe-area-inset-top))!important}
`;
export function createJourneyTransport(doc,{back,pause,end}){
  const bar=doc.createElement('div');
  bar.className='journey-transport';bar.hidden=true;
  bar.setAttribute('role','group');bar.setAttribute('aria-label','散步控制');
  back.textContent='‹ 回家';back.className='journey-back';
  pause.className='';pause.setAttribute('aria-pressed','false');end.className='';
  bar.append(back,pause,end);
  const style=doc.createElement('style');style.textContent=TRANSPORT_CSS;
  doc.head.append(style);doc.body.append(bar);
  return {
    element:bar,
    show(on){bar.hidden=!on;},
    // 暫停 while walking, 繼續 (held, as indoors) while stopped.
    held(on){const word=on?'繼續':'暫停';if(pause.textContent!==word)pause.textContent=word;
      if(pause.getAttribute('aria-pressed')!==String(on))pause.setAttribute('aria-pressed',String(on));}
  };
}
