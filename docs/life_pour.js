import { shaftGrip } from './life_tool_grip.js';
import { downwardGaze, watchPlants, plantLook, plantSide } from './life_feed_gaze.js';
// Coordinates are in centimetres in the balcony stand's local frame.
import { gooseneck, longSpout } from './life_spout.js';
import { extendedLife, pulse, smooth } from './life_story.js';
export const watering =
  extendedLife && new URLSearchParams(globalThis.location?.search).get('lifePour') !== 'off';
export const canHandle = new URLSearchParams(globalThis.location?.search).get('lifeCanHandle') !== 'off';
const handleYaw = -1.28;
// The bar stays where it is on the can's right flank. The hand meets it from
// behind, fingers forward in line with the forearm, so the can rides left of
// the wrist by the difference between the two grips.
const handYaw = 0.15;
const offGrip = (yaw) => [
  -2.93 * Math.cos(yaw) - 6.53 * Math.sin(yaw),
  2.93 * Math.sin(yaw) - 6.53 * Math.cos(yaw),
];
export const canShift = watering && canHandle ? offGrip(handleYaw).map((v, i) => v - offGrip(handYaw)[i]) : [0, 0];

function sideHandle(T, right, mesh, cup) {
  // A 22 mm shaft: his fingers close round it without sinking in. Both returns
  // meet the tapered wall on its right flank, clear of the supporting hand.
  const at = new T.Vector3(-2.93, 0, -6.53).applyAxisAngle(new T.Vector3(0, 1, 0), handleYaw);
  const bar = cup(right, 0xffc15c, at.x, 0, at.z, 1.1, 17);
  bar.name = 'life-can-handle';
  for (const sign of [-1, 1]) {
    const points = [
      at.clone().setY(sign * 8.4),
      at.clone().setY(sign * 9.5),
      new T.Vector3(3, sign * 10, -3.9),
      new T.Vector3(-2, sign > 0 ? 9 : -10, sign > 0 ? -5.5 : -2.9),
      new T.Vector3(sign > 0 ? -5 : -3, sign > 0 ? 1 : -10, sign > 0 ? -5 : -2.3),
    ];
    mesh(
      right,
      new T.TubeGeometry(new T.CatmullRomCurve3(points), 20, 1, 10, false),
      0x177e78,
      0,
      0,
      0,
    ).name = 'life-can-return';
    cup(right, 0x164b4b, at.x, sign * 8.3, at.z, 1.22, 1);
  }
}
export const pots = [-12, 11];
// He stands this much further back and holds the can this much further out, so the
// pouring elbow stays beside his ribs. The planter does not move in the room.
export const POUR_BACK = watering ? 5 : 0;
export const PLANTER_Z = -39 - POUR_BACK;
const starts = [2.6, 8];
const tiltTime = 3.3,
  ramp = 0.67,
  delay = 0.58;
const handleOffset = 9.7,
  angleMax = longSpout ? 0.68 : 0.84;
const soilHeight = 65.55;
// The supporting palm turns in line with its forearm (radians from straight
// across) about the patch that carries the base, so that stays under the can.
const supportTurn = 1.1,
  supportPalm = 11,
  supportLift = -0.1;
const flight = longSpout ? 0.204 : 0.24;
function motion(time) {
  const t = time % 14;
  const side = smooth((t - 5.95) / 1.95);
  const aim = 1 + (pots[0] + (pots[1] - pots[0]) * side - 1) * pulse(t, 1.55, 13.8, 1);
  const pour =
    pulse(t, starts[0], starts[0] + tiltTime, ramp) + pulse(t, starts[1], starts[1] + tiltTime, ramp);
  return { t, side, aim, pour };
}

export function wateringHands(time) {
  const { aim, pour, t } = motion(time);
  const hold = pulse(t, 1.32, 13.85, 0.9);
  const f = 28 + POUR_BACK + (longSpout ? -1 : 2) * pour,
    h = 108 + 4 * pour;
  // Rotate the supporting palm with the base rather than through the side wall.
  const a = angleMax * pour;
  const forward = 4 + (longSpout ? 1.7 * pour : 0);
  const depth = 18 - 0.54 * pulse(t, 2.15, 13.05, 0.4);
  const back = supportPalm * Math.sin(supportTurn);
  return [
    [
      -26 + (aim + 13 + supportPalm * (1 - Math.cos(supportTurn))) * hold,
      16 + (f - depth * Math.sin(a) + forward * Math.cos(a) - back * Math.cos(a) - 16) * hold,
      87 + (h - depth * Math.cos(a) - forward * Math.sin(a) + back * Math.sin(a) + supportLift - 87) * hold,
    ],
    [aim + handleOffset, f, h],
  ];
}

