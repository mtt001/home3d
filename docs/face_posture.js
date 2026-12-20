// The clip supplies planted feet and reach targets. Adjust the private pose
// copy before IK so the hands still reach the same world coordinates.
export function balanceSquat(pose) {
  const load=Math.min(1,Math.max(0,-pose.headUp*5),Math.max(0,(pose.trunk-.08)/.58));
  pose.trunk-=.105*load;
  pose.headUp+=.27*load;
}

// Sagittal offsets in radians. The seated spine leans from the hips, with
// slight extension at the upper back. During a low reach the shoulder girdle
// stays open and the nod moves to the atlanto-occipital joint.
export function loweredPose(out, seat, crouch, pet, gaze, neckPitch) {
  const weight=Math.min(1,seat+crouch+pet);
  out.hips=.143*seat+.035*crouch;
  out.chest=-.041*seat-.10*crouch-.105*pet;
  out.neck=weight*(.148+neckPitch)-.046*crouch;
  out.nod=.033*seat+.024*crouch+.18*pet-.36*Math.max(0,gaze)*weight;
}
