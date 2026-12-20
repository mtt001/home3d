// Same local tangent plane as walk3d/terrain_minimap.js. Heading is clockwise from north.
export function cameraPose(x,z,dir,origin){
  return {
    lat:origin.lat-z/110540,
    lon:origin.lon+x/(111320*Math.cos(origin.lat*Math.PI/180)),
    heading:(Math.atan2(dir.x,-dir.z)*180/Math.PI+360)%360,
    pitch:Math.atan2(dir.y,Math.hypot(dir.x,dir.z))*180/Math.PI
  };
}
export function isLive(url){
  const u=new URL(url);
  return u.origin==='https://mtt001.github.io' && u.pathname.startsWith('/home3d/');
}
export function horizontalFov(vertical,aspect){
  const degrees=360/Math.PI*Math.atan(Math.tan(vertical*Math.PI/360)*aspect);
  return Math.max(10,Math.min(100,Math.round(degrees)));
}
export function embedURL({lat,lon,heading,pitch,fov=90},key){
  const params=new URLSearchParams({key,location:[+lat.toFixed(6),+lon.toFixed(6)].join(','),
    heading:Math.round(heading)%360,pitch:Math.round(pitch),source:'outdoor',fov});
  return 'https://www.google.com/maps/embed/v1/streetview?'+params;
}

// Only navigate after the camera settles. The iframe remains independently interactive.
export function streetSync({mount,createFrame,makeURL,delay=550,status=()=>{},timeout=12000}){
  let watchdog,timer,frame,current,pending;
  function clear(){
    clearTimeout(timer);
    clearTimeout(watchdog);
    frame?.remove();
    frame=current=pending=undefined;
  }
  function update(pose){
    const next=makeURL(pose);
    if(next===pending)return;
    clearTimeout(timer);
    pending=next;
    if(next===current)return;
    function show(){
      frame?.remove();
      {
        frame=createFrame();
        frame.title='Google 街景';
        frame.referrerPolicy='no-referrer-when-downgrade';
        frame.allowFullscreen=true;
      }
      clearTimeout(watchdog);
      const active=frame;
      function finish(message){
        if(frame!==active)return;
        clearTimeout(watchdog);
        status(message);
      }
      status('街景載入中…');
      frame.onerror=()=>finish('載入失敗，請重試。');
      frame.onload=()=>finish('跟隨 3D 鏡頭・若無街景或方向不符，請重設至街角。');
      watchdog=setTimeout(()=>finish('載入失敗或逾時，請重試。'),timeout);
      frame.src=current=next;
      if(!frame.parentNode)mount.append(frame);
    }
    if(frame)timer=setTimeout(show,delay);
    else show();
  }
  return {update,clear};
}

export function installStreetView({camera,homeWorld,cx,cy,origin,resize,resetStreet}){
  const stage=document.querySelector('#stage'),button=document.querySelector('#bcompare');
  const panel=document.querySelector('#streetCompare'),slot=panel.querySelector('.street-slot');
  const notice=panel.querySelector('p'),card=stage.parentElement;
  const live=isLive(location.href);
  const position=camera.position.clone(),direction=position.clone();
  let sync,interval,session=0;
  function layout(){
    panel.style.setProperty('--stage-height',stage.offsetHeight+'px');
    panel.style.setProperty('--stage-top',stage.offsetTop+'px');
    resize();
  }
  const observer=new ResizeObserver(layout);
  function close(){
    if(panel.hidden)return;
    session++;
    clearInterval(interval);
    observer.disconnect();
    sync?.clear();
    sync=null;
    panel.hidden=true;
    card.classList.remove('compare-open');
    button.setAttribute('aria-expanded','false');
    button.classList.remove('on');
    resize();
  }
  function sample(){
    if(!stage.clientWidth||document.body.matches('.fpv-active,.journey-active')||
        document.fullscreenElement===stage||stage.classList.contains('fs')){
      close();return;
    }
    if(!sync||document.hidden)return;
    const transform=homeWorld.world?.context.transform;

    if(!transform||!document.body.classList.contains('street-mode')){
      sync.clear();
      notice.textContent='無街景・請開啟「大環境」並選街角或店面，等候地形載入。';
      return;
    }
    camera.getWorldPosition(position);
    camera.getWorldDirection(direction);
    const [x,,z]=transform.sceneToWorld(position.x,position.y,position.z,cx,cy);
    sync.update({...cameraPose(x,z,direction,origin),
      fov:horizontalFov(camera.getEffectiveFOV(),camera.aspect)});
  }
  async function open(reset=false){
    clearInterval(interval);
    sync?.clear();
    sync=null;
    const token=++session;
    panel.hidden=false;
    card.classList.add('compare-open');
    button.setAttribute('aria-expanded','true');
    button.classList.add('on');
    notice.hidden=false;
    notice.textContent=live?'正在對齊鏡頭…':'只在正式網站可用';
    observer.observe(stage);
    layout();
    interval=setInterval(sample,200);
    try{
      if(reset||!document.body.classList.contains('street-mode')){
        const ready=await resetStreet(()=>token===session);
        if(token!==session)return;
        if(!ready){notice.textContent='街角模型載入失敗，請重試。';return;}
        layout();
      }
      if(!live)return;
      const {default:key}=await import('./streetview_config.js');
      if(token!==session)return;
      sync=streetSync({mount:slot,createFrame:()=>document.createElement('iframe'),
        makeURL:pose=>embedURL(pose,key),status:text=>notice.textContent=text});
      sample();
    }catch{
      if(token===session)notice.textContent='街景載入失敗，請重試。';
    }
  }
  panel.querySelector('[data-reset]').onclick=()=>open(true);
  panel.querySelector('[data-retry]').onclick=()=>open();
  button.onclick=()=>panel.hidden?open():close();
  panel.querySelector('button').onclick=()=>{close();button.focus({preventScroll:true});};
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
  for(const id of ['bfs','bfpv'])document.getElementById(id)?.addEventListener('click',close,true);
  window.addEventListener('pagehide',close);
}

// Existing 1F survey presets in scene centimetres. Overview has no street-level equivalent.
export function streetPose(kind,aspect,cx,cy){
  aspect=Math.max(.01,aspect);
  if(kind!=='shops'){
    const x=-Math.max(640,800/aspect);
    return {camera:[x-cx,-770,1110+x*.42-cy],target:[-cx,-829,1110-cy],fov:71};
  }
  // Fit the original 2900 cm shop frontage along the same line of sight.
  const distance=Math.max(2100,2900/(2*Math.tan(Math.PI/8)*aspect));
  const k=distance/Math.hypot(-1030,1956);
  return {camera:[1130-cx-1030*k,-750,1714-cy+1956*k],target:[1130-cx,-750,1714-cy],fov:45};
}
