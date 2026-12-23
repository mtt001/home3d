// A believable back from the two spine joints the figure has. The rig's Abdomen and Torso bones
// carry everything above the waist as one stiff piece, so the curve is made here instead: the chest
// bone takes the whole bend, and the cloth below it is shared between two helper bones (made by
// avatar_outfit.js): one that stays with the pelvis and one that turns only at the small of the back.
// Angles are radians in the chest's own axes: +bend forward, +side to his left, +twist to his left.
// Zero is exactly the old pose.

export const SPINE_LIMITS = { bend: [-.42, .9], side: [-.45, .45], twist: [-.6, .6] };
// Heights in chest coordinates (avatar model units): the two joints of the back.
export const LUMBAR_Y = -.55, CHEST_Y = 0;
// Share of each angle taken at the lower joint.
const LOWER = { bend: .55, side: .55, twist: .25 };

const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How much of a piece of cloth at height `y` follows the pelvis, the small of the back and the chest. */
export function spineShares(y) {
  const base = 1 - ramp(-.78, -.3, y), top = Math.min(1 - base, ramp(-.4, .32, y));
  return [base, 1 - base - top, top];
}
const limit = (v, [lo, hi]) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : 0));

export function createSpine(THREE, torso) {
  const base = torso?.getObjectByName?.('spine-base'), mid = torso?.getObjectByName?.('spine-mid');
  if (!base || !mid) return null;
  const rest = new THREE.Quaternion(), at = new THREE.Vector3();
  const lower = new THREE.Quaternion(), upper = new THREE.Quaternion(), undo = new THREE.Quaternion();
  const euler = new THREE.Euler(), pivot = new THREE.Vector3(0, LUMBAR_Y, 0), move = new THREE.Vector3(), tmp = new THREE.Vector3();
  const now = { bend: 0, side: 0, twist: 0 };
  let on = false;
  // Twist first about the upright, then lean: +x bends forward, -z leans to his left.
  const turn = (out, k) => out.setFromEuler(euler.set(now.bend * k.bend, now.twist * k.twist, -now.side * k.side, 'YXZ'));
  const rest1 = { bend: 1 - LOWER.bend, side: 1 - LOWER.side, twist: 1 - LOWER.twist };
  function clear() {
    if (!on) return;
    torso.quaternion.copy(rest); torso.position.copy(at);
    for (const joint of [base, mid]) { joint.quaternion.identity(); joint.position.set(0, 0, 0); joint.updateMatrix(); }
    torso.updateMatrixWorld(true);
    on = false; now.bend = now.side = now.twist = 0;
  }
  /** Bend the back on top of whatever the chest bone is doing now. A second call replaces the first. */
  function set(bend = 0, side = 0, twist = 0) {
    clear();
    now.bend = limit(bend, SPINE_LIMITS.bend); now.side = limit(side, SPINE_LIMITS.side); now.twist = limit(twist, SPINE_LIMITS.twist);
    if (!now.bend && !now.side && !now.twist) return;
    rest.copy(torso.quaternion); at.copy(torso.position); on = true;
    turn(lower, LOWER); turn(upper, rest1);
    // Turning about the lower joint moves the chest bone's own origin.
    move.copy(pivot).sub(tmp.copy(pivot).applyQuaternion(lower)).multiply(torso.scale).applyQuaternion(rest);
    torso.position.copy(at).add(move);
    torso.quaternion.copy(rest).multiply(lower).multiply(upper);
    // The helpers undo the chest joint (mid) and both joints (base), seen from the chest.
    mid.quaternion.copy(undo.copy(upper).invert()); mid.position.set(0, 0, 0);
    base.quaternion.copy(undo).multiply(lower.invert());
    base.position.copy(pivot).sub(tmp.copy(pivot).applyQuaternion(lower)).applyQuaternion(undo);
    torso.updateMatrixWorld(true);
  }
  return { set, clear, get bend() { return now.bend; }, get side() { return now.side; }, get twist() { return now.twist; } };
}
