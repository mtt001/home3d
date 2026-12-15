// The rings over the dogs' heads use the Sidekick colours: 瑪吉 = Claude (--uc-line #234b83), 莎拉 = Codex (--ux-line #5d3b7e),
// drawn like Sidekick's marker: a solid ring (the 3 px border) with a soft additive halo around it (the 7 px glow).
export const DOG_RING_COLORS=Object.freeze([0x234b83,0x5d3b7e]);
export const DOG_RING_HEIGHT=68;
export const RING={inner:19,outer:25,glowInner:12,glowOuter:36};
// Returns {group, set(position)}; the group holds the ring and the halo, lying flat over the dog.
export function createDogRing(T,index){
  const color=DOG_RING_COLORS[index]??DOG_RING_COLORS[0];
  const group=new T.Group();
  const core=new T.Mesh(new T.RingGeometry(RING.inner,RING.outer,40),
    new T.MeshBasicMaterial({color,side:T.DoubleSide,depthTest:false,transparent:true,opacity:1}));
  const glow=new T.Mesh(new T.RingGeometry(RING.glowInner,RING.glowOuter,40),
    new T.MeshBasicMaterial({color,side:T.DoubleSide,depthTest:false,transparent:true,opacity:.38,blending:T.AdditiveBlending}));
  for(const m of [glow,core]){m.rotation.x=-Math.PI/2;group.add(m);}
  glow.renderOrder=99;core.renderOrder=100;
  return {group,core,glow};
}
