import { sheet } from './motion_sheet.mjs'; // Offline, fixed-step 4C motion audit. No browser or network assets.
import { game as toyGame, obstacles, ropePoint } from '../docs/dog_toys.js';
import { load } from './motion_fixture.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { createNav } from '../docs/fpv_nav.js';
import { findMapPath } from '../docs/fpv_map_path.js';
import { planGuide } from '../docs/dog_guide_path.js';
import { station, day } from '../docs/owner_life.js';
import { advanceOwner } from '../docs/owner_play.js';
import { makeDogBrain } from '../docs/dog_brain.js';
import { makeDogRig } from '../docs/dog_rig.js';
import { createDogPlay, PET_REACH, PET_TIME } from '../docs/dog_play.js';
import { ROUTINE, movePose, makePose } from '../docs/avatar_exercise.js';
import {
  buildSlidingWindow,
  WINDOW_SPECS,
  windowGeometry,
  windowMoves,
  createWindowLean,
} from '../docs/window_lean.js';

const dt = 1 / 60,
  M = JSON.parse(readFileSync(new URL('../docs/model.json', import.meta.url)));
const items = M.furniture,
  nav = createNav(M, () => items);
const ease = (t) => (t >= 1 ? 1 : t <= 0 ? 0 : t * t * (3 - 2 * t));
const limits = {
  floor: 2,
  slide: 2,
  angular: 900,
  hand: 5,
  approach: PET_REACH + 6,
  owner: 0,
  dog: 0,
  paw: 2,
  pawSlide: 2,
  ball: 0,
  rope: 0,
};
function clearance(p, r, boxes, record, key) {
  for (const f of boxes) {
    if (
      f.hidden ||
      f.visible === false ||
      f.category === 'dog' ||
      f.elev > 0 ||
      f.h < 24 ||
      Math.max(f.w, f.d) < 45 ||
      ['windowac', 'curtain', 'wallshelf', 'wallfan', 'painting', 'wallclock', 'doordeco', 'pullup'].includes(
        f.category,
      )
    )
      continue;
    const c = Math.cos(f.angle || 0),
      s = Math.sin(f.angle || 0),
      x = p.x - f.x,
      y = p.y - f.y;
    const u = Math.abs(x * c + y * s) - f.w / 2,
      v = Math.abs(y * c - x * s) - f.d / 2;
    record(
      key,
      Math.max(0, r - Math.hypot(Math.max(u, 0), Math.max(v, 0)) - Math.min(0, Math.max(u, v))),
      f.id,
    );
  }
}
// Signed distance from a sphere to the floor and each rotated solid, in cm.
export function penetration(p, radius, boxes, record, key) {
  record(key, Math.max(0, radius - p.y), 'floor');
  for (const b of boxes) {
    const x = p.x - b.x, z = p.z - b.y;
    const u = Math.abs(x * b.c + z * b.s) - b.w / 2;
    const v = Math.abs(z * b.c - x * b.s) - b.d / 2;
    const h = Math.max(b.base - p.y, p.y - b.top);
    const distance = Math.hypot(Math.max(u,0), Math.max(v,0), Math.max(h,0)) + Math.min(0, Math.max(u,v,h));
    if (distance < radius) record(key, radius - distance, b.id || 'wall');
  }
}
export async function audit() {
  const { avatar, THREE: T, feet, bone } = await load(),
    V = T.Vector3;
  const outfit = avatar.root.getObjectByName('outfit-baked');
  const soles = feet.map((foot, i) => {
    const part = outfit.userData.parts.find((p) => p.name === 'outfit-sneaker-sole-' + ['l', 'r'][i]);
    const inverse = outfit.skeleton.boneInverses[outfit.skeleton.bones.indexOf(foot)];
    return Array.from({ length: part.vertexCount }, (_, j) =>
      new V()
        .fromBufferAttribute(outfit.geometry.attributes.position, part.vertexStart + j)
        .applyMatrix4(outfit.bindMatrix)
        .applyMatrix4(inverse),
    );
  });
  const joints = [];
  avatar.root.traverse((o) => {
    if (o.isBone && /^(Body|Hips|Abdomen|Torso|Head|Neck|Upper|Lower|Foot|Palm|Shoulder)/.test(o.name))
      joints.push(o);
  });
  const pos = (o) => new V().setFromMatrixPosition(o.matrixWorld);
  const rows = [],
    shots = [],
    stances = [];
  let row,
    frame,
    prev,
    anchors,
    score,
    shot,
    distance = 0;
  function begin(name) {
    row = { name };
    rows.push(row);
    frame = 0;
    prev = null;
    anchors = {};
    score = -1;
    shot = null;
  }
  function record(k, v, detail = '') {
    if (!Number.isFinite(v)) throw Error(k + ' ' + row.name);
    if (row[k] === undefined || row[k] < v) {
      row[k] = v;
      if (process.env.TRACE && v > limits[k] && ['angular', 'slide', 'floor', 'pawSlide'].includes(k))
        console.log(row.name, k, frame, detail, v.toFixed(2));
      const rank = v / (limits[k] || 1);
      if (rank > score) {
        score = rank;
        shot = { name: row.name, frame, k, v, detail };
        shots[rows.length - 1] = shot;
      }
    }
  }
  function stance(id, p, down, key) {
    if (!down) {
      delete anchors[id];
      return;
    }
    if (!anchors[id]) {
      anchors[id] = { p, n: 0, max: 0, name: row.name, id, frame };
      stances.push(anchors[id]);
    }
    const a = anchors[id];
    a.max = Math.max(a.max, Math.hypot(p.x - a.p.x, p.z - a.p.z));
    if (++a.n >= 7) record(key, a.max, id);
  }
  function tick(p, opts = {}, measure = true) {
    avatar.update({ x: p.x, z: p.y, yaw: p.yaw, visible: true, dt, walkDistance: distance, ...opts });
    avatar.root.updateMatrixWorld(true);
    if (!measure) return;
    if (prev && ['transition', 'crouched', 'seated'].includes(row.name))
      joints.forEach((b, i) =>
        record('angular', (b.quaternion.angleTo(prev[i]) * 180) / Math.PI / dt, b.name),
      );
    prev = joints.map((b) => b.quaternion.clone());
    const lows = feet.map((f, i) => {
      const e = f.matrixWorld.elements;
      let low = Infinity;
      for (const v of soles[i]) low = Math.min(low, e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13]);
      const a = pos(f);
      // A foot on its toes (rear foot of a lunge, owner 12/21) rolls its ankle forward over
      // the pinned toe tip, as plantToe() in avatar_exercise.js does: undo that roll.
      const toe = opts.exercise?.pose.feet[i].toe || 0;
      const onToe = toe > 0 && low < 2;
      const roll = onToe ? 19 * (1 - Math.cos(toe)) + 6.3 * Math.sin(toe) : 0;
      const pin = onToe ? { x: a.x - Math.sin(p.yaw) * roll, y: a.y, z: a.z + Math.cos(p.yaw) * roll } : a;
      stance(
        f.name,
        pin,
        (a.y < 5.02 || (opts.exercise?.pose.feet[i].toe > 0 && low < 2)) && !opts.exercise?.pose.hop,
        'slide',
      );
      return low;
    });
    // Swing feet can rise, but never pierce the floor. Check both feet on held poses.
    const support =
      opts.walking ||
      opts.exercise?.pose.feet.some((f) => f.u > 5 && !f.toe) ||
      // 225 on: he goes down on one knee. For .52 s the rear foot steps back; then both must rest.
      (row.name === 'transition' && frame < 225 + Math.ceil(0.52 / dt)) ||
      row.name === 'window';
    const ground = Math.min(...lows) - (opts.exercise?.pose.hop || 0);
    record(
      'floor',
      support ? Math.abs(ground) : Math.max(...lows.map(Math.abs)),
      lows.map((x) => x.toFixed(2)).join('/'),
    );
  }
  function snap(target, hand, dog) {
    if (shot?.frame === frame) {
      shot.lines = joints.map((b) => [pos(b.parent), pos(b)]);
      shot.soles = soles.map((points, i) => points.map((v) => v.clone().applyMatrix4(feet[i].matrixWorld)));
      shot.origin = pos(avatar.root);
      shot.target = target?.clone();
      shot.hand = hand;
      if (dog)
        dog.traverse((o) => {
          if (o.isGroup && o.parent) shot.lines.push([pos(o.parent), pos(o)]);
        });
    }
    frame++;
  }
  const warm = (p) => {
    for (let i = 0; i < 75; i++) tick(p, {}, false);
  };
  const start = { x: 840, y: 340, yaw: 0 };
  begin('transition');
  const p = { ...start, y: 430 };
  warm(p);
  const angles = [];
  for (let i = 0; i < 300; i++) {
    const walking = i < 90;
    if (walking) {
      p.y -= 1;
      distance++;
      if (!nav.free(p.x, p.y)) throw Error('blocked walk');
    }
    p.yaw = (Math.PI / 2) * ease((i - 150) / 40);
    const bend = ease(((i - 225) * dt) / 0.52);
    tick(p, {
      walking,
      play: bend
        ? { phase: 'pet', weight: bend, bend, age: (i - 225) * dt, target: new V(p.x + 35, 41, p.y) }
        : null,
    });
    clearance(p, 13, items, record, 'owner');
    angles.push(bone('lowerlegr').quaternion.clone());
    snap();
  }
  for (const [key, a, b] of [
    ['stopMs', 90, 149],
    ['bendMs', 225, 299],
  ]) {
    const end = angles[b],
      series = angles.slice(a, b + 1).map((q) => q.angleTo(end));
    row[key] = Math.round(
      (series.findLastIndex((v) => v > Math.max(0.02, Math.max(...series) * 0.05)) + 1) * dt * 1000,
    );
  }
  for (const action of ['seated', 'crouched']) {
    begin(action);
    warm(start);
    for (let i = -1; i < 160; i++) {
      tick(start, { [action]: i >= 0 && i < 110 });
      snap();
    }
  }
  for (const move of ROUTINE) {
    begin(move.id);
    warm(start);
    for (let i = -30; i < (move.repTime || move.seconds) / dt; i++) {
      tick(start, { exercise: { pose: movePose(makePose(), move, Math.max(0, i * dt)) } }, i >= 0);
      if (i >= 0) snap();
    }
  }
  function route(path, boxes = items, from = nav.spawn()) {
    if (!path.length) throw Error('empty ' + row.name);
    const point = { ...from, yaw: from.yaw || 0 };
    while (path.length) {
      if (frame > 2000) throw Error('route timeout');
      distance += advanceOwner(point, path, dt);
      clearance(point, 13, boxes, record, 'owner');
      clearance(point, 12, boxes, record, 'dog');
      if (shot?.frame === frame) {
        tick(point, { walking: true }, false);
        snap();
      } else frame++;
    }
  }
  begin('guide');
  const guide = planGuide(nav, nav.spawn(), '廚房', M);
  route([...guide]);
  // Replay the guide leader on the same path at the brain's own speed.
  const guideItems = structuredClone(items),
    leader = guideItems.find((f) => f.category === 'dog');
  Object.assign(leader, nav.spawn());
  const brain = makeDogBrain(M, guideItems);
  const trail = [nav.spawn(), ...guide];
  const length = guide.reduce((sum, p, i) => sum + Math.hypot(p.x - trail[i].x, p.y - trail[i].y), 0);
  if (!brain.setGuideRoute(leader.id, trail, length)) throw Error('guide unavailable');
  for (let i = 0; i < Math.ceil(length / (75 * dt)); i++) {
    brain.update(dt);
    clearance(
      brain.poses.find((d) => d.id === leader.id),
      leader.w / 2,
      items,
      record,
      'dog',
    );
    snap();
  }
  let last = nav.spawn();
  for (const [, id] of day) {
    begin('life-' + id);
    const a = station(id, items, nav, last);
    clearance(a.end, 13, items, record, 'owner');
    clearance(a.end, 12, items, record, 'dog');
    if (a.path.length) route([...a.path], items, last);
    last = a.end;
    const q = { ...(a.seat || last), yaw: a.yaw };
    warm(q);
    for (let i = 0; i < 120; i++) {
      tick(
        q,
        {
          seated: !!a.seat,
          seatOffset: a.seat?.seatOffset || 0,
          life: { ...a, t: i * dt, weight: ease(i / 42) },
        },
        i >= 45,
      );
      if (i >= 45) snap();
    }
  }
  function paws(item, rig) {
    rig.root.userData.pawContacts.forEach((down, j) => {
      const hip = rig.root.getObjectByName(
        (j < 2 ? 'front' : 'rear') + '-' + (j % 2 ? 'far' : 'near') + '-hip',
      );
      const v = new V(item.w * (j < 2 ? 0.045 : -0.023), -item.h * 0.401, 0).applyMatrix4(hip.matrixWorld);
      stance('paw' + item.id + j, v, down, 'pawSlide');
      if (down) record('paw', Math.abs(v.y - 0.42));
    });
  }
  for (const item of items.filter((f) => f.category === 'dog')) {
    begin(item.id);
    const brain = makeDogBrain(M, structuredClone(items)),
      game = createDogPlay(),
      rig = makeDogRig(T, item),
      q = { ...start };
    warm(q);
    if (!game.start(brain, q, 'pet', () => true, item.id)) throw Error('pet');
    for (let i = 0; i < 600 && game.phase; i++) {
      brain.update(dt);
      game.tick(dt, brain, q, true);
      const d = brain.poses.find((o) => o.id === item.id);
      rig.root.position.set(d.x, 0, d.y);
      rig.root.rotation.y = -d.heading;
      const interaction = game.pose(d.id);
      rig.update(dt, {
        ...d,
        playMood: interaction?.mood,
        excitement: interaction?.excitement ?? d.excitement,
        viewTarget: interaction ? { x: interaction.look.x, z: interaction.look.y } : null,
      });
      rig.root.updateMatrixWorld(true);
      clearance(d, item.w / 2, items, record, 'dog');
      paws(item, rig);
      advanceOwner(q, [], dt, d);
      const { phase, age } = game,
        bend = phase === 'pet' ? ease(age / 0.9) * ease((PET_TIME - age) / 0.9) : 0,
        palm = phase === 'pet' ? ease((age - 0.35) / 0.8) * ease((PET_TIME - 0.5 - age) / 0.7) : 0;
      const target = pos(rig.root.getObjectByName('head'));
      target.y += 11;
      target.x += 4 * Math.sin(age * 9);
      tick(
        q,
        { play: { phase, age, bend, weight: phase === 'come' ? ease(age / 0.35) : bend, target, hand: palm } },
        bend === 1,
      );
      const hand = new V(0, 0.2, -0.075).applyMatrix4(avatar.playHand.matrixWorld);
      if (bend === 1 && palm === 1) {
        record('hand', hand.distanceTo(target));
        record('approach', Math.hypot(d.x - q.x, d.y - q.y));
      }
      snap(target, hand, rig.root);
    }
  }
  for (const name of ['fetch', 'tug']) {
    begin(name);
    const q = { x: 845, y: 347, yaw: -Math.PI / 2 };
    const brain = makeDogBrain(M, structuredClone(items));
    brain.setLivingRoom({ life: true, needs: true, owner: q, hour: 11 });
    const boxes = obstacles(brain.toyGrid);
    const walls = obstacles({ walls: brain.toyGrid.walls, openings: brain.toyGrid.openings });
    const dogs = items.filter(f => f.category === 'dog').map(item => ({item, rig: makeDogRig(T, item)}));
    const game = toyGame(brain, () => .99);
    const rope = name === 'tug';
    warm(q);
    if (!game.start(rope ? 'rope' : 'ball', q, 0, .08)) throw Error(name + ' unavailable');
    const plan = v => ({ x: v.x, y: v.z, h: v.y });
    const mouth = id => plan(pos(dogs.find(d => d.item.id === id).rig.root.userData.fetchSocket));
    const phases = new Set();
    for (let i = 0; i < 1200 && game.phase; i++) {
      phases.add(game.phase);
      brain.update(dt);
      tick(q);
      clearance(q, 13, items, record, 'owner');
      for (const {item,rig} of dogs) {
        const d = brain.poses.find(p => p.id === item.id);
        const tug = game.phase === 'tug' && game.carrier === d.id ? .45 + game.force / 48 : 0;
        rig.update(dt, {...d, tug});
        rig.root.updateMatrixWorld(true);
        clearance(d, item.w / 2, items, record, 'dog');
        penetration(new V(d.x, item.w / 2, d.y), item.w / 2, walls, record, 'dog');
        paws(item, rig);
      }
      const [a, b] = brain.poses;
      const separation = Math.hypot(a.x - b.x, a.y - b.y);
      row.minGap = Math.min(row.minGap ?? Infinity, separation - (dogs[0].item.w + dogs[1].item.w) / 2);
      const hand = pos(avatar.playHand);
      game.tick(dt, q, plan(hand), mouth, Number(i % 120 > 50));
      const toy = game.toy;
      if (!toy) break;
      const target = new V(toy.x, toy.h, toy.y);
      if (rope) {
        const start = game.looseEnd ?? plan(hand);
        let a = ropePoint(start, toy, game.force, 0, new V());
        penetration(a, 3.7, boxes, record, 'rope');
        for (let j = 1; j <= 12; j++) {
          const b = ropePoint(start, toy, game.force, j / 12, new V());
          const n = Math.ceil(a.distanceTo(b)) || 1;
          for (let k = 0; k <= n; k++)
            penetration(a.clone().lerp(b, k / n), 1.35, boxes, record, 'rope');
          a = b;
        }
        penetration(a, 3.7, boxes, record, 'rope');
        row.force = Math.max(row.force || 0, game.force);
      } else penetration(target, 3.4, boxes, record, 'ball');
      snap(target, hand, dogs.find(d => d.item.id === game.carrier)?.rig.root);
    }
    if (row.minGap < 0) throw Error(name + ' dogs overlap by ' + -row.minGap + ' cm');
    row.phases = [...phases].join('/');
    if (game.phase || (!rope && !game.fetched)) throw Error(name + ' incomplete');
  }
  begin('window');
  const spec = WINDOW_SPECS['客廳臨街窗'],
    g = windowGeometry(
      M.openings.find((o) => o.name === '客廳臨街窗'),
      spec,
    );
  const moves = windowMoves(items, spec, g, () => false);
  const boxes = items.map((f) => {
    const m = moves.get(f.id);
    return m ? { ...f, angle: m.angle, x: f.x + m.dx, y: f.y + m.dy } : f;
  });
  const at = (o) => g.plan(o.along, o.inset);
  const approach = findMapPath(
    createNav(M, () => boxes),
    nav.spawn(),
    at(spec.approach),
    M,
  );
  if (!approach.length) throw Error('window unreachable');
  route([...approach, at(spec.reachAt)], boxes);
  const built = buildSlidingWindow(T, {
    o: M.openings.find((o) => o.name === '客廳臨街窗'),
    spec,
    ang: 0,
    piece(w, h, d, mat, x, z, y) {
      const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      return mesh;
    },
  });
  const seq = createWindowLean(spec);
  seq.start();
  seq.arrived();
  warm({ ...at(spec.reachAt), yaw: g.yawIn });
  for (let i = 0; i < 400 && seq.phase !== 'look'; i++) {
    const s = seq.tick(dt),
      q = { ...at(s), yaw: g.yawIn };
    built.setSash(-s.sash);
    const target = built.pull.getWorldPosition(new V());
    clearance(q, 13, boxes, record, 'owner');
    tick(q, {
      walking: s.walking,
      play: { lean: s.lean, reaches: [{ side: 'R', style: 'grip', target, weight: s.hand, grip: s.grip }] },
    });
    const hand = new V(0, 0.24, 0).applyMatrix4(avatar.playHand.matrixWorld);
    if (s.grip === 1) record('hand', hand.distanceTo(target));
    snap(target, hand);
  }
  // Also drive the brain's actual window approaches, including seat snapping.
  const visitors = makeDogBrain(M, structuredClone(boxes));
  const destinations = spec.dogSeats.map((seat) => {
    const goal = visitors.playPoint(at(seat));
    if (!visitors.playMove(seat.id, goal, 90)) throw Error('window dog route ' + seat.id);
    return { id: seat.id, goal };
  });
  for (let i = 0; i < 600 && destinations.length; i++) {
    visitors.update(dt);
    for (const d of visitors.poses) {
      const idx = destinations.findIndex((o) => o.id === d.id);
      if (idx < 0) continue;
      clearance(d, items.find((f) => f.id === d.id).w / 2, boxes, record, 'dog');
      const { goal } = destinations[idx];
      if (Math.hypot(goal.x - d.x, goal.y - d.y) < 25) {
        visitors.playHold(d.id, 0, 'sit');
        destinations.splice(idx, 1);
      }
    }
    snap();
  }
  if (destinations.length) throw Error('dogs did not arrive');
  for (const r of rows) {
    r.fail =
      Object.keys(limits)
        .filter((k) => r[k] > limits[k] + 1e-6)
        .join(',') || 'PASS';
    for (const k in r) if (typeof r[k] === 'number') r[k] = +r[k].toFixed(3);
  }
  return { rows, shots, limits, stances: stances.filter((s) => s.n >= 7) };
}
export {naturalness} from './motion_natural.mjs';
if (import.meta.main) {
  const result = await audit();
  console.table(result.rows);
  const {naturalness}=await import('./motion_natural.mjs');
  result.natural=await naturalness();
  console.table(result.natural);
  if(result.rows.some(r=>r.fail!=='PASS') || result.natural.some(r=>!r.pass)) process.exitCode=1;
  if (process.argv[2]) {
    writeFileSync(process.argv[2] + '.json', JSON.stringify(result));
    writeFileSync(process.argv[2] + '.svg', sheet(result.shots));
  }
}

