/** Centimetres per two footfalls. At 120 cm/s the two steps take 1 s.
 * Split a speed change between cadence and step length. The bounds
 * keep shuffling starts and fast playback within the rig's leg reach. */
export function walkingCycle(speed) {
  return Math.min(144, Math.max(48, Math.sqrt(120 * Math.max(0, speed))));
}

/** Convert actual planar travel into alternating, distance-spaced footfalls. */
export function createStride({ stride = 48 } = {}) {
  let fraction = 0, speed = 0;
  let side = 'left';

  function reset() { fraction = speed = 0; side = 'left'; }

  function advance({ x, y, fromX, fromY, yaw, dt }) {
    const dx = x - fromX, dy = y - fromY;
    const length = Math.hypot(dx, dy);
    if (!(length > 0) || !Number.isFinite(length)) return [];
    if (length > stride * 2) { reset(); return []; }
    let step = stride;
    if (dt > 0 && Number.isFinite(dt)) {
      speed += (length / dt - speed) * (speed > 0 ? 1 - Math.exp(-10 * dt) : 1);
      step = walkingCycle(speed) / 2;
    }
    // Preserve fractional progress across tempo changes. Shortening a
    // stride must never emit a footprint behind the previous frame.
    let distance = fraction * step;
    const steps = [];
    let travelled = 0;
    while (distance + length - travelled >= step) {
      const segment = step - distance;
      travelled += segment;
      const centerX = fromX + dx * travelled / length, centerY = fromY + dy * travelled / length;
      const offset = side === 'right' ? 8 : -8;
      steps.push({x:centerX + Math.cos(yaw) * offset, y:centerY + Math.sin(yaw) * offset, yaw, side});
      side = side === 'left' ? 'right' : 'left';
      distance = 0;
    }
    fraction = (distance + length - travelled) / step;
    return steps;
  }

  return { advance, reset, get phase() { return fraction; } };
}
