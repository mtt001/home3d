// 看窗外 alone (window_lean.js loads this after the first picture): he stands a little back from the sill,
// hips a little down and back gently bent, both forearms on it, neck long, head up and level, eyes on the
// street with a slow look either way now and then. The camera has one view of it, from outside.
export const SILL = {
  inset: 55, gaze: {pitchDeg: -19, yawDeg: 27},
  // From outside: his face, the open sash, and the room with the dogs behind him.
  camera: {along: 252, inset: -118, height: 196, target: {along: 144, inset: 22, height: 100}},
  // How far the hips come down, the bends (radians), and elbows / wrists either side of him (cm).
  drop: .2, abdomen: .3, torso: .24, neck: .22, elbow: 21, wrist: 7
};
const VIEWED = ['lean', 'look', 'unlean', 'reachBack', 'slideBack', 'releaseBack', 'curtainBack'];
const clamp01 = t => Math.max(0, Math.min(1, t));
const ramp = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
// Seconds after leaning → where he looks (share of yawDeg, + to his right): slow turns, long rests.
const GLANCE = [[0, 0], [4, 0], [6.4, 1], [9.5, 1], [13, -.9], [16.5, -.9], [18.8, 0], [23, 0]];
export function glanceAt(t) {
  t %= GLANCE.at(-1)[0];
  let i = 1; while (GLANCE[i][0] < t) i++;
  const [a, from] = GLANCE[i - 1], [b, to] = GLANCE[i];
  return from + (to - from) * ramp((t - a) / (b - a));
}

/**
 * The pose on the rig (owner_play.js calls pose(rig, lean) instead of the plain lean-out).
 * rig: {arms, parts, neck, pitch, crouch, handFrame, right, forward, up}.
 */
function createPose(T) {
  const at = new T.Vector3(), elbow = new T.Vector3(), wrist = new T.Vector3(), from = new T.Vector3(),
    have = new T.Vector3(), want = new T.Vector3(), shoulder = new T.Vector3(), elbowGoal = new T.Vector3(),
    wristGoal = new T.Vector3(), fingers = new T.Vector3(), down = new T.Vector3(0, -1, 0),
    palm = new T.Quaternion(), turn = new T.Quaternion(), now = new T.Quaternion();
  function point(arms, bone, end, goal) {
    bone.getWorldPosition(from); want.copy(goal).sub(from).normalize();
    end.getWorldPosition(have).sub(from).normalize();
    arms.turn(bone, turn.setFromUnitVectors(have, want));
  }
  return {weight: 0, t: 0, at,
    pose(rig, k) {
      const {arms, parts, right, forward, up} = rig;
      rig.crouch(SILL.drop * k, 0, false);
      rig.pitch(parts.abdomen, -SILL.abdomen * k);
      rig.pitch(parts.torso, -SILL.torso * k + .014 * k * Math.sin(this.t * 1.45));   // a breath
      rig.pitch(rig.neck, SILL.neck * k);
      // `k` takes each hand from where the clip has it up, over the sill and down on to it, and back.
      for (const side of ['L', 'R']) {
        const limb = arms.sides[side], sign = limb.sign, r = side === 'R';
        limb.arm.getWorldPosition(shoulder); limb.fore.getWorldPosition(elbow); limb.palm.getWorldPosition(wrist);
        const upper = shoulder.distanceTo(elbow), lower = elbow.distanceTo(wrist);
        // Where they rest: the forward place makes up what height and width leave of each bone.
        // The right wrist lies just over the left one.
        let x = sign * SILL.elbow + elbowGoal.copy(at).sub(shoulder).dot(right), h = at.y + 4.8 - shoulder.y;
        elbowGoal.copy(shoulder).addScaledVector(right, x).addScaledVector(up, h)
          .addScaledVector(forward, Math.sqrt(Math.max(0, upper * upper - x * x - h * h)));
        x = sign * (SILL.wrist - SILL.elbow); h = r ? 3.4 : -.6;
        wristGoal.copy(elbowGoal).addScaledVector(right, x).addScaledVector(up, h)
          .addScaledVector(forward, Math.sqrt(Math.max(0, lower * lower - x * x - h * h)));
        // Height first, the way forward after it, with a lift over the edge; the elbow goes round outside.
        wristGoal.sub(wrist); const lift = wristGoal.y * ramp(k / .55) + 11 * Math.sin(Math.PI * k);
        wristGoal.y = 0; wrist.addScaledVector(wristGoal, ramp((k - .3) / .7)).addScaledVector(up, lift);
        elbow.lerp(elbowGoal, k).addScaledVector(right, sign * 30 * Math.sin(Math.PI * k));
        // Elbow on the circle both bones allow, on the side the eased elbow lies.
        want.copy(wrist).sub(shoulder);
        const d = Math.max(1, Math.min(upper + lower - .01, want.length())); want.normalize();
        wrist.copy(shoulder).addScaledVector(want, d);
        const along = (upper * upper - lower * lower + d * d) / (2 * d);
        from.copy(shoulder).addScaledVector(want, along); elbow.sub(from);
        elbow.addScaledVector(want, -elbow.dot(want)).setLength(Math.sqrt(Math.max(0, upper * upper - along * along))).add(from);
        point(arms, limb.arm, limb.fore, elbow); point(arms, limb.fore, limb.palm, wrist);
        fingers.copy(forward).multiplyScalar(.55).addScaledVector(right, -sign * .83); fingers.y = r ? -.2 : -.1;
        rig.handFrame(palm, fingers.normalize(), down);
        arms.turn(limb.palm, turn.copy(limb.palm.getWorldQuaternion(now)).invert().premultiply(palm), ramp(k));
        arms.grip(side, .25 * k);
      }
    }
  };
}

