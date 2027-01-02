// Optional extended Taipei schedule. Keep the original public day API available.
import { coffeeTargets } from './kitchen_coffee.js';
export const extendedLife = new URLSearchParams(globalThis.location?.search).get('life') !== 'classic';
export const additions = [
  // Owner 12/24: up alone and quietly at 05:30; the dogs sleep until 06:00. `dawn` keeps the lamps
  // low, `alone` leaves the dogs where they are, `from` starts the 06:00 greeting already sitting up.
  [5.5, 'wake', '起床 Up quietly', {alone: true, dawn: true}],
  [5 + 32 / 60, 'brush', '晨間盥洗 Wash up', {dawn: true}],
  [5 + 36 / 60, 'facewash', '洗臉 Washing face', {dawn: true}],
  [5 + 40 / 60, 'coffee', '喝咖啡 Coffee time', {dawn: true}],
  [5 + 50 / 60, 'desk', '晨間閱讀 Morning reading', {dawn: true}],
  [6, 'wake', '早安 Wake up together', {from: 5}],
  [6.2, 'bed', '整理床鋪 Making the bed'],
  [6.25, 'brew', '手沖咖啡 Pour-over'],
  [6.5, 'coffee', '喝咖啡 Coffee time'],
  [21 + 41 / 60, 'facewash', '洗臉 Washing face'],
  [21.75, 'brush', '睡前刷牙 Brush teeth'],
  [7, 'fridge', '拿鮮奶 Milk from the fridge'],
  [10, 'laundry', '晾衣服 Hanging the wash'],
  [12, 'feed', '準備狗狗午餐 Fill the bowls'],
  [14, 'balcony', '後陽台澆花 Water the plants'],
  [15, 'pad', '看 iPad Browsing the iPad'],
  [15.3, 'tea', '泡茶 Making tea'],
  [15.5, 'juice', '打果汁 Making juice'],
  [16.5, 'takein', '收衣服 Folding the wash'],
  [18, 'feed', '狗狗晚餐 Dinner for two'],
  [19.5, 'wash', '清洗餐具 Wash the dishes'],
  [19.9, 'trash', '倒垃圾 Taking out the rubbish'],
];
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export function smooth(x) {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
}
// Where he stands for the fridge (12/22): further back from the door and a little to the handle
// side, so the door and its pull stay in front of him. The prop cabinet moves by the same amount
// in his own frame, so it stays on the real fridge. x: to his right, z: behind him (cm).
export const FRIDGE_STAND = {x: -6, z: -20};

export function pulse(t, start, end, ramp = 0.8) {
  return smooth((t - start) / ramp) * smooth((end - t) / ramp);
}
// Load the wrist before the flick. Food leaves the rim after the wrist
// accelerates, with an independent flight arc and a slower return to rest.
export function stir(seconds) {
  const t = seconds % 14;
  const u = (t + 0.45) % 2.5;
  const active = pulse(t, 6, 13.95, 0.65);
  const lift = active * pulse(u, 0.12, 1.16, 0.38);
  const tip = active * (pulse(u, 0.16, 0.86, 0.29) * 0.38 - pulse(u, 0.86, 1.48, 0.3) * 0.09);
  const flight = clamp01((u - 0.38) / 0.52);
  return { lift, tip, toss: active * 4 * flight * (1 - flight) };
}
export const rinseFlow = seconds => pulse(seconds % 14, 4, 13);
export function action(id, seconds) {
  const t = seconds % 14;
  return {
    door: pulse(t, 1, 11, 1.2),
    bottle: pulse(t, 3, 9.5, 1.75),
    drawer: pulse(t, 1, 5, 1),
    pour: pulse(t, 3, 6) + pulse(t, 8, 11),
    side: pulse(t, 6, 14, 2),
    rinse: rinseFlow(seconds),
    t,
  };
}
export const frames = {
  brush: [1.46, 145],
  wake: [0.62, 76],
  fridge: [-1.58, 119], // from his left; direct() has the details
  feed: [3.1, 32],
  balcony: [-1.12, 86],
  wash: [-1.25, 98],
  brew: [1.15, 112],
  bowls: [1.1, 104],
};

// Wrist coordinates in cm in the standing owner's frame (right, forward, up).
export function targets(id, time) {
  if(id==='juice')return [[-23,8,87],[23,8,87]];
  const coffee = coffeeTargets(id, time);
  if (coffee) return coffee;
  const { t, door, bottle, side, pour, drawer } = action(id, time);
  const wave = Math.sin(time * 3);
  const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  if (id === 'brush') {
    const scrub = pulse(t, 0.25, 13.75, 1.8);
    return [
      [-14, 26, 102],
      mix([15, 31, 98], [5 + 1.8 * Math.sin(t * 11), 25, 146 + Math.sin(t * 5)], scrub),
    ];
  }
  if (id === 'wake') {
    // A stretch, done well before morningGreeting takes each hand to a dog: they lie on the thighs in between.
    const stretch = pulse(time, 3.9, 6.5, 1.3);
    return [-1, 1].map((s) => mix([s * 14, 12, 68], [s * 39, 7, 139], stretch));
  }
  if (id === 'fridge') {
    const {x, z} = FRIDGE_STAND;
    const grip = [38 + x - 24 * Math.cos(door * 1.34), 31 - z - 24 * Math.sin(door * 1.34), 119];
    const pick = mix([19 + x, 38 - z, 111], [10, 21, 136], bottle);
    pick[2] += 4 * Math.sin(Math.PI * bottle);
    return [[-21, 7, 86], mix(grip, pick, pulse(t, 2.15, 10.3, 0.8))];
  }
  if (id === 'wash') {
    const reach = pulse(t, 0.1, 3.3, 0.75);
    return [
      mix([-6, 39, 98], [-7, 21 - 12 * pulse(t, 1, 4, 0.85), 76], reach),
      [5 + 5 * wave, 39 + 3 * Math.cos(time * 3), 100],
    ];
  }
  if (id === 'feed')
    return [
      [-18, 14, 93],
      [-13 + 27 * side, 28 + 3 * pour, 100 - 9 * pour],
    ];
  if (id === 'balcony')
    return [
      [-6, 24, 103],
      [10 + 3 * wave, 24, 107],
    ];
  if (id === 'cook') {
    const { lift, toss } = stir(time);
    return [
      [-19, 23 + 3 * lift, 101 + 7 * lift],
      mix(
        [5 + 7 * wave + 10 * toss, 33 + 4 * Math.cos(time * 3), 114 + 4 * Math.cos(time * 3) + 15 * lift],
        [10, 22 - 9 * drawer, 76],
        pulse(t, 0, 6, 1),
      ),
    ];
  }
}
