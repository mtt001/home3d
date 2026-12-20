// The 42 visible surface cells are reused as earlier grains are buried.
// Evaluate by release ordinal, not frame history, so seeking also works.
import { smooth } from './life_story.js';
import { bitePortions, flight, interval, pourDuration } from './life_portions.js';

export const landings = new URLSearchParams(globalThis.location?.search).get('lifeLandings') !== 'off';
const cells = 42;
const perBite = cells / 3;
const last = Math.floor(pourDuration / interval);
const ring = Array.from({ length: cells }, (_, i) => ({
  x: Math.cos(i * 2.4),
  z: Math.sin(i * 2.4),
  radius: Math.sqrt((i + 0.5) / cells),
}));

export function growPile(meal, elapsed, fill) {
  // Start at the floor of the bowl, then meet the existing full serving.
  const spread = bitePortions && elapsed > flight + pourDuration
    ? (0.4 + 0.6 * fill) * smooth(3 * fill)
    : landings ? smooth((elapsed - flight) / 0.64) : 1;
  const width = 0.8 * Math.sqrt(spread) + 0.17 * fill;
  meal.position.y = 7 + 1.4 * spread + 5.55 * fill;
  meal.scale.set(width, 0.14 * spread + 0.17 * fill, width);
}

function surface(meal, radius) {
  const u = Math.min(1, radius / Math.max(0.001, 8.6 * meal.scale.x));
  return meal.position.y + 8.6 * meal.scale.y * Math.sqrt(1 - u * u);
}

// Ballistic arc in centimetres, with g / 2 = 490.5 cm/s².
function hop(t, duration) {
  return t > 0 && t < duration ? 490.5 * t * (duration - t) : 0;
}

// Share the last point of the falling arc with the first point of the bounce.
export function grainPath(pellet, meal, ordinal, age, start, size) {
  // Step across rings instead of packing the first few arrivals at the centre.
  const cell = ring[(ordinal * 11) % cells];
  const radius = cell.radius * 3.25;
  const x = meal.parent.position.x, z = meal.parent.position.z;
  if (age < 0) {
    const u = 1 + age / flight;
    const end = surface(meal, radius) + 0.76;
    pellet(start.x + (x + radius * cell.x - start.x) * u,
      start.y + (end - start.y) * u * u,
      start.z + (z + radius * cell.z - start.z) * u, 1.03);
    return;
  }
  const duration = 0.11 + 0.04 * cell.radius;
  const bounce = hop(age, duration) + hop(age - duration, duration * 0.43);
  const roll = smooth(age / (duration * 1.8));
  const resting = 7.7 * meal.scale.x * cell.radius;
  const r = age >= 0.64 ? resting : radius + Math.max(0, resting - radius) * roll;
  const cover = ordinal + cells <= last ? smooth((cells * interval - age) / 0.17) : 1;
  const y = surface(meal, r) + bounce + 0.76 * (1 - roll * smooth((meal.position.y - 7) / 1.4));
  pellet(x + r * cell.x, y, z + r * cell.z, (1.03 - 0.05 * roll) * size * cover);
}

export function settledGrains(pellet, meal, elapsed, fill) {
  const time = elapsed - flight;
  const newest = Math.min(last, Math.floor(time / interval + 1e-9));
  const eating = bitePortions && time > pourDuration && fill < 1;
  const size = time < pourDuration ? 1 : smooth(fill * 8);
  for (let i = 0; i < cells; i++) {
    if (i > newest) {
      pellet(0, 0, 0, 0);
      continue;
    }
    const ordinal = i + cells * Math.floor((newest - i) / cells);
    // Stagger disappearance within each third, leaving whole grains between bites.
    const portion = eating
      ? smooth(2 * (fill * 3 - Math.floor(i / perBite)) - (i % perBite) / perBite)
      : size;
    grainPath(pellet, meal, ordinal, Math.max(0, time - ordinal * interval), null, portion);
  }
}
