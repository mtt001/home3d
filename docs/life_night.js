// Centimetres in the sofa frame. Shared by the bed meshes and dog navigation.
import { extendedLife, smooth } from './life_story.js';
import { makePillow, sideRest, bedMotion, reclineAmount } from './life_rest.js';
import { sofaPoint, seatSupport } from './dog_sofa.js';
export const mats = [
  [36, 107],
  [-64, 87],
];
// Where each dog sleeps: open side of the daybed, clear of the backrest. `from` is the
// floor cell each one jumps from, on the open room side; neither way crosses him.
const bedSpots = [
  { at: [-35, -55], from: [-136, -30], height: 41, loaf: true },
  // Past the foot of where he sits and lies, so neither pose puts her inside him.
  { at: [-35, 68], from: [4, 137], height: 36 },
];
// He lies still on the pillow from this many seconds into the scene.
export const SETTLED = 5.6;
// The places behind him are reached across the open mattress, so the dogs go up first: he sits on the
// edge and waits for them, fourteen seconds at most (one crossing the flat needs up to thirteen). Once he is lying every way up is over him or through
// where his legs swing, so a later dog keeps to its mat.
export const EDGE = 0.9;   // seconds into going to bed: sitting on the edge, legs still down
export const SAT_UP = 3.6;  // seconds into waking: his legs are over the side, the foot of the bed is clear
// `stir`: a dog was asked for at night (life_companions.js). He sits up on the edge so that she gets down,
// or back up, behind him, and then lies down again.
export const bedWait = { dogs: false, spent: 0, stir: false };
export function heldAtEdge(elapsed, dt) {
  if (!(elapsed > 0)) bedWait.spent = 0;
  if (bedWait.stir && elapsed > EDGE) return Math.max(EDGE, Math.min(elapsed, SETTLED - 0.3) - dt * 1.5);
  if (!bedWait.dogs || elapsed + dt <= EDGE || bedWait.spent >= 14) return elapsed + dt;
  bedWait.spent += dt;
  return Math.max(elapsed, EDGE);
}
export function bedPlace(bed, index) {
  const spot = bedSpots[index % 2];
  return {
    top: seatSupport(bed),
    seat: sofaPoint(bed, ...spot.at),
    takeoff: sofaPoint(bed, ...spot.from),
    height: spot.height + (bed.elev || 0),
    loaf: !!spot.loaf,
    // Across the mattress from take-off to seat, and how much of that is floor (dog_sofa.js jumps by it).
    ...(Math.abs(spot.from[1]) > bed.d / 2
      ? { run: Math.abs(spot.at[1] - spot.from[1]), lip: Math.abs(spot.from[1]) - bed.d / 2 }
      : { run: Math.abs(spot.at[0] - spot.from[0]), lip: Math.max(12, Math.abs(spot.from[0]) - bed.w / 2) }),
    // Sara faces the other way, tail clear of the quilt.
    facing: (bed.angle || 0) + (index % 2 ? -Math.PI / 2 : Math.PI / 2),
  };
}
// Waking, both stand where his hands reach them: one each side of his knees, the second clear of the
// folding chair (客廳-3).
export function rendezvous(owner, index) {
  if (owner.id === 'sleep') return spot(owner, ...mats[index % 2]);
  if (!index) return spot(owner, 16, 87);
  // The walking grid puts 莎拉 either out of his reach or nose-first into the chair, so from the floor
  // cell she shifts the last 8 cm to where she greets him.
  const { point } = spot(owner, -24, 87);
  const greet = spot(owner, -20, 76);
  return { ...greet, point, stand: greet.point };
}
// After the petting 莎拉 is on the side he leaves by: she moves out of his way, lying along his route.
export const MAKE_WAY = 17.5;
export const wakeAside = (owner) => spot(owner, -78, 70, owner.yaw + 0.63);
function spot(owner, side, forward, heading) {
  const c = Math.cos(owner.yaw),
    s = Math.sin(owner.yaw);
  const point = { x: owner.x + side * c + forward * s, y: owner.y + side * s - forward * c };
  return { point, owner, heading: heading ?? Math.atan2(owner.y - point.y, owner.x - point.x) };
}
export function dim(p) {
  if (!p) return 0;
  if (!extendedLife) return p.id === 'sleep' ? p.weight * Math.min(1, Math.max(0, (p.t - 1) / 3)) : 0;
  if (p.id === 'sleep') return p.weight * (0.32 + 0.54 * smooth((p.t - 1) / 4));
  // Before 06:00 only a low light: the dogs are still asleep.
  if (p.dawn) return p.weight * (p.id === 'wake' ? 0.86 - 0.36 * smooth(p.t / 5) : 0.5);
  if (p.id === 'wake') return p.weight * 0.86 * (1 - smooth(p.t / 5));
  return p.weight * ({ tv: 0.18, brush: 0.32 }[p.id] || 0);
}
export function nightProps(T, id, { base, right, left, cup, box, mesh }) {
  if (id === 'brush') {
    box(right, 0x41abb9, 0, 0, 4, 1.4, 1.4, 17);
    box(right, 0xf8f8ee, 0, 1, 11, 1.5, 1.7, 3);
    cup(left, 0x517483, 0, 0, 0, 3.6, 9, 3);
    return (t) => {
      right.rotation.y = -0.34 + 0.12 * Math.sin(t * 11);
      right.rotation.x = -0.27;
    };
  }
  if (id !== 'sleep' && id !== 'wake') return;
  for (const [i, [x, f]] of mats.entries()) {
    const pad = mesh(base, new T.SphereGeometry(1, 18, 8), i ? 0xc88a7d : 0x638ca2, x, 2, -f);
    pad.scale.set(31, 3, 27);
    const edge = mesh(base, new T.TorusGeometry(26, 4, 7, 24), i ? 0x9c5549 : 0x396378, x, 4, -f);
    edge.rotation.x = Math.PI / 2;
    edge.scale.y = 0.86;
  }
  if (sideRest) return makePillow(T, base, mesh);
  const pillow = mesh(base, new T.SphereGeometry(1, 16, 8), 0xffebda, -63, 47, 44);
  pillow.scale.set(19, 7, 27);
}
// Roll about the seated hip. Restore the exact bind frame before the next
// mixer/grounding pass, including on manual cancellation and hidden frames.
export function recliner(T, model) {
  const pos = new T.Vector3(),
    q = new T.Quaternion(),
    roll = new T.Quaternion(),
    axis = new T.Vector3(0, 0, 1);
  // A removable cloth mask sits on the existing head fitting. The baked
  // portrait and its idle blink animation remain untouched.
  let applied = false,
    mask;
  function sleepMask(k) {
    if (!mask) {
      const fit = model.getObjectByName('head-fit');
      if (!fit) return;
      mask = new T.Group();
      mask.name = 'life-sleep-mask';
      fit.add(mask);
      const cloth = new T.MeshStandardMaterial({
        color: sideRest ? 0x85b8cb : 0x31515e,
        roughness: 1,
        transparent: sideRest,
      });
      for (const side of [-1, 1]) {
        const pad = new T.Mesh(new T.SphereGeometry(1, 16, 8), cloth);
        pad.scale.set(0.235, 0.131, 0.058);
        pad.position.set(0.19 * side, 0.15, 0.413);
        pad.rotation.y = side * 0.46;
        mask.add(pad);
      }
      const band = new T.Mesh(new T.TorusGeometry(0.446, 0.03, 6, 32), cloth);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.15, 0.025);
      mask.add(band);
    }
    mask.visible = true;
    mask.scale.setScalar(0.86 + 0.14 * smooth((k - 0.26) / 0.58));
  }
  function restore() {
    if (!applied) return;
    if (mask) mask.visible = false;
    model.position.copy(pos);
    model.quaternion.copy(q);
    applied = false;
  }
  function apply(p) {
    if (!extendedLife || !model || !['sleep', 'wake'].includes(p.id)) return;
    const beat = sideRest && bedMotion(p);
    const k = beat ? beat.roll : reclineAmount(p);
    if (!k) return;
    if (!beat && k > 0.26) sleepMask(k);
    if (beat) {
      const cover = p.id === 'sleep' ? smooth((p.t - 5.22) / 0.68) : 1 - smooth((p.t - 0.62) / 0.43);
      if (cover > 0) {
        sleepMask(1);
        mask?.position.set(0, (1 - cover) * 0.62, 0);
        if (mask) {
          mask.scale.setScalar(1 - 0.34 * (1 - cover) ** 2);
          mask.children[0].material.opacity = smooth(cover / 0.32);
        }
      }
    }
    pos.copy(model.position);
    q.copy(model.quaternion);
    applied = true;
    roll.setFromAxisAngle(axis, k * 1.53);
    model.position.y -= 52;
    model.position.applyQuaternion(roll);
    model.position.y += 52 + 12 * k + (beat ? 0 : 3 * Math.sin(Math.PI * k));
    model.position.z += 45 * (beat ? beat.slide : k);
    model.position.x += 10 * k;
    model.quaternion.premultiply(roll);
    model.updateMatrixWorld(true);
  }
  return { apply, restore };
}