/** g: windowGeometry. world(along, inset, height, out) → three position. */
export function createSill({T, g, world, cx, cy, brain}) {
  const pose = createPose(T), gaze = new T.Vector3(), street = {x: 0, y: 0}, c = SILL.camera;
  const shot = {eye: world(c.along, c.inset, c.height, new T.Vector3()),
    aim: world(c.target.along, c.target.inset, c.target.height, new T.Vector3())};
  const seats = new Map(), seated = new Set();
  return {shot, viewed: phase => VIEWED.includes(phase),
    /** s: the window sequence's snapshot (the stand point is moved in it); gesture: what the rig is told. */
    tick(dt, s, gesture, {alone, closing, slideTo, plan}) {
      gesture.sill = gesture.gazeTarget = gesture.look = undefined;
      if (!alone) { pose.t = 0; return; }
      if (['lean', 'look', 'unlean'].includes(s.phase)) s.inset = slideTo.inset + (SILL.inset - slideTo.inset) * s.lean;
      if (!(s.lean > 0)) { pose.t = 0; return; }
      pose.t += dt; pose.weight = s.lean; gesture.sill = pose;
      world(s.along, 0, g.sillTop, pose.at);
      if (closing) return;
      const yaw = g.yawIn + glanceAt(pose.t) * SILL.gaze.yawDeg * Math.PI / 180;
      const far = 1000, down = -Math.tan(SILL.gaze.pitchDeg * Math.PI / 180), p = plan(s.along, s.inset);
      street.x = p.x + Math.sin(yaw) * far; street.y = p.y - Math.cos(yaw) * far;
      gesture.gazeTarget = gaze.set(street.x - cx, 135 - far * down, street.y - cy);
      gesture.look = street;   // no dog is near enough there to turn his neck
    },
    // The dogs come and sit by him.
    send(list, plan) {
      const b = brain(); if (!b) return false;
      seats.clear();
      for (const seat of list) {
        // Dogs path round the furniture as it stands; sit at the nearest point they can reach.
        const at = b.playPoint?.(plan(seat.along, seat.inset)) || plan(seat.along, seat.inset);
        const token = {};
        if (b.playMove?.(seat.id, at, 90, token)) seats.set(seat.id, {...at, token});
      }
      return true;
    },
    hold(owner) {
      const b = brain(); if (!b) return;
      for (const [id, at] of seats) {
        const p = b.poses?.find(p => p.id === id);
        if (p && !seated.has(id) && b.ownsMove(at.token) && Math.hypot(p.x - at.x, p.y - at.y) < 25) {
          seated.add(id);
          b.playHold?.(id, Math.atan2(owner.y - p.y, owner.x - p.x), 'sit', false, at.token);
        }
      }
    },
    // Only what this visit asked of them: ending everything dropped the dog he had just been asked to pick up.
    release() { for (const at of seats.values()) brain()?.playEnd?.(at.token); seats.clear(); seated.clear(); }
  };
}
