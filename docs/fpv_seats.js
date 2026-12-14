// Seat pose helpers for furniture stored in plan centimetres.
const SEAT_TYPES = /sofa|couch|armchair|woodchair|chair|daybed|futon|mattress|bed|沙發|木椅|扶手椅|椅|床/i;
export function isSeatFurniture(item) {
  return !!item && item.visible !== false && item.hidden !== true &&
    (SEAT_TYPES.test(`${item.category || ''} ${item.name || ''}`) || /chair|sofa|seat|daybed/i.test(item.category || '')) &&
    Number.isFinite(item.x) && Number.isFinite(item.y) && item.w > 0 && item.d > 0;
}
export function seatPose(item, originX = 0, originY = 0) {
  const a = Number(item.angle) || 0;
  // Sit just in front of the furniture's local -Z face, facing its center.
  const localZ = -(item.d / 2 + 30);
  const x = item.x + Math.sin(a) * localZ, y = item.y + Math.cos(a) * localZ;
  return { x, y, yaw: Math.atan2(item.x - x, y - item.y), height: (Number(item.elev) || 0) + Math.min(48, Math.max(30, (Number(item.h) || 60) * .62)),
    seatOffset: (Number(item.elev) || 0) + Math.min(48, Math.max(30, (Number(item.h) || 60) * .62)) - 40,
    worldX:x-originX, worldZ:y-originY };
}
