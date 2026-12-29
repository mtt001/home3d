import { phoneSupport } from './standing_work.js';
// A quiet stance while the scene owns the hands. Keep both soles planted.
export function dailyStance(id, weight, moving, t = 0) {
  if (moving || !['phone','drink','bed'].includes(id)) return null;
  return { k: .65 * Math.max(0, Math.min(1, weight)), side: id === 'phone' ? phoneSupport(t) : 1,
    turnL: 0, turnR: 0, liftL: 0, liftR: 0 };
}

// Wrist in the owner's frame, cm right, forward, height.
export function freeHandRest(side) {
  return [side === 'L' ? -17 : 19, 4, 85];
}