// Independent clip replay preserves the 24 owner-route scenarios in audit().
// Sample visible surfaces, including the back during an inverted belly rub.
export function auditDogClips(T, clips, turnAngle){
  const results=[];
  for(const item of items.filter(f=>f.category==='dog')){
    for(const [activity,[state,seconds]] of Object.entries(clips)){
      const {root,update}=makeDogRig(T,item);
      const head=root.getObjectByName('head'),last=new T.Quaternion();
      const hips=['front-near','front-far','rear-near','rear-far'].map(n=>root.getObjectByName(n+'-hip'));
      let penetration=0,pop=0,slide=0,samples=0;
      const anchors=[];
      for(let i=-30;i<=seconds*60;i++){
        const t=i*dt, nest=activity==='nest';
        update(dt,i<0?{state:'stand'}:{activity,actionTime:t,state:nest&&t>=6?'down':state,heading:nest?turnAngle(t):0});
        root.updateMatrixWorld(true);
        const q=head.getWorldQuaternion(new T.Quaternion());
        if(i>-30)pop=Math.max(pop,q.angleTo(last)/dt*180/Math.PI);
        last.copy(q);
        root.traverse(m=>{
          if(!m.isMesh||!m.layers.mask)return;
          const a=m.geometry.attributes.position.array,e=m.matrixWorld.elements;
          for(let j=0;j<a.length;j+=3)
            penetration=Math.max(penetration,-(a[j]*e[1]+a[j+1]*e[5]+a[j+2]*e[9]+e[13]));
        });
        hips.forEach((hip,j)=>{
          const pad=new T.Vector3(item.w*(j<2?.045:-.023),-item.h*.401,0).applyMatrix4(hip.matrixWorld);
          if(pad.y>1){anchors[j]=null;return;}
          const a=anchors[j]??={pad,i};
          if(i-a.i>=6){
            samples++;
            slide=Math.max(slide,Math.hypot(a.pad.x-pad.x,a.pad.z-pad.z));
            anchors[j]={pad,i};
          }
        });
      }
      results.push({id:item.id,activity,penetration,slide,pop,samples});
    }
  }
  return results;
}
