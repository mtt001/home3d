// Home3D · Living Home P3: vacuuming the floor (life_house_rig.js draws it, life_house_fx.js
// is its sound and the dogs). A house job is a row of stops: he walks to each and does one
// thing there, so pausing or cancelling leaves him standing on open floor.
import { TRASH_BIN } from './fpv_nav.js';
import { findPath } from './fpv_path.js';
import { approach } from './life_transition.js';

export const HOUSE = {
  trash: { label: '倒垃圾 Taking out the rubbish', lasts: 16, head: 0.3, hours: [18, 21], once: true },
  vacuum: { label: '吸地板 Vacuuming', lasts: 46, head: 0.14, hours: [7, 21] },
  wipe: { label: '擦桌子 Wiping the table', lasts: 20.8, head: 0.3, once: true },
  tidy: { label: '整理客廳 Tidying up', lasts: 18, head: 0.16 },
  // `dry`: not in the rain. `once`: the day's plan does it once and goes on.
  laundry: { label: '晾衣服 Hanging the wash', lasts: 23, head: 0.12, hours: [6, 18], dry: true, once: true },
  takein: { label: '收衣服 Folding the wash', lasts: 24, head: 0.18, hours: [6, 21], once: true },
  bed: { label: '整理床鋪 Making the bed', lasts: 18, head: 0.24, once: true },
};

// Three of each, one after another by the date: never the same two days running.
// 'classic' is the dinner the household already had (owner_life: rice and dishes, chopsticks).
export const MEALS = {
  早餐: [['吐司煎蛋', 'hand', 'toast'], ['清粥小菜', 'spoon', 'congee'], ['蛋餅', 'hand', 'danbing']],
  午餐: [['陽春麵', 'chopsticks', 'noodles'], ['蛋炒飯', 'spoon', 'fried'], ['水餃', 'chopsticks', 'dumplings']],
  晚餐: [['飯配菜', 'classic', 'rice'], ['咖哩飯', 'spoon', 'curry'], ['牛肉麵', 'chopsticks', 'beef']],
};
export function mealOf(ms) {
  const hour = taipeiHour(ms), slot = hour < 10.5 ? '早餐' : hour < 15 ? '午餐' : '晚餐';
  const day = Math.floor((ms + 8 * 3600000) / 86400000);
  const [name, tool, food] = MEALS[slot][day % 3];
  return served(slot, [name, tool, food], day);
}
// Toast and 蛋餅 come with a cup of coffee after the plate has gone to the sink.
const served = (slot, [name, tool, food], day) =>
  ({ slot, name, tool, food, key: day + slot, coffee: food === 'toast' || food === 'danbing' });

/** 「吃早餐」「吃麵」「吃水果」: asked for by name, at any hour. */
export const DISHES = {
  breakfast: { label: '主人吃早餐', slot: '早餐', menu: [MEALS.早餐[0], MEALS.早餐[2]] },
  noodles: { label: '主人吃麵', slot: '麵', menu: [MEALS.午餐[0]] },
  fruit: { label: '主人吃水果', slot: '水果', menu: [['水果盤', 'hand', 'fruit']] },
};
export function dishOf(id, ms) {
  const { slot, menu } = DISHES[id], day = Math.floor((ms + 8 * 3600000) / 86400000);
  return served(slot, menu[day % menu.length], day);
}
/** The scene that stands for a step's kind: every dish is eaten at the table, 'meal' is the dogs' bowls. */
export const sceneOf = (kind) => kind === 'meal' ? 'feed' : Object.hasOwn(DISHES, kind) ? 'eat' : kind;
export const isHouse = (id) => Object.hasOwn(HOUSE, id);
/** Is it raining on the balcony? index.html answers from the weather; no weather, no rain. */
export const raining = () => !!globalThis.__homeRain?.();
/** Would he do it of his own accord now? Not the vacuum from 21:00 to 7:00; no washing goes out in the rain. */
export const allowed = (id, hour, wet = raining()) => !(HOUSE[id]?.dry && wet) &&
  (!HOUSE[id]?.hours || hour >= HOUSE[id].hours[0] && hour < HOUSE[id].hours[1]);
/** What still stops a job the owner asks for (at any hour): washing does not go out in the rain. */
export const refused = (id, wet = raining()) => !!HOUSE[id]?.dry && wet;
export const whyNot = () => '下雨了，衣服先不晾';
export const taipeiHour = (ms) => { const d = new Date(ms + 8 * 3600000); return d.getUTCHours() + d.getUTCMinutes() / 60; };

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const toward = (a, b) => Math.atan2(b.x - a.x, a.y - b.y);
export const ahead = (p, yaw, f, s = 0) =>
  ({ x: p.x + f * Math.sin(yaw) + s * Math.cos(yaw), y: p.y - f * Math.cos(yaw) + s * Math.sin(yaw) });

