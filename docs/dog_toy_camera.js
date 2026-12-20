// A single stable three-quarter view for hand-to-muzzle play. Pick a side
// when the tray opens, never when the dogs pass each other. Plan units: cm.
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
export function createView(){
  let angle=null, progress=0, focus=43;
  function reset(){angle=null;progress=0;focus=43;}
  function frame(base,{enabled,point,yaw,orbit,aspect,dt,clip,blocked,ball,still}){
    if(!enabled&&!progress)return base;
    const narrow=aspect<.85;
    const radius=narrow?310:258;
    if(angle===null){
      // Respect a manually composed shot. The orbit reset opts back in.
      if(!enabled||orbit.yaw||orbit.pitch||orbit.scale!==1)return base;
      let score=-Infinity;
      for(const a of narrow?[.52,-.52,.86,-.86,1.22,-1.22]:[1.22,-1.22,1.52,-1.52,.86,-.86]){
        const dx=radius*Math.sin(a-yaw),dz=radius*Math.cos(a-yaw);
        const k=clip(point,dx,dz,false);
        if(k<.46)continue;
        const x=k*dx,z=k*dz;
        const value=k*radius-Math.abs(Math.abs(a)-(narrow?.52:1.22))*105+(a>0?28:0);
        if(value<=score)continue;
        const cost=blocked(x,194,z)?140:0;
        if(value-cost>score){score=value-cost;angle=a;}
      }
      if(angle===null)return base;
    }
    progress=still?Number(enabled):clamp(progress+(enabled?1:-1)*dt/.68,0,1);
    if(progress===0){reset();return base;}
    const w=progress*progress*(3-2*progress);
    // Track depth gently, not the dog's bobbing head. Never rotate the
    // orbit, change the thrower's heading, or chase a ball behind him.
    const s=Math.sin(yaw),c=Math.cos(yaw);
    const depth=ball?clamp(32+.28*((ball.x-point.x)*s-(ball.y-point.y)*c),36,narrow?61:98):43;
    focus+=(depth-focus)*(1-Math.exp(-4*dt));
    const aim=angle-yaw-orbit.yaw;
    const pitch=clamp(.45+orbit.pitch,.025,1.16);
    const r=radius/Math.cos(.45)/clamp(orbit.scale,.5,2.4);
    const distance=r*Math.cos(pitch),dx=distance*Math.sin(aim),dz=distance*Math.cos(aim);
    const k=clip(point,dx,dz,true);
    const blend=(v,x)=>v+(x-v)*w;
    const x=blend(base.dx,k*dx),z=blend(base.dz,k*dz);
    const safe=clip(point,x,z,false);
    const f=focus*Math.min(1,1/orbit.scale)*Math.min(1,k*1.32);
    return {dx:x*safe,dz:z*safe,y:blend(base.y,Math.min(246,69+r*Math.sin(pitch))),
      targetX:blend(base.targetX,s*f),targetZ:blend(base.targetZ,-c*f),targetY:blend(base.targetY,68)};
  }
  return {frame,reset};
}
