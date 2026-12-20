// Coordinates are in centimetres in the balcony stand's local frame.
import { gooseneck, longSpout } from './life_spout.js';
import { extendedLife, pulse, smooth } from './life_story.js';
export const watering = extendedLife && new URLSearchParams(globalThis.location?.search).get('lifePour') !== 'off';
export const pots = [-12, 11];
const starts = [2.6, 8];
const tiltTime = 3.3,
  ramp = 0.67,
  delay = 0.58;
const handleOffset = 9.7,
  angleMax = longSpout ? 0.68 : 0.84;
const soilHeight = 65.55;
const flight = longSpout ? 0.204 : 0.24;
function motion(time) {
  const t = time % 14;
  const side = smooth((t - 5.95) / 1.95);
  const aim = 1 + (pots[0] + (pots[1] - pots[0]) * side - 1) * pulse(t, 1.55, 13.8, 1);
  const pour = pulse(t, starts[0], starts[0] + tiltTime, ramp) + pulse(t, starts[1], starts[1] + tiltTime, ramp);
  return { t, side, aim, pour };
}

export function wateringHands(time) {
  const { aim, pour, t } = motion(time);
  const hold = pulse(t, 1.32, 13.85, 0.9);
  const f = 28 + (longSpout ? -1 : 2) * pour,
    h = 108 + 4 * pour;
  // Rotate the supporting palm with the base rather than through the side wall.
  const a = angleMax * pour;
  const forward = 4 + (longSpout ? 1.7 * pour : 0);
  const depth = 18 - 0.54 * pulse(t, 2.15, 13.05, 0.4);
  return [
    [
      -26 + (aim + 13) * hold,
      16 + (f - depth * Math.sin(a) + forward * Math.cos(a) - 16) * hold,
      87 + (h - depth * Math.cos(a) - forward * Math.sin(a) - 87) * hold,
    ],
    [aim + handleOffset, f, h],
  ];
}

export function wateringGrip(T, root) {
  // Hand bind coordinates: +Y runs along the fingers, -Z is the palm.
  const left = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, 0, -1), new T.Vector3(1, 0, 0), new T.Vector3(0, -1, 0)),
  );
  const right = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, -1, 0), new T.Vector3(0, 0, -1), new T.Vector3(1, 0, 0)),
  );
  const axis = new T.Vector3(1, 0, 0),
    q = new T.Quaternion();
  const grip = { hands: [new T.Quaternion(), new T.Quaternion()] };
  return (time) => {
    const { t, pour } = motion(time);
    q.setFromAxisAngle(axis, -angleMax * pour).premultiply(root.quaternion);
    grip.hands[0].copy(q).multiply(left);
    grip.hands[1].copy(q).multiply(right);
    grip.brace = pulse(t, 0.84, 13.98, 0.46);
    return grip;
  };
}