/** The vacuum head reaches this far in front of him (cm), and half its width. */
export const SWEEP = { near: 56, far: 84, half: 13 };

/** Open floor in the whole fan he sweeps: no furniture, no wall, no dog. */
export function sweepFree(nav, p, yaw, dogs = []) {
  for (const turn of [-0.3, 0, 0.3]) {
    for (let f = 24; f <= SWEEP.far; f += 10) {
      const q = ahead(p, yaw + turn, f);
      if (!nav.free(q.x, q.y) || dogs.some((d) => distance(d, q) < 40)) return false;
    }
  }
  return true;
}

/** A standing place facing `target`, reachable from `from`; the shortest walk wins. */
export function beside(nav, from, target, radii = [36, 44, 54, 66]) {
  for (const r of radii) {
    let best = null, length = Infinity;
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, goal = { x: target.x + r * Math.cos(a), y: target.y + r * Math.sin(a) };
      if (!nav.free(goal.x, goal.y)) continue;
      const path = distance(from, goal) < 5 ? [] : findPath(nav, from, goal), end = path.at(-1) || from;
      if (distance(end, goal) > 7 || path.length >= length) continue;
      length = path.length;
      best = { path, end: { x: end.x, y: end.y }, yaw: toward(end, target) };
    }
    if (best) return best;
  }
  return null;
}

// A place to sweep from, near `seed`: a free spot and a heading with open floor ahead of it.
function sweepSpot(nav, from, seed, dogs) {
  for (const r of [0, 20, 40, 60]) {
    for (let i = 0; i < (r ? 8 : 1); i++) {
      const goal = { x: seed.x + r * Math.cos(i * Math.PI / 4), y: seed.y + r * Math.sin(i * Math.PI / 4) };
      if (!nav.free(goal.x, goal.y)) continue;
      const path = distance(from, goal) < 5 ? [] : findPath(nav, from, goal), end = path.at(-1) || from;
      if (distance(end, goal) > 7) continue;
      for (let k = 0; k < 16; k++) {
        const yaw = seed.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8;
        if (sweepFree(nav, end, yaw, dogs)) return { path, end: { x: end.x, y: end.y }, yaw };
      }
    }
  }
  return null;
}

// The way a piece of furniture faces on the plan (its front is local -Z).
const front = (angle = 0) => ({ x: -Math.sin(angle), y: -Math.cos(angle) });
const step = (p, d, k, h) => ({ x: p.x + d.x * k, y: p.y + d.y * k, h });

/** Stand exactly at `goal` facing `target` when the floor allows, else anywhere beside it. */
function standAt(nav, from, goal, target) {
  if (nav.free(goal.x, goal.y)) {
    const path = distance(from, goal) < 5 ? [] : findPath(nav, from, goal), end = path.at(-1) || from;
    if (distance(end, goal) <= 7) return { path, end: { x: end.x, y: end.y }, yaw: toward(end, target) };
  }
  return beside(nav, from, target, [34, 40, 48, 58]);
}

// The wash comes out of the machine and goes on the pole in three pieces; later it comes
// back and is folded on the board over the machine.
function washStation(id, items, nav, start, washer, pole) {
  const out = front(washer.angle), a = pole.angle || 0, along = { x: Math.cos(a), y: -Math.sin(a) };
  const door = step(washer, out, washer.d / 2, 45), top = step(washer, out, washer.d / 2 - 14, washer.h + 4);
  const stops = [];
  let from = start;
  const add = (target, radii, more) => {
    const at = beside(nav, from, target, radii);
    if (!at) return false;
    stops.push({ ...at, ...more });
    from = at.end;
    return true;
  };
  if (id === 'laundry' && !add(door, [30, 36, 44], { kind: 'load', spot: door, along, for: 5 })) return null;
  for (let n = 0; n < 3; n++) {
    const peg = step(pole, along, (n - 1) * 42, pole.h);
    if (!add(peg, [34, 40, 48], { kind: id === 'laundry' ? 'hang' : 'unpeg', n, spot: peg, along, for: id === 'laundry' ? 6 : 4 })) return null;
  }
  if (id === 'takein' && !add(top, [40, 48, 56, 66], {
    kind: 'fold', n: 3, spot: top, along, for: 12,
    // The washer top has its own axes. The drying pole runs across a different direction.
    board: { x: washer.x, y: washer.y, h: washer.h + 4, angle: (washer.angle || 0) - Math.PI },
  })) return null;
  return scene(id, items, nav, start, stops);
}

