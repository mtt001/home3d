// One live ticket per independent activity. Late callbacks cannot finish a replacement.
export function createBus(emit = () => {}) {
  const live = new Map();
  function send(key, label, start, lane = key) {
    const previous = live.get(lane);
    if (previous?.key === key) { emit('highlight', previous); return previous; }
    previous?.cancel();
    const ticket = {
      key, lane, label, state:'received', detail:'',
      replay:() => send(key,label,start,lane),
      progress(detail) {
        if (live.get(lane) !== ticket || detail === ticket.detail) return;
        ticket.detail = detail;
        emit('progress', ticket);
      },
      done:() => finish('done'),
      fail:reason => finish('fail',reason),
      cancel() { if (finish('cancel')) ticket.stop?.(); }
    };
    function finish(state, detail='') {
      if (live.get(lane) !== ticket) return false;
      live.delete(lane);
      Object.assign(ticket,{state,detail});
      emit(state,ticket);
      return true;
    }
    live.set(lane,ticket);
    emit('received',ticket);
    ticket.state='running';
    emit('start',ticket);
    try { start(ticket); }
    catch(error) { ticket.fail('無法執行，請重試'); console.error(error); }
    return ticket;
  }
  // 「停止」: everything still going, except the ticket that asks for it.
  send.cancelAll = keep => { for (const ticket of [...live.values()]) if (ticket !== keep) ticket.cancel(); };
  return send;
}

let render = () => {};
export const command = createBus((event,ticket) => render(event,ticket));
export const distance = (a,b) => (Math.hypot(a.x-b.x,a.y-b.y)/100).toFixed(1)+' m';

// Labels often come from buttons: drop their icons and keyboard letters.
export const plain=text=>text.replace(/[\p{Extended_Pictographic}\uFE0F\u200D↻✕]/gu,'')
  .replace(/(?:\s+)(?:Space|[FOVC])(?=\s*(?:\/|$|・|›))/g,'').replace(/\s+/g,' ').trim();

export function installFeedback(host) {
  const stack=document.createElement('div');
  stack.className='command-stack';
  host.append(stack);
  const rows=new Map();
  const states={received:'已收到',running:'進行中',done:'完成',fail:'未完成',cancel:'已取消'};
  render=(event,t)=>{
    if(event==='received'){
      for(const [old,row] of rows) if(!['received','running'].includes(old.state)) row.remove();
      const node=document.createElement('div');
      node.innerHTML='<span role="status"></span><button></button><button aria-label="收起回饋">×</button>';
      const [text,action,hide]=node.children;
      const remove=()=>{node.remove();rows.delete(t);};
      hide.onclick=remove;
      const born=performance.now();
      let expiry;
      function paint(){
        if(!rows.has(t)) return;
        const elapsed=performance.now()-born;
        const state=['fail','cancel'].includes(t.state)?t.state:elapsed<220?'received':elapsed<490?'running':t.state;
        const busy=['received','running'].includes(t.state);
        node.dataset.state=state;
        text.textContent=plain(t.label)+' ・ '+states[state]+(state!=='received'&&t.detail?'　'+t.detail:'');
        hide.hidden=busy;
        action.hidden=!busy&&state!==t.state;
        action.textContent=busy?'取消':t.offer?.cta||'重播';
        // A finished command clears itself; a failure stays until dismissed.
        if(state==='done'&&!expiry)expiry=setTimeout(remove,5000);
        action.onclick=busy?()=>t.cancel():t.offer?.run||t.replay;
      }
      rows.set(t,{remove,paint,node});
      stack.prepend(node);
      setTimeout(paint,225);setTimeout(paint,500);
    }
    const row=rows.get(t);
    if(event==='highlight') row?.node.animate?.([{outline:'4px solid #ffce73'},{outline:'0 solid transparent'}],450);
    else row?.paint();
  };
}

