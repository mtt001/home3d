import { extendedLife, pulse, smooth } from './life_story.js';
export const remoteEnabled =
  extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeRemote') !== 'off';
// The long remote on the coffee table is out of seated reach. Rest
// this smaller handset on a lap tray over the pink daybed blanket.
export const remoteRest = [34.45, -4, 62];
export const returnTime = 1.7;
export const onSofa = pose => remoteEnabled && pose?.id === 'tv' && pose.choreography && !!pose.seat;
export function screenGaze(T,root,head){
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),q=new T.Quaternion(),m=new T.Matrix4(),up=new T.Vector3(0,1,0),zero=new T.Vector3(),inv=new T.Quaternion();
  return ({t,weight,companion},arms)=>{
    const tv=globalThis.__tvScreenMesh;
    if(tv?.getWorldPosition)tv.getWorldPosition(a);
    else root.localToWorld(a.set(0,90-root.position.y,-225));
    head.localToWorld(b.set(0,.175,.256));
    a.sub(b).normalize();
    if(companion)a.lerp(c.set(root.position.x+companion.dx,37,root.position.z+companion.dz).sub(b).normalize(),companion.glance).normalize();
    head.getWorldQuaternion(inv).invert();
    arms.turn(head,q.setFromRotationMatrix(m.lookAt(a,zero,up)).multiply(inv),weight*smooth(t/1.2));
  };
}
export function remoteClock(pose) {
  const elapsed = pose.t - 0.72;
  // Reverse the pickup from the current height, including a cut mid-lift.
  return Math.min(elapsed, 1.55) * (1 - (pose.remoteReturn ?? 0) / returnTime);
}

function armrest(T, base, mesh, box) {
  const tray = new T.Group();
  tray.name = 'life-remote-tray';
  base.add(tray);
  tray.position.set(remoteRest[0] - 4.45, remoteRest[2] - 0.8, -remoteRest[1] - 6);
  const pad = mesh(tray, new T.SphereGeometry(1, 20, 14), 0x54777a, 0, -11.7, 12);
  // The edge of the daybed is under the remote: the cushion lies behind it, on the bed.
  // Flatten the beanbag where it meets the blanket and the wooden top.
  const vertices = pad.geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const y = vertices.getY(i);
    vertices.setY(i, Math.sign(y) * Math.sqrt(Math.abs(y)));
  }
  pad.geometry.computeVertexNormals();
  pad.scale.set(9, 8.1, 14);
  box(tray, 0x9d663f, 0, -4.4, 6, 14, 1.6, 35);   // the board reaches forward from it
  // Two short saddles leave room for the fingers under the case.
  for (const z of [-7, 7]) {
    box(tray, 0xbe8655, 0, -2, z, 7, 3.2, 2.5);
    box(tray, 0x33494f, 0, -0.2, z, 7, 0.4, 2.5);
  }
  return tray;
}

