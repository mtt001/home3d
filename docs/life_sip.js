import { vesselGrip } from './life_grip.js';
import { extendedLife, pulse, smooth } from './life_story.js';

export const sipping = extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeSip') !== 'off';

// In the mug frame the palm is on the right, the near rim at
// (-7,5,4.8). Solve the wrist from the rim, so tipping never moves the lip.
export function sipLip(head,out) {
  return head.localToWorld(out.set(0,-.0257,.254));
}

export function sipPose(T, root, head) {
  const lip = new T.Vector3(),
    offset = new T.Vector3();
  const tilt = new T.Quaternion(),
    axis = new T.Vector3(1, 0, 0);
  const handsFrame = [new T.Quaternion(), new T.Quaternion()];
  // Palm +Y points to the fingertips and -Z faces the held object.
  const rest = [
    new T.Quaternion().setFromRotationMatrix(
      new T.Matrix4().set(0, 1, 0, 0, 0, 0, -1, 0, -1, 0, 0, 0, 0, 0, 0, 1),
    ),
    new T.Quaternion().setFromRotationMatrix(
      new T.Matrix4().set(0, 0, 1, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 0, 1),
    ),
  ];
  // Angle the fingers around the far wall of the handleless cup.
  rest[1].premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), .40));
  const frame = { hands: handsFrame };
  const free = { hands: handsFrame };
  if (new URLSearchParams(globalThis.location?.search).get('lifeCupGrip') !== 'off') {
    vesselGrip(T, frame, [0.346, 0.181, 0.136, 0.29], 0.82, 2.44, -0.75);
    vesselGrip(T, free, [0.346, 0.181, 0.136, 0.29], 0.82, 2.3, 1.5, 1, [0, 0, .012]);
  }
  frame.counterGrasp = frame.grasp;
  const restoreCounter = frame.restore;
  frame.restore = () => { restoreCounter?.(); free.restore?.(); };
  return (t, hands, counter = false) => {
    frame.grasp = counter ? frame.counterGrasp : free.grasp;
    const beat = t % 7;
    const lift = pulse(beat, 1.55, 5.55, 1.35);
    // Tip gradually on the way up so the wrist need not fold at the lip.
    const angle = 0.59 * pulse(beat, 1.97, 5.03, 0.85);
    tilt.setFromAxisAngle(axis, angle);
    // Lower lip centre of the fitted Home3D portrait, in Head bind units.
    root.worldToLocal(sipLip(head,lip));
    lip.y += root.position.y;
    lip.sub(offset.set(-7, 5, 4.8).applyQuaternion(tilt));
    const hand = hands[1];
    const arc = 4 * lift * (1 - lift);
    hand[0] = 11 + (lip.x - 11) * lift + 2 * arc;
    hand[1] = 29 + (-lip.z - 29) * lift + 5 * arc;
    hand[2] = 110 + (lip.y - 110) * lift;
    const brace = pulse(beat, 1.42, 6.2, 0.8);
    // Cradle the base from below, leaving the cheek and nose clear. His fingers
    // touch it: 4 cm lower the palm hovered open under the cup.
    offset.set(-10, -9 + 2 * pulse(beat, 2.12, 5.55, 0.4), 1.5).applyQuaternion(tilt);
    hands[0][0] = -21;
    hands[0][1] += 22;
    hands[0][2] -= 11;
    const support = [hand[0] + offset.x, hand[1] - offset.z, hand[2] + offset.y];
    for (let j = 0; j < 3; j++) hands[0][j] += (support[j] - hands[0][j]) * brace;
    for (let i = 0; i < 2; i++) handsFrame[i].copy(root.quaternion).multiply(tilt).multiply(rest[i]);
    frame.angle = angle;
    frame.brace = brace;
    return frame;
  };
}

export function coffeeMug(T, right, mesh) {
  // Open glazed stoneware with an inset foot and a contrasting rolled rim.
  const profile = [
    [0, -5],
    [3.7, -5],
    [4, -4.6],
    [4.8, 4.8],
    [4.7, 5],
    [4.35, 5],
    [4.22, 4.8],
    [4.22, -4],
    [0, -4],
  ];
  const mug = mesh(
    right,
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      32,
    ),
    0x177b80,
    -7,
    0,
    0,
  );
  mug.material.roughness = 0.27;
  const rim = mesh(right, new T.TorusGeometry(4.55, 0.23, 8, 32), 0xffdb95, -7, 4.84, 0);
  rim.rotation.x = Math.PI / 2;
  const coffee = mesh(right, new T.CircleGeometry(4.23, 32), 0x50230e, -7, 3, 0);
  coffee.name = 'life-coffee-surface';
  coffee.rotation.x = -Math.PI / 2;
  const steam = [];
  for (let i = 0; i < 3; i++) {
    const path = new T.CatmullRomCurve3(
      Array.from(
        { length: 6 },
        (_, j) => new T.Vector3(0.58 * Math.sin(j * 1.6 + i), j * 1.55, 0.24 * Math.cos(j)),
      ),
    );
    const w = mesh(right, new T.TubeGeometry(path, 16, 0.14, 5, false), 0xfff6da, -9 + 2 * i, 5, 0);
    w.material.transparent = true;
    w.material.depthWrite = false;
    steam.push(w);
  }
  return (t, angle, weight) => {
    // Shear a circular section of the cylindrical inner wall. In world space
    // the drink stays horizontal even while the ceramic tips toward the face.
    coffee.matrixAutoUpdate = false;
    coffee.matrix.set(1, 0, 0, -7, 0, -Math.tan(angle), 1, 2.15, 0, -1, 0, 0, 0, 0, 0, 1);
    coffee.matrixWorldNeedsUpdate = true;
    for (let i = 0; i < steam.length; i++) {
      const w = steam[i],
        phase = (t * 0.63 + i / 3) % 1;
      w.position.y = 5 + phase * 7;
      w.position.x = -9 + 2 * i + 0.65 * Math.sin(phase * 4 + i);
      w.material.opacity = 0.46 * Math.sin(Math.PI * phase) * weight * (1 - smooth(angle / 0.34));
      w.visible = w.material.opacity > 0.01;
    }
  };
}

// The cream mug on the pour-over counter. Its handle and rim match the
// parked ceramic; the wrist frame is the same one used by sipPose.
export function brewMug(T,right,mesh) {
  const cream=0xf2e5c9;
  const center=new T.Object3D();center.name='life-brew-mug-center';center.position.x=-7;right.add(center);
  mesh(right,new T.CylinderGeometry(4.8,4,9,24,1,true),cream,-7,-.5,0);
  mesh(right,new T.CylinderGeometry(4,4,.4,24),cream,-7,-4.8,0);
  const rim=mesh(right,new T.TorusGeometry(4.7,.27,6,24),cream,-7,4,0);
  rim.rotation.x=Math.PI/2;
  const handle=mesh(right,new T.TorusGeometry(2.5,.65,6,18),cream,-1.8,0,0);
  handle.scale.y=1.2;
  const coffee=mesh(right,new T.CircleGeometry(4.2,24),0x442414,-7,2.5,0);
  coffee.name='life-coffee-surface';
  return (_t,angle)=>{
    coffee.matrixAutoUpdate=false;
    coffee.matrix.set(1,0,0,-7,0,-Math.tan(angle),1,2.5,0,-1,0,0,0,0,0,1);
    coffee.matrixWorldNeedsUpdate=true;
  };
}
