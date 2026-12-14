// Proximity driven interior door animation. Coordinates use plan cm units.
export function createWalkDoors(registrations) {
  const states = registrations.map(item => ({...item, original:item.initial || 0, amount:item.initial || 0}));
  const smooth = (a, b, dt) => a + (b-a) * (1-Math.exp(-Math.max(0,dt)*5));
  function update(point, dt) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    for (const door of states) {
      const near = Math.hypot(point.x-door.x, point.y-door.y) < (door.radius || 125);
      door.amount = smooth(door.amount, near ? 1 : 0, dt);
      door.apply(door.amount);
    }
  }
  function reset() { for (const door of states) { door.amount=door.original; door.apply(door.original); } }
  return {update, reset};
}
