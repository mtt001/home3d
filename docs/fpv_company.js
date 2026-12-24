// Establish the scene from the owner's shoulder and the free end of the
// aisle. Offsets are centimetres along/across the owner's facing direction,
// so a rotated chair or table does not leave a fixed camera in the room.
const groups={
  //                       forward, across, eye, focus forward, across, up
  cook:[ 40,-172,182,   0,-48, 96],   // a little ahead of him: the face, not the back of the head
  eat: [ 78, 156,168,   4,  6, 94],   // his face and the food, not his back (seen live 12/24)
  desk:[108, 145,171,  -20, 20,82]
};
export function frame(standard,pose,anchor,clip,still=false){
  const shot=groups[pose?.id];
  if(!shot||!(pose.weight>0)||!Number.isFinite(pose.yaw))return standard;
  // Match the existing director's 12-second wide shot. Keep all close,
  // medium, reverse and manual cameras, including TV, in the director.
  const t=still?0:(pose.t*(pose.replaying?5:1))%44;
  if(!(t>=0&&t<12))return standard;
  const [forward,side,eye,focus,lateral,up]=shot;
  const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw);
  const u=t/12,push=1-.032*(u*u*(3-2*u));
  const dx=(s*forward+c*side)*push,dz=(s*side-c*forward)*push;
  const room=clip(anchor,dx,dz,false);
  if(!(room>.68))return standard;
  // A furniture edit may put a wall too close for a group portrait.
  // Ease out of the new composition in that case and clip the blend too.
  const w=pose.weight*Math.min(1,(room-.68)/.22);
  const lerp=(from,to)=>from+(to-from)*w;
  const x=lerp(standard.dx,dx*room),z=lerp(standard.dz,dz*room);
  const k=clip(anchor,x,z,false);
  return {dx:x*k,dz:z*k,y:lerp(standard.y,eye),
    targetX:lerp(standard.targetX,s*focus+c*lateral),
    targetZ:lerp(standard.targetZ,s*lateral-c*focus),targetY:lerp(standard.targetY,up)};
}
