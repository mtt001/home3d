// One 14 s fridge cycle. The bottle pivots at the right wrist. A separate
// left-hand grip carries the cap while the rim follows the fitted lower lip.
import { extendedLife, pulse, smooth } from './life_story.js';
export const milkSip =
  extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeMilk') !== 'off';

export function makeMilk(T, { base, left, right, mesh, cup }, root, head) {
  const group = (parent, name) => {
    const g = new T.Group();
    g.name = name;
    parent.add(g);
    return g;
  };
  const pivot = group(base, 'life-milk');
  const bottle = group(pivot, 'life-milk-body');
  const wrap = new URLSearchParams(globalThis.location?.search).get('lifeMilkGrip') !== 'off';
  const swivel = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -0.35);
  if (wrap) bottle.position.set(-5.27, 1.2, -6.65).applyQuaternion(swivel);
  else bottle.position.set(-5.6, 0, -6);
  const profile = [
    [0, -8],
    [3.1, -8],
    [3.55, -7.5],
    [3.55, 6.5],
    [3.45, 7.4],
    [2, 9.1],
    [1.8, 9.7],
    [1.8, 11.8],
    [1.55, 11.8],
    [1.55, 9.2],
    [0, 9.2],
  ];
  const flask = mesh(
    bottle,
    new T.LatheGeometry(
      profile.map((p) => new T.Vector2(...p)),
      32,
    ),
    0xfff9eb,
    0,
    0,
    0,
  );
  flask.material.roughness = 0.29;
  cup(bottle, 0x217697, 0, -1, 0, 3.6, 5);
  cup(bottle, 0xf2ac45, 0, 1.5, 0, 3.61, 0.56);
  cup(bottle, 0x21859a, 0, 10, 0, 1.96, 0.42);
  const cap = group(base, 'life-milk-cap');
  cup(cap, 0x0f678d, 0, 0, 0, 2.13, 2.15);
  mesh(cap, new T.BoxGeometry(0.5, 0.07, 1.45), 0xffdb8a, 0, 1.09, 0.92);
  const v = new T.Vector3(),
    lip = new T.Vector3(),
    offset = new T.Vector3(),
    tilt = new T.Quaternion(),
    twist = new T.Quaternion();
  const x = new T.Vector3(1, 0, 0),
    y = new T.Vector3(0, 1, 0);
  const rim = group(bottle, 'life-milk-rim');
  rim.position.set(0, 11.8, 1.68);
  const rest = new T.Vector3(19, 107.5, -38).sub(bottle.position);
  const leftGrip = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), x, y),
  );
  const rightGrip = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, -1, 0), new T.Vector3(0, 0, -1), x),
  );
  if (wrap) rightGrip.premultiply(swivel);
  else rightGrip.premultiply(new T.Quaternion().setFromAxisAngle(x, 0.24));
  const frame = { hands: [new T.Quaternion(), new T.Quaternion()] };
  const curl = [0.212, 0.123, -0.013, -0.19];
  const web = new T.Vector3(-0.045, 0.038, -0.002);
  const axis = new T.Vector3(),
    rotation = new T.Quaternion(),
    anchor = new T.Vector3();
  const saved = new T.Vector3();
  let joint;
  frame.restore = () => {
    if (joint) joint.position.copy(saved);
    joint = null;
  };
  if (wrap)
    frame.grasp = (arms, weight) => {
      const { palm, fingers, thumb } = arms.sides.R;
      const k = weight * frame.close;
      if (!palm || !thumb || fingers.length !== 4 || !k) return;
      const hand = frame.hands[1];
      const spread = Math.sin(Math.PI * frame.pick);
      axis.set(1, 0, 0).applyQuaternion(hand);
      for (let i = 0; i < 4; i++) {
        arms.turn(fingers[i][0], rotation.setFromAxisAngle(axis, (0.37 * spread - curl[i]) * k));
      }
      // The GLB thumb joint is distal to the web. Oppose around the base of
      // the fitted thumb, keeping the web on the palm during the rotation.
      joint = thumb;
      axis.set(0, 1, 0).applyQuaternion(hand);
      arms.turn(thumb, rotation.setFromAxisAngle(axis, 0.592 * 0.7 * k));
      saved.copy(thumb.position);
      palm.localToWorld(anchor.copy(web));
      thumb.worldToLocal(anchor);
      axis.set(-1, 0, 0).applyQuaternion(hand);
      arms.turn(thumb, rotation.setFromAxisAngle(axis, (1.268 + 0.36 * spread) * k));
      thumb.parent.worldToLocal(thumb.localToWorld(anchor));
      thumb.position.add(thumb.parent.worldToLocal(palm.localToWorld(axis.copy(web))).sub(anchor));
      thumb.updateMatrixWorld(true);
    };
  function prepare(time, hands, arms, weight) {
    const t = time % 14;
    const pick = pulse(t, 2.14, 10.35, 0.74),
      lift = pulse(t, 3.08, 9.54, 1.16);
    const reach = pulse(t, 3.32, 9.42, 0.94);
    const open = pulse(t, 4.7, 8.1, 0.62);
    const sip = pulse(t, 5.27, 7.58, 0.88);
    const angle = 1.42 * sip + 0.42 * pulse(t, 6.15, 6.7, 0.23);
    arms.turn(head, tilt.setFromAxisAngle(v.copy(x).applyQuaternion(root.quaternion), 0.26 * sip * weight));
    tilt.setFromAxisAngle(x, angle);
    twist.setFromAxisAngle(y, 0.94 - 0.76 * pulse(t, 4.26, 8.54, 0.44));
    root.worldToLocal(head.localToWorld(lip.set(0, 0.0103, 0.254)));
    lip.y += root.position.y;
    lip.sub(v.copy(bottle.position).add(rim.position).applyQuaternion(tilt));
    v.set(3.4, 116, -30).sub(bottle.position).lerp(lip, sip);
    v.z -= 5 * Math.sin(Math.PI * sip);
    v.lerp(rest, 1 - lift);
    v.y += 3 * Math.sin(Math.PI * lift);
    // Clear the fridge jamb before sweeping the bottle towards the chest.
    if (wrap) {
      v.x += 15.6 * (lift - lift ** 2.4);
      v.z += 5.2 * Math.sin(Math.PI * lift);
      v.y -= 2 * Math.sin(Math.PI * lift);
    }
    for (const [i, n] of [v.x, -v.z, v.y].entries()) hands[1][i] += (n - hands[1][i]) * pick;
    if (wrap) hands[1][0] += 4.6 * Math.sin(Math.PI * pick);
    // Lift the released cap clear of the neck before moving it aside.
    offset.set(8, -3, 1.8).applyQuaternion(twist);
    v.set(
      3.4 - 18 * smooth(open),
      127.25 + 6 * Math.sin(Math.PI * open) - 6 * open,
      -30 + 6 * open - 7 * Math.sin(Math.PI * reach),
    ).sub(offset);
    for (const [i, n] of [v.x, -v.z, v.y].entries()) hands[0][i] += (n - hands[0][i]) * reach;
    frame.hands[0].copy(root.quaternion).multiply(twist).multiply(leftGrip);
    frame.hands[1].copy(root.quaternion).multiply(tilt).multiply(rightGrip);
    frame.brace = reach;
    frame.pick = pick;
    frame.close = pulse(t, 2.25, 10.25, 0.52);
    frame.hold = pulse(t, 2.88, 9.78, 0.19);
    frame.cap = pulse(t, 4.26, 8.54, 0.22);
    return frame;
  }
  function update(time) {
    const t = time % 14;
    pivot.position.copy(rest).lerp(right.position, frame.hold);
    pivot.quaternion.copy(tilt);
    cap.position
      .copy(bottle.position)
      .add(v.set(0, 11.25, 0))
      .applyQuaternion(tilt)
      .add(pivot.position);
    cap.position.lerp(v.copy(left.position).add(offset), frame.cap);
    cap.quaternion.copy(twist);
  }
  update.prepare = prepare;
  return update;
}
