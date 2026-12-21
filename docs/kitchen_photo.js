// Kitchen placement checked against the owner's photos (2026-12-21: photos 1, 4, 19, 20, 27 and four
// new kitchen shots). The counter runs from the west wall (stove end beside the back door); the fridge
// stands right after its east end with its back to the party wall and its doors facing north into the
// aisle; the coffee cabinet front sits just past the fridge's east side. The model.json defaults faced
// the fridge west into the counter end and left a 36 cm gap at the west wall.
// model.json stays byte-identical (4C guard), so only untouched defaults move; edited layouts stay.
export const KITCHEN_PHOTO = {
  shift: -36,
  from: {
    '廚房-5': [130.5, 653, 0], '廚房-6': [188, 653, 0], '廚房-7': [248, 653, 0], '廚房-8': [314, 653, 0],
    '廚房-9': [369, 653, 0], '廚房-10': [324, 665.5, 0], '廚房-11': [170, 665.5, 0],
    '廚房-14': [435.5, 647, Math.PI / 2],
  },
  fridge: { x: 383, y: 648, w: 60, d: 70, angle: 0 },
};

// Moves untouched kitchen defaults in place; returns the same array.
export function applyKitchenPhoto(items) {
  for (const item of items) {
    const at = KITCHEN_PHOTO.from[item.id];
    if (!at || Math.abs(item.x - at[0]) > 0.01 || Math.abs(item.y - at[1]) > 0.01 ||
        Math.abs(Math.abs(item.angle || 0) - at[2]) > 0.01) continue;
    Object.assign(item, item.id === '廚房-14' ? KITCHEN_PHOTO.fridge : { x: item.x + KITCHEN_PHOTO.shift });
  }
  return items;
}
