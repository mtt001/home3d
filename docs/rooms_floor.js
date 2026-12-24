// Things that stand on the floor without a furniture record (rooms_photo.js draws them). Walkers and dogs
// go round them through `withRoomPieces`; model.json and saved layouts are untouched. Each one belongs to a
// real record nearby: hide or remove that record and the piece goes too. Plan cm.
const piece = (id, anchor, x, y, w, d, h) =>
  Object.freeze({id, anchor, name: '小物件', category: 'roomfixture', x, y, w, d, h, elev: 0, angle: 0, visible: true, solid: true});
export const FLOOR_ITEMS = Object.freeze([
  piece('room-corner', '客廳-5', 689, 19, 38, 30, 98),     // cabinet, stool, bowl and clip lamp left of the street window
  piece('room-fan', '狗食-1', 320, 505, 22, 20, 34),       // small floor fan by the fixed kitchen panel
  piece('room-stool', '浴廁-2', 249, 400, 26, 26, 47),     // low stool with folded cloth beside the bathroom door
  piece('room-trolley', '餐廳-5', 588, 662, 46, 34, 84),   // the second grey trolley, between stroller and desk
]);

const shown = f => f.visible !== false && !f.hidden;
export const standing = items => FLOOR_ITEMS.filter(p => (items || []).some(f => f.id === p.anchor && shown(f)));
export const withRoomPieces = items => [...items, ...standing(items)];
/** False once every piece of furniture is removed or hidden. */
export const furnished = items => (items || []).some(f => f.category !== 'dog' && shown(f));
