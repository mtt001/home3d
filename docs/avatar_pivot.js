// Pivot steps for a standing owner. Units are radians, centimetres and seconds.
// Turning the camera, navigating and posing the avatar have separate clocks.
// Keep the camera responsive even while the person is transferring weight.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function createHipTurn() {
  let speed = 0;
  return (delta, dt, onFeet) => {
    if (!onFeet || dt <= 0) {
      speed = 0;
      return delta * (1 - Math.exp(-dt * 9));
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
