export const DRAG_THRESHOLD = 6;

export function crossedDragThreshold(start, current, threshold = DRAG_THRESHOLD) {
  return Math.hypot(current.x - start.x, current.y - start.y) > threshold;
}

// Camera forward projected onto the XZ floor; right is its horizontal perpendicular.
export function nudgePosition(position, direction, step) {
  const length = Math.hypot(direction.x, direction.z);
  if (!length) return {...position};
  const fx = direction.x / length, fz = direction.z / length;
  const vectors = {forward:[fx,fz], back:[-fx,-fz], left:[fz,-fx], right:[-fz,fx]};
  const [dx,dz] = vectors[direction.key] || [0,0];
  return {x:Math.round((position.x + dx*step)*10)/10, y:Math.round((position.y + dz*step)*10)/10};
}
