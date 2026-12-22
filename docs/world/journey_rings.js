// The marker over each dog uses the Sidekick colours: 瑪吉 = Claude (--uc-line #234b83), 莎拉 = Codex (--ux-line #5d3b7e).
// Like Sidekick's marker it is a thin solid ring (the 3 px border) with a soft additive halo around it (the 7 px glow). It floats as a
// small halo above the dog's head (about 20 cm across), tilted toward the lens, and never covers the dog's body.
export const DOG_RING_COLORS=Object.freeze([0x234b83,0x5d3b7e]);
// Height of the ring centre above the ground: a dog's head tops out near 50 cm, the ring floats 28 cm above it.
export const DOG_RING_HEIGHT=78;
// Radii in cm: the ring is 20 cm across, the glow a little wider.
export const RING={inner:8,outer:10,glowInner:6,glowOuter:15};
export function createDogRing(T,index){
  const color=DOG_RING_COLORS[index]??DOG_RING_COLORS[0];
  const group=new T.Group();
  const core=new T.Mesh(new T.RingGeometry(RING.inner,RING.outer,48),
    new T.MeshBasicMaterial({color,side:T.DoubleSide,depthTest:false,transparent:true,opacity:1}));
  const glow=new T.Mesh(new T.RingGeometry(RING.glowInner,RING.glowOuter,48),
    new T.MeshBasicMaterial({color,side:T.DoubleSide,depthTest:false,transparent:true,opacity:.4,blending:T.AdditiveBlending}));
  glow.renderOrder=99;core.renderOrder=100;
  group.add(glow);group.add(core);
  return {group,core,glow};
}
// The ring normal (unit): mostly up, leaning toward the camera so the ring reads as a halo seen from behind and above.
export const RING_TILT=.55;
export function ringNormal(ring,camera){
  const dx=camera[0]-ring[0],dz=camera[2]-ring[2],h=Math.hypot(dx,dz);
  if(h<1e-6)return [0,1,0];
  const nx=dx/h*RING_TILT,nz=dz/h*RING_TILT,l=Math.hypot(nx,1,nz);
  return [nx/l,1/l,nz/l];
}

// ---- Far-zoom legibility (follow camera pulled out to 50-150 m) ----
// The markers keep their small 20 cm look up close, and grow with the camera distance so they stay about 18-28 px across on screen.
export const MARKER_PX=22;                 // target on-screen diameter (px) once the marker is scaled
export const MARKER_NEAR=800,MARKER_FULL=1200;   // cm: natural size below 8 m, fully screen-sized from 12 m
export const BEAM_FROM=3000,BEAM_FULL=4500;      // cm: the owner's beam fades in between 30 m and 45 m (clearly visible past ~40 m)
const smooth01=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
// Size in cm of one screen pixel at `distance` cm in front of a lens with vertical field of view `fovDeg` on a `height` px viewport.
export const pixelCm=(distance,fovDeg,height)=>2*distance*Math.tan(fovDeg*Math.PI/360)/Math.max(1,height);
// Scale factor (>= 1) for a marker of natural diameter `diameter` cm: 1 below 8 m, then the factor that makes it MARKER_PX wide.
export function markerScale(distance,fovDeg,height,diameter=2*RING.outer,px=MARKER_PX){
  const wanted=Math.max(1,px*pixelCm(distance,fovDeg,height)/diameter);
  return 1+(wanted-1)*smooth01(MARKER_NEAR,MARKER_FULL,distance);
}
// Opacity (0..1) of the owner's vertical beam / pin: absent up close, solid beyond ~45 m.
export const beamOpacity=distance=>smooth01(BEAM_FROM,BEAM_FULL,distance);
// The canvas height in CSS px for the sizes above. Reading clientHeight after the frame's HUD writes forces the browser to lay the
// page out in the middle of the frame (about 0.5 ms of every walk frame), so it is read once and again only after a resize.
export function createViewHeight(element,{Observer=globalThis.ResizeObserver,target=globalThis.window,fallback=800}={}){
  let height=0;
  const forget=()=>{height=0;};
  target?.addEventListener?.('resize',forget);
  if(element&&Observer)new Observer(forget).observe(element);
  return ()=>height||(height=element?.clientHeight||0)||fallback;
}
// A soft vertical beam (additive, no depth test) standing on the owner's ring. Unit-sized: the player scales it per frame.
export function createOwnerBeam(T,color=0xffdf68){
  const group=new T.Group();
  const mat=()=>new T.MeshBasicMaterial({color,transparent:true,opacity:0,depthTest:false,blending:T.AdditiveBlending});
  const shaft=new T.Mesh(new T.CylinderGeometry(.5,.5,1,12,1,true),mat());   // 1 x 1 x 1: height along +y, base at y 0
  shaft.geometry.translate?.(0,.5,0);
  const pin=new T.Mesh(new T.SphereGeometry(1,12,8),mat());
  shaft.renderOrder=98;pin.renderOrder=101;
  group.add(shaft);group.add(pin);
  return {group,shaft,pin};
}
