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
