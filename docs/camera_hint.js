// Two small things over the picture (plan P1-01, P1-02): where a dog is when she is not in his part of the
// home, and 恢復自動 once the viewer has turned or zoomed the view. No zooming out through walls.
const NAMES={'狗-1':'瑪吉','狗-2':'莎拉'};

/** 瑪吉在廚房　莎拉在臥室. `dogs`: the ones not with him; `room(dog)`: the room's name. */
export function whereText(dogs,room){
  return dogs.filter(d=>NAMES[d.id]).sort((a,b)=>a.id<b.id?-1:1).map(d=>{const at=room(d);return at?NAMES[d.id]+'在'+at:'';}).filter(Boolean).join('　');
}

export function createCameraHint(host,onAuto,doc=globalThis.document){
  if(!doc?.createElement||!host?.append)return {show(){},hide(){}};
  const box=doc.createElement('div'),note=doc.createElement('span'),back=doc.createElement('button');
  // Above the bottom menu; the text takes no touches, so a drag passes through it.
  box.style.cssText='position:absolute;left:50%;bottom:104px;transform:translateX(-50%);display:flex;gap:8px;align-items:center;z-index:4;pointer-events:none;white-space:nowrap;font:600 15px system-ui';
  note.style.cssText='background:#16455cd9;color:#fff;border-radius:22px;padding:10px 16px';
  note.setAttribute('role','status');
  back.type='button';back.textContent='恢復自動';
  back.style.cssText='pointer-events:auto;min-height:44px;border:0;border-radius:22px;padding:0 18px;background:#fffdf8ee;color:#16455c;font:inherit;box-shadow:0 2px 8px #0003';
  back.onclick=onAuto;
  note.hidden=back.hidden=true;box.hidden=true;
  box.append(note,back);host.append(box);
  let text='', held=false;
  return {
    show(words,turned){
      if(words!==text){text=words;note.textContent=words;note.hidden=!words;}
      held=!!turned;if(back.hidden===held)back.hidden=!held;
      const off=!words&&!held;if(box.hidden!==off)box.hidden=off;
    },
    hide(){this.show('',false);}
  };
}
