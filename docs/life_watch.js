// Timed Life only. Manual TV, ordinary naps and the navigation state remain
// independent of the short shared glance after the first remote click.
import { remoteEnabled } from './life_remote.js';
import { pulse, smooth } from './life_story.js';

const enabled = remoteEnabled && new URLSearchParams(globalThis.location?.search).get('lifeWatch') !== 'off';

// The remote bottoms out at 5.1 s, once per ten-second loop.
const nextClick = after => 5.1 + 10 * Math.ceil((after - 5.1) / 10);

export function watchTogether(wall) {
  if (!enabled || !wall) return () => {};
  const screen = {
    x: wall.x0 + wall.t / 2 + 12.8,
    y: wall.y0 - wall.leftPlatformW - wall.leftCabinetW - wall.nicheW / 2,
    height: wall.tableTop + wall.tvH / 2 + 2,
  };
  if (!Object.values(screen).every(Number.isFinite)) return () => {};

  return (room, pose, visit) => {
    const owner = room?.ownerActivity;
    if (!room?.tv || !room.needs || room.busy || owner?.id !== 'tv' ||
        !Number.isFinite(owner.t) || !Number.isFinite(owner.yaw)) {
      if (visit) visit.click = -Infinity;
      return;
    }
    if (!visit) {
      // From the floor the screen is behind the dog. Look up at the
      // owner's hand instead of twisting the neck through the chair.
      if (pose.activity !== 'tvSide' || pose.speed || pose.state !== 'down' ||
          !Number.isFinite(pose.focus?.height) || !Number.isFinite(pose.actionTime)) return;
      const since = owner.t - nextClick(owner.t - pose.actionTime + 5);
      const listen = pulse(since, 0.36, 3.32, 0.71);
      if (!listen) return;
      if (listen > 0.12) pose.state = 'sit';
      pose.focus = { ...pose.focus, height: pose.focus.height + (113 - pose.focus.height) * listen };
      pose.excitement = Math.max(pose.excitement, 0.43 * listen);
      return;
    }
    if (pose.sofa !== 'sleep' || visit.itemId !== owner.itemId || visit.chair || visit.age > 16) return;
    // A dog that has already curled up should not wake on every loop.
    // Choose the first click that leaves enough time to settle on landing.
    if (visit.click == null) {
      if (visit.age > 0.15) return;
      visit.click = nextClick(owner.t + 0.9);
    }
    const since = owner.t - visit.click;
    if (since > 4.8) return;
    const look = smooth((since - 0.17) / 0.88);
    const hand = pulse(since, -1.9, 0.85, 0.75);
    const x = owner.x + Math.sin(owner.yaw) * 40 * hand;
    const y = owner.y - Math.cos(owner.yaw) * 40 * hand;
    const height = 122 - 26 * hand;
    pose.focus = {
      x: x + (screen.x - x) * look,
      y: y + (screen.y - y) * look,
      height: height + (screen.height - height) * look,
    };
    pose.sofa = 'perch';
    pose.state = since > 3.52 ? 'down' : 'sit';
    pose.excitement = 0.08 + 0.36 * pulse(since, -0.15, 2.9, 0.68);
  };
}

// The floor companion sits up after the click. Keep the last point during
// a recall so the avatar can ease back without tracking a departing dog.
export function returnLook() {
  let amount = 0, dx = 0, dz = 0;
  return (life, dogs, x, z, dt) => {
    if (!enabled || life?.id !== 'tv' || !life.choreography || !life.seat) {
      amount = 0;
      return life;
    }
    const beat = life.t % 10;
    const dog = life.remoteReturn == null && beat > 5.96 && beat < 7.64 && dogs.find(
      d => d?.activity === 'tvSide' && d.state === 'sit' && !d.speed && !d.airborne && Number.isFinite(d.heading) &&
        d.focus?.height > 85 && Math.hypot(d.x - x, d.y - z) < 145
    );
    if (dog) {
      // Aim at the raised muzzle, slightly ahead of the torso centre.
      dx = dog.x - x + 13 * Math.cos(dog.heading);
      dz = dog.y - z + 13 * Math.sin(dog.heading);
    }
    amount = Math.max(0, Math.min(1, amount + dt * (dog ? 1 / 0.82 : -1 / 0.94)));
    return amount ? { ...life, companion: { dx, dz, glance: smooth(amount) } } : life;
  };
}
