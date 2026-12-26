// The actions, shared by measure.mjs (Node) and page.html (browser). Same frames in both.
const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export const FPS = 30;

export function createSim({ THREE, avatar, mods, model }) {
  const { ownerLife, nav: navMod, kitchen, exercise: ex } = mods;
  kitchen.applyKitchenPhoto(model.furniture);
  const nav = navMod.createNav(model, () => model.furniture);
  const base = { x: 0, y: 0, z: 0, yaw: 0, walking: false, crouched: false, seated: false, seatOffset: 0, visible: true, dt: 1 / FPS, cx: 0, cy: 0 };
  const moves = [...ex.ROUTINE, ...ex.FITNESS, ...ex.WARMUP, ...ex.STRETCH, ...ex.MOBILITY, ...ex.YOGA, ...ex.TAICHI]
    .filter((m, i, a) => m?.id && a.findIndex((x) => x.id === m.id) === i);
  const list = [];
  const add = (id, label, seconds, step, o = {}) => list.push({ id, label, seconds, step, shotAt: o.shotAt ?? seconds * .4, stripFrom: o.stripFrom ?? .5, ...o });
  const stand = () => ({ ...base });

  add('idle', 'standing idle', 30, stand, { shotAt: 3, extraShots: [11, 27], stripFrom: 3 });
  const walk = (speed) => { let d = 0; return (t) => { const v = speed * smooth(t / .6) * smooth((6.5 - t) / .6); d += v / FPS; return { ...base, z: -d, walking: v > 3, walkDistance: d }; }; };
  add('walk-slow', 'walking slowly', 8, () => walk(45), { factory: true, shotAt: 3, stripFrom: 2.8, stripTo: 3.9 });
  add('walk-fast', 'walking fast', 8, () => walk(125), { factory: true, shotAt: 3, stripFrom: 2.8, stripTo: 3.6 });
  add('turn', 'turning on the spot', 7, (t) => ({ ...base, yaw: Math.PI * .9 * (t < 1 ? 0 : t < 4 ? 1 : 0) }), { shotAt: 1.4, stripFrom: 1, stripTo: 2.6 });
  add('sit', 'sitting down / getting up', 9, (t) => ({ ...base, seated: t >= 1 && t < 5.5 }), { shotAt: 3.5, extraShots: [1.5, 6.1], stripFrom: 1, stripTo: 7 });

  const lifeIds = [['tv', 'TV with remote', 7], ['read', 'reading', 7], ['pad', 'tablet', 7], ['desk', 'typing and mouse', 8], ['brew', 'pouring coffee', 8],
    ['coffee', 'drinking coffee', 5], ['drink', 'drinking water (daily)', 6], ['cook', 'stirring at the stove', 6], ['eat', 'chopsticks and bowl', 7], ['wash', 'washing up', 7],
    ['laundry', 'washing clothes', 6], ['takein', 'taking in washing', 6], ['vacuum', 'vacuum', 7], ['tidy', 'tidying', 6], ['balcony', 'watering plants', 7], ['water', 'water (plant)', 6],
    ['fridge', 'opening the fridge', 3], ['feed', 'feeding the dogs', 6], ['bowls', 'bowls', 6], ['brush', 'brushing teeth', 6], ['phone', 'phone', 6], ['towel', 'towel', 3],
    ['stretch', 'stretch (life)', 8], ['sleep', 'sleeping', 12], ['wake', 'waking', 6]];
  for (const [id, label, shot] of lifeIds) {
    const place = ownerLife.station(id, model.furniture, nav, nav.spawn());
    if (!place) continue;
    add(id, label, 18, () => {
      const pose = { ...place, id, weight: 0, choreography: true };
      return (t) => { pose.t = t; pose.weight = smooth(t / .8) * smooth((18 - t) / .8);
        return { ...base, x: place.end.x, z: place.end.y, yaw: place.yaw || 0, seated: !!place.seat, life: pose }; };
    }, { factory: true, shotAt: shot, life: true });
  }
  // Pushing the vacuum over the floor: the second leg of that job, with both hands on it.
  const job = ownerLife.station('vacuum', model.furniture, nav, nav.spawn()), leg = job?.stops?.findIndex((q) => q.kind === 'sweep') ?? -1;
  if (leg > 0) add('vacuum-sweep', 'vacuum, sweeping', 7, () => {
    const pose = { ...job, id: 'vacuum', leg, stops: job.stops.map((q) => ({ ...q, at: 0 })), weight: 0 }, stop = pose.stops[leg];
    return (t) => { pose.t = t; pose.weight = smooth(t / .8);
      return { ...base, x: (stop.end ?? job.end).x, z: (stop.end ?? job.end).y, yaw: stop.yaw ?? job.yaw ?? 0, life: pose }; };
  }, { factory: true, shotAt: 4, life: true });
  const exAt = (id, move, seconds, shot) => move && add(id, move.name + ' ' + move.id, seconds, () => {
    const p = ex.makePose();
    return (t) => { ex.movePose(p, move, Math.min(t, seconds)); return { ...base, exercise: { pose: p } }; };
  }, { factory: true, shotAt: shot });
  const byId = (id) => moves.find((m) => m.id === id);
  exAt('pushup', byId('pushup'), 9, 4.2);
  exAt('reach', byId('reach'), 9, 4.5);
  exAt('chest', byId('chest'), 9, 4.5);
  exAt('yoga', ex.YOGA.find((m) => /warrior|戰士/i.test(m.id + m.name)) ?? ex.YOGA[2], 10, 5);
  exAt('taichi', ex.TAICHI[2], 10, 5);

  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const playAct = (id, label, seconds, fn, shot, o = {}) => add(id, label, seconds, () => {
    const target = V(0, 0, 0), normal = V(0, 1, 0);
    const g = { phase: '', age: 0, bend: 0, weight: 0, hand: 0, target, normal: null, face: 0, look: { x: 0, y: 0 }, reaches: [] };
    return (t) => { g.age = t; fn(g, t, target, normal); return { ...base, play: g }; };
  }, { factory: true, shotAt: shot, ...o });
  const env = (t, T, r = .9) => smooth(t / r) * smooth((T - t) / r);
  playAct('pet', 'petting a dog', 7, (g, t, target, normal) => { const k = env(t, 7); g.phase = 'pet'; g.bend = g.weight = g.hand = k; normal.set(0, 1, 0); g.normal = normal;
    const u = (t * .55) % 1, along = u < .72 ? u / .72 : 1 - (u - .72) / .28; target.set(6, 38 + (u >= .72 ? 4 * Math.sin(Math.PI * (u - .72) / .28) : 0), -40 - 14 * along); }, 3, { coat: true, stripTo: 6 });
  playAct('dogbrush', 'brushing a dog', 7, (g, t, target, normal) => { const k = env(t, 7); g.phase = 'pet'; g.bend = g.weight = g.hand = k; normal.set(.25, 1, 0).normalize(); g.normal = normal;
    const u = (t / 7 * 5) % 1, along = u < .72 ? u / .72 : 1 - (u - .72) / .28; target.set(10, 34, -38 - 22 * along); }, 3, { coat: true, stripTo: 6 });
  playAct('throw', 'throwing a ball', 4, (g, t) => { g.phase = t < 2.2 ? 'ready' : 'throw'; g.swing = t < 2.2 ? smooth((t - 1.2) / 1) * .0 : smooth((t - 2.2) / .5); g.weight = env(t, 4, .5);
    if (g.phase === 'throw') g.age = t - 2.2; }, 1.5, { stripFrom: .3, stripTo: 3.6 });
  playAct('give', 'ball given back', 4, (g, t, target) => { g.phase = 'give'; g.bend = env(t, 1.6, .55); g.weight = env(t, 4, .5); target.set(10, 40, -40); }, .9, { stripFrom: .2, stripTo: 2 });
  add('leash', 'holding both leashes (walking)', 8, () => { let d = 0; return (t) => { const v = 70 * smooth(t / .6) * smooth((6.5 - t) / .6); d += v / FPS; return { ...base, z: -d, walking: v > 3, walkDistance: d, holdLeash: true }; }; }, { factory: true, shotAt: 3, stripFrom: 2.8, stripTo: 3.9 });
  add('leash-stand', 'holding both leashes (standing)', 6, () => ({ ...base, holdLeash: true }), { shotAt: 3 });

  return {
    list,
    // Fresh run of one action; `onFrame(frame, t, args)` after every update. Returns after `until` seconds.
    run(a, until = a.seconds, onFrame) {
      const step = a.factory ? a.step() : a.step;
      // Start where the action happens, so the first frames are not a teleport. The pack is worn only out of doors.
      avatar.setGear({ pack: /^(walk|leash)/.test(a.id), cap: false });
      const first = step(0), rest = { ...base, x: first.x, z: first.z, yaw: first.yaw, seated: first.seated };
      avatar.hide?.();
      for (let i = 0; i < 60; i++) avatar.update({ ...rest });
      const n = Math.round(until * FPS);
      let args;
      for (let f = 0; f <= n; f++) {
        const t = f / FPS;
        args = step(t);
        avatar.update(args);
        if (onFrame) { avatar.root.updateMatrixWorld(true); onFrame(f, t, args); }
      }
      avatar.root.updateMatrixWorld(true);
      return args;
    }
  };
}

// Skin vertices of the hands, read from the merged outfit.
export function handParts(avatar) {
  const skin = avatar.root.getObjectByName('outfit-baked');
  const side = (s) => ({
    pads: skin.userData.parts.filter((p) => new RegExp(`^outfit-(finger-${s}-\\d-c|thumb-${s})$|^(finger-${s}-\\d-c|thumb-${s})$`).test(p.name)),
    palm: skin.userData.parts.filter((p) => p.name.includes(`smooth-hand-${s}`)),
  });
  return { skin, L: side('l'), R: side('r') };
}
