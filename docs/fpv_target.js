// Resolve only the first visible center-ray surface to a seat or door.
const distanceToSegment = (x, y, x0, y0, x1, y1) => {
  const dx = x1 - x0, dy = y1 - y0;
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
};

function doorDistance(opening, x, y) {
  const dx = opening.x1 - opening.x0, dy = opening.y1 - opening.y0;
  const length = Math.hypot(dx, dy);
  if (!length) return Infinity;
  const ux = dx / length, uy = dy / length, nx = -uy, ny = ux;
  const hingeEnd = opening.hinge === 'end';
  const hx = hingeEnd ? opening.x1 : opening.x0, hy = hingeEnd ? opening.y1 : opening.y0;
  const direction = hingeEnd ? -1 : 1;
  const angle = opening.style === 'entry' ? 0 : (opening.openAngle ?? 70) * Math.PI / 180;
  const ex = direction * ux * Math.cos(angle) + (opening.side || 1) * nx * Math.sin(angle);
  const ey = direction * uy * Math.cos(angle) + (opening.side || 1) * ny * Math.sin(angle);
  const leafLength = Math.max(0, length - 4);
  return distanceToSegment(x, y, hx, hy, hx + ex * leafLength, hy + ey * leafLength);
}

export function resolveReticleTarget({hits, furnitureById, openings = [], isSeatFurniture, isIgnored = () => false, originX = 0, originY = 0}) {
  for (const hit of hits || []) {
    const object = hit.object;
    let hidden = false, id = null;
    for (let parent = object; parent; parent = parent.parent) {
      if (!parent.visible || parent.isSprite) hidden = true;
      id ||= parent.userData?.id;
    }
    if (hidden || isIgnored(object)) continue;

    const furniture = id && furnitureById?.get(id);
    if (isSeatFurniture?.(furniture)) return furniture.name || '座位';

    const {x, z} = hit.point || {};
    if (Number.isFinite(x) && Number.isFinite(z)) {
      const planX = x + originX, planY = z + originY;
      const opening = openings.find(item => item.type === 'door' && item.name &&
        Number.isFinite(item.x0) && Number.isFinite(item.y0) && Number.isFinite(item.x1) && Number.isFinite(item.y1) &&
        doorDistance(item, planX, planY) <= 12);
      if (opening) return opening.name;
    }
    // This first visible surface blocks targets behind it, including walls and other furniture.
    return '';
  }
  return '';
}
