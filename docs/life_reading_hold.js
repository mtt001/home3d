// The reader supports the screen or book over his lap. Its frame is independent
// of either wrist, so the two hands can meet the same edges as it tilts.
import { smooth } from './life_story.js';
import { browsing } from './life_pad.js';

export function readingHold(T, root, frame, isBook) {
  const point = new T.Vector3(), axis = new T.Vector3(1, 0, 0);
  const rotation = new T.Quaternion(), rootQ = new T.Quaternion();
  const hands = [new T.Quaternion(), new T.Quaternion()];
  const goal = new T.Vector3(), fingerAxis = new T.Vector3(), tip = new T.Vector3();
  const rim = new T.Vector3(), shift = new T.Vector3(), turn = new T.Quaternion();
  const basis = [-1, 1].map(side => {
    const fingers = new T.Vector3(-side, 0, 0);
    const back = new T.Vector3(0, 0, isBook ? -1 : 1);
    const across = new T.Vector3().crossVectors(fingers, back);
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(across, fingers, back));
  });
  // Roll around the fingers explicitly. Opposite palm normals make a
  // quaternion's shortest-path choice ambiguous at half a turn.
  const normal = new T.Vector3(0, 0, 1), along = new T.Vector3(0, 1, 0);
  const rollHand = k => hands[1].copy(basis[1])
    .premultiply(turn.setFromAxisAngle(normal, isBook ? -Math.PI / 3 * k : -1.75*smooth(k/.3)+.7*smooth((k-.8)/.2)))
    .multiply(turn.setFromAxisAngle(along, isBook ? Math.PI * k : 0)).premultiply(rotation);
  const hold = (pose, targets, page) => {
    // When the dog is on his lap, lift the whole spread above its back.
    const lap = isBook ? smooth(pose.readerLap ?? 0) : 0;
    const lift = page?.lift ?? 0;
    const pickup = isBook ? smooth(((pose.t ?? 0) - 1.65) / .8) * smooth(((pose.weight ?? 1) - .25) / .75) : 1;
    frame.position.set(isBook ? 3 * (page?.touch ?? 0) : 0, (isBook ? 73 + 10 * pickup : 72) + (isBook ? 14 + 10 * (1 - pickup) : 0) * lap + 1.5 * lift,
      -24 - (isBook ? 1 : 3) * lap);
    rotation.setFromAxisAngle(axis, -1.02 + .05 * lift);
    frame.quaternion.copy(rotation);
    frame.scale.setScalar(1);
    // Once his hands have come down it grows out of the left one, instead of popping up whole.
    // The tablet starts as they arrive, so that they do not wait there empty.
    hold.grow = smooth(((pose.t ?? 0) - (isBook ? 1.1 : .6)) / .6);
    hold.carry = 1 - smooth(((pose.t ?? 0) - (isBook ? 1.7 : 1.6)) / 1.1);
    frame.visible = hold.grow > 0 && (pose.weight ?? 1) > 0;
    frame.updateWorldMatrix(true, false);
    root.getWorldQuaternion(rootQ);
    rotation.multiplyQuaternions(rootQ, rotation);
    const width = isBook ? 30 : 28;
    if (isBook) rim.set(-width / 2 - 3, -8, -3); else rim.set(-width / 2 - 1, -5, 3.5);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      // The wrist is outside the rim; the fingers curl around its back.
      point.set(side * (width / 2 + (isBook ? 3 : 1)), isBook ? -8 : -5, isBook ? -3 : 3.5);
      frame.localToWorld(point);
      targets[i].copy(point);
      hands[i].multiplyQuaternions(rotation, basis[i]);
      if (isBook && i && page?.touch) rollHand(page.touch);
    }
    if (!isBook) {
      const { touch, slide } = browsing(pose.t);
      hold.touch = touch; hold.slide=slide;
      // The index approaches the glass from its lower edge. The other fingers
      // remain curled; the left hand continues to carry the tablet.
      // Go around the right edge before turning the palm onto the glass.
      // At intermediate angles the fingers remain outside the plate.
      const k = touch;
      // Turn along the rim, pass the curled fingers around it, then reach
      // inward on the glass side. The elbow remains near the body.
      const twist=smooth((k-.25)/.35)*(1-smooth((k-.8)/.2));
      goal.set(14.8 + 3.5*smooth((k-.25)/.35)-1.5*smooth((k-.8)/.2), -5 + k * (-4 + 6 * slide),
        3.5+6.1*smooth((k-.52)/.2)-6.1*smooth((k-.9)/.1));
      frame.localToWorld(goal);
      targets[1].copy(goal);
      rollHand(k);
      hands[1].multiply(turn.setFromAxisAngle(along, .75*twist));

    } else hold.touch = 0;
    return hands;
  };
  // Keep the cover at the supporting wrist during handovers.
  hold.follow = (wrist, weight, carry = 0) => {
    if (weight >= 1 && !carry) return;
    frame.scale.setScalar(Math.max(.001, weight));
    shift.copy(wrist).sub(point.copy(rim).multiplyScalar(frame.scale.x).applyQuaternion(frame.quaternion));
    frame.position.lerp(shift, weight < 1 ? 1 : carry);
  };
  hold.finish = (arms, side, weight, page, pageContact) => {
    const index = side === 'R' ? 1 : 0;
    const touch = index ? (isBook ? page?.touch || 0 : smooth((hold.touch-.65)/.35)) : 0;
    if (touch) {
      const palm = arms.sides.R.palm;
      fingerAxis.set(1, 0, 0).applyQuaternion(palm.getWorldQuaternion(turn));
      const chain = arms.sides.R.fingers[0];
      // Undo the index's share of the ordinary grip as it straightens.
      for (let j = 0; j < 3; j++) if (chain?.[j])
        arms.turn(chain[j], turn.setFromAxisAngle(fingerAxis, 2.5 * (isBook ? .64 : 0) * .9 * [.36, .4, .24][j] * weight * touch));
      if(chain?.[0]&&chain[2]){
        chain[0].getWorldPosition(tip);
        chain[2].getWorldPosition(fingerAxis).sub(tip).normalize();
        if(isBook&&pageContact)goal.copy(pageContact);
        else frame.localToWorld(goal.set(8,-10+6*hold.slide,.4));
        goal.sub(tip).normalize();
        arms.turn(chain[0],turn.setFromUnitVectors(fingerAxis,goal),weight*touch);
      }
    }
    const thumbWeight=weight*(1-touch)*(isBook||!index?1:1-smooth(hold.touch/.15)*(1-smooth((hold.touch-.85)/.15)));
    if (thumbWeight > 0) {
      goal.set((index ? 1 : -1) * (isBook ? 15 : 12.8), isBook ? -5 : -2, .8);
      frame.localToWorld(goal);
      arms.aimThumb(side, goal, thumbWeight);
      const thumb = arms.sides[side].thumb;
      if (thumb?.userData.handTip && weight > 0) {
        thumb.localToWorld(tip.fromArray(thumb.userData.handTip));
        frame.worldToLocal(tip);
        // The thumb pad rests on the front bezel; the fingers curl behind it.
        const lift = Math.max(isBook ? -3.5 : -1.5, Math.min(isBook ? 3.5 : 1.5, .8 - tip.z)) * thumbWeight;
        frame.localToWorld(shift.set(tip.x, tip.y, tip.z + lift));
        frame.localToWorld(tip);
        arms.shiftThumb(side, shift.sub(tip));
      }
    }
    if(!isBook&&index){
      // Keep the curled fingers close to the rim as the wrist turns.
      for(const chain of arms.sides.R.fingers){
        if(!chain?.[0]||!chain[2])continue;
        chain[2].getWorldPosition(fingerAxis);
        frame.worldToLocal(tip.copy(fingerAxis));
        const x=Math.max(-14,Math.min(14,tip.x)), y=Math.max(-10.75,Math.min(10.75,tip.y));
        const dx=tip.x-x, dy=tip.y-y, gap=Math.hypot(dx,dy);
        if(gap<=.01)continue;
        const inset=1.5*smooth((tip.z-1)/2);
        tip.x=x+dx*.01/gap-Math.sign(dx)*inset;tip.y=y+dy*.01/gap-Math.sign(dy)*inset;
        frame.localToWorld(goal.copy(tip));
        chain[0].getWorldPosition(tip);
        fingerAxis.sub(tip).normalize();
        goal.sub(tip).normalize();
        arms.turn(chain[0],turn.setFromUnitVectors(fingerAxis,goal),weight);
      }
    }
  };
  return hold;
}
