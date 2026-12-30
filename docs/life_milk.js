import { vesselGrip } from './life_grip.js';
// One 14 s fridge cycle. The bottle pivots at the right wrist. A separate
// left-hand grip carries the cap while the rim follows the fitted lower lip.
import { extendedLife, pulse, smooth, FRIDGE_STAND } from './life_story.js';
export const milkSip =
  extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeMilk') !== 'off';

// Station points [right, forward, height] the pull hand passes on its way in.
const CLEAR = [44, 0, 106], ENTER = [24, 4, 108];

export function makeMilk(T, { base, left, right, mesh, cup }, root, head, pull) {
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
  const rest = new T.Vector3(19 + FRIDGE_STAND.x, 107.5, -37.2 + FRIDGE_STAND.z).sub(bottle.position);
  const leftGrip = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), x, y),
  );
  const rightGrip = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, -1, 0), new T.Vector3(0, 0, -1), x),
  );
  const rightBase = rightGrip.clone(), y0 = new T.Vector3(0, 1, 0);
  if (wrap) rightGrip.premultiply(swivel);
  else rightGrip.premultiply(new T.Quaternion().setFromAxisAngle(x, 0.24));
  const frame = { hands: [new T.Quaternion(), new T.Quaternion()] };
  if (wrap) vesselGrip(T, frame, [0.212, 0.123, -0.013, -0.19], 0.592, 1.268);
  // While he drinks, the cap hand hangs by his side and takes the cap with it.
  // Where the cap sits in that hand (cm and turn in palm space) stays as it was held.
  const capInHand = new T.Vector3(8, -3, 1.8).multiplyScalar(1.004).applyQuaternion(leftGrip.clone().invert()),
    capTurnInHand = leftGrip.clone().invert().multiply(tilt.clone().setFromAxisAngle(y, -0.3 * wrap)),
    palmAt = new T.Vector3(), palmQ = new T.Quaternion(), baseQ = new T.Quaternion();
  let capPalm, down = 0;
  function prepare(time, hands, arms, weight) {
    const t = time % 14;
    // Give the return a little more time while preserving the fitted grasp.
    const pick = pull ? pulse(t, 1.86, 10.72, t > 9.5 ? 1.14 : 1.07) : pulse(t, 2.14, 10.35, 0.74),
      lift = pulse(t, 3.08, 9.54, 1.16);
    const reach = pulse(t, 3.32, 9.42, 0.94);
    const open = pulse(t, 4.7, 8.1, 0.62);
    const sip = pulse(t, 5.27, 7.58, 0.88);
    const angle = 1.42 * sip + 0.42 * pulse(t, 6.15, 6.7, 0.23);
    // Off the shelf the hand comes round the bottle to line up with the forearm (12/22).
    if (wrap) {
      swivel.setFromAxisAngle(y0, -0.35 + (pull ? 0.95 * lift : 0));
      bottle.position.set(-5.27, 1.2, -6.65).applyQuaternion(swivel);
      rest.set(19 + FRIDGE_STAND.x, 107.5, -37.2 + FRIDGE_STAND.z).sub(bottle.position);
      rightGrip.copy(rightBase).premultiply(swivel);
    }
    arms.turn(head, tilt.setFromAxisAngle(v.copy(x).applyQuaternion(root.quaternion), 0.26 * sip * weight));
    tilt.setFromAxisAngle(x, angle);
    twist.setFromAxisAngle(y, 0.94 - 0.76 * pulse(t, 4.26, 8.54, 0.44));
    root.worldToLocal(head.localToWorld(lip.set(0, -0.0257, 0.254)));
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
    if (pull) pull.aim(t, hands[1]);
    const handPick = pull ? pull.handPickAt(t, pick) : pick;
    for (const [i, n] of [v.x, -v.z, v.y].entries()) {
      const h = hands[1][i], u = 1 - handPick;
      // With the door open the hand draws back beside him first, then goes in
      // past the door's free edge, instead of cutting through the panel.
      hands[1][i] = pull ? u ** 3 * h + 3 * u * handPick * (u * CLEAR[i] + handPick * ENTER[i]) + handPick ** 3 * n : h + (n - h) * pick;
    }
    if (wrap && !pull) hands[1][0] += 4.6 * Math.sin(Math.PI * pick);
    // Lift the released cap clear of the neck, then hold it low and close.
    // The cap hand may sit anywhere round the cap: turn it in line with the
    // forearm, about the cap, without turning the cap itself.
    const capTurn = wrap ? -.28 + .58 * pulse(t, 4.1, 8.7, .59) : 0;
    offset.set(8, -3, 1.8).multiplyScalar(1.004).applyQuaternion(twist).applyAxisAngle(y, capTurn);
    v.set(
      3.4 - 11 * smooth(open),
      127.25 + 6 * Math.sin(Math.PI * open) - 18 * open,
      -30 + 6 * open - 7 * Math.sin(Math.PI * reach),
    ).sub(offset);
    down = pulse(t, 4.95, 7.95, 0.95);
    const holding = reach * (1 - down);
    hands[0][0] -= 1.5 * (1 - holding);
    for (const [i, n] of [v.x, -v.z, v.y].entries()) hands[0][i] += (n - hands[0][i]) * holding;
    capPalm = arms.sides.L.palm;
    frame.hands[0].copy(root.quaternion).multiply(tilt.clone().setFromAxisAngle(y, capTurn)).multiply(twist).multiply(leftGrip);
    frame.hands[1].copy(root.quaternion).multiply(tilt).multiply(rightGrip);
    if (pull) pull.pose(t, frame, pick, hands[1]);
    frame.brace = holding;
    // Swivel the cap arm's elbow until the forearm meets the hand, and keep
    // the bottle arm's elbow in beside him.
    frame.relaxL = 0.3 * holding;
    frame.outR = -0.3 * pick;
    frame.pick = pick;
    frame.close = pull ? pulse(t, 2.55, 10.03, 0.33) : pulse(t, 2.25, 10.25, 0.52);
    frame.hold = pulse(t, 2.88, 9.78, 0.19);
    frame.cap = pulse(t, 4.26, 8.54, 0.22);
    frame.capGrip = pulse(t, 4.08, 8.72, 0.4);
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
    if (down > 0 && capPalm) {
      const k = smooth(down * 3) * frame.cap, scale = root.getWorldScale(v).x;
      capPalm.getWorldPosition(palmAt).add(v.copy(capInHand).multiplyScalar(scale).applyQuaternion(capPalm.getWorldQuaternion(palmQ)));
      cap.position.lerp(base.worldToLocal(palmAt), k);
      cap.quaternion.slerp(base.getWorldQuaternion(baseQ).invert().multiply(palmQ).multiply(capTurnInHand), k);
    }
  }
  update.prepare = prepare;
  return update;
}
