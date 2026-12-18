export function sampleSpan(from, to, visit) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const distance = Math.hypot(dx, dy, dz);
  const steps = Math.max(1, Math.ceil(distance / 10));
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    visit([from[0] + dx * t, from[1] + dy * t, from[2] + dz * t], t);
  }
}

export function crosses(a, b, box) {
  let enter = 0;
  let exit = 1;
  for (let axis = 0; axis < 3; axis += 1) {
    const delta = b[axis] - a[axis];
    if (delta === 0) {
      if (a[axis] <= box.lo[axis] || a[axis] >= box.hi[axis]) return false;
      continue;
    }
    let near = (box.lo[axis] - a[axis]) / delta;
    let far = (box.hi[axis] - a[axis]) / delta;
    if (near > far) [near, far] = [far, near];
    enter = Math.max(enter, near);
    exit = Math.min(exit, far);
    if (enter >= exit) return false;
  }
  return enter < exit && exit > 0 && enter < 1;
}
