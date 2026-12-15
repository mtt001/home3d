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
