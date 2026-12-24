// Small relaxed movement on top of a held daily-life pose: breathing, slow weight shifts, glances
// at a dog and now and then a shoulder. It turns only the trunk, shoulders and neck, then puts both
// hands back exactly where the scene had them, so grips and contacts stay. Hips and feet never move.
import { solveTwoBone } from './avatar_rig.js';

// Scenes that otherwise hold the trunk still for more than a few seconds. `from`: scene seconds
// before which the choreography still owns him. `breath`: only breathing here; life_seated handles seated gestures.
export const ALIVE = { wake: { from: 5 }, pad: { breath: true, look: true }, read: { breath: true, look: true }, desk: { breath: true, look: true }, tv: { breath: true }, sleep: { breath: true, from: 6 } };

const ease = (x) => { const k = x < 0 ? 0 : x > 1 ? 1 : x; return k * k * (3 - 2 * k); };
const clamp = (x, a) => Math.max(-a, Math.min(a, x));

export function createAlive(T, root, arms, bones, seed = 0x5eed) {
  const { abdomen, torso } = bones;
  const sides = [arms?.sides?.L, arms?.sides?.R];
  if (!abdomen || !torso || !sides.every((s) => s?.arm && s.fore && s.palm)) return null;
  const find = (from, name) => { let hit = null; from.traverse((n) => { if (!hit && n.isBone && name.test(n.name)) hit = n; }); return hit; };
  const neck = find(torso, /^neck/i), head = find(torso, /^head$/i);
  const shoulders = sides.map((s) => (s.arm.parent !== torso && s.arm.parent?.isBone ? s.arm.parent : null));
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Offsets (radians): side lean, forward lean, twist, head yaw, head pitch, left and right shoulder.
  const from = new Float64Array(7), to = new Float64Array(7), now = new Float64Array(7);
  let clock = 0, move = 1, wait = 0, breath = 0, period = 4.4, lean = 1;
  function choose(dogYaw) {
    from.set(now);
    lean = -lean;   // always across, so no two poses in a row look alike
    to[0] = lean * (.014 + .016 * random());
    to[1] = .022 * (2 * random() - 1);
    to[2] = .022 * (2 * random() - 1);
    const look = random() < .45 && dogYaw != null;
    to[3] = look ? clamp(dogYaw, .4) : .11 * (2 * random() - 1);
    to[4] = look ? -.08 : .05 * (2 * random() - 1);
    to[5] = random() < .2 ? .06 : 0;
    to[6] = random() < .2 ? .06 : 0;
    clock = 0;
    move = Math.max(1.3 + 1.2 * random(), 5 * Math.abs(to[3] - from[3]));   // a longer turn takes longer
    wait = .8 + 2.4 * random();
  }
  const palm = [new T.Vector3(), new T.Vector3()], elbow = [new T.Vector3(), new T.Vector3()];
  const held = [new T.Quaternion(), new T.Quaternion()];
  const x = new T.Vector3(), up = new T.Vector3(), front = new T.Vector3();
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), pole = new T.Vector3();
  const q = new T.Quaternion(), r = new T.Quaternion();
  const solved = { elbow: { x: 0, y: 0, z: 0 }, wrist: { x: 0, y: 0, z: 0 } };
  const turn = (bone, axis, angle) => { if (bone && angle) arms.turn(bone, q.setFromAxisAngle(axis, angle)); };
  function swing(bone, end, target) {
    bone.getWorldPosition(a);
    end.getWorldPosition(b).sub(a).normalize();
    c.copy(target).sub(a).normalize();
    arms.turn(bone, r.setFromUnitVectors(b, c));
  }
  // `dogYaw`: where the nearest dog is, as a head turn from straight ahead (left positive), or null.
  return function alive(dt, life, dogYaw = null) {
    const kind = life && ALIVE[life.id];
    if (!kind || !(dt > 0)) return;
    const gain = life.weight * (kind.from == null ? 1 : ease((life.t - kind.from) / 2));
    breath += dt / period;
    if (breath >= 1) { breath -= 1; period = 4 + 1.2 * random(); }
    clock += dt;
    if (clock >= move + wait) choose(dogYaw);
    const k = ease(clock / move);
    for (let i = 0; i < 7; i++) now[i] = from[i] + (to[i] - from[i]) * k;
    if (!(gain > 0)) return;
    const pose = kind.breath ? 0 : gain;
    const seated = kind.breath && life.id !== 'sleep';
    const time = life.trailTime ?? life.t;
    const phase = seated ? time / 4.6 + .065 * Math.sin(time * .39) : breath;
    const lift = (seated ? -.013 : -.009) * gain * Math.sin(phase * 2 * Math.PI);
    const shoulder = seated ? .7 * lift : 0;

    root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      sides[i].palm.getWorldPosition(palm[i]);
      sides[i].palm.getWorldQuaternion(held[i]);
      sides[i].fore.getWorldPosition(elbow[i]);
    }
    // His own axes, so that it also holds when he lies on his side.
    sides[1].arm.getWorldPosition(x).sub(sides[0].arm.getWorldPosition(a)).normalize();
    (head ?? torso).getWorldPosition(up).sub(abdomen.getWorldPosition(a)).normalize();
    front.crossVectors(up, x).normalize();

    turn(abdomen, front, .6 * pose * now[0]);
    turn(torso, front, .4 * pose * now[0]);
    turn(abdomen, x, pose * now[1]);
    turn(torso, up, pose * now[2]);
    turn(torso, x, lift);
    // Sitting over a book or a screen for minutes, he still lifts and turns his head.
    const glance = kind.look ? 2 * gain : pose;
    turn(neck, up, .4 * glance * now[3] - .5 * pose * now[2]);
    turn(head, up, .6 * glance * now[3] - .5 * pose * now[2]);
    turn(head, x, glance * now[4] - .5 * lift);
    turn(shoulders[0], front, -pose * now[5] + shoulder);
    turn(shoulders[1], front, pose * now[6] - shoulder);

    // Hands back where they were; the elbow stays on the side it was.
    for (let i = 0; i < 2; i++) {
      const { arm, fore, palm: hand } = sides[i];
      arm.getWorldPosition(a);
      fore.getWorldPosition(b);
      const upper = a.distanceTo(b), lower = b.distanceTo(hand.getWorldPosition(c));
      pole.copy(elbow[i]).sub(a);
      solveTwoBone(a, upper, lower, palm[i], pole, solved, 1);
      swing(arm, fore, pole.copy(solved.elbow));
      swing(fore, hand, pole.copy(solved.wrist));
      hand.getWorldQuaternion(r).invert().premultiply(held[i]);
      arms.turn(hand, r);
    }
  };
}