export function wateringGrip(T, root, head) {
  const track = watchPlants && head && downwardGaze(T, root, head);
  // Hand bind coordinates: +Y runs along the fingers, -Z is the palm.
  const left = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, 0, -1), new T.Vector3(1, 0, 0), new T.Vector3(0, -1, 0)),
  );
  const right = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, -1, 0), new T.Vector3(0, 0, -1), new T.Vector3(1, 0, 0)),
  );
  const axis = new T.Vector3(1, 0, 0),
    q = new T.Quaternion();
  const wrap = canHandle && shaftGrip(T);
  if (wrap) {
    right.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), handYaw));
    wrap.frame.weight = 1;
  }
  const grip = { hands: [new T.Quaternion(), new T.Quaternion()] };
  if (wrap) grip.handle = (contact) => {
    const frame = wrap.frame;
    frame.close = contact?.grip ?? 1;
    // Approach from beside the shaft. Keep the can parked until the
    // opposing thumb clears the handle and all four fingers close.
    if (frame.close < 1) {
      contact.hold = 0;
      contact.aim[0] += 3.5 * (1 - frame.close);
      contact.aim[1] -= 3 * (1 - frame.close);
    }
    return frame;
  };
  return (time, arms, weight, points) => {
    const { t, pour } = motion(time);
    if (points) {
      const a = angleMax * pour;
      points[1][0] += canShift[0];
      points[1][1] -= canShift[1] * Math.cos(a);
      points[1][2] += canShift[1] * Math.sin(a);
    }
    if (track) {
      const side = plantSide(t);
      track(
        arms,
        weight * plantLook(t),
        side,
        0.085 + 0.05 * pour,
        pots[0] + (pots[1] - pots[0]) * side,
        soilHeight,
        PLANTER_Z,
      );
    }
    q.setFromAxisAngle(axis, -angleMax * pour).premultiply(root.quaternion);
    grip.hands[0].copy(q).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), supportTurn)).multiply(left);
    grip.hands[1].copy(q).multiply(right);
    if (wrap) wrap.frame.hands[1].copy(grip.hands[1]);
    grip.brace = pulse(t, 0.84, 13.98, 0.46);
    return grip;
  };
}

// The spout and the stream use the same physical opening. Reuse a single
// tapered tube, advancing the leading and trailing edges in flight time.
export function makePour(T, { right, base, mesh, cup, leaves }) {
  const can = new T.Group();
  can.position.set(-canShift[0], 0, -canShift[1]);
  right.add(can);
  let mouth;
  if (longSpout) mouth = gooseneck(T, can, mesh, handleOffset, angleMax);
  else {
    const nozzle = mesh(
      can,
      new T.CylinderGeometry(1.25, 1.9, 1.6, 16),
      0xffc15c,
      -handleOffset,
      -1,
      -14.7,
    );
    nozzle.rotation.x = -1.92;
    mouth = new T.Object3D();
    mouth.name = 'life-rose';
    nozzle.add(mouth);
    mouth.position.y = 0.8;
    const pipe = cup(can, 0x177e78, -handleOffset, -4, -10.35, 1.18, Math.hypot(6, 8.7), 2.5);
    pipe.rotation.x = -Math.atan2(8.7, 6);
  }
  const body = cup(can, 0x177e78, -handleOffset, -6, 0, 7.7, 15, 8);
  body.material.roughness = 0.3;
  body.name = 'life-watering-can';
  if (canHandle) sideHandle(T, can, mesh, cup);
  else {
    const bail = mesh(can, new T.TorusGeometry(6, 1, 8, 24, Math.PI), 0x177e78, -handleOffset, -6, 6.5);
    bail.rotation.set(0, -Math.PI / 2, -Math.PI / 2);
  }
  cup(can, 0xffc15c, -handleOffset, 1.5, 0, 7.85, 0.9);
  cup(can, 0x214443, -handleOffset, 2, 0, 6.8, 0.3);

  const wet = pots.map((x) => cup(base, 0x271b18, x, 65.4, PLANTER_Z, 1, 0.12));
  for (const soil of wet) soil.name = 'life-wet-soil';
  blossoms(T, base);
  const dew = watchPlants && leaves && leafDrops(T, base, leaves);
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
    if (dew) dew(t, weight);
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
      const z = start.z + (PLANTER_Z - start.z) * u;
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
        PLANTER_Z + 5 * k * Math.cos(i * 2.4),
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
          PLANTER_Z + 9 * Math.sin(a) + radius * Math.sin(angle),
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

// Place beads on the inward face of each ellipsoid. The surface normal
// offsets each centre so the lower edge keeps touching the curved leaf.
function leafDrops(T, base, leaves) {
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshStandardMaterial({ color: 0x8fe2fa, emissive: 0x164959, metalness: 0.15, roughness: 0.15 }),
    leaves.length * 2,
  );
  drops.name = 'life-leaf-drops';
  drops.frustumCulled = false;
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage);
  base.add(drops);
  const point = new T.Vector3(),
    normal = new T.Vector3(),
    m = new T.Matrix4();
  return (t, weight) => {
    let count = 0;
    for (let i = 0; i < leaves.length; i++) {
      const leaf = leaves[i],
        age = t - starts[Math.floor(i / 6)] - delay - flight;
      if (age <= 0 || age > 4.95 || weight <= 0) continue;
      leaf.updateMatrix();
      for (let j = 0; j < 2; j++) {
        const phase = Math.sin(i * 17.1 + j * 2.7);
        const u = age - 0.28 - 0.23 * phase - 0.85 * j;
        const growth = pulse(u, 0, 3.45, 0.48);
        if (!growth) continue;
        const y = 0.19 + 0.21 * phase - 0.83 * smooth((u - 0.65) / 2.8),
          z = (j ? 0.32 : -0.28) + 0.11 * phase;
        const x = -Math.sqrt(1 - y * y - z * z);
        const r = (j ? 0.44 : 0.64) * growth * (1 + 0.18 * phase) * weight;
        point.set(x, y, z).applyMatrix4(leaf.matrix);
        normal.set(x, y, z).divide(leaf.scale).normalize().applyQuaternion(leaf.quaternion);
        point.addScaledVector(normal, r * 0.74);
        drops.setMatrixAt(count++, m.makeScale(r, r * 1.12, r).setPosition(point));
      }
    }
    drops.count = count;
    drops.visible = count > 0;
    if (count) drops.instanceMatrix.needsUpdate = true;
  };
}
