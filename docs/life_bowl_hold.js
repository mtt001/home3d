import { smooth } from './life_story.js';
import { releaseAt } from './life_drain.js';

export const bowlPickup = new URLSearchParams(globalThis.location?.search).get('lifeBowlPickup') !== 'off';
export const bowlHold = new URLSearchParams(globalThis.location?.search).get('lifeBowlHold') !== 'off';

// Keep the wrist on the near side of the bowl, fingers pointing round the
// outside and thumb toward the rim. Roll over the top, clear of the rack.
export function bowlSupport(T, root) {
  const axis = new T.Vector3(0, 0, 1), shift = new T.Vector3();
  const hand = new T.Quaternion(), roll = new T.Quaternion(), offset = new T.Vector3();
  const around = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
    new T.Vector3(0, 1, 0), new T.Vector3(0, 0, -1), new T.Vector3(-1, 0, 0)));
  // Remove any residual seated finger curl before closing on the ceramic.
  const thumbPose = new T.Quaternion(.50,.815,-.137,.261).normalize();
  const inverse = new T.Quaternion(), q = new T.Quaternion();
  function grasp(arms, grip, curl) {
    const { thumb, fingers } = arms.sides.L;
    const knuckle = fingers[1]?.[0];
    const extra = knuckle ? Math.max(0, -2 * knuckle.quaternion.x - 0.16) : 0;
    arms.grip('L', grip * Math.max(0, curl - extra));
    if (thumb && grip) {
      thumb.getWorldQuaternion(inverse).invert();
      thumb.parent.getWorldQuaternion(q).multiply(thumbPose).multiply(inverse);
      arms.turn(thumb, q, grip);
    }
  }
  return (pose, motion, seated, contact) => {
    const pickup = !motion;
    const carry = pose.carryTime != null;
    if (pickup) motion = { ...contact };
    const leave = carry || pickup ? 0 : smooth((pose.t - releaseAt - 0.12) / 0.98);
    const edge = pickup ? 1 - smooth(contact.lift / .24) : 0;
    const tilt = -(motion.tilt ?? 0);
    roll.setFromAxisAngle(axis, tilt);
    hand.setFromAxisAngle(axis, tilt + .32 - .19 * edge).multiply(around).premultiply(root.quaternion);
    offset.set(8.2, 2.25, -7).applyQuaternion(roll);
    const k = 1 - leave;
    // Reverse the side-to-base transfer only after the bowl clears the tray.
    const t = pickup ? .43 * (1 - smooth((contact.lift - .18) / .82)) : pose.carryTime;
    // Keep the original dish target for the faucet. Only the wrist moves.
    const aim = motion.aim.slice();
    if ((pickup || carry) && t < 1.15 && seated && contact) {
      // Slide out from underneath before the foot ring meets the table.
      const side = smooth(t / .43);
      const open = pickup ? 1 - contact.reach : smooth((t - .43) / .28) - smooth((t - .78) / .29);
      const arc = Math.sin(Math.PI * side);
      hand.slerp(seated, 1 - side);
      if (pickup) hand.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0), .12 + .18 * (1-smooth((contact.grip-.1)/.9))));
      offset.set(5 + 3.2 * side + (5.6 - 1.6 * side) * arc + 5 * open,
        7 - 4.75 * side, -7 * side - 3 * open);
      if (pickup) {
        // Raise the hand on the near side of the tray before extending.
        // Keep the little finger above the top until the foot ring clears it.
        offset.x += (1.05 + .48 * (1 - edge)) * edge + 6 * smooth(open / .23);
        offset.z -= 28 * smooth(open / .67);
        offset.y -= (1.55 + 5 * open) * edge;
        // Draw the fingertips in as the thumb yields support to the palm.
        offset.x -= 1.55 * side * arc;
        offset.x -= .15 * smooth((contact.grip - .8) / .2);
        offset.y -= .54 * arc;
      }
      for (let i = 0; i < 3; i++) aim[i] = contact.aim[i];
      aim[2] += 7 * contact.lift;
      motion.grip = side * (1 - open);
      motion.reach = 1;
    }

    aim[0] += (5 - offset.x) * k;
    aim[1] += offset.z * k;
    aim[2] -= offset.y * k;
    motion.tilt = tilt;
    // The dinner group also anchors the chopstick targets. Keep its origin
    // unchanged while moving the wrist to the outside of the porcelain.
    if (pickup) {
      // Lift the pads over the tray while leaving the bowl on its support.
      const liftOverTray = 4.5 * edge;
      aim[2] += liftOverTray;
      shift.set(offset.x - 5, offset.y - 7 * contact.lift - liftOverTray, offset.z);
    }
    const fitGrip = (arms, grip) => grasp(arms, grip,
      pickup ? .425 - .065 * smooth((contact.grip - .58) / .225) + .035 * smooth((contact.grip - .88) / .12) : .37);
    return { aim, hand, grasp:fitGrip, offset, grip: motion.grip, transfer: t, weight: k,
      shift: pickup ? shift : null, reach: pickup ? smooth(contact.reach / .45) : null,
      hold: carry ? Math.max(motion.hold, contact?.hold ?? 0) : motion.hold };
  };
}

