// Camera zoom for the follow and bird (wide) journey views.
// Distances are metres. The scene is in centimetres, so a view offset is
// scaled by distance/default; the default views in journey_view.js stay as is.
export const ZOOM_LIMITS={follow:[1.5,12],wide:[15,250]};
export const ZOOM_DEFAULTS={follow:3.4,wide:50};
const KEY='home3d.journey.zoom.v1';
export const clampZoom=(mode,d)=>{
  const [a,b]=ZOOM_LIMITS[mode]??[1,1];
  return Number.isFinite(d)?Math.max(a,Math.min(b,d)):ZOOM_DEFAULTS[mode];
};
export function createJourneyZoom({storage=globalThis.localStorage}={}){
  let saved={};
  try{saved=JSON.parse(storage?.getItem(KEY)??'{}')||{};}catch{}
  const target={},current={};
  for(const m of Object.keys(ZOOM_LIMITS)){
    target[m]=clampZoom(m,Number(saved[m]??ZOOM_DEFAULTS[m]));current[m]=target[m];
  }
  let mode='follow';
  const save=()=>{try{storage?.setItem(KEY,JSON.stringify(target));}catch{}};
  const api={
    setMode(m){mode=m;},
    get mode(){return mode;},
    target:m=>target[m],
    current:m=>current[m],
    // factor>1 zooms out (longer distance), factor<1 zooms in.
    by(factor,m=mode){
      if(!(m in target)||!(factor>0))return null;
      target[m]=clampZoom(m,target[m]*factor);save();return target[m];
    },
    // Exponential smoothing toward the target, independent of frame rate.
    apply(view,m,dt=1/60,full=true){
      if(!(m in target))return view;
      current[m]+=(target[m]-current[m])*(1-Math.exp(-Math.max(0,dt)*9));
      if(Math.abs(target[m]-current[m])<1e-4)current[m]=target[m];
      let scale=current[m]/ZOOM_DEFAULTS[m];
      // Indoors and in the lift the fixed rooms limit how far the camera may move.
      if(!full&&m==='follow')scale=Math.max(.65,Math.min(2,scale));
      const t=view.target;
      return {target:t,camera:view.camera.map((v,i)=>t[i]+(v-t[i])*scale)};
    },
    // Mouse wheel on the journey canvas; returns a function that removes the listener.
    installWheel(canvas,isActive){
      const onWheel=e=>{
        if(!isActive()||!(mode in target))return;
        e.preventDefault();e.stopImmediatePropagation();
        api.by(Math.exp(Math.max(-300,Math.min(300,e.deltaY))*.0015));
      };
      canvas.addEventListener('wheel',onWheel,{capture:true,passive:false});
      return ()=>canvas.removeEventListener('wheel',onWheel,true);
    }
  };
  return api;
}