// The spout and the stream use the same physical opening. Reuse a single
// tapered tube, advancing the leading and trailing edges in flight time.
export function makePour(T, { right, base, mesh, cup }) {
  let mouth;
  if (longSpout) mouth = gooseneck(T, right, mesh, handleOffset, angleMax);
  else {
    const nozzle = mesh(right, new T.CylinderGeometry(1.25, 1.9, 1.6, 16), 0xffc15c, -handleOffset, -1, -14.7);
    nozzle.rotation.x = -1.92;
    mouth = new T.Object3D();
    mouth.name = 'life-rose';
    nozzle.add(mouth);
    mouth.position.y = 0.8;
    const pipe = cup(right, 0x177e78, -handleOffset, -4, -10.35, 1.18, Math.hypot(6, 8.7), 2.5);
    pipe.rotation.x = -Math.atan2(8.7, 6);
  }
  const body = cup(right, 0x177e78, -handleOffset, -6, 0, 7.7, 15, 8);
  body.material.roughness = 0.3;
  body.name = 'life-watering-can';
  const bail = mesh(right, new T.TorusGeometry(6, 1, 8, 24, Math.PI), 0x177e78, -handleOffset, -6, 6.5);
  bail.rotation.set(0, -Math.PI / 2, -Math.PI / 2);
  cup(right, 0xffc15c, -handleOffset, 1.5, 0, 7.85, 0.9);
  cup(right, 0x214443, -handleOffset, 2, 0, 6.8, 0.3);

  const wet = pots.map((x) => cup(base, 0x271b18, x, 65.4, -39, 1, 0.12));
  for (const soil of wet) soil.name = 'life-wet-soil';
  blossoms(T, base);
  const segments = 14,
    n = 8;
  const geo = new T.CylinderGeometry(1, 1, 1, n, segments, true);
  const stream = mesh(base, geo, 0x62ccff, 0, 0, 0);
  stream.name = 'life-pour';
  stream.material.emissive.setHex(0x226998);
  stream.frustumCulled = false;
  const pos = geo.attributes.position;
  const circle = Array.from({ length: n + 1 }, (_, i) => [
    Math.sin((i * 2 * Math.PI) / n),
    Math.cos((i * 2 * Math.PI) / n),
  ]);
  pos.setUsage(T.DynamicDrawUsage);
  const start = new T.Vector3();
  const lip = new T.Quaternion(),
    inverse = new T.Quaternion(),
    ring = new T.Vector3();
  const spray = new T.InstancedMesh(new T.SphereGeometry(0.35, 6, 4), stream.material, 9);
  spray.name = 'life-splash';
  spray.frustumCulled = false;
  base.add(spray);
  const dot = new T.Matrix4();
  spray.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return (time, weight) => {
    const { t, side, pour } = motion(time);
    right.rotation.x = -angleMax * pour;
    const pot = side < 0.5 ? 0 : 1;
    const elapsed = t - starts[pot] - delay;
    const duration = tiltTime - 2 * ramp;
    const first = Math.max(0, (elapsed - duration) / flight),
      last = Math.min(1, elapsed / flight);
    for (let i = 0; i < 2; i++) {
      const k = smooth((t - starts[i] - delay - flight) / 1.4) * smooth((14 - t) / 1.5);
      wet[i].visible = k > 0;
      wet[i].scale.set(7.5 * k, 1, 7.5 * k);
    }
    stream.visible = weight > 0.99 && last > first;
    spray.visible = stream.visible && last === 1;
    if (!stream.visible) return;
    base.worldToLocal(mouth.getWorldPosition(start));
    if (longSpout) {
      base.getWorldQuaternion(inverse).invert();
      mouth.getWorldQuaternion(lip).premultiply(inverse);
    }
    for (let j = 0; j <= segments; j++) {
      const u = first + ((last - first) * j) / segments;
      const radius = (0.81 - 0.31 * u) * (1 + 0.08 * Math.sin(20 * u - 27 * t));
      const x = start.x + (pots[pot] - start.x) * u;
      const y = start.y + (soilHeight - start.y) * u + 490.5 * flight * flight * u * (1 - u);
      const z = start.z + (-39 - start.z) * u;
      for (let i = 0; i <= n; i++) {
        ring.set(radius * circle[i][0], 0, radius * circle[i][1]);
        if (longSpout && j === 0 && first === 0) ring.applyQuaternion(lip);
        pos.setXYZ(j * (n + 1) + i, x + ring.x, y + ring.y, z + ring.z);
      }
    }
    pos.needsUpdate = true;
    if (!spray.visible) return;
    for (let i = 0; i < spray.count; i++) {
      const k = (t * 3.4 + i * 0.38) % 1;
      dot.makeScale(1 - k, 1.6 * (1 - k), 1 - k);
      dot.setPosition(
        pots[pot] + 5 * k * Math.sin(i * 2.4),
        65.6 + 13 * k * (1 - k),
        -39 + 5 * k * Math.cos(i * 2.4),
      );
      spray.setMatrixAt(i, dot);
    }
    spray.instanceMatrix.needsUpdate = true;
  };
}

// Two small blossoms per pot, all petals and centres in a single draw.
// The blooms sit at the ends of the outward-leaning leaves, clear of the soil.
function blossoms(T, base) {
  const flower = new T.InstancedMesh(new T.SphereGeometry(1, 8, 5), new T.MeshStandardMaterial(), 24);
  const part = new T.Object3D(),
    color = new T.Color();
  let index = 0;
  for (const [side, x] of pots.entries()) {
    for (const i of [1, 5]) {
      const a = (i * Math.PI) / 3;
      for (let j = 0; j <= 5; j++) {
        const angle = (j * 2 * Math.PI) / 5;
        const radius = j === 5 ? 0 : 1.55;
        part.position.set(
          x + 9 * Math.cos(a) + radius * Math.cos(angle),
          77 + (i % 3) + (j === 5 ? 0.5 : 0),
          -39 + 9 * Math.sin(a) + radius * Math.sin(angle),
        );
        part.rotation.y = -angle;
        part.scale.set(j === 5 ? 1.1 : 1.65, 0.8, 1.03);
        part.updateMatrix();
        flower.setMatrixAt(index, part.matrix);
        flower.setColorAt(index++, color.setHex(j === 5 ? 0xffd465 : side ? 0xff8534 : 0xe54b78));
      }
    }
  }
  base.add(flower);
}
