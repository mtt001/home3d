// Use the actual book frame after both wrists have settled. The head turns
// after the eyes, without disturbing the page edge held by the right hand.
import { downwardGaze, readerSide, watchBook } from './life_feed_gaze.js';
import { smooth } from './life_story.js';

// Keep this state local to one avatar. A late arrival or interruption
// eases in and out without mutating the Life scheduler's current pose.
export function readerFocus() {
  let presence = 0;
  return (life, dogs, x, z, dt) => {
    if (!watchBook || life?.id !== 'read') {
      presence = 0;
      return life;
    }
    const onLap = dogs.some(
      (d) =>
        d?.id === '狗-2' &&
        d.state === 'down' &&
        !d.airborne &&
        Math.abs(d.elevation - 56) < 0.1 &&
        Math.hypot(d.x - x, d.y - z) < 25,
    );
    presence = Math.max(0, Math.min(1, presence + ((onLap ? 1 : -1) * dt) / 0.76));
    const beat = life.t % 10;
    const glance = smooth(presence) * smooth((beat - 6.18) / 0.97) * smooth((8.62 - beat) / 1.07);
    return presence ? { ...life, readerLap: presence, readerGlance: glance } : life;
  };
}

export function readerGaze(T, root, head, left) {
  const book = left.getObjectByName('life-leaf').parent;
  const track = downwardGaze(T, root, head);
  const point = new T.Vector3(),
    lap = new T.Vector3(14, 76, -15);
  const previous = new T.Quaternion(), current = new T.Quaternion(), correction = new T.Quaternion();
  let lastTime = -1;
  return (pose, arms) => {
    const { t, weight } = pose,
      beat = t % 10;
    const side = readerSide(t);
    const glance = pose.readerGlance ?? 0;
    const pageY = 4 - 8 * smooth((beat - 2.3) / 2.65) + 8 * smooth((beat - 5) / 1.6);
    book.localToWorld(point.set(14.6 * (side - 0.5), pageY, 1.14));
    root.worldToLocal(point).lerp(lap, glance);
    track(
      arms,
      weight * smooth((t - 0.72) / 1.1),
      side + (1 - side) * glance,
      0,
      point.x,
      point.y + root.position.y,
      point.z,
      3,
    );
    // Limit neck speed as the gaze changes targets.
    head.getWorldQuaternion(current);
    if (lastTime >= 0 && t > lastTime && t - lastTime < .1) {
      const angle = previous.angleTo(current), limit = 1.57 * (t - lastTime);
      if (angle > limit) {
        correction.copy(previous).slerp(current, limit / angle);
        previous.copy(correction);
        correction.multiply(current.invert());
        arms.turn(head, correction);
      } else previous.copy(current);
    } else previous.copy(current);
    lastTime = t;
  };
}
