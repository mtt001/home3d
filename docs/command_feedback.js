// One live ticket per independent activity. Late callbacks cannot finish a replacement.
export function createBus(emit = () => {}) {
  const live = new Map();
  return function send(key, label, start, lane = key) {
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
  };
}

let render = () => {};
export const command = createBus((event,ticket) => render(event,ticket));
export const distance = (a,b) => (Math.hypot(a.x-b.x,a.y-b.y)/100).toFixed(1)+' m';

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
      function paint(){
        if(!rows.has(t)) return;
        const elapsed=performance.now()-born;
        const state=['fail','cancel'].includes(t.state)?t.state:elapsed<220?'received':elapsed<490?'running':t.state;
        const busy=['received','running'].includes(t.state);
        node.dataset.state=state;
        text.textContent=t.label+' ・ '+states[state]+(state!=='received'&&t.detail?'　'+t.detail:'');
        hide.hidden=busy;
        action.hidden=!busy&&state!==t.state;
        action.textContent=busy?'✕ 取消':'↻ 重播';
        action.onclick=busy?()=>t.cancel():t.replay;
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
      b.closest('.command-stack,.home-dock,.window-lean,.rooms,.dog-guide .cancel,[data-play],[data-action],[aria-expanded]'))return;
    if((e.type==='change')!==b.matches('input,select')||b.matches('[type=file]'))return;
    const label=b.dataset.label||b.getAttribute('aria-label')||b.title||b.closest('label')?.innerText||b.textContent;
    const actor=b.closest('.fpv-events,.dog-play')?'主人':b.closest('.tools,.pad,.fpv-input')?'鏡頭':'場景';
    const t=command(b,actor+' → '+label.trim(),ticket=>setTimeout(()=>ticket.done(),0));
    t.replay=()=>{
      if(!b.isConnected||b.disabled)return command(b,label,x=>x.fail('請先回到原來的模式'));
      if(b.matches('select,input:not([type=checkbox])'))b.dispatchEvent(new Event('change',{bubbles:true}));
      else b.click();
    };
  }
  root.addEventListener('click',acknowledge,true);
  root.addEventListener('change',acknowledge,true);
}
