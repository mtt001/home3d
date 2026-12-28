// Life applies this after the standard grip. Match the four pads to the
// grip profile, then oppose the thumb around the web of the fitted hand.
export function vesselGrip(T, frame, curl, grip, oppose, roll = 0, index = 1, webOffset = null) {
  const web = new T.Vector3(index ? -0.045 : 0.045, 0.038, -0.002);
  if (webOffset) web.add(new T.Vector3(...webOffset));
  const axis = new T.Vector3(),
    rotation = new T.Quaternion(),
    anchor = new T.Vector3();
  const saved = new T.Vector3();
  let joint;
  // A hold may change while it is held: the caller can move these, and curl[].
  frame.oppose = oppose;
  frame.wrap = grip;
  frame.roll = roll;
  frame.restore = () => {
    if (joint) joint.position.copy(saved);
    joint = null;
  };
  frame.grasp = (arms, close, reach = close, spread = 0) => {
    const { palm, fingers, thumb } = arms.sides[index ? 'R' : 'L'];
    if (
      !palm ||
      !thumb ||
      fingers.length !== 4 ||
      !fingers[0]?.[0] ||
      !fingers[1]?.[0] ||
      !fingers[2]?.[0] ||
      !fingers[3]?.[0] ||
      !reach
    )
      return;
    const hand = frame.hands[index];
    axis.set(1, 0, 0).applyQuaternion(hand);
    for (let i = 0; i < 4; i++) {
      arms.turn(fingers[i][0], rotation.setFromAxisAngle(axis, (0.37 * spread - curl[i]) * close));
    }
    // Undo the standard thumb curl. The GLB joint is distal to the web,
    // so compensate for its offset and restore the translation next frame.
    joint = thumb;
    saved.copy(thumb.position);
    axis.set(0, 1, 0).applyQuaternion(hand);
    arms.turn(thumb, rotation.setFromAxisAngle(axis, frame.wrap * (index ? 0.7 : -0.7) * close));
    thumb.worldToLocal(palm.localToWorld(anchor.copy(web)));
    axis.set(-1, 0, 0).applyQuaternion(hand);
    arms.turn(thumb, rotation.setFromAxisAngle(axis, (frame.oppose + 0.36 * spread) * reach));
    if (frame.roll) {
      axis.set(0, 1, 0).applyQuaternion(hand);
      arms.turn(thumb, rotation.setFromAxisAngle(axis, frame.roll * reach));
    }
    thumb.parent.worldToLocal(thumb.localToWorld(anchor));
    thumb.position.add(thumb.parent.worldToLocal(palm.localToWorld(axis.copy(web))).sub(anchor));
    thumb.updateMatrixWorld(true);
  };
}
