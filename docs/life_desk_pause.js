import { extendedLife, pulse } from './life_story.js';

const options = new URLSearchParams(globalThis.location?.search);
const enabled =
  extendedLife && ['lifeDeskPause', 'lifeTyping', 'lifeNote'].every((k) => options.get(k) !== 'off');
const start = 11.15,
  duration = 6;

function nearby(dog, x, z, yaw) {
  if (
    dog?.id !== '狗-2' ||
    dog.activity !== 'desk' ||
    dog.speed ||
    dog.airborne ||
    !['down', 'sit'].includes(dog.state)
  )
    return false;
  const dx = dog.x - x,
    dz = dog.y - z;
  const side = dx * Math.cos(yaw) + dz * Math.sin(yaw);
  const forward = dx * Math.sin(yaw) - dz * Math.cos(yaw);
  return Math.hypot(dx, dz) < 123 && side > 40 && Math.atan2(side, forward) < 2.27;
}

// Only respond once settled. Never change the approach or the task's state.
export function deskResponse(room, dog) {
  const owner = room?.ownerActivity;
  if (
    !enabled ||
    !room?.needs ||
    room.busy ||
    owner?.id !== 'desk' ||
    !Number.isFinite(owner.t) ||
    !nearby(dog, owner.x, owner.y, owner.yaw)
  )
    return;
  const listen = pulse(owner.t - start, 1.35, 5.2, 0.83);
  if (!listen) return;
  if (listen > 0.14) dog.state = 'sit';
  dog.focus = { x: owner.x, y: owner.y, height: 35 + 90 * listen };
  dog.excitement = Math.max(dog.excitement, 0.6 * listen);
}

// Latch the seated target once. A recalled companion cannot pull the wrist
// across the room. Resume at the same key, not six seconds further ahead.
export function deskBreak() {
  let turn,
    dx,
    dz,
    last = -1;
  return (life, dogs, x, z) => {
    if (!enabled || life?.id !== 'desk' || !life.seat?.panel || !life.choreography || life.t < start) {
      turn = undefined;
      last = -1;
      return life;
    }
    const elapsed = life.t - start;
    if (last < 0 || elapsed < last) {
      const dog = elapsed < 0.3 && dogs.find((d) => nearby(d, x, z, life.yaw));
      if (dog) {
        dx = dog.x - x;
        dz = dog.y - z;
        turn = Math.atan2(
          dx * Math.cos(life.yaw) + dz * Math.sin(life.yaw),
          dx * Math.sin(life.yaw) - dz * Math.cos(life.yaw),
        );
      } else turn = undefined;
    }
    last = elapsed;
    if (!turn) return life;
    const t = life.t - Math.min(elapsed, duration);
    return elapsed >= duration
      ? { ...life, t, trailTime: life.t }
      : { ...life, t, trailTime: life.t, pause: { elapsed, turn, dx, dz } };
  };
}

export function deskWave(T, root, head) {
  let spine = head;
  while (spine && spine.name !== 'Abdomen') spine = spine.parent;
  const eye = new T.Vector3(),
    target = new T.Vector3();
  const up = new T.Vector3(0, 1, 0),
    side = new T.Vector3(1, 0, 0);
  const q = new T.Quaternion(),
    hand = new T.Quaternion();
  return (pose, points, frame, arms) => {
    if (!pose.pause || !spine) return;
    const { elapsed: t, turn } = pose.pause;
    const reach = pulse(t, 0.05, 5.95, 1.35);
    frame.wave = reach;
    const body = pulse(t, 0.22, 5.64, 1.39) * pose.weight;
    const look = pulse(t, 0.12, 5.72, 1.52) * pose.weight;
    const wave = pulse(t, 1.62, 4.33, 0.61) * Math.sin((t - 1.62) * 5.1);
    arms.turn(spine, q.setFromAxisAngle(up, -turn * 0.43 * body));
    arms.turn(head.parent, q.setFromAxisAngle(up, -turn * 0.22 * look));
    arms.turn(head, q.setFromAxisAngle(up, -turn * 0.35 * look));
    side
      .set(1, 0, 0)
      .applyQuaternion(root.quaternion)
      .applyAxisAngle(up, -turn * look);
    arms.turn(head, q.setFromAxisAngle(side, -0.58 * look));
    head.localToWorld(eye.set(0, 0.211, 0.256));
    target
      .set(root.position.x + pose.pause.dx, 37, root.position.z + pose.pause.dz)
      .sub(eye)
      .normalize();
    side.set(0, -0.09, 1).transformDirection(head.matrixWorld);
    arms.turn(head, q.setFromUnitVectors(side, target), look);
    // Keep the eye line close to horizontal through the over-shoulder turn.
    eye.set(0, 0, 1).transformDirection(head.matrixWorld);
    target.set(eye.z, 0, -eye.x).normalize();
    side.set(1, 0, 0).transformDirection(head.matrixWorld);
    arms.turn(head, q.setFromUnitVectors(side, target), 0.9 * look);
    const arc = Math.sin(Math.PI * reach);
    points[0] = [-7.8 + 6 * reach, 31 - 14 * reach, 83.92 - 15 * reach + 7 * arc];
    // Blend from the existing mouse approach, after all keys have sprung up. A relaxed wave:
    // elbow low, forearm up, the open palm towards her, a small sway from side to side.
    const wrist = points[1];
    wrist[0] += (46 - wrist[0]) * reach + 6 * arc + 3 * wave;
    wrist[1] += (-17 - wrist[1]) * reach;
    wrist[2] += (114 - wrist[2]) * reach + 5 * arc;
    hand
      .copy(root.quaternion)
      .multiply(q.setFromAxisAngle(up, -turn * 0.85))
      .multiply(q.setFromAxisAngle(side.set(0, 0, 1), 0.3 - 0.24 * wave))
      .multiply(q.setFromAxisAngle(side.set(1, 0, 0), -0.32));
    frame.hands[1].slerp(hand, reach);
  };
}
