// Pivot steps for a standing owner. Units are radians, centimetres and seconds.
// Turning the camera, navigating and posing the avatar have separate clocks.
// Keep the camera responsive even while the person is transferring weight.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// At normal speed take a little over a second for a half turn, with a soft start and stop.
export const TURN_SPEED = 2.38; // rad/s, also for facing a pet or toy
const TURN_GRIP = 17; // rad/s², about 140 ms to reach full speed

export function createHipTurn() {
  let speed = 0;
  return (delta, dt, onFeet, rate = 1, automatic = false, natural = false) => {
    if (dt <= 0) { speed = 0; return 0; }
    if (!onFeet) {
      const want = clamp(delta * 10, -TURN_SPEED, TURN_SPEED) * rate;
      speed += clamp(want - speed, -TURN_GRIP * rate * dt, TURN_GRIP * rate * dt);
      // Never swing past where he is going.
      if (speed * delta > 0 && Math.abs(speed * dt) > Math.abs(delta)) { speed = 0; return delta; }
      return speed * dt;
    }
    // Let the head anticipate a sharp turn. Brake before changing direction.
    // Settle the last ten degrees before reaching for a fixed prop.
    // An exponential tail at the walking rate can still drag a cup or
    // tray sideways after the feet have stopped. Keep angular velocity
    // continuous, including when the owner reverses direction.
    const settle = 1 - clamp(Math.abs(delta) / .175, 0, 1);
    const aim = 1 - Math.exp(-dt * (9 + 13 * settle * settle));
    // Direct control needs a planted reversal before the first stride
    // (0.85 s). Autonomous turns have time for a slower transfer.
    // A planted turn includes the pelvis's own rotation. Leave room for it
    // under the 150 degree/s limit seen on the drawn hips.
    const cap = automatic ? TURN_SPEED : natural ? 2.15 : 3.7;
    const requested = clamp(delta * aim / dt, -cap, cap);
    const limit = (automatic ? TURN_GRIP : 40) * dt;
    speed += clamp(requested - speed, -limit, limit);
    return speed * dt;
  };
}

// The neck's own pace: however a pose, a glance or a scene change asks for it, the head
// turns against the chest no faster than a person's. What is seen is limited too: while the
// body is turning the neck only gets what is left of the head's speed in the room (it is free
// to turn against the body), and that speed builds up over a few frames.
const NECK_SPEED = 4.2, NECK_GRIP = 40, HEAD_SPEED = 5.2, HEAD_GRIP = 36;

export function createNeckEase(THREE, head, chest) {
  if (!head?.parent || !chest) return null;
  const clip = new THREE.Quaternion(), shown = new THREE.Quaternion(), want = new THREE.Quaternion();
  const chestWorld = new THREE.Quaternion(), parentWorld = new THREE.Quaternion();
  const last = new THREE.Quaternion(), next = new THREE.Quaternion(), rel = new THREE.Quaternion(), world = new THREE.Quaternion();
  let speed = 0, seen = 0, tracked = false, changed = false;
  // How far the head would move in the room with the neck a share `f` of the way to `next`.
  const moved = f => last.angleTo(world.copy(chestWorld).multiply(rel.copy(shown).slerp(next, f)));
  return {
    restore() { if (changed) { head.quaternion.copy(clip); changed = false; } },
    apply(dt, cut, rate = 1) {
      head.updateWorldMatrix(true, false);
      chest.getWorldQuaternion(chestWorld);
      head.getWorldQuaternion(want).premultiply(parentWorld.copy(chestWorld).invert());
      if (!tracked || cut || !(dt > 0)) {
        shown.copy(want); last.copy(chestWorld).multiply(want); tracked = true; speed = seen = 0; return;
      }
      const angle = shown.angleTo(want);
      speed = Math.min(NECK_SPEED * rate, speed + NECK_GRIP * rate * dt, Math.sqrt(2 * NECK_GRIP * rate * angle));
      next.copy(shown).rotateTowards(want, speed * dt);
      // The chest alone may already use up the budget; the neck must then not add to it.
      const budget = Math.max(moved(0), Math.min(HEAD_SPEED * rate, seen + HEAD_GRIP * rate * dt) * dt);
      let share = 1;
      if (moved(1) > budget) {
        let low = 0, high = 1;
        for (let i = 0; i < 12; i++) { const mid = (low + high) / 2; if (moved(mid) > budget) high = mid; else low = mid; }
        share = low;
      }
      shown.slerp(next, share);
      world.copy(chestWorld).multiply(shown);
      seen = last.angleTo(world) / dt;
      last.copy(world);
      if (shown.angleTo(want) < 1e-4) return;
      clip.copy(head.quaternion); changed = true;
      head.parent.getWorldQuaternion(parentWorld);
      head.quaternion.copy(parentWorld.invert().multiply(world));
      head.updateWorldMatrix(false, true);
    },
  };
}

// The outer shoe carries the weight while the inner one opens the turn.
// Pick up the second shoe after touchdown, with no sliding under the body.
export function createPivotSteps(THREE, legs) {
  const up = new THREE.Vector3(0, 1, 0);
  const centre = new THREE.Vector3(), goal = new THREE.Vector3();
  let last = 0, facing = 0, rate = 0, inside = 0, active = false, opening = false;
  const needsStep = l => Math.abs(facing - l.plantYaw) > .23;
  const duration = () => clamp(.82 / Math.max(.1, Math.abs(rate)), .16, .26);

  function update(root, dt, eligible, reset) {
    facing = root.rotation.y;
    rate = !reset && dt > 0 ? clamp((facing - last) / dt, -6, 6) : 0;
    last = facing;
    active = eligible && Math.abs(rate) > .3;
    inside = rate < 0 ? 1 : 0;
    opening = active && needsStep(legs[inside]);
    centre.setFromMatrixPosition(root.matrixWorld);
  }

  function start(l, airborne) {
    l.pivot = active && !airborne;
    l.stepRate = rate;
    l.stepTime = duration();
  }

  function swing(l, to, dt, trim = 0) {
    if (!l.pivot) return;
    l.stepTime = Math.min(l.stepTime, duration());
    l.swing = Math.min(1, l.swing + dt / l.stepTime);
    const u = clamp((l.swing - trim) / (1 - 2 * trim), 0, 1), s = u * u * (3 - 2 * u);
    // A second tap can reverse a turn mid-step. Ease the predicted landing
    // heading, then follow a circular arc around the pelvis rather than a
    // chord through the other shoe. Land slightly ahead of the current yaw.
    l.stepRate += (rate - l.stepRate) * (1 - Math.exp(-dt * 22));
    const lead = l.stepRate * (.065 + l.stepTime * (1 - l.swing));
    l.plantYaw = l.fromYaw + (facing + lead - l.fromYaw) * s;
    l.plant.copy(l.from).sub(centre).applyAxisAngle(up, l.plantYaw - l.fromYaw);
    goal.copy(to).sub(centre).applyAxisAngle(up, l.plantYaw - facing);
    l.plant.lerp(goal, s).add(centre);
    return s;
  }

  return { update, start, swing, wants: i => active && (!opening || i === inside) && needsStep(legs[i]) };
}
