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
export function embedURL({lat,lon,heading,pitch},key){
  const params=new URLSearchParams({key,location:[+lat.toFixed(6),+lon.toFixed(6)].join(','),
    heading:Math.round(heading)%360,pitch:Math.round(pitch),source:'outdoor'});
  return 'https://www.google.com/maps/embed/v1/streetview?'+params;
}

// Only navigate after the camera settles. The iframe remains independently interactive.
export function streetSync({mount,createFrame,makeURL,delay=550}){
  let timer,frame,current,pending,last=0;
  function clear(){
    clearTimeout(timer);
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
      if(!frame){
        frame=createFrame();
        frame.title='Google 街景';
        frame.referrerPolicy='no-referrer-when-downgrade';
        frame.allowFullscreen=true;
      }
      last=Date.now();
      frame.src=current=next;
      if(!frame.parentNode)mount.append(frame);
    }
    if(frame)timer=setTimeout(show,Math.min(delay,Math.max(0,last+5000-Date.now())));
    else show();
  }
  return {update,clear};
}

export function installStreetView({camera,homeWorld,cx,cy,origin,resize}){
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
    notice.hidden=!!transform;
    if(!transform){notice.textContent='請開啟「大環境」並等候地形載入。';return;}
    camera.getWorldPosition(position);
    camera.getWorldDirection(direction);
    const [x,,z]=transform.sceneToWorld(position.x,position.y,position.z,cx,cy);
    sync.update(cameraPose(x,z,direction,origin));
  }
  async function open(){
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
    if(!live)return;
    try{
      const {default:key}=await import('./streetview_config.js');
      if(token!==session)return;
      sync=streetSync({mount:slot,createFrame:()=>document.createElement('iframe'),
        makeURL:pose=>embedURL(pose,key)});
      sample();
    }catch{
      if(token===session)notice.textContent='無法載入街景，請關閉後再試。';
    }
  }
  button.onclick=()=>panel.hidden?open():close();
  panel.querySelector('button').onclick=()=>{close();button.focus({preventScroll:true});};
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
  for(const id of ['bfs','bfpv'])document.getElementById(id)?.addEventListener('click',close,true);
  window.addEventListener('pagehide',close);
}
