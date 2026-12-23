// One presentation slot. Keep actionable command nodes intact, including replay.
export function priority({notice,active,loading,command,hint}){
  return active?'command':notice?'notice':loading?'loading':command?'command':hint?'hint':'';
}
export function loadText(text,seconds){
  return text+(seconds>=4?'　'+seconds+' 秒':'')+(seconds>=15?'　仍在等待，可繼續操作':'');
}
export function idleAllowed({panel,dialog,tour,held,editing,keyboard}){
  return !(panel||dialog||tour||held||editing||keyboard);
}
export function installStatus(stage){
  const stack=stage.querySelector('.command-stack');
  const line=document.createElement('output');
  line.className='home-status';
  line.hidden=true;
  stage.append(line);
  const cycle=document.createElement('button');
  cycle.className='cycle';
  cycle.setAttribute('aria-label','看下一則指令回饋');
  cycle.hidden=true;stack.append(cycle);
  let notice='',timer,tick,started=0,frame;
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(draw);};
  function draw(){
    frame=0;
    const rows=[...stack.querySelectorAll(':scope > [data-state]')];
    const busy=rows.filter(row=>['received','running'].includes(row.dataset.state));
    const row=rows[0];
    for(const item of rows)item.hidden=item!==row;
    cycle.hidden=rows.length<2;
    const more='看下一則（共 '+rows.length+' 則）';
    if(!cycle.hidden&&cycle.textContent!==more)cycle.textContent=more;
    const loading=stage.querySelector(':scope > small[role=status]:not([hidden])')||document.querySelector('body > output[data-asset-load]:not([hidden])');
    if(loading&&!tick){started=Date.now();tick=setInterval(schedule,1000);}
    if(!loading&&tick){clearInterval(tick);tick=null;}
    const hint=stage.querySelector('.life-status:not([hidden]),.fpv-events .hint:not([hidden]),.fpv-hud:not([hidden]) .target:not([hidden]),.dog-play output:not([hidden])');
    const mode=priority({notice,active:busy.length||row?.dataset.state==='fail',loading,command:row,hint:hint?.textContent});
    const text=mode==='notice'?notice:mode==='loading'?loadText(loading.textContent,Math.floor((Date.now()-started)/1000)):mode==='hint'?hint.textContent:'';
    if(line.textContent!==text)line.textContent=text;
    line.hidden=!text;
    if(stage.dataset.status!==mode)stage.dataset.status=mode;
    stack.hidden=mode!=='command';
    if(row&&mode==='command'&&notice)row.dataset.notice=notice;
    else if(row)delete row.dataset.notice;
  }
  cycle.onclick=()=>{
    const first=stack.querySelector('[data-state]:not([hidden])');
    if(first)stack.append(first);
    schedule();
  };
  const sources=new MutationObserver(schedule);
  const observed=new WeakSet();
  function connect(){
    for(const n of document.querySelectorAll('#stage > small[role=status],body > output[data-asset-load],#stage .life-status,#stage .fpv-events .hint,#stage .fpv-hud .target,#stage .dog-play output')){
      if(observed.has(n))continue;
      observed.add(n);
      sources.observe(n,{childList:true,attributes:true,attributeFilter:['hidden']});
    }
    schedule();
  }
  const roots=new MutationObserver(connect);
  for(const n of [stage,document.body])roots.observe(n,{childList:true});
  sources.observe(stack,{childList:true,subtree:true,attributes:true,attributeFilter:['data-state']});
  connect();
  stage.homeNotice=message=>{
    notice=message;schedule();clearTimeout(timer);
    timer=setTimeout(()=>{notice='';schedule();},3000);
  };
}
export function installRest(stage,dock){
  const held=new Set();
  let timer,keyboard=false,touched=performance.now();
  const wake=()=>{
    touched=performance.now();
    if(stage.hasAttribute('data-rest'))stage.removeAttribute('data-rest');
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if(idleAllowed({panel:stage.dataset.panel||stage.dataset.menuPanel,held:held.size,keyboard:keyboard&&stage.contains(document.activeElement),
        tour:stage.querySelector('.quick-start:not([hidden])'),dialog:document.querySelector('dialog[open],#homeInfo[open]'),
        editing:stage.querySelector('#selTools:not([hidden])')}))stage.dataset.rest='';
    },4800);
  };
  // A sleeping sheet must not turn the first touch into a furniture edit.
  window.addEventListener('pointerdown',e=>{
    if(stage.hasAttribute('data-rest')&&stage.contains(e.target)){
      // Controls fade after 4.8 s, but only a screen left alone for a minute swallows a floor tap:
      // sooner than that the owner means it, and a lost tap feels like lag.
      e.homeWoke=performance.now()-touched>60000;wake();
      if(stage.hasAttribute('data-six'))stage.classList.remove('fpv-hud-sleep');
      else if(e.pointerType==='touch'&&e.target.id==='view3d'){
        e.preventDefault();e.stopImmediatePropagation();
        stage.classList.remove('fpv-hud-sleep');
      }
    }
  },{capture:true,passive:false});
  stage.addEventListener('pointerdown',e=>{keyboard=false;held.add(e.pointerId);wake();},true);
  for(const type of ['pointerup','pointercancel'])window.addEventListener(type,e=>{if(held.delete(e.pointerId))wake();},true);
  stage.addEventListener('pointermove',wake,{passive:true});
  window.addEventListener('keydown',()=>{keyboard=true;wake();},true);
  window.addEventListener('blur',()=>{held.clear();wake();});
  dock.addEventListener('focusin',wake);
  stage.addEventListener('close',wake,true);
  const exit=document.createElement('button');
  exit.className='restore-ui';exit.textContent='顯示操作';exit.dataset.ui='';
  stage.append(exit);
  const toggle=dock.querySelector('[data-immersive]');
  function set(value){
    stage.toggleAttribute('data-immersive',value);
    toggle.setAttribute('aria-pressed',String(value));
    if(value){dock.querySelector('[data-group][aria-expanded=true]')?.click();exit.focus();}
    wake();
  }
  toggle.onclick=()=>set(true);
  exit.onclick=()=>{set(false);dock.querySelector('[data-do=help]').focus();};
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&stage.hasAttribute('data-immersive')&&!document.querySelector('dialog[open]')){
      e.stopImmediatePropagation();exit.click();
    }
  },true);
  wake();
}
