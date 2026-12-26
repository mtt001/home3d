import { action, smooth, pulse } from './life_story.js';
export const showPortions = new URLSearchParams(globalThis.location?.search).get('lifePortions') !== 'off';

// The 24 airborne slots repeat every 390 ms during each 1.39 s pour.
export const maxTip = 2.08;
export const slots = 24,
  flight = 0.39,
  interval = flight / slots;
export const pourDuration = 1.39;
export const serving = Math.floor(pourDuration / interval) + 1;
const capacity = serving * 2;
export const release = (side) => 3.61 + side * 5;

const options = new URLSearchParams(globalThis.location?.search);
export const bitePortions = ['lifeFeedBites', 'lifeLandings', 'lifeBitePortions'].every(key => options.get(key) !== 'off');

// Pause depletion while the muzzle lifts between mouthfuls.
export function eatenFraction(time, index) {
  const t = time - index * 0.15;
  if (!bitePortions) return smooth((t - 11.12) / 2.63);
  return (smooth((t - 11.45) / 0.39) + smooth((t - 12.33) / 0.4) + smooth((t - 13.2) / 0.55)) / 3;
}

export function refill(dining, side) {
  return Math.round(serving * (1 - (dining?.remaining?.[side] ?? 0)));
}

function tip(start, count, t) {
  // Keep the opening arc and shorten the hold by the omitted pellets.
  return count ? pulse(t, start, start + 3 - (serving - count) * interval, 0.6) : 0;
}

// Owner-local centimetres shared by the hand targets and the dogs' gaze.
export function dispenser(time, dining) {
  const { t, side } = action('feed', time);
  const pour = tip(3, refill(dining, 0), t) + tip(8, refill(dining, 1), t);
  return { t, pour, x: -13 + 27 * side, depth: 36 - 5 * pour, height: 106 - 56 * pour };
}

export function portions(T, jar, shell, grains, mouth, lathe) {
  const width = shell.scale.x;
  shell.material.transparent = true;
  shell.material.depthWrite = false;
  shell.material.roughness = 0.24;
  shell.material.color.setHex(0x50b9bb);
  const band = (profile, color) => {
    lathe(jar, profile, color, 0, 0, 0).scale.x = width;
  };
  band(
    [
      [0, -10.05],
      [5.45, -10.05],
      [6.57, -9],
      [6.57, -7.7],
      [0, -7.7],
    ],
    0x196777,
  );
  band(
    [
      [6.57, 5.25],
      [6.57, 6],
      [5, 8.05],
      [4.05, 8.05],
      [4.05, 9.5],
      [3.46, 9.5],
      [3.46, 8],
      [5.7, 5.25],
      [6.57, 5.25],
    ],
    0x196777,
  );
  for (const y of [-7.65, 5.22])
    band(
      [
        [6.6, y - 0.18],
        [6.6, y + 0.18],
      ],
      0xffc66b,
    );

  const stock = new T.InstancedMesh(grains.geometry, grains.material, capacity);
  stock.name = 'life-feed-stock';
  stock.frustumCulled = false;
  stock.instanceMatrix.setUsage(T.DynamicDrawUsage);
  jar.add(stock);
  const cells = [];
  for (let i = 0; i < capacity; i++) {
    const layer = Math.floor(i / 20),
      j = i % 20;
    const r = j === 0 ? 0 : j <= 6 ? 2.23 : 4.49;
    const a = layer * 1.21 + (j * 2 * Math.PI) / (j <= 6 ? 6 : 13);
    cells.push(new T.Vector3(Math.cos(a) * r * width, -6.93 + 1.465 * layer, Math.sin(a) * r));
    stock.setColorAt(i, new T.Color([0xe79942, 0x995021, 0xffc56e, 0xbb682b][i % 4]));
  }
  // Rank cells by world height at maximum tilt. The bottom half settles
  // against the downhill wall, then falls back to the base between bowls.
  const cos = Math.cos(maxTip),
    sin = Math.sin(maxTip);
  const height = (p) => cos * p.y + sin * p.z;
  const tilted = cells.slice().sort((a, b) => height(a) - height(b));
  // A full jar occupies the same cells regardless of orientation. Only the
  // remaining portion needs to resettle. Shorten crossing paths once at build.
  const upright = cells.slice(0, serving);
  for (let pass = 0; pass < 3; pass++)
    for (let i = 0; i < serving; i++)
      for (let j = 0; j < i; j++) {
        const a = upright[i],
          b = upright[j];
        if (
          a.distanceToSquared(tilted[i]) + b.distanceToSquared(tilted[j]) >
          a.distanceToSquared(tilted[j]) + b.distanceToSquared(tilted[i])
        ) {
          upright[i] = b;
          upright[j] = a;
        }
      }
  const mat = new T.Matrix4(),
    pos = new T.Vector3(),
    throat = new T.Vector3();
  const countFor = (t, side) =>
    Math.max(0, Math.min(serving, Math.floor((t - release(side)) / interval + 1e-9) + 1));
  let lastPose, lastFirst, lastSecond, lastLoad;
  return (t, dining) => {
    // A carried portion stays visible instead of frosting over at the cut.
    const load = dining?.loaded ?? capacity;
    const reveal = dining?.loaded == null ? pulse(t, 0, 14, 1.1)
      : dining.reloaded ? smooth(t / 1.1) : 1;
    shell.material.opacity = 1 - 0.86 * reveal;

    const first = refill(dining, 0), second = refill(dining, 1);
    const count = load - Math.min(first, countFor(t, 0)) - Math.min(second, countFor(t, 1));
    stock.count = count;
    // The first tilt can now start with half a jar. Only cache a static
    // arrangement while the wrist is level, including after a skipped pour.
    const pose = jar.rotation.x === 0 ? -count : t;
    if (!count || (lastPose === pose && lastFirst === first && lastSecond === second && lastLoad === load)) return;
    lastLoad = load;
    lastFirst = first;
    lastSecond = second;
    lastPose = pose;
    const tilt = smooth(-jar.rotation.x / maxTip);
    for (let i = 0; i < count; i++) {
      const ordinal = load - 1 - i;
      const until = ordinal < first ? release(0) + ordinal * interval - t
        : ordinal < first + second ? release(1) + (ordinal - first) * interval - t : Infinity;
      pos.copy(tilted[i]);
      // A partial top-up can leave more than half a jar. Settle its upper
      // layers too, keeping the lower matched positions from the full pour.
      if (count < capacity) pos.lerp(upright[i] ?? cells[i], 1 - tilt);
      if (until < 0.32) {
        // A short funnel draws pellets to the same lip as the airborne stream.
        throat.set(0.92 * Math.cos(i * 2.4) * width, 7.5, -1.75 + 0.77 * Math.sin(i * 2.4));
        pos.lerp(throat, smooth((0.32 - until) / 0.23));
        pos.lerp(mouth.position, smooth((0.09 - until) / 0.09));
      }
      stock.setMatrixAt(i, mat.makeScale(1.15 * width, 0.93, 1.15).setPosition(pos));
    }
    stock.instanceMatrix.needsUpdate = true;
  };
}
