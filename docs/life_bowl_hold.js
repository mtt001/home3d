import { smooth } from './life_story.js';
import { releaseAt } from './life_drain.js';

export const bowlHold = new URLSearchParams(globalThis.location?.search).get('lifeBowlHold') !== 'off';

// Keep the wrist on the near side of the bowl, fingers pointing round the
// outside and thumb toward the rim. Roll over the top, clear of the rack.
export function bowlSupport(T, root) {
  const axis = new T.Vector3(0, 0, 1);
  const hand = new T.Quaternion(), roll = new T.Quaternion(), offset = new T.Vector3();
  const around = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
    new T.Vector3(0, 1, 0), new T.Vector3(0, 0, -1), new T.Vector3(-1, 0, 0)));
  // Remove any residual seated finger curl before closing on the ceramic.
  const thumbPose = new T.Quaternion(.50,.815,-.137,.261).normalize();
  const inverse = new T.Quaternion(), q = new T.Quaternion();
  function grasp(arms, grip) {
    const { thumb, fingers } = arms.sides.L;
    const knuckle = fingers[1]?.[0];
    const extra = knuckle ? Math.max(0, -2 * knuckle.quaternion.x - 0.16) : 0;
    arms.grip('L', grip * Math.max(0, .33 - extra));
    if (thumb && grip) {
      thumb.getWorldQuaternion(inverse).invert();
      thumb.parent.getWorldQuaternion(q).multiply(thumbPose).multiply(inverse);
      arms.turn(thumb, q, grip);
    }
  }
  return (pose, motion, seated, contact) => {
    const carry = pose.carryTime != null;
    const leave = carry ? 0 : smooth((pose.t - releaseAt - 0.12) / 0.98);
    const tilt = -(motion.tilt ?? 0);
    roll.setFromAxisAngle(axis, tilt);
    hand.setFromAxisAngle(axis, tilt + .32).multiply(around).premultiply(root.quaternion);
    offset.set(8.2, 2.25, -7).applyQuaternion(roll);
    const k = 1 - leave;
    const t = pose.carryTime;
    // Keep the original dish target for the faucet. Only the wrist moves.
    let aim = motion.aim.slice();
    if (carry && t < 1.15 && seated && contact) {
      // Slide out from underneath before the foot ring meets the table.
      const side = smooth(t / .43);
      const open = smooth((t - .43) / .28) - smooth((t - .78) / .29);
      hand.slerp(seated, 1 - side);
      offset.set(5 + 3.2 * side + (5.6 - 1.6 * side) * Math.sin(Math.PI * side) + 5 * open,
        7 - 4.75 * side, -7 * side - 3 * open);
      aim = contact.aim.slice();
      aim[2] += 7 * contact.lift;
      motion.grip = side * (1 - open);
      motion.reach = 1;
    }
    aim[0] += (5 - offset.x) * k;
    aim[1] += offset.z * k;
    aim[2] -= offset.y * k;
    motion.tilt = tilt;
    return { aim, hand, grasp, offset, weight: k, hold: carry ? Math.max(motion.hold, contact?.hold ?? 0) : 1 };
  };
}

// Open the left thumb along the foot ring while the palm supports the base.
// Fade back into the side grip as the wrist rounds the bowl.
const cradle = new URLSearchParams(globalThis.location?.search).get('lifeBowlThumb') !== 'off';
export function cradleThumb(arms, pose, contact, axis, q) {
  const { palm, thumb } = arms.sides.L;
  if (!cradle || !thumb || !palm) return;
  const amount = pose.carryTime == null
    ? pose.weight * (contact?.grip ?? 1)
    : 1 - smooth((pose.carryTime - .1) / .19);
  if (!amount) return;
  // Preserve the seated curl through the first few frames of the transfer.
  if (pose.carryTime != null) arms.grip('L', .18 * (1 - smooth(pose.carryTime / .115)));
  axis.set(.17, 0, -.31);
  const angle = axis.length() * amount;
  axis.normalize().applyQuaternion(palm.getWorldQuaternion(q));
  arms.turn(thumb, q.setFromAxisAngle(axis, angle));
}
