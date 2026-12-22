// Pivot steps for a standing owner. Units are radians, centimetres and seconds.
// Turning the camera, navigating and posing the avatar have separate clocks.
// Keep the camera responsive even while the person is transferring weight.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// Walking off, sitting down or changing task he turns at about 200 degrees a second at most,
// easing in and out. (The route and stick tests in tests/ need this much to set off in time.)
const TURN_SPEED = 3.5, TURN_GRIP = 36;

export function createHipTurn() {
  let speed = 0;
  return (delta, dt, onFeet, rate = 1) => {
    if (dt <= 0) { speed = 0; return 0; }
    if (!onFeet) {
      const want = clamp(delta * 16, -TURN_SPEED, TURN_SPEED) * rate;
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
    const requested = clamp(delta, -.48, .48) * aim / dt;
    const limit = 48 * dt;
    speed += clamp(requested - speed, -limit, limit);
    return speed * dt;
  };
}

// The neck's own pace: however a pose, a glance or a scene change asks for it, the head
// turns against the chest no faster than a person's. Small movements pass untouched.
const NECK_SPEED = 4.2, NECK_GRIP = 40;

export function createNeckEase(THREE, head, chest) {
  if (!head?.parent || !chest) return null;
  const clip = new THREE.Quaternion(), shown = new THREE.Quaternion(), want = new THREE.Quaternion();
  const chestWorld = new THREE.Quaternion(), parentWorld = new THREE.Quaternion();
  let speed = 0, tracked = false, changed = false;
  return {
    restore() { if (changed) { head.quaternion.copy(clip); changed = false; } },
    apply(dt, cut, rate = 1) {
      head.updateWorldMatrix(true, false);
      chest.getWorldQuaternion(chestWorld);
      head.getWorldQuaternion(want).premultiply(chestWorld.clone().invert());
      const angle = tracked && !cut && dt > 0 ? shown.angleTo(want) : 0;
      if (angle < 1e-4) { shown.copy(want); tracked = true; speed = 0; return; }
      speed = Math.min(NECK_SPEED * rate, speed + NECK_GRIP * rate * dt, Math.sqrt(2 * NECK_GRIP * rate * angle));
      if (speed * dt >= angle) { shown.copy(want); return; }
      shown.rotateTowards(want, speed * dt);
      clip.copy(head.quaternion); changed = true;
      head.parent.getWorldQuaternion(parentWorld);
      head.quaternion.copy(parentWorld.invert().multiply(chestWorld).multiply(shown));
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

  function swing(l, to, dt) {
    if (!l.pivot) return;
    l.stepTime = Math.min(l.stepTime, duration());
    l.swing = Math.min(1, l.swing + dt / l.stepTime);
    const s = l.swing * l.swing * (3 - 2 * l.swing);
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