// Plan centimetres: the living room, then the dining side and the corridor, on the way back.
const SEEDS = [
  { x: 770, y: 200, yaw: 0 }, { x: 740, y: 310, yaw: -1.57 }, { x: 650, y: 330, yaw: 1.57 },
  { x: 590, y: 440, yaw: -1.57 }, { x: 440, y: 445, yaw: -1.57 }, { x: 320, y: 445, yaw: -1.57 },
];

function scene(id, items, nav, start, stops) {
  let at = 0;
  for (const stop of stops) { stop.at = at; at += stop.for; delete stop.for; }
  const first = stops[0];
  return {
    id, pace: 75, itemId: first.itemId ?? null, anchor: { x: first.end.x, y: first.end.y, angle: 0 }, height: 0,
    path: approach(nav, start, first.path, first.yaw, false), seat: undefined, yaw: first.yaw, end: first.end,
    focus: ahead(first.end, first.yaw, 40), stops, lasts: at,
    legs: stops.slice(1).map((s) => ({ at: s.at, path: s.path, end: s.end, yaw: s.yaw })),
  };
}

export function houseStation(id, items, nav, start, options={}) {
  const visible = items.filter((i) => !i.hidden && i.visible !== false);
  const byId = (name) => visible.find((i) => i.id === name);
  if (id === 'vacuum') {
    // The cordless vacuums hang on the back balcony wall.
    const mount = byId('陽台-13');
    if (!mount) return null;
    const dock = { x: mount.x, y: mount.y - mount.d / 2 };
    const take = beside(nav, start, dock, [34, 40, 48]);
    if (!take) return null;
    const dogs = visible.filter((i) => i.category === 'dog');
    const stops = [{ ...take, kind: 'take', wall: dock, for: 3.5, itemId: mount.id }];
    let from = take.end;
    for (const seed of SEEDS) {
      const spot = sweepSpot(nav, from, seed, dogs);
      if (!spot) continue;
      stops.push({ ...spot, kind: 'sweep', for: 8 });
      from = spot.end;
    }
    if (stops.length < 3) return null;
    const back = beside(nav, from, dock, [34, 40, 48]);
    if (!back) return null;
    stops.push({ ...back, kind: 'put', wall: dock, for: 3.5 });
    return scene(id, items, nav, start, stops);
  }
  if (id === 'trash') {
    // Set the tied bag beside the entry, outside the door's swing. Walk back
    // to the same bin to fit the liner.
    // Round the dogs where there is room; past one in a doorway, who then makes way.
    const onDog=p=>options.dogs?.some(d=>!d.sofa&&distance(p,d)<42), seen={};
    const floor={...nav,free:(x,y)=>seen[x+','+y]??=nav.free(x,y)};
    const walk={...floor,free:(x,y)=>floor.free(x,y)&&!onDog({x,y})};
    const bin = TRASH_BIN, door = {x:925,y:550}, stand = {x:bin.x,y:bin.y+54.2};
    const stops = [];
    let from = start;
    for (const [kind, spot, goal, seconds] of [
      ['lift', bin, stand, 8],
      ['deposit', door, {x:900,y:585}, 3],
      ['line', bin, stand, 5],
    ]) {
      if (!nav.free(goal.x, goal.y)) return null;
      let path = distance(from, goal) < 5 ? [] : findPath(floor, from, goal);
      if (path.some(onDog)) {
        const round = findPath(walk, from, goal);
        if (round.length && distance(round.at(-1), goal) < 7) path = round;
      }
      if (kind!=='deposit' && path.length && distance(path.at(-1),goal) <= 7) path[path.length-1] = {...goal};   // the grid is too coarse for the knot
      const end = path.at(-1) || from;
      if (distance(end, goal) > 7) return null;
      stops.push({path, end:{x:end.x,y:end.y}, yaw:toward(end,kind==='deposit'?{x:900,y:550}:spot), kind, spot:{x:spot.x,y:spot.y}, for:seconds});
      from = end;
    }
    const result = scene(id, items, nav, start, stops);
    result.pace = 120;
    return result;
  }
  if (id === 'wipe') {
    const table = byId('客廳-4');
    if (!table) return null;
    const angle = table.angle || 0, c = Math.cos(angle), s = Math.sin(angle);
    const point = (x, z) => ({ x: table.x + c*x - s*z, y: table.y + s*x + c*z });
    const stops = [];
    let from = start;
    // The clear strip beside the near edge; the remote, cup and bottles stay behind it.
    for (const x of [-28, 12]) {
      const goal = point(x - 8, table.d/2 + 40), target = point(x, table.d/2 - 8);
      if (!nav.free(goal.x, goal.y)) return null;
      const path = distance(from, goal) < 5 ? [] : findPath(nav, from, goal);
      const end = path.at(-1) || from;
      if (distance(end, goal) > 7) return null;
      stops.push({ path, end: { x: end.x, y: end.y }, yaw: angle, kind: 'wipe',
        spot: target, support: point(x - 31, table.d/2 - 2), height: table.h, for: x === 12 ? 11.4 : 9.4 });
      from = end;
    }
    return scene(id, items, nav, start, stops);
  }
  if (id === 'tidy') {
    // A cushion, a magazine and a cup left about: each goes from where it lies to where it lives.
    const table = byId('客廳-4'), bed = byId('客廳-2'), desk = byId('書桌-1'), sink = byId('廚房-8');
    if (!table || !bed || !desk || !sink) return null;
    const on = (item, dx, dy, h) => ({ x: item.x + dx, y: item.y + dy, h });
    const things = [
      ['cushion', on(table, 31, 38, table.h + 6), on(bed, -34, 52, bed.h + 8)],
      ['magazine', on(table, 30, -8, table.h + 1), on(desk, 48, -12, desk.h + 2)],
      ['cup', on(table, 33, -30, table.h + 5), on(sink, 18, -21, sink.h + 6)],
    ];
    const stops = [];
    let from = start;
    for (const [thing, lies, lives] of things) {
      for (const [kind, spot] of [['pick', lies], ['put', lives]]) {
        const at = beside(nav, from, spot, [32, 40, 48, 58]);
        if (!at) return null;
        stops.push({ ...at, kind, thing, lies, lives, for: 3 });
        from = at.end;
      }
    }
    return scene(id, items, nav, start, stops);
  }
  if (id === 'laundry' || id === 'takein') {
    const washer = byId('陽台-5'), pole = byId('陽台-12');
    return washer && pole ? washStation(id, items, nav, start, washer, pole) : null;
  }
  if (id === 'bed') {
    // The quilt is shaken out from the foot of the mattress, then smoothed from its side.
    const futon = byId('和室-4');
    if (!futon) return null;
    const head = front(futon.angle), tail = { x: -head.x, y: -head.y }, side = { x: -head.y, y: head.x };
    const h = (futon.elev || 0) + futon.h;
    const foot = step(futon, tail, futon.d / 2 - 4, h), flank = step(futon, side, futon.w / 2 - 6, h);
    const bed = { x: futon.x, y: futon.y, h, angle: futon.angle || 0, d: futon.d, tail, side };
    const first = standAt(nav, start, step(foot, tail, 40), foot);
    const second = first && standAt(nav, first.end, step(flank, side, 40), flank);
    if (!second) return null;
    return scene(id, items, nav, start, [
      { ...first, kind: 'shake', bed, spot: foot, for: 10 },
      { ...second, kind: 'smooth', bed, spot: flank, for: 8 },
    ]);
  }
  return null;
}