// Observe the original controls before their own handlers, preserving user activation
// for fullscreen and file pickers. Replays use the same native control.
export function observeControls(root) {
  function acknowledge(e) {
    const b=e.target.closest?.('button,input,select');
    if(!b || b.disabled || !b.closest('#stage,.ctrl,.home3d-wide-controls,#furnBox') ||
      b.closest('[data-ui],.quick-start,.command-stack,#nlPanel,.home-dock nav,.dock-tip,dialog,[data-do],.window-lean,.rooms,.dog-guide .cancel,[data-play],[data-action],[data-act],[aria-expanded]'))return;
    if((e.type==='change')!==b.matches('input,select')||b.matches('[type=file]'))return;
    const label=b.dataset.label||b.getAttribute('aria-label')||b.title||b.closest('label')?.innerText||b.textContent;
    const actor=b.closest('.fpv-events,.dog-play')?'主人':b.closest('.tools,.pad,.fpv-input')?'鏡頭':'場景';
    const leaving=b.id==='bfpv'&&!!globalThis.__fpvActive;   // stepping out has no HUD afterwards, and that is right
    const t=command(b,actor+' → '+label.trim(),ticket=>{
      setTimeout(()=>{
        if(b.id==='bfpv'&&!leaving&&!document.querySelector('.fpv-hud:not([hidden])'))ticket.fail('請先返回室內並結束家具拖曳');
        else ticket.done();
      },0);
    });
    t.replay=()=>{
      if(!b.isConnected||b.disabled)return command(b,label,x=>x.fail('請先回到原來的模式'));
      if(b.matches('select,input:not([type=checkbox])'))b.dispatchEvent(new Event('change',{bubbles:true}));
      else b.click();
    };
  }
  function unavailable(e){
    const b=e.target.closest?.('button:disabled,input:disabled,select:disabled');
    if(!b||!b.closest('#t3d')||b.contains(e.relatedTarget))return;
    const label=b.dataset.label||b.getAttribute('aria-label')||b.title||b.textContent;
    const reason=({fUndo:'尚未移動家具，沒有可復原的操作',fRedo:'請先復原一次，才能重做',bvr:'VR 尚未就緒'})[b.id];
    const exit=document.querySelector('.fpv-hud:not([hidden])')&&document.querySelector('[data-action="exit"]');
    if(exit&&b.closest('.ctrl,.tools,.furn,.home3d-wide-controls'))return explain(b,label,'走動時暫停編輯','退出走動',()=>exit.click());
    const lock=b.closest('.seltools')?.querySelector('[data-a=lock][aria-pressed=true]');
    if(lock)return explain(b,label,'家具已鎖定','解除鎖定',()=>lock.click());
    explain(b,label,reason||(b.closest('.window-lean')?'正在關窗，請稍候':b.title||'正在準備，請稍候'));
  }
  root.addEventListener('pointerdown',e=>{
    const b=e.target.closest?.('.pad [data-m],#bz_in,#bz_out');
    if(b&&!b.disabled)acknowledge(e);
  },true);
  root.addEventListener('pointerover',unavailable,true);
  root.addEventListener('pointerdown',unavailable,true);
  root.addEventListener('click',acknowledge,true);
  root.addEventListener('change',acknowledge,true);
}

export function explain(key,label,reason,cta,run) {
  return command(key,label,t=>{
    if(run)t.offer={cta,run};
    t.fail(reason);
  });
}

// Probe in front of the actual screen. The planner may snap to a free cell,
// so validate its final point against the same radius as the TV action.
export function tvLeg(screen,free,plan){
  if(!screen)return null;
  for(const depth of [190,145,100,65])for(const side of [0,55,-55,100,-100]){
    const x=screen.x+depth*screen.nx-side*screen.ny;
    const y=screen.y+depth*screen.ny+side*screen.nx;
    if(!free(x,y))continue;
    const leg=plan({x,y});
    if(!leg)continue;
    const dx=leg.goal.x-screen.x,dy=leg.goal.y-screen.y;
    if(Math.hypot(dx,dy)<=235&&dx*screen.nx+dy*screen.ny>0)return leg;
  }
  return null;
}

// Yield a paint opportunity before expensive path searches. A cancelled or
// superseded ticket must never start moving the owner on a later frame.
export function afterReceipt(ticket, start, frame=requestAnimationFrame, later=setTimeout){
  frame(()=>later(()=>{
    if(ticket.state!=='running')return;
    try{start();}catch(error){ticket.fail('無法規劃路線，請重試');console.error(error);}
  },0));
}
