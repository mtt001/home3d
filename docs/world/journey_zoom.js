// Camera zoom for the follow and bird (wide) journey views.
// Distances are metres. The scene is in centimetres, so a view offset is
// scaled by distance/default; the default views in journey_view.js stay as is.
export const ZOOM_LIMITS={follow:[1.5,150]};
export const ZOOM_DEFAULTS={follow:3.4};
const KEY='home3d.journey.zoom.v1';
export const clampZoom=(mode,d)=>{
  const [a,b]=ZOOM_LIMITS[mode]??[1,1];
  return Number.isFinite(d)?Math.max(a,Math.min(b,d)):ZOOM_DEFAULTS[mode];
};
export function createJourneyZoom({storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()}={}){
  let saved={};
  try{saved=JSON.parse(storage?.getItem(KEY)??'{}')||{};}catch{}
  const target={follow:clampZoom('follow',Number(saved.follow??saved.wide??ZOOM_DEFAULTS.follow))},current={...target};
  let mode='follow';
  const save=()=>{try{storage?.setItem(KEY,JSON.stringify(target));}catch{}};
  const api={
    setMode(m){mode=m;},
    get mode(){return mode;},
    target:m=>target[m],
    current:m=>current[m],
    // factor>1 zooms out (longer distance), factor<1 zooms in.
    by(factor,m=mode){
      if(!['follow','wide','far'].includes(m)||!(factor>0))return null;
      m='follow';
      target[m]=clampZoom(m,target[m]*factor);save();return target[m];
    },
    // The ⟲ button: back to the standard distance, and remembered as such.
    reset(m='follow'){target[m]=ZOOM_DEFAULTS[m];save();return target[m];},
    // Exponential smoothing toward the target, independent of frame rate.
    apply(view,m,dt=1/60,full=true){
      if(!['follow','wide','far'].includes(m))return view;
      m='follow';
      current[m]+=(target[m]-current[m])*(1-Math.exp(-Math.max(0,dt)*9));
      if(Math.abs(target[m]-current[m])<1e-4)current[m]=target[m];
      let scale=current[m]/ZOOM_DEFAULTS[m];
      // Indoors and in the lift the fixed rooms limit how far the camera may move.
      if(!full)scale=Math.max(.65,Math.min(2,scale));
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

// The 4F flat's inside (cm, scene coordinates; the windows above the 90 cm north parapet are not solids). A zoomed-out
// stage camera that starts inside the flat stops short of its walls (at most back to the unzoomed camera) instead of
// standing outside the façade.
export const FLAT_INSIDE={x:[-60,955],z:[10,695]},FLAT_ZOOM_ROOM={x:[-40,910],z:[24,675]};
const inBox=(c,b)=>c[0]>=b.x[0]&&c[0]<=b.x[1]&&c[2]>=b.z[0]&&c[2]<=b.z[1];
export function keepZoomInFlat(zoomed,base){
  const c0=base.camera,c1=zoomed.camera;
  if(!inBox(c0,FLAT_INSIDE)||inBox(c1,FLAT_ZOOM_ROOM))return zoomed;
  let lo=0,hi=1;
  for(let i=0;i<12;i++){const m=(lo+hi)/2;if(inBox(c0.map((v,k)=>v+(c1[k]-v)*m),FLAT_ZOOM_ROOM))lo=m;else hi=m;}
  return {target:zoomed.target,camera:c0.map((v,k)=>v+(c1[k]-v)*lo)};
}