// Open the left thumb along the foot ring while the palm supports the base.
// Fade back into the side grip as the wrist rounds the bowl.
const cradle = new URLSearchParams(globalThis.location?.search).get('lifeBowlThumb') !== 'off';
export function cradleThumb(arms, pose, contact, axis, q, t = pose.carryTime) {
  const { palm, thumb } = arms.sides.L;
  if (!cradle || !thumb || !palm) return;
  const amount = t == null
    ? pose.weight * (contact?.grip ?? 1)
    : 1 - smooth((t - .1) / .19);
  if (!amount) return;
  // Preserve the seated curl through the first few frames of the transfer.
  if (t != null) arms.grip('L', .18 * (1 - smooth(t / .115)));
  axis.set(.17, 0, -.31);
  const angle = axis.length() * amount;
  axis.normalize().applyQuaternion(palm.getWorldQuaternion(q));
  arms.turn(thumb, q.setFromAxisAngle(axis, angle));
}

// Oppose the thumb pad to the ceramic after the wrist has reached the bowl.
export function fitBowlThumb(T, root, arms, bowl, grip, pickup) {
  const thumb=arms.sides.L.thumb;
  if (!thumb?.userData.handTip || !bowl?.geometry?.parameters?.points) return;
  root.updateMatrixWorld(true);
  const tip=bowl.worldToLocal(thumb.localToWorld(new T.Vector3(...thumb.userData.handTip)));
  const y=Math.max(-4.5,Math.min(4.5,tip.y)), wall=bowl.geometry.parameters.points.slice(4,14);
  let k=1;while(y>wall[k].y)k++;
  const a=wall[k-1],b=wall[k],radius=a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y);
  const r=Math.hypot(tip.x,tip.z)||1;
  tip.x*= (radius+(pickup?1.28:1.48))/r;tip.z*= (radius+(pickup?1.28:1.48))/r;tip.y=y;
  arms.aimThumb('L',bowl.localToWorld(tip),smooth((grip-.35)/.5));
  root.updateMatrixWorld(true);
  const skin=root.getObjectByName('outfit-baked'), part=skin?.userData.parts.find(p=>p.name==='outfit-thumb-l');
  if(part){
    const inv=bowl.matrixWorld.clone().invert(), local=new T.Matrix4().multiplyMatrices(inv,skin.matrixWorld);
    const v=new T.Vector3(), best=new T.Vector3();
    let gap=Infinity;
    for(let j=0;j<part.vertexCount;j++){
      skin.getVertexPosition(part.vertexStart+j,v).applyMatrix4(local);
      const y=Math.max(-4.5,Math.min(4.5,v.y));
      let k=1;while(y>wall[k].y)k++;
      const a=wall[k-1],b=wall[k],r=a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y);
      const d=Math.max(Math.abs(v.y)-4.5,Math.hypot(v.x,v.z)-r);
      if(d<gap){gap=d;best.copy(v);}
    }
    const want=gap<.06?.10:grip>.9&&gap>.28?.16:gap;
    if(want!==gap&&Number.isFinite(gap)){
      const r=Math.hypot(best.x,best.z)||1;
      const delta=new T.Vector3(best.x/r,0,best.z/r).multiplyScalar(Math.max(-.6,Math.min(.6,want-gap)));
      const origin=bowl.localToWorld(new T.Vector3());
      delta.applyQuaternion(bowl.getWorldQuaternion(new T.Quaternion()));
      arms.shiftThumb('L',delta);
    }
  }
  fitBowlFingers(T,root,arms,bowl,grip>.9);
}

// Flex only the finger joints whose pads cross or miss the ceramic wall.
function fitBowlFingers(T, root, arms, bowl, closed) {
  const skin=root.getObjectByName('outfit-baked'), {palm,fingers}=arms.sides.L;
  if(!skin||!palm||!bowl?.geometry?.parameters?.points)return;
  root.updateMatrixWorld(true);
  const local=new T.Matrix4().copy(bowl.matrixWorld).invert().multiply(skin.matrixWorld);
  const wall=bowl.geometry.parameters.points.slice(4,14), v=new T.Vector3();
  const axis=new T.Vector3(1,0,0).applyQuaternion(palm.getWorldQuaternion(new T.Quaternion()));
  const q=new T.Quaternion();
  function gap(f) {
    let result=Infinity;
    for(const p of skin.userData.parts) {
      if(!p.name.startsWith('outfit-finger-l-'+f+'-') && p.name!=='outfit-nail-l-'+f)continue;
      for(let j=0;j<p.vertexCount;j++){
        skin.getVertexPosition(p.vertexStart+j,v).applyMatrix4(local);
        const y=Math.max(-4.5,Math.min(4.5,v.y));
        let k=1;while(y>wall[k].y)k++;
        const a=wall[k-1],b=wall[k],r=a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y);
        result=Math.min(result,Math.max(Math.abs(v.y)-4.5,Math.hypot(v.x,v.z)-r));
      }
    }
    return result;
  }
  const gaps=fingers.map((_,f)=>gap(f));
  const nearest=gaps.indexOf(Math.min(...gaps));
  for(let f=0;f<fingers.length;f++){
    const joint=fingers[f]?.[1], g=gaps[f];
    if(!joint||!Number.isFinite(g))continue;
    const goal=g<.025?.12:closed&&f===nearest&&g>.28?.18:g;
    if(goal===g)continue;
    arms.turn(joint,q.setFromAxisAngle(axis,.02));
    const plus=gap(f);
    arms.turn(joint,q.setFromAxisAngle(axis,-.02));
    const rate=(plus-g)/.02;
    if(Math.abs(rate)>.2)arms.turn(joint,q.setFromAxisAngle(axis,Math.max(-.4,Math.min(.4,(goal-g)/rate))));
  }
}
