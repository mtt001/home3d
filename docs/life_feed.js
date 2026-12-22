import { trackMeal } from './life_gate_view.js';
import { landings, growPile, settledGrains, grainPath } from './life_feed_landing.js';
import { feedLid, lidEnabled } from './life_feed_lid.js';
import {
  dispenser,
  refill,
  serving as portionSize,
  eatenFraction,
  portions,
  showPortions,
  release,
  interval,
  slots,
  flight,
  pourDuration,
  maxTip,
} from './life_portions.js';
import { feedHandles, handled, feedShift } from './life_feed_handles.js';
import { bowlGaze, watchBowls } from './life_feed_gaze.js';
// Two servings in the existing 14-second wait / sit / eat sequence.
import { smooth } from './life_story.js';
export const serving = new URLSearchParams(globalThis.location?.search).get('lifeServe') !== 'off';

export function makeServings(T, { base, right, mesh, root, head }) {
  trackMeal(root, base);
  const jar = new T.Group();
  right.add(jar);
  jar.name = handled ? 'life-feed-vessel' : 'life-feed-jar';
  jar.position.set(-7, 0, 0);
  const lathe = (p, profile, color, x, y, z) =>
    mesh(
      p,
      new T.LatheGeometry(
        profile.map(([r, h]) => new T.Vector2(r, h)),
        24,
      ),
      color,
      x,
      y,
      z,
    );
  const shell = lathe(
    jar,
    [
      [0, -10],
      [5.4, -10],
      [6.5, -9],
      [6.5, 6],
      [5, 8],
      [4, 8],
      [4, 10],
      [3.5, 10],
      [3.5, 8],
      [5.7, 5],
      [5.7, -8],
      [0, -8],
    ],
    0x227888,
    0,
    0,
    0,
  );
  mesh(jar, new T.TorusGeometry(3.94, 0.48, 7, 24), 0xffce76, 0, 9.6, 0).rotation.x = Math.PI / 2;
  const spout = new T.Group();
  jar.add(spout);
  spout.position.set(0, 10, -3.45);
  spout.name = 'life-feed-spout';
  const badge = (x, y, r) => (mesh(jar, new T.SphereGeometry(r, 10, 7), 0xffebbd, x, y, 6.36).scale.z = 0.32);
  badge(0, 0, 2.24);
  for (const x of [-2.45, 0, 2.45]) badge(x, 3.8 - 0.45 * Math.abs(x), 1.03);
  const handles = handled && feedHandles(T, root, right, jar, mesh);
  const lid = handled && lidEnabled && feedLid(T, jar, mesh, lathe, shell.scale.x);
  const meals = [-13, 14].map((x, i) => {
    // Flare the foot below the 6 cm underside. Keep the interior and rim fixed.
    const bowl = lathe(
      base,
      [
        [0, 0],
        [7.8, 0],
        [7.8, 0.8],
        [5.8, 5.4],
        [6.4, 6],
        [8, 6],
        [10, 13.6],
        [9.8, 14],
        [9, 14],
        [7, 7],
        [0, 7],
      ],
      i ? 0x55bcb7 : 0xec9d5c,
      x,
      0,
      -38,
    );
    mesh(bowl, new T.TorusGeometry(9.5, 0.62, 7, 24), 0xfff3dd, 0, 14, 0).rotation.x = Math.PI / 2;
    const mound = mesh(bowl, new T.SphereGeometry(8.6, 18, 9), 0x9c5221, 0, 8, 0);
    mound.name = 'life-serving-' + i;
    return mound;
  });
  // One instanced mesh for both textured piles and the falling pellets.
  const grains = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ roughness: 0.91 }),
    84 + slots,
  );
  grains.name = 'life-feed-grains';
  grains.frustumCulled = false;
  base.add(grains);
  const m = new T.Matrix4(),
    start = new T.Vector3(),
    q = new T.Quaternion(),
    axis = new T.Vector3(1, 0, 0);
  for (let i = 0; i < 84 + slots; i++)
    grains.setColorAt(i, new T.Color([0xe6a350, 0xb96426, 0x834320][i % 3]));
  const stock = showPortions && portions(T, jar, shell, grains, spout, lathe);
  const hands = [-1, 1].map((s) =>
    new T.Quaternion().setFromRotationMatrix(
      new T.Matrix4().makeBasis(new T.Vector3(0, -s, 0), new T.Vector3(0, 0, -1), new T.Vector3(s, 0, 0)),
    ),
  );
  const look = head && watchBowls && bowlGaze(T, root, head);
  const frame = { hands: [new T.Quaternion(), new T.Quaternion()], brace: 0 };
  function prepare(t, points, arms, weight, dining) {
    const { x: center, depth, height, pour } = dispenser(t, dining);
    const brace = smooth((t - 1.45) / 0.92);
    const offset = handles ? handles.locate(pour) : null;
    const x = center + 7,
      f = depth + (offset?.z ?? 0),
      h = height - (offset?.y ?? 0);
    // Move each wrist to its side of the grip, turning with the jar.
    const [[lx, lz], [rx, rz]] = handles ? feedShift : [[0, 0], [0, 0]];
    const tip = 0.68 * pour,
      beside = (dx, dz) => [dx, -dz * Math.cos(tip), dz * Math.sin(tip)];
    points[1] = beside(rx, rz).map((v, i) => v + [x, f, h][i]);
    const support = beside(lx, lz).map((v, i) => v + [x - 14, f, h][i]);
    for (let i = 0; i < 3; i++)
      points[0][i] += (support[i] - points[0][i]) * (handles ? smooth(brace / 0.73) : brace);
    frame.brace = brace;
    if (look) look(t, arms, weight * brace);
    else if (head)
      arms.turn(
        head,
        q.setFromAxisAngle(start.copy(axis).applyQuaternion(root.quaternion), -0.32 * weight * brace),
      );
    jar.rotation.x = -maxTip * pour;
    if (lid) lid(-jar.rotation.x);
    for (let i = 0; i < 2; i++)
      frame.hands[i]
        .copy(root.quaternion)
        .multiply(q.setFromAxisAngle(axis, 0.24 * pour))
        .multiply(hands[i]);
    if (handles) handles.update(frame, points);
    return frame;
  }
  function update(time, weight, motion, pose) {
    const t = time % 14;
    if (stock) stock(t, pose?.dining);
    base.worldToLocal(spout.getWorldPosition(start));
    let count = 0;
    function pellet(x, y, z, r) {
      grains.setMatrixAt(count++, m.makeScale(r, 0.78 * r, r).setPosition(x, y, z));
    }
    for (let j = 0; j < 2; j++) {
      const meal = meals[j],
        x = meal.parent.position.x;
      const elapsed = t - release(j);
      const remaining = pose?.dining?.remaining?.[j] ?? 0;
      const countToPour = refill(pose?.dining, j);
      const duration = pourDuration - (portionSize - countToPour) * interval;
      const loaded = countToPour ? remaining + (1 - remaining) * smooth((elapsed - flight) / duration) : 1;
      const fill = loaded * (1 - (pose?.dining?.eaten[j] ?? eatenFraction(t, j)));
      meal.visible = fill > 0;
      growPile(meal, remaining ? 3 : elapsed, fill);
      if (fill > 0 && landings) settledGrains(pellet, meal, elapsed, fill, portionSize - countToPour);
      else if (fill > 0)
        for (let i = 0; i < 42; i++) {
          const a = i * 2.4,
            u = Math.sqrt(i / 42),
            r = 7.7 * u * meal.scale.x;
          pellet(
            x + r * Math.cos(a),
            meal.position.y + meal.scale.y * 8.6 * Math.sqrt(1 - u * u),
            -38 + r * Math.sin(a),
            0.98 * smooth(fill * 8),
          );
        }
      // Stagger release and allow the last pellets to land after the flow stops.
      for (let i = 0; i < slots; i++) {
        const age = elapsed - i * interval;
        const launch = elapsed - (age % flight);
        if (age < 0 || launch > duration) continue;
        if (landings) {
          grainPath(pellet, meal, portionSize - countToPour + Math.round(launch / interval), (age % flight) - flight, start, 1);
          continue;
        }
        const u = (age % flight) / flight;
        pellet(
          start.x + (x - start.x + 3 * Math.sin(i * 5)) * u,
          start.y + (meal.position.y + 2 - start.y) * u * u,
          start.z + (-38 - start.z + 3 * Math.cos(i * 3)) * u,
          1.03,
        );
      }
    }
    grains.count = count;
    grains.instanceMatrix.needsUpdate = true;
  }
  update.serve = prepare;
  return update;
}