/** Where a loose thing is: 0 lying about or home, 1 in his hands; `home` once it has been moved. */
export function thingBeat(pose, k) {
  const { i, t } = stopAt(pose);
  if (i === 2 * k) return { held: smooth((t - 1.1) / 1.25), home: false, hands: smooth(t / 1.1) };
  if (i === 2 * k + 1) return { held: 1 - smooth((t - 0.7) / 1.1), home: true, hands: 1 - smooth((t - 2.1) / 0.8) };
  return { held: 0, home: i > 2 * k, hands: 0 };
}

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
/** Which stop he is at or walking to, and how long he has stood there. */
export function stopAt(pose) {
  const stops = pose.stops || [], i = Math.min(pose.leg ?? 0, stops.length - 1), stop = stops[i];
  return { i, stop, t: stop ? Math.max(0, pose.t - stop.at) : 0 };
}
/** The vacuum, in his hands (0..1), and the push and pull (-1 near .. 1 far) with its turn. */
export function vacuumBeat(pose) {
  const { i, stop, t } = stopAt(pose);
  if (!stop) return { held: 0, sweep: 0, push: 0, turn: 0 };
  const held = stop.kind === 'take' ? smooth((t - 1) / 1.6) : stop.kind === 'put' ? 1 - smooth((t - 1) / 1.8) : i ? 1 : 0;
  const sweep = stop.kind === 'sweep' ? smooth(t / 1.2) * (1 - smooth((t - 6.8) / 1.2)) : 0;
  return {
    held, sweep,
    push: Math.sin((t - 1.2) * 2.6),
    turn: 0.3 * Math.sin((t - 1) * Math.PI / 3.4),
  };
}
