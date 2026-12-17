import {gridLatLon} from '../walk3d/terrain_minimap.js';

// Street proximity is a conservative hint, not a Google coverage query.
// Keep mountain paths in the model instead of requesting a distant panorama.
const streets=new Set(['secondary','tertiary','residential','unclassified']);
export function nearbyStreet(roads,x,z){
  let closest=Infinity,street=null;
  for(const road of roads??[]){
    if(!streets.has(road.k))continue;
    const limit=(road.w||6)/2+4;
    for(let i=1;i<road.p.length;i++){
      const [a,b]=road.p[i-1],[c,d]=road.p[i];
      const u=c-a,v=d-b;
      const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));
      const dist=(x-a-u*t)**2+(z-b-v*t)**2;
      if(dist<=limit*limit&&dist<closest){closest=dist;street=road;}
    }
  }
  return street;
}

export function panorama(origin,x,z,dx,dz){
  const position=gridLatLon(origin,x,z).map(n=>n.toFixed(7)).join(',');
  const heading=Math.round(Math.atan2(dx,-dz)*180/Math.PI+360)%360;
  return {
    heading,
    embed:'https://maps.google.com/maps?layer=c&cbll='+position+'&cbp=12,'+heading+',0,0,0&output=svembed',
    maps:'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+position+'&heading='+heading+'&pitch=0'
  };
}

export function createJourneyStreetView({playing,toggle,inline}){
  const button=document.createElement('button');
  button.className='journey-return';
  button.style.top='calc(max(12px,env(safe-area-inset-top)) + 54px)';
  button.textContent='街景';
  button.hidden=true;
  button.setAttribute('aria-haspopup','dialog');
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label','Google 街景');
  dialog.style.cssText='width:96vw;height:90vh;height:90dvh;max-width:1400px;padding:0;border:0;border-radius:16px;background:#152636;color:white';
  dialog.innerHTML=`<div style="height:100%;display:flex;flex-direction:column">
    <div style="display:flex;align-items:center;gap:10px;padding:8px 12px;flex-wrap:wrap">
      <button autofocus style="min-height:44px;padding:0 14px;background:white;color:#152636;font-size:16px;border:0;border-radius:10px">‹ 返回 3D</button>
      <strong style="flex:1;font-size:15px"></strong>
      <a target="_blank" rel="noopener noreferrer" style="color:#bee4ff;padding:12px 0">Google 地圖 ↗</a>
    </div>
    <div style="flex:1;min-height:0"></div>
  </div>`;
  if(inline)inline.after(button);
  else document.body.append(button);
  document.body.append(dialog);
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  const host=dialog.firstElementChild.lastElementChild;
  let current,road,lastX,lastZ,resume=false,timer;
  function close(){
    clearTimeout(timer);
    host.replaceChildren();
    if(dialog.open)dialog.close();
    if(resume&&!playing())toggle();
    resume=false;
  }
  dialog.querySelector('button').onclick=close;
  dialog.oncancel=e=>{e.preventDefault();close();};
  window.addEventListener('offline',()=>{if(dialog.open)close();});
  button.onclick=()=>{
    if(!road||dialog.open||!navigator.onLine)return;
    const {embed,maps,heading}=panorama(...current);
    resume=playing();
    if(resume)toggle();
    dialog.querySelector('strong').textContent=(road.n||'街景')+' · '+heading+'°';
    dialog.querySelector('a').href=maps;
    const frame=document.createElement('iframe');
    frame.title='Google 街景';
    frame.style.cssText='display:block;width:100%;height:100%;border:0';
    frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.onload=()=>{if(host.contains(frame))clearTimeout(timer);};
    frame.onerror=()=>{if(host.contains(frame))close();};
    frame.src=embed;
    timer=setTimeout(close,15000);
    host.replaceChildren(frame);
    dialog.showModal();
  };
  return {
    update(world,x,z,dx,dz){
      if(!world||!navigator.onLine){
        if(road){road=null;button.hidden=true;}
        lastX=undefined;
        return;
      }
      if(lastX===undefined||(lastX-x)**2+(lastZ-z)**2>=1){
        road=nearbyStreet(world.roads,x,z);
        lastX=x;lastZ=z;
        button.hidden=!road;
      }
      if(road)current=[world.origin,x,z,dx,dz];
    },
    stop(){resume=false;close();button.hidden=true;road=null;lastX=undefined;}
  };
}