export function makeRemote(T, { right, root, head, box, cup, mesh, base }) {
  let tray;
  const body = new T.Group();
  right.add(body);
  body.name = 'life-remote';
  body.position.set(-4.45, 0.1, -6);
  const shell = 0x203646;
  box(body, shell, 0, 0, 0, 4.6, 1.8, 14);
  for (const s of [-1, 1]) cup(body, shell, 0, 0, s * 7, 2.3, 1.8);
  cup(body, 0x90aabb, 0.78, 1, -1.5, 1.37, 0.28);
  const key = cup(body, 0xff8648, 0.72, 1.34, -1.5, 1.04, 0.58);
  key.name = 'life-remote-key';
  const led = box(body, 0x607586, 0, 0.94, -8, 1.3, 0.28, 0.51);
  led.name = 'life-remote-led';
  for (const z of [-4.1, -6.1, 2.55, 4.7])
    for (const x of [-0.97, 0.97]) box(body, z < 0 ? 0xe2eadf : 0x627988, x, 1, z, 1.36, 0.38, 1.05);
  const identity = new T.Quaternion();
  const axis = new T.Vector3(1, 0, 0),
    q = new T.Quaternion(),
    dir = new T.Vector3(),
    screen = new T.Vector3(),
    eye = new T.Vector3(),
    face = new T.Vector3(),
    wrist = new T.Vector3();
  // Palm +Y follows the fingers. -Z faces the side of the case.
  const hand = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, -1, 0), new T.Vector3(0, 0, -1), axis),
  );
  const frame = { hands: [null, new T.Quaternion()], brace: 0 };
  // Keep the tray in the seat frame as the root slides into the seat.
  // Fade both pieces in place instead of scaling them about different origins.
  let fading = false;
  frame.settle = (pose, x, z, yaw) => {
    if (!tray) return;
    const release=pose.remoteReturn==null?1:1-smooth((pose.remoteReturn/returnTime-.75)/.25);
    const alpha = onSofa(pose) ? pose.weight*release : 1;
    if (alpha < 1 || fading) {
      const fade = part => {
        if (!part.material) return;
        part.material.transparent = alpha < 1;
        part.material.opacity = alpha;
      };
      tray.traverse(fade);
      body.traverse(fade);
      fading = alpha < 1;
    }
    if (!onSofa(pose)) return;
    base.scale.setScalar(1);
    right.scale.setScalar(1);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    root.worldToLocal(base.position.set(x, 0, z));
    base.rotation.y = Number.isFinite(yaw) ? -yaw - root.rotation.y : 0;
    if (remoteClock(pose) <= 0.62) {
      right.quaternion.copy(base.quaternion);
      right.position.set(remoteRest[0], remoteRest[2], -remoteRest[1])
        .applyQuaternion(base.quaternion).add(base.position);
    }
  };
  const front = new T.Vector3(0, 0, -1);
  const around = new T.Vector3();
  frame.thumb = (arms) => {
    const side = arms.sides.R;
    const thumb = side.thumb;
    if (!thumb) return;
    // The pad rides on the key while the thumb clears the case lip.
    if (!side.thumbMoved) side.thumbRest.copy(thumb.position);
    side.thumbMoved = true;
    thumb.getWorldPosition(dir);
    around.set(0.085 * frame.pick, 0, 0)
      .applyQuaternion(right.quaternion).applyQuaternion(root.quaternion);
    thumb.parent.worldToLocal(dir.add(around));
    thumb.position.copy(dir);
    thumb.updateMatrixWorld(true);
    around.set(0, 1, 0).applyQuaternion(right.quaternion).applyQuaternion(root.quaternion);
    arms.turn(thumb, q.setFromAxisAngle(around, 0.58 * frame.pick));
    around.copy(axis).applyQuaternion(right.quaternion).applyQuaternion(root.quaternion);
    arms.turn(thumb, q.setFromAxisAngle(around, (0.38 - 0.24 * frame.press) * frame.pick));
    around.set(0, 0, 1).applyQuaternion(right.quaternion).applyQuaternion(root.quaternion);
    arms.turn(thumb, q.setFromAxisAngle(around, (-0.25 + 0.38 * frame.press) * frame.pick));
    if (thumb.userData.handTip && frame.press > 0) {
      const pad=thumb.localToWorld(new T.Vector3(...thumb.userData.handTip));
      const local=key.worldToLocal(pad.clone());
      const radius=Math.hypot(local.x,local.z)||1;
      const onKey=key.localToWorld(new T.Vector3(local.x*Math.min(1,1.04/radius),.29,local.z*Math.min(1,1.04/radius)));
      const delta=onKey.sub(pad), distance=delta.length();
      if(distance>.06)arms.shiftThumb('R',delta.multiplyScalar(Math.min(.05,distance-.06)/distance*frame.press));
    }
  };
  return (pose, points, arms) => {
    const { t, weight } = pose,
      beat = t % 10;
    // He picks a programme, then only now and then points at the set again: otherwise the handset rests on his lap.
    const picking = Math.floor(t / 10) % 4 === 0 ? 1 : 0;
    const aim = picking * pulse(beat, 3.2, 7.14, 1.17),
      check = picking * pulse(beat, 1.23, 4.72, 1.04);
    const parked = onSofa(pose);
    const clock = parked ? remoteClock(pose) : 1.55;
    const lifted = smooth((clock - 0.83) / 0.72);
    const press = picking * pulse(beat, 4.85, 5.62, 0.24) * smooth((clock - 1.3) / 0.25);
    if (parked && !tray) tray = armrest(T, base, mesh, box);
    if (tray) tray.visible = !!parked;

    const raise = parked ? smooth((t - 0.44) / 0.91) : smooth((t - 0.95) / 1.23);
    body.position.x = -4.45 + 0.55 * press;
    // The wall mesh can be rebuilt. Read its live centre without changing
    // the saved power state or the current programme.
    const tv = globalThis.__tvScreenMesh;
    if (tv?.getWorldPosition) root.worldToLocal(tv.getWorldPosition(screen));
    else screen.set(0, 90 - root.position.y, -225);
    // Bring the wrist across the lap so the forearm follows the case
    // toward the offset 4C screen. Keep the neutral reach without a TV.
    const target = (points[1] = [
      15 - (tv?.getWorldPosition ? 14 : 3) * aim,
      17 + (tv?.getWorldPosition ? 19 : 21) * aim + 4 * check,
      67 + 29 * aim + 7 * check,
    ]);
    wrist.set(target[0], target[2] - root.position.y, -target[1]);
    // First aim from the wrist, then correct for the off-centre grip.
    dir.copy(screen).sub(wrist).normalize();
    right.quaternion.setFromUnitVectors(front, dir);
    dir.copy(screen).sub(wrist).sub(around.copy(body.position).applyQuaternion(right.quaternion)).normalize();
    right.quaternion
      .setFromUnitVectors(front, dir)
      .slerp(q.setFromAxisAngle(axis, 0.37 * check - 0.12 * (1 - check)), 1 - aim)
      .slerp(identity, 1 - lifted);
    frame.hands[1]
      .copy(root.quaternion)
      .multiply(right.quaternion)
      .multiply(q.setFromAxisAngle(axis, -0.47))
      .multiply(hand);
    frame.pick = (parked ? smooth(clock / 0.6) : raise) * weight;
    frame.press = press;
    key.position.y = 1.34 - 0.27 * press;
    led.material.emissive.setHex(0x31ffb4).multiplyScalar(press * 2);
    if (head) {
      const companion = pose.companion;
      if (companion && head.parent?.name === 'Neck') {
        // Share the turn with the neck before aiming from the new eye position.
        around.set(companion.dx, 0, companion.dz).applyQuaternion(q.copy(root.quaternion).invert());
        const yaw = Math.atan2(-around.x, -around.z);
        arms.turn(head.parent, q.setFromAxisAngle(face.set(0, 1, 0), yaw * 0.46 * companion.glance * weight));
      }
      head.localToWorld(dir.set(0, 0.175, 0.256));
      root.localToWorld(eye.copy(screen)).sub(dir).normalize();
      around.copy(body.position).add(key.position).applyQuaternion(right.quaternion).add(wrist);
      if (parked) around.lerp(wrist.set(remoteRest[0] - 4.45, remoteRest[2] - root.position.y, -2), 1 - lifted);
      root.localToWorld(around).sub(dir).normalize();
      // The handset is beside the hip. Let the eyes finish the downward
      // glance rather than forcing the neck through the full angle.
      const glance = check * lifted + 0.82 * (1 - lifted);
      eye.lerp(around, glance).normalize();
      if (companion) {
        around.set(root.position.x + companion.dx, 37, root.position.z + companion.dz).sub(dir).normalize();
        eye.lerp(around, companion.glance).normalize();
      }
      face.set(0, -0.31 * glance - 0.15 * (companion?.glance ?? 0), 1).transformDirection(head.matrixWorld);
      arms.turn(head, q.setFromUnitVectors(face, eye), weight * raise);
      if (companion) {
        // Leave just a small friendly tilt rather than rolling with the yaw.
        face.set(0, 0, 1).transformDirection(head.matrixWorld);
        around.set(1, 0, 0).transformDirection(head.matrixWorld);
        dir.set(face.z, 0, -face.x).normalize();
        arms.turn(head, q.setFromUnitVectors(around, dir), 0.82 * companion.glance * weight);
      }
    }
    return frame;
  };
}
