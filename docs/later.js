// Code the first picture does not need (the walk, the command box, the camera studio): asked for after
// the picture is drawn, or at once when the user asks. A request made before it has arrived waits and then
// runs; a failed load is forgotten, so the next tap tries again.

/** Resolves once the first picture is drawn and the browser has a moment (or after `timeout`, if it never is). */
export function afterFirstPicture(root=document.documentElement,{timeout=15000,Observer=globalThis.MutationObserver,
  idle=fn=>globalThis.requestIdleCallback?requestIdleCallback(fn,{timeout:1500}):setTimeout(fn,200)}={}){
  return new Promise(resolve=>{
    let done=false,watch,timer;
    const go=()=>{if(done)return;done=true;watch?.disconnect();clearTimeout(timer);idle(()=>resolve());};
    if(root.dataset.home3dDrawn)return go();
    timer=setTimeout(go,timeout);
    if(Observer){
      watch=new Observer(()=>{if(root.dataset.home3dDrawn)go();});
      watch.observe(root,{attributes:true,attributeFilter:['data-home3d-drawn']});
    }
  });
}

/** `load` runs once; its result is shared. Nothing back (or a throw) means failed: the next call runs it again. */
export function demand(load){
  let pending;
  const need=()=>pending??=Promise.resolve().then(load).then(value=>{
    if(value)need.ready=true;else pending=undefined;
    return value??null;
  },error=>{console.warn('Deferred module',error);pending=undefined;return null;});
  need.ready=false;
  return need;
}

/** Fetch the deferred modules side by side, so loading them later is not a chain of round trips. */
export function warmModules(doc=globalThis.document){
  const list=doc?.getElementById?.('laterModules');
  if(!list)return;
  for(const url of JSON.parse(list.textContent)){
    const link=doc.createElement('link');link.rel='modulepreload';link.href=url;doc.head.append(link);
  }
}

/** Waits for `need`, saying so, then does what was asked. */
export function ask(need,name,say,then){
  if(!need.ready)say(name+'準備中…');
  return need().then(value=>{
    if(!value){say(name+'載入失敗，請檢查網路後再按一次；仍不行請按 ⟳ 重新載入');return;}
    return then(value);
  });
}

/** The walk panel covers the page's notices, so it says so itself, with its own retry. */
export function walkPanel(need,doc=globalThis.document){
  const panel=doc?.getElementById?.('hikePanel');
  if(!panel)return;
  let note;
  const open=()=>{
    if(panel.hidden||need.ready)return;
    if(!note){
      note=doc.createElement('p');note.setAttribute('role','status');note.style.cssText='margin:0;padding:10px 14px';
      panel.querySelector('.hikeBar').after(note);
    }
    note.textContent='散步功能準備中…';
    need().then(value=>{
      if(value){note?.remove();note=null;return;}
      note.textContent='散步功能載入失敗，請檢查網路；仍不行請按 ⟳ 重新載入。';
      const again=doc.createElement('button');again.type='button';again.textContent='再試一次';
      again.style.cssText='min-height:44px;margin-left:10px';again.onclick=open;note.append(again);
    });
  };
  // The page's own handler has opened or closed the panel by now.
  doc.getElementById('hikeToggle').addEventListener('click',open);
}

/** Stands where the 指令 button will be, and keeps what is asked of it, until nl_command.js is in.
 * Returns the function that takes it away again, just before the real one is installed. */
export function commandStandIn({ctx,need,say,doc=document,win=window}){
  const nav=ctx.stage.querySelector('.home-dock nav');
  if(!nav||new URLSearchParams(win.location.search).get('commands')==='off')return ()=>{};
  const real=()=>doc.querySelector('[aria-controls=nlPanel]:not([aria-expanded=true])');   // tapped twice: opened once
  const open=()=>ask(need,'指令',say,()=>real()?.click());
  const button=doc.createElement('button');
  button.type='button';button.innerHTML='指令<small>Command</small>';button.title='指令 Command (⌘K)';
  button.setAttribute('aria-controls','nlPanel');button.setAttribute('aria-expanded','false');
  button.onclick=open;
  nav.lastElementChild.before(button);
  const key=e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open();}};
  win.addEventListener('keydown',key);
  // nl_command.js writes its own over these two; if it did not, there is nothing to call.
  const run=text=>{ask(need,'指令',say,()=>{if(ctx.runActivity!==run)ctx.runActivity?.(text);});};
  const heard=text=>ask(need,'指令',say,()=>{if(win.__heard!==heard)return win.__heard?.(text);});
  ctx.runActivity=run;win.__heard=heard;
  // The menu asks for these pages by event; nobody listens yet.
  const pages=['home3d:open-day','home3d:open-timeline','home3d:say-list'];
  const page=e=>{ask(need,'指令',say,()=>{
    let tries=0;
    // 今日生活回顧 arrives a moment after the command box (nl_command.js puts its button there).
    (function show(){
      if(e.type==='home3d:open-timeline'&&!doc.querySelector('[data-journal]')&&tries++<100)return void setTimeout(show,100);
      win.dispatchEvent(new Event(e.type));
    })();
  });};
  for(const type of pages)win.addEventListener(type,page);
  const petted=e=>run(e.detail);   // 摸摸 on a dog's own menu (indoor_gestures.js)
  win.addEventListener('home3d:activity',petted);
  return ()=>{button.remove();win.removeEventListener('keydown',key);
    for(const type of pages)win.removeEventListener(type,page);win.removeEventListener('home3d:activity',petted);};
}

/** The same for 📷 攝影 and 導演模式. */
export function studioStandIn({stage,need,say,doc=document}){
  const place=stage.querySelector('[data-section="camera"]')||stage.querySelector('.tools');
  if(!place)return ()=>{};
  const label='📷 攝影';
  const button=doc.createElement('button');button.textContent=label;
  let tapped=false;   // tapped twice before it arrived: started once
  button.onclick=()=>{
    if(tapped)return;tapped=true;
    ask(need,'攝影功能',say,()=>[...place.querySelectorAll('button')].find(b=>b.textContent===label)?.click())
      .finally(()=>{tapped=false;});
  };
  place.append(button);
  const director=context=>ask(need,'攝影功能',say,()=>{if(stage.openDirector!==director)stage.openDirector?.(context);});
  stage.openDirector=director;
  return ()=>button.remove();
}
