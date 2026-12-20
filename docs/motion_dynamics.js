// Animation-only layer. ?motion=basic keeps the original timing for comparisons.
import { makeSpring, stepSpring } from './motion_polish.js';
export const expressive = new URLSearchParams(globalThis.location?.search).get('motion') !== 'basic';

// BODY owns the bind mesh. Animate just the named cloth/hair ranges from
// immutable rest coordinates, leaving face, skin weights and materials alone.
export function followThrough(root) {
  const mesh = root.getObjectByName('outfit-baked'),
    pos = mesh?.geometry.attributes.position;
  if (!expressive || !pos?.addUpdateRange || !mesh.userData.parts) return null;
  const groups = [[], []];
  for (const part of mesh.userData.parts) {
    const hair = part.name.startsWith('outfit-swept-');
    if (!hair && part.name !== 'outfit-smooth-shirt-torso') continue;
    const end = part.vertexStart + part.vertexCount * (part.doubleSided ? 2 : 1);
    for (let i = part.vertexStart; i < end; i++) {
      const y = pos.getY(i),
        weight = Math.min(1, hair ? (y - 1.32) * 2.1 : (-0.48 - y) * 2.6);
      if (weight > 0) groups[+hair].push({ i, x: pos.getX(i), z: pos.getZ(i), weight: weight * weight });
    }
  }
  const lateral = [makeSpring(), makeSpring()],
    longitudinal = [makeSpring(), makeSpring()];
  const pending = new Set();
  let resting = true;
  return (dt, turn, drive, stride) => {
    if (!dt || (resting && !turn && !drive && !stride)) return;
    // A culled mesh may go many ticks without a renderer upload.
    for (let i = pos.updateRanges.length - 1; i >= 0; i--) {
      if (pending.has(pos.updateRanges[i])) pos.updateRanges.splice(i, 1);
    }
    pending.clear();
    resting = true;
    for (let k = 0; k < 2; k++) {
      const points = groups[k];
      if (!points.length) continue;
      const frequency = k ? 22 : 13,
        amp = k ? 0.005 : 0.012;
      const x = amp * stepSpring(lateral[k], turn + stride, dt, frequency, 0.68);
      const z = amp * stepSpring(longitudinal[k], drive + 0.25 * stride, dt, frequency, 0.72);
      if (Math.abs(x) + Math.abs(z) > 1e-6 || Math.abs(lateral[k].v) + Math.abs(longitudinal[k].v) > 1e-4)
        resting = false;
      for (const p of points) {
        pos.setX(p.i, p.x + x * p.weight);
        pos.setZ(p.i, p.z + z * p.weight);
      }
      const first = points[0].i;
      pos.addUpdateRange(first * 3, (points.at(-1).i - first + 1) * 3);
      pending.add(pos.updateRanges.at(-1));
    }
    pos.needsUpdate = true;
  };
}
