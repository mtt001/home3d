// Room-area label sprites (no depth test) belong to the 4F plan; when the camera is below the 4F floor
// (street, walk outdoor segment, lift/stair shaft, 大環境 street views) they would float over shop fascias.
// Plan centimetres: the 4F floor is y=0, street grade is about y=-1065. HOME3D-FRONT-EYE-2.
export const LABEL_OUTDOOR={floorY:-30,fadeCm:120};

// 1 = labels allowed, 0 = camera is outdoors / below the 4F floor and labels are hidden.
export function labelOutdoorFactor(eyeY,{floorY=LABEL_OUTDOOR.floorY,fadeCm=LABEL_OUTDOOR.fadeCm}={}){
  if(!Number.isFinite(eyeY))return 1;
  const t=Math.min(1,Math.max(0,(eyeY-(floorY-fadeCm))/fadeCm));
  return t*t*(3-2*t);
}

// A 230 × 72 cm room card on the orbit focus plane. Use both dimensions:
// the label covers most of a portrait phone's width but very little of a
// landscape phone's width. Fading the group keeps the tiny bay-window label
// from hanging over the edge on its own when the room fills the view.
export function roomDetailFactor(camera,target){
  const p=camera?.projectionMatrix?.elements;
  if(!camera?.isPerspectiveCamera||!target||!p)return 1;
  const depth=camera.position.distanceTo(target);
  if(!Number.isFinite(depth)||!Number.isFinite(p[0]+p[5]))return 1;
  if(depth<=0)return 0;
  const coverage=Math.max(230*p[0]/(.32*2*depth),72*p[5]/(.15*2*depth));
  const t=Math.min(1,Math.max(0,(1-coverage)/.37));
  return t*t*(3-2*t);
}
