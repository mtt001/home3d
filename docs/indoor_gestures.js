import {DRAG_THRESHOLD} from './furniture_nudge.js';

export function transformPair([a,b],[c,d]){
  const len=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
  const scale=len(a,b)<8?1:len(c,d)/len(a,b);
  return {dx:(c.x+d.x-a.x-b.x)/2,dy:(c.y+d.y-a.y-b.y)/2,scale:Math.max(.8,Math.min(1.25,scale))};
}
export function isTap(p,e,inside){
  const d=Math.hypot(e.clientX-p.x,e.clientY-p.y);
  return !p.drag&&e.type==='pointerup'&&e.timeStamp-p.start<550&&(inside?d<8:d<=DRAG_THRESHOLD);
}
export function installGestures(canvas,{pick,move,select,active,tap}){
  const stage=canvas.parentElement;
  if(!stage.classList.contains('grouped'))return;
  const menu=document.createElement('dialog');
  menu.className='context-sheet';menu.setAttribute('aria-labelledby','contextTitle');
  stage.querySelector('.home-dock').append(menu);
  const q=s=>stage.querySelector(s);
  const points=new Map();
  let timer,claimed=false,cancelling=false;
  const block=e=>{e.preventDefault();e.stopImmediatePropagation();};
  // Release any pending furniture drag or FPV tap before the second contact moves.
  function claim(){
    clearTimeout(timer);claimed=true;cancelling=true;
    try{
      for(const [pointerId,p] of points){
        canvas.dispatchEvent(new PointerEvent('pointercancel',{pointerId,pointerType:p.type,bubbles:true,clientX:p.x,clientY:p.y}));
        try{canvas.setPointerCapture(pointerId);}catch{}
      }
    }finally{cancelling=false;}
  }
  function context(item){
    const title=document.createElement('strong');title.id='contextTitle';title.textContent=item.name;
    menu.replaceChildren(title);
    function add(label,fn){
      const b=document.createElement('button');b.textContent=label;b.onclick=()=>{menu.close();fn();};menu.append(b);
    }
    const click=s=>q(s)?.click();
    if(item.owner){
      add('定位跟隨',()=>click('[data-do=follow]'));
      add('健身',()=>click('[data-do=workout]'));
      add('開窗看外面',()=>click('.window-lean button'));
    }else if(item.category==='dog'){
      for(const [action,label] of [['call','叫過來'],['pet','摸摸頭'],['fetch','丟球']]){
        add(label,()=>{
          const who=q('#dogActions select'),b=q('[data-play='+action+']');
          if(!who||!b||q('.dog-play')?.hidden)return stage.homeNotice('請先開啟狗狗活動並回到客廳');
          who.value=item.id;
          if(b.hidden){
            const touch=q('[data-play=touch]');
            if(touch&&!touch.hidden&&touch.dataset.id===item.id)return touch.click();
            // Out of reach: petting still starts with her — he calls her over by name.
            if(action==='pet')return window.dispatchEvent(new CustomEvent('home3d:activity',{detail:(item.id==='狗-2'?'莎拉':'瑪吉')+'摸摸頭'}));
            return stage.homeNotice('請靠近並面向狗狗');
          }
          b.click();
        });
      }
    }else{
      const edit=fn=>{if(active())click('[data-action=exit]');select(item.id);fn();};
      add('選取家具',()=>edit(()=>{}));
      add('微調位置',()=>edit(()=>{
        const b=q('#selTools [data-a=nudgeToggle]');
        if(b.disabled)stage.homeNotice('家具已鎖定');
        else if(b.getAttribute('aria-expanded')!=='true')b.click();
      }));
      add('鎖定／解鎖',()=>edit(()=>click('#selTools [data-a=lock]')));
    }
    add('關閉',()=>{});menu.showModal();
  }
  window.addEventListener('pointerdown',e=>{
    if(e.target!==canvas||e.button!==0||(!stage.homeTap&&stage.classList.contains('fpv-hud-sleep')))return;
    clearTimeout(timer);
    // A primary pointer starts a fresh contact: no other finger is down. Drop entries whose
    // pointerup never arrived (iPad 12/21: one lost lift froze every later touch).
    if(e.isPrimary&&points.size){points.clear();claimed=false;}
    const p={x:e.clientX,y:e.clientY,type:e.pointerType};
    p.start=e.timeStamp;
    // The touch that wakes a dimmed screen may open a card, but never sends him walking.
    p.woke=!!e.homeWoke||stage.classList.contains('fpv-hud-sleep');
    p.drag=!!e.shiftKey;   // Shift-drag pans; a Shift click is not a tap
    points.set(e.pointerId,p);
    if(points.size>1||claimed){claim();block(e);return;}
    // Dogs may have walked away by the time the hold threshold expires.
    // Resolve just after the original selection handler unbatches the meshes.
    const started=performance.now();
    timer=setTimeout(()=>{
      const item=pick(e);p.item=item;
      if(!item||item.category==='tv'||item.category==='window')return;   // nothing to edit there
      timer=setTimeout(()=>{
        if(!document.querySelector('dialog[open]')){claim();context(item);}
      },Math.max(0,550-(performance.now()-started)));
    },0);
  },true);
  window.addEventListener('pointermove',e=>{
    const p=points.get(e.pointerId);if(!p)return;
    if(!claimed){
      // Once the underlying input treats this as a drag it cannot also be a hold.
      const distance=Math.hypot(e.clientX-p.x,e.clientY-p.y);
      if (active?.() ? distance >= 8 : distance > DRAG_THRESHOLD){p.drag=true;clearTimeout(timer);}
      return;
    }
    block(e);
    const before=[...points.values()];
    points.set(e.pointerId,{x:e.clientX,y:e.clientY,type:p.type});
    if(points.size===2)move(transformPair(before,[...points.values()]));
  },{capture:true,passive:false});
  function end(e){
    const p=points.get(e.pointerId);
    if(cancelling||!p)return;
    if(!claimed&&stage.homeTap&&e.type==='pointerup'){
      const valid=isTap(p,e,active?.());
      if(valid&&!('item' in p))p.item=pick(e);
      // Cancel outstanding orbit, look and furniture input before consuming the lift.
      if((valid&&(p.woke&&!p.item||tap?.(p.item,{x:e.clientX,y:e.clientY})))||(!valid&&(!p.drag||active?.())))claim();
    }
    points.delete(e.pointerId);
    clearTimeout(timer);
    if(claimed)block(e);
    if(!points.size)claimed=false;
  }
  for(const type of ['pointerup','pointercancel'])window.addEventListener(type,end,true);
  const reset=()=>{clearTimeout(timer);points.clear();claimed=false;};
  window.addEventListener('blur',reset);
  globalThis.document?.addEventListener?.('visibilitychange',()=>{if(document.hidden)reset();});
  for(const type of ['touchend','touchcancel'])window.addEventListener(type,e=>{if(!e.touches?.length&&points.size)reset();},{capture:true,passive:true});
  canvas.addEventListener('contextmenu',e=>{if(points.size||menu.open)e.preventDefault();});
}
