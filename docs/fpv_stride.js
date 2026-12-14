/** Convert actual planar travel into alternating, distance-spaced footfalls. */
export function createStride({ stride = 48 } = {}) {
  let distance = 0;
  let side = 'left';

  function reset() { distance = 0; side = 'left'; }

  function advance({ x, y, fromX, fromY, yaw }) {
    const dx = x - fromX, dy = y - fromY;
    const length = Math.hypot(dx, dy);
    if (!(length > 0) || !Number.isFinite(length)) return [];
    const steps = [];
    let travelled = 0;
    while (distance + length - travelled >= stride) {
      const segment = stride - distance;
      travelled += segment;
      steps.push({x:fromX + dx * travelled / length, y:fromY + dy * travelled / length, yaw, side});
      side = side === 'left' ? 'right' : 'left';
      distance = 0;
    }
    distance += length - travelled;
    return steps;
  }

  return { advance, reset };
}
