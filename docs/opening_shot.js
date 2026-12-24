// The first picture for whoever opens the link (owner 12/24: 「讓user有精彩畫面可先看看」): while he throws the
// ball on the living-room rug the camera moves slowly round the front of him, from the television side, with
// the dogs before him and the tree and the couplet behind. Plan centimetres.
const AIM={x:822,y:318,z:56}, SWEEP=48;
const ease=k=>k*k*(3-2*k);
export function openingShot(seconds,out={eye:{},aim:{}}){
  const k=ease(Math.max(0,Math.min(1,seconds/SWEEP)));
  const a=(158+k*56)*Math.PI/180,r=212-k*14;
  out.eye.x=AIM.x+r*Math.cos(a);out.eye.y=AIM.y+r*Math.sin(a);out.eye.z=152-k*18;
  out.aim.x=AIM.x;out.aim.y=AIM.y;out.aim.z=AIM.z;
  return out;
}
