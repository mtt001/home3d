import { eatenFraction, refill, serving } from './life_portions.js';

const options = new URLSearchParams(globalThis.location?.search);
const keepStock = options.get('lifeStock') !== 'off';
const carry = options.get('lifeRefill') !== 'off';
const enabled = options.get('lifeDining') !== 'off';

// The director runs just before the dog brain. Consume only the increment
// for this tick, so a late arrival cannot erase earlier, missed bites.
export function updateDining(pose, dogs) {
  if (!enabled || pose.id !== 'feed' || !pose.end || !Number.isFinite(pose.yaw)) return;
  // Carried from the counter: each dish empties over twelve seconds of its own dog's eating.
  if (pose.fromKitchen) {
    const meal = pose.dining ??= { time: pose.t, eaten: [0, 0] };
    const s = Math.sin(pose.yaw), c = Math.cos(pose.yaw);
    for (let j = 0; j < 2; j++) {
      const dog = dogs.find(d => d.id === (j ? '狗-2' : '狗-1'));
      const side = j ? 14 : -13;
      if (pose.t > 11.1 && dog?.state === 'eat' && !dog.speed &&
          Math.hypot(dog.x - pose.end.x - 38 * s - side * c, dog.y - pose.end.y + 38 * c - side * s) < 32)
        meal.eaten[j] = Math.min(1, meal.eaten[j] + (pose.t - meal.time) / 12);
    }
    meal.time = pose.t;
    return;
  }
  const cycle = Math.floor(pose.t / 14), t = pose.t % 14;
  let meal = pose.dining;
  if (!meal || cycle !== meal.cycle || t < meal.time) {
    const consecutive = meal?.cycle === cycle - 1 && meal.time >= 11;
    const pair = consecutive && meal.eaten.every(n => n > 0.99);
    const remaining = carry && consecutive ? meal.eaten.map(n => 1 - n) : null;
    const previous = meal;
    meal = pose.dining = { cycle, time: 0, eaten: [0, 0], pair, remaining };
    if (keepStock && carry) {
      // At the cut the previous pours have finished. Leave the jar alone
      // when its contents can cover the next two actual portions.
      const left = consecutive ? previous.loaded - refill(previous, 0) - refill(previous, 1) : 0;
      meal.reloaded = !consecutive || left < refill(meal, 0) + refill(meal, 1);
      meal.loaded = meal.reloaded ? 2 * serving : left;
    }
  }
  // Positions are in plan centimetres. The 4C seated body centres are
  // about 21 cm from the bowls. Reject other play targets across the aisle.
  const s = Math.sin(pose.yaw), c = Math.cos(pose.yaw);
  for (let j = 0; j < 2; j++) {
    const dog = dogs.find(d => d.id === (j ? '狗-2' : '狗-1'));
    const side = j ? 14 : -13;
    const x = pose.end.x + 38 * s + side * c, y = pose.end.y - 38 * c + side * s;
    const present = dog?.playArrived && !dog.airborne && !dog.speed && Math.hypot(dog.x - x, dog.y - y) < 32;
    if (!present) meal.pair = false;
    if (present && dog.state === 'eat')
      meal.eaten[j] = Math.min(1, meal.eaten[j] + (eatenFraction(t, j) - eatenFraction(meal.time, j)));
  }
  meal.time = t;
}
